const {
  default: makeWASocket,
  useMultiFileAuthState,
  DisconnectReason,
  fetchLatestBaileysVersion,
  delay
} = require("@whiskeysockets/baileys");

const P = require("pino");
const axios = require("axios");
const { Boom } = require("@hapi/boom");
const fs = require("fs");
const path = require("path");
const { useMongoDBAuthState, clearMongoAuth, getMongoUri } = require("./mongoAuth");

const BACKEND_URL = (process.env.BACKEND_URL || 'http://localhost:8000').replace(/\/$/, '');

async function sendInternalAlert(payload) {
  try {
    const headers = process.env.INTERNAL_API_SECRET
      ? { "X-Internal-Secret": process.env.INTERNAL_API_SECRET }
      : {};
    await axios.post(`${BACKEND_URL}/sessions/internal/alert`, payload, { headers, timeout: 10000 });
  } catch (err) {
    console.error(`[${payload.session_id}] Internal alert failed:`, err.message);
  }
}

async function connectWhatsApp(sessionId, onMessage, onStatusChange, onHistoryMessages, failureCount = 0) {
  const authPath = path.join(__dirname, `../auth/${sessionId}`);
  const useMongo = Boolean(getMongoUri());

  let state, saveCreds;
  if (useMongo) {
    console.log(`[${sessionId}] Using MongoDB auth state (persistent across restarts)`);
    ({ state, saveCreds } = await useMongoDBAuthState(sessionId));
  } else {
    if (!fs.existsSync(authPath)) {
      fs.mkdirSync(authPath, { recursive: true });
    }
    ({ state, saveCreds } = await useMultiFileAuthState(authPath));
  }

  const { version, isLatest } = await fetchLatestBaileysVersion();
  
  console.log(`[${sessionId}] Starting WA v${version.join('.')}`);

  const sock = makeWASocket({
    version,
    auth: state,
    logger: P({ level: "warn" }),
    printQRInTerminal: false,
    markOnlineOnConnect: true,
    syncFullHistory: false,
    keepAliveIntervalMs: 30000,
    connectTimeoutMs: 60000,
    retryRequestDelayMs: 2000,
    maxMsgRetryCount: 5,
    getMessage: async () => undefined
  });

  sock.ev.on("creds.update", saveCreds);

  sock.ev.on("connection.update", async (update) => {
    const { connection, lastDisconnect, qr } = update;
    
    if (qr) {
      console.log(`[${sessionId}] New QR Generated`);
      // Retry posting QR in case backend is still starting
      postWithRetry(`${BACKEND_URL}/sessions/update-qr`, {
        session_id: sessionId,
        qr_code: qr,
        status: "linking"
      }).catch(err => console.error(`[${sessionId}] QR Sync failed after retries:`, err.message));
    }

    if (connection === "close") {
      const statusCode = (new Boom(lastDisconnect?.error))?.output?.statusCode;
      
      const isLoggedOut = statusCode === DisconnectReason.loggedOut || statusCode === 401;
      const isConflict = statusCode === 440;
      
      // Reconnect for most errors except logout
      const shouldReconnect = !isLoggedOut;
      
      console.log(`[${sessionId}] Connection closed (${statusCode}). Reconnecting: ${shouldReconnect}`);
      
      if (isLoggedOut) {
        console.log(`[${sessionId}] ❌ Session Expired/Logged Out (device unlinked from phone). Purging auth & notifying backend...`);
        if (useMongo) {
          await clearMongoAuth(sessionId);
        }
        if (fs.existsSync(authPath)) fs.rmSync(authPath, { recursive: true, force: true });
        postWithRetry(`${BACKEND_URL}/sessions/update-qr`, {
          session_id: sessionId,
          qr_code: "",
          status: "disconnected",
          alert_reason: `Device unlinked or logged out (code ${statusCode || 401})`
        }).catch(err => console.error(`[${sessionId}] Disconnect sync failed:`, err.message));
        if (onStatusChange) onStatusChange('disconnected');
      } 
      else {
        const nextFailures = failureCount + 1;
        if (nextFailures === 3) {
          sendInternalAlert({
            session_id: sessionId,
            alert_type: "fleet_connection_error",
            title: "WhatsApp Session Repeatedly Disconnecting",
            message: `Session '${sessionId}' failed to stay connected after ${nextFailures} attempts.`,
            details: { "Disconnect Code": String(statusCode || "unknown"), "Conflict (440)": String(isConflict) }
          });
        }
        const delayMs = isConflict ? 10000 : 5000;
        console.log(`[${sessionId}] 🔄 Reconnecting in ${delayMs/1000}s...`);
        if (onStatusChange) onStatusChange('reconnecting');
        setTimeout(() => {
          connectWhatsApp(sessionId, onMessage, onStatusChange, onHistoryMessages, nextFailures).then(newSock => {
            if (onStatusChange) onStatusChange('reconnected', newSock);
          });
        }, delayMs);
      }
    }
 else if (connection === "open") {
      failureCount = 0;
      console.log(`[${sessionId}] ✅ Connected Successfully`);
      
      // Deep Handshake: Verify session is actually ready
      setTimeout(async () => {
        try {
          const rawId = sock.user?.id || "";
          const phoneNumber = rawId ? rawId.split(':')[0].split('@')[0] : null;
          const waName = sock.user?.name || null;
          const platform = sock.authState?.creds?.platform || "WhatsApp";
          await postWithRetry(`${BACKEND_URL}/sessions/update-qr`, {
            session_id: sessionId,
            qr_code: "",
            status: "connected",
            phone_number: phoneNumber,
            wa_jid: rawId || null,
            wa_name: waName,
            platform: platform
          });
          console.log(`[${sessionId}] 🚀 Fleet synchronization complete. (${phoneNumber || 'unknown'})`);
        } catch (err) {
          console.error(`[${sessionId}] Sync failed:`, err.message);
        }
      }, 3000); // 3s delay for deep stability
      
      if (onStatusChange) onStatusChange('connected');
    }
  });

  // Listen for messages
  sock.ev.on("messages.upsert", async (m) => {
    console.log(`[${sessionId}] 📥 Raw Upsert: Type=${m.type}, Messages=${m.messages?.length}`);
    if (onMessage) onMessage(sock, m);
  });

  // Capture history sync messages for downtime recovery archive
  sock.ev.on("messaging-history.set", async ({ messages }) => {
    if (messages && messages.length > 0 && onHistoryMessages) {
      onHistoryMessages(sock, messages);
    }
  });

  return sock;
}

// Retry helper: keeps trying until backend accepts the request
async function postWithRetry(url, data, maxAttempts = 10, delayMs = 3000) {
  for (let i = 1; i <= maxAttempts; i++) {
    try {
      await axios.post(url, data, { timeout: 5000 });
      return; // success
    } catch (err) {
      if (i === maxAttempts) throw err;
      console.log(`[Retry ${i}/${maxAttempts}] POST ${url} failed. Retrying in ${delayMs/1000}s...`);
      await new Promise(r => setTimeout(r, delayMs));
    }
  }
}

module.exports = connectWhatsApp;
