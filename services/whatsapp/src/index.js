require("dotenv").config();
const connectWhatsApp = require("./whatsapp");

// Prevent transient Baileys internal errors (e.g. bad-request 400 in sendRetryRequest) from crashing the hub
process.on('unhandledRejection', (reason) => {
  console.error('⚠️ Unhandled Rejection (ignored to keep hub alive):', reason?.message || reason);
});
process.on('uncaughtException', (err) => {
  console.error('⚠️ Uncaught Exception (ignored to keep hub alive):', err?.message || err);
});
const saveImage = require("./media");
const { notifyBackend } = require("./webhook");
const express = require('express');
const axios = require('axios');
const path = require('path');
const fs = require('fs');
const { clearMongoAuth, listMongoAuthSessions, saveArchivedMessage, getArchivedMessages } = require('./mongoAuth');

const sessions = new Map(); // Store active socket instances
const startingSessions = new Set(); // Guard against race conditions
const processedMessageIds = new Set(); // Deduplicate repeated upserts/retries per session

const BACKEND_URL = (process.env.BACKEND_URL || 'http://localhost:8000').replace(/\/$/, '');

async function createSession(sessionId) {
  if (sessions.has(sessionId) || startingSessions.has(sessionId)) {
    console.log(`[${sessionId}] Session already active or starting.`);
    return;
  }

  startingSessions.add(sessionId);
  try {
    const sock = await connectWhatsApp(
      sessionId,
      async (sock, { messages, type }) => {
        console.log(`[${sessionId}] 📨 Handling ${type} upsert with ${messages.length} messages.`);
        if (type !== 'notify') {
          console.log(`[${sessionId}] ℹ️ Ignoring ${type} upsert (not notify).`);
          // We still might want to process 'append' if the user is having issues
          // return; 
        }
        for (const msg of messages) {
          await handleMessage(sessionId, sock, msg);
        }
      },
      (status, newSock) => {
        if (status === 'disconnected') {
          sessions.delete(sessionId);
        } else if (status === 'reconnected' && newSock) {
          console.log(`[${sessionId}] ✅ Reconnected internally, updating active session map.`);
          sessions.set(sessionId, newSock);
        }
      },
      async (sock, historyMsgs) => {
        for (const msg of historyMsgs) {
          await archiveOnlyMessage(sessionId, sock, msg);
        }
      }
    );

    sessions.set(sessionId, sock);
  } finally {
    startingSessions.delete(sessionId);
  }
}

function unwrapMessageContent(rawMsg) {
  let messageContent = rawMsg;
  while (
    messageContent?.ephemeralMessage?.message ||
    messageContent?.viewOnceMessage?.message ||
    messageContent?.viewOnceMessageV2?.message ||
    messageContent?.viewOnceMessageV2Extension?.message ||
    messageContent?.documentWithCaptionMessage?.message
  ) {
    messageContent =
      messageContent.ephemeralMessage?.message ||
      messageContent.viewOnceMessage?.message ||
      messageContent.viewOnceMessageV2?.message ||
      messageContent.viewOnceMessageV2Extension?.message ||
      messageContent.documentWithCaptionMessage?.message;
  }
  return messageContent;
}

function getMessageTimestampSeconds(msg) {
  const raw = msg?.messageTimestamp;
  if (!raw) return Math.floor(Date.now() / 1000);
  if (typeof raw === 'number') return raw;
  if (typeof raw === 'object' && typeof raw.low === 'number') return raw.low;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : Math.floor(Date.now() / 1000);
}

async function buildMessagePayload(sessionId, sock, msg, downloadMedia = true) {
  if (!msg?.message) return null;
  const jid = msg.key?.remoteJid;
  if (!jid || msg.key?.fromMe) return null;

  const messageContent = unwrapMessageContent(msg.message);
  if (!messageContent || messageContent.protocolMessage) return null;

  const senderJid = msg.key.participant || jid;
  const senderName = msg.pushName || senderJid.split('@')[0];
  const msgTs = getMessageTimestampSeconds(msg);

  const payload = {
    session_id: sessionId,
    sender_jid: senderJid,
    group_jid: jid.endsWith('@g.us') ? jid : null,
    sender_name: senderName,
    message_timestamp: msgTs,
  };

  if (messageContent.conversation || messageContent.extendedTextMessage) {
    payload.text = messageContent.conversation || messageContent.extendedTextMessage?.text || "";
  } else if (messageContent.imageMessage) {
    if (downloadMedia) {
      const normalizedMsg = messageContent === msg.message ? msg : { ...msg, message: messageContent };
      const saved = await saveImage(sock, normalizedMsg);
      if (saved) {
        payload.text = messageContent.imageMessage.caption || "[image]";
        payload.image_base64 = saved.buffer.toString("base64");
      } else {
        payload.text = messageContent.imageMessage.caption || "[image download failed]";
      }
    } else {
      payload.text = messageContent.imageMessage.caption || "";
    }
  } else if (messageContent.buttonsResponseMessage) {
    payload.text = messageContent.buttonsResponseMessage.selectedButtonId || "";
  } else if (messageContent.templateButtonReplyMessage) {
    payload.text = messageContent.templateButtonReplyMessage.selectedId || "";
  } else if (messageContent.listResponseMessage) {
    payload.text = messageContent.listResponseMessage.title || "";
  } else if (messageContent.documentMessage) {
    payload.text = `[document] ${messageContent.documentMessage.caption || messageContent.documentMessage.fileName || ""}`;
  }

  return payload.text ? payload : null;
}

async function archiveOnlyMessage(sessionId, sock, msg) {
  try {
    const msgId = msg.key?.id;
    if (!msgId) return;
    const payload = await buildMessagePayload(sessionId, sock, msg, false);
    if (payload) {
      await saveArchivedMessage(sessionId, msgId, payload);
    }
  } catch (_) {}
}
async function handleMessage(sessionId, sock, msg) {
  try {
    if (!msg.message) return;

    const msgId = msg.key?.id;
    if (msgId) {
      const dedupKey = `${sessionId}:${msgId}`;
      if (processedMessageIds.has(dedupKey)) {
        return;
      }
      processedMessageIds.add(dedupKey);
      if (processedMessageIds.size > 2000) {
        const oldest = processedMessageIds.values().next().value;
        processedMessageIds.delete(oldest);
      }
    }

    const jid = msg.key.remoteJid;
    const isFromMe = msg.key.fromMe;
    const senderJid = msg.key.participant || jid;
    const senderName = msg.pushName || senderJid.split('@')[0];

    console.log(`[${sessionId}] 📩 Message received from ${senderName} (${senderJid}) ${isFromMe ? '[Self]' : ''} in ${jid}`);

    if (isFromMe) {
      console.log(`[${sessionId}] ℹ️ Skipping message from self.`);
      return;
    }

    const messageContent = unwrapMessageContent(msg.message);
    if (messageContent.protocolMessage) {
      console.log(`[${sessionId}] ℹ️ Skipping protocol message.`);
      return;
    }

    const msgType = Object.keys(messageContent)[0];
    console.log(`[${sessionId}] 📦 Message Type: ${msgType}`);

    const payload = await buildMessagePayload(sessionId, sock, msg, true);
    if (payload && payload.text) {
      if (msgId) {
        await saveArchivedMessage(sessionId, msgId, payload);
      }
      console.log(`[${sessionId}] 📡 Notifying backend for message: "${payload.text.substring(0, 30)}..."`);
      await notifyBackend(payload);
    } else {
      console.log(`[${sessionId}] ℹ️ No processable text found in ${msgType}.`);
    }
  } catch (err) {
    console.error(`[${sessionId}] ❌ Message Error:`, err.message);
  }
}

// Control Server for Multi-Session Management
const app = express();
app.use(express.json());

app.post('/send-message', async (req, res) => {
  const { session_id, jid, text } = req.body;
  if (!session_id || !jid || !text) {
    return res.status(400).json({ error: "Missing required fields (session_id, jid, text)" });
  }

  const sock = sessions.get(session_id);
  if (!sock) {
    return res.status(404).json({ error: "Session not found or inactive" });
  }

  try {
    await sock.sendMessage(jid, { text });
    res.json({ status: "success" });
  } catch (e) {
    console.error(`[${session_id}] Failed to send message:`, e.message);
    res.status(500).json({ error: e.message });
  }
});

app.get('/', (req, res) => {
  res.json({
    status: "online",
    service: "chatleads-whatsapp-hub",
    sessions: Array.from(sessions.keys())
  });
});

app.get('/health', (req, res) => {
  res.json({
    status: "online",
    sessions: Array.from(sessions.keys()),
    starting: Array.from(startingSessions)
  });
});

app.post('/sessions/start', async (req, res) => {
  const { session_id } = req.body;
  if (!session_id) return res.status(400).json({ error: "Missing session_id" });
  
  await createSession(session_id);
  res.json({ status: "initializing", session_id });
});

app.post('/sessions/stop', async (req, res) => {
  const { session_id } = req.body;
  if (!session_id) return res.status(400).json({ error: "Missing session_id" });
  
  console.log(`[${session_id}] 🛑 Initiating Total Purge and Unpair...`);
  const sock = sessions.get(session_id);
  const authPath = path.join(__dirname, `../auth/${session_id}`);
  
  try {
    // 1. Force the Unpair signal to the mobile device
    if (sock) {
      console.log(`[${session_id}] 📡 Sending Unpair signal to member's device...`);
      try {
        await sock.logout();
        console.log(`[${session_id}] ✅ Device successfully unpaired.`);
      } catch (e) {
        console.log(`[${session_id}] ⚠️ Device was already offline or unlinked.`);
      }
      sessions.delete(session_id);
    }

    // 2. Shred the authentication vault (MongoDB + any local fallback)
    await clearMongoAuth(session_id);
    if (fs.existsSync(authPath)) {
      console.log(`[${session_id}] 🗑️ Shredding local auth vault...`);
      fs.rmSync(authPath, { recursive: true, force: true });
    }
    
    res.json({ status: "success", message: "Account fully unpaired and purged" });
  } catch (e) {
    console.error(`[${session_id}] ❌ Purge failed:`, e.message);
    res.json({ status: "error", message: e.message });
  }
});

app.post('/sessions/reset', async (req, res) => {
  const { session_id } = req.body;
  if (!session_id) return res.status(400).json({ error: "Missing session_id" });

  console.log(`[${session_id}] 🔄 Resetting session: purging old connection & creating fresh QR...`);
  const sock = sessions.get(session_id);
  const authPath = path.join(__dirname, `../auth/${session_id}`);

  try {
    if (sock) {
      try {
        await sock.logout();
      } catch (e) {
        try { sock.end(); } catch (_) {}
      }
      sessions.delete(session_id);
    }
    startingSessions.delete(session_id);

    await clearMongoAuth(session_id);
    if (fs.existsSync(authPath)) {
      fs.rmSync(authPath, { recursive: true, force: true });
    }

    await createSession(session_id);
    res.json({ status: "resetting", session_id });
  } catch (e) {
    console.error(`[${session_id}] ❌ Reset failed:`, e.message);
    res.status(500).json({ status: "error", message: e.message });
  }
});

app.post('/logout', async (req, res) => {
  const { session_id } = req.body;
  const targetId = session_id || "primary_account";
  const sock = sessions.get(targetId);
  if (sock) {
    try {
      await sock.logout();
      await clearMongoAuth(targetId);
      sessions.delete(targetId);
      res.json({ status: "success" });
    } catch (e) {
      res.status(500).json({ error: e.message });
    }
  } else {
    res.status(404).json({ error: "Session not active" });
  }
});

async function restoreSessionFleet() {
  const sessionIds = new Set();

  // 1. Load directly from MongoDB wa_auth so saved Baileys creds always restore
  const mongoIds = await listMongoAuthSessions();
  const mongoSet = new Set(mongoIds.filter(Boolean));
  for (const id of mongoSet) {
    sessionIds.add(id);
  }

  // 2. Also merge registered sessions from backend DB & detect DB vs wa_auth mismatches
  try {
    console.log("📂 Restoring session fleet from database & MongoDB wa_auth...");
    const headers = process.env.INTERNAL_API_SECRET
      ? { "X-Internal-Secret": process.env.INTERNAL_API_SECRET }
      : {};
    const response = await axios.get(`${BACKEND_URL}/sessions/internal/fleet`, { headers, timeout: 10000 });
    const dbSessions = Array.isArray(response.data) ? response.data : [];
    const dbSet = new Set();
    for (const session of dbSessions) {
      if (session?.session_id) {
        dbSet.add(session.session_id);
        sessionIds.add(session.session_id);
        if (session.status === "connected" && !mongoSet.has(session.session_id)) {
          console.warn(`⚠️ Session mismatch: '${session.session_id}' is 'connected' in DB but missing in wa_auth.`);
          axios.post(`${BACKEND_URL}/sessions/internal/alert`, {
            session_id: session.session_id,
            alert_type: "session_db_mismatch",
            title: "Session Auth Missing in Database",
            message: `Session '${session.session_id}' is marked connected in DB, but its WhatsApp auth credentials are missing in wa_auth. Please re-scan the QR code.`,
            details: { "DB Status": session.status, "Mongo wa_auth": "Missing" }
          }, { headers, timeout: 8000 }).catch(() => {});
        }
      }
    }
    for (const mongoId of mongoSet) {
      if (!dbSet.has(mongoId)) {
        console.warn(`⚠️ Session mismatch: '${mongoId}' exists in wa_auth but is not registered in backend DB.`);
        axios.post(`${BACKEND_URL}/sessions/internal/alert`, {
          session_id: mongoId,
          alert_type: "session_db_mismatch",
          title: "Unregistered WhatsApp Auth Session",
          message: `Session '${mongoId}' has auth credentials in wa_auth that do not match any active session record in the database.`,
          details: { "Mongo wa_auth": "Present", "Backend DB": "Missing" }
        }, { headers, timeout: 8000 }).catch(() => {});
      }
    }
  } catch (err) {
    console.error("⚠️ Backend fleet fetch failed (will still restore MongoDB wa_auth sessions):", err.message);
  }

  if (sessionIds.size === 0) {
    console.log("[Fleet] No saved sessions in MongoDB or DB. Starting primary_account...");
    await createSession("primary_account");
    return [];
  }

  const restored = [];
  for (const id of sessionIds) {
    console.log(`[Fleet] Waking up: ${id}`);
    await createSession(id);
    restored.push(id);
    await new Promise(resolve => setTimeout(resolve, 1500));
  }
  return restored;
}

app.post('/sessions/restore', async (req, res) => {
  const restored = await restoreSessionFleet();
  res.json({ status: "restored", sessions: restored });
});

app.post('/sessions/backfill', async (req, res) => {
  const { session_id, start_ts, end_ts } = req.body;
  if (!start_ts || !end_ts) {
    return res.status(400).json({ error: "Missing start_ts or end_ts" });
  }

  console.log(`⏪ Backfill requested for ${session_id || 'ALL sessions'} from ${start_ts} to ${end_ts}`);
  const archived = await getArchivedMessages(session_id || null, start_ts, end_ts);
  let forwarded = 0;

  for (const payload of archived) {
    const resp = await notifyBackend(payload);
    if (resp) forwarded += 1;
  }

  res.json({
    status: "completed",
    session_id: session_id || "all",
    scanned: archived.length,
    forwarded,
  });
});

const PORT = process.env.PORT || process.env.CONTROL_PORT || 8001;
app.listen(PORT, async () => {
  console.log(`🚀 Multi-Session Hub running on port ${PORT}`);
  
  // Wait for backend to be fully ready before restoring fleet
  await waitForBackend();
  await restoreSessionFleet();
});

async function waitForBackend(maxAttempts = 20, intervalMs = 3000) {
  console.log(`⏳ Waiting for backend at ${BACKEND_URL}/health ...`);
  for (let i = 1; i <= maxAttempts; i++) {
    try {
      const res = await axios.get(`${BACKEND_URL}/health`, { timeout: 2000 });
      if (res.status === 200) {
        console.log(`✅ Backend is ready! (attempt ${i})`);
        return;
      }
    } catch (e) {
      console.log(`⏳ Backend not ready yet (attempt ${i}/${maxAttempts})... retrying in ${intervalMs/1000}s`);
    }
    await new Promise(resolve => setTimeout(resolve, intervalMs));
  }
  console.warn("⚠️ Backend did not respond after max attempts. Proceeding anyway...");
}
