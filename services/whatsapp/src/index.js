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
const { clearMongoAuth } = require('./mongoAuth');

const sessions = new Map(); // Store active socket instances
const startingSessions = new Set(); // Guard against race conditions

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
      }
    );

    sessions.set(sessionId, sock);
  } finally {
    startingSessions.delete(sessionId);
  }
}

async function handleMessage(sessionId, sock, msg) {
  try {
    if (!msg.message) return;

    const jid = msg.key.remoteJid;
    const isFromMe = msg.key.fromMe;
    
    // Correctly identify sender in groups vs direct messages
    const senderJid = msg.key.participant || jid;
    const senderName = msg.pushName || senderJid.split('@')[0];

    console.log(`[${sessionId}] 📩 Message received from ${senderName} (${senderJid}) ${isFromMe ? '[Self]' : ''} in ${jid}`);

    if (isFromMe) {
      console.log(`[${sessionId}] ℹ️ Skipping message from self.`);
      return;
    }

    if (msg.message.protocolMessage) {
      console.log(`[${sessionId}] ℹ️ Skipping protocol message.`);
      return;
    }

    let payload = {
      session_id: sessionId,
      sender_jid: senderJid, // Use participant for group context
      group_jid: jid.endsWith('@g.us') ? jid : null,
      sender_name: senderName
    };

    const msgType = Object.keys(msg.message)[0];
    console.log(`[${sessionId}] 📦 Message Type: ${msgType}`);

    // Text & Extended Text
    if (msg.message.conversation || msg.message.extendedTextMessage) {
      payload.text = msg.message.conversation || msg.message.extendedTextMessage?.text || "";
    } 
    // Images
    else if (msg.message.imageMessage) {
      console.log(`[${sessionId}] 🖼️ Image detected, downloading...`);
      const saved = await saveImage(sock, msg);
      if (saved) {
        payload.text = msg.message.imageMessage.caption || "[image]";
        payload.image_base64 = saved.buffer.toString("base64");
      } else {
        payload.text = msg.message.imageMessage.caption || "[image download failed]";
      }
    }
    // Buttons & Templates
    else if (msg.message.buttonsResponseMessage) {
      payload.text = msg.message.buttonsResponseMessage.selectedButtonId || "";
    }
    else if (msg.message.templateButtonReplyMessage) {
      payload.text = msg.message.templateButtonReplyMessage.selectedId || "";
    }
    else if (msg.message.listResponseMessage) {
      payload.text = msg.message.listResponseMessage.title || "";
    }
    // Document
    else if (msg.message.documentMessage) {
      payload.text = `[document] ${msg.message.documentMessage.caption || msg.message.documentMessage.fileName || ""}`;
    }

    if (payload.text) {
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

const PORT = process.env.PORT || process.env.CONTROL_PORT || 8001;
app.listen(PORT, async () => {
  console.log(`🚀 Multi-Session Hub running on port ${PORT}`);
  
  // Wait for backend to be fully ready before restoring fleet
  await waitForBackend();

  try {
    console.log("📂 Restoring session fleet from database...");
    const headers = process.env.INTERNAL_API_SECRET
      ? { "X-Internal-Secret": process.env.INTERNAL_API_SECRET }
      : {};
    const response = await axios.get(`${BACKEND_URL}/sessions/internal/fleet`, { headers });
    const dbSessions = response.data;
    
    if (dbSessions.length === 0) {
      console.log("[Fleet] No sessions in DB. Starting primary_account...");
      await createSession("primary_account");
    } else {
      for (const session of dbSessions) {
        console.log(`[Fleet] Waking up: ${session.session_id}`);
        await createSession(session.session_id);
        await new Promise(resolve => setTimeout(resolve, 1500));
      }
    }
  } catch (err) {
    console.error("❌ Fleet restoration failed:", err.message);
    console.log("[Fleet] Falling back to primary_account...");
    createSession("primary_account");
  }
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
