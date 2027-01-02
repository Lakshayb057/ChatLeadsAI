const { MongoClient } = require("mongodb");
const { initAuthCreds, BufferJSON, proto } = require("@whiskeysockets/baileys");

let clientPromise = null;
let collectionPromise = null;
let messagesCollectionPromise = null;

function getMongoUri() {
  return (process.env.MONGODB_URI || process.env.DATABASE_URL || "").trim();
}

async function getDb() {
  const uri = getMongoUri();
  if (!uri) {
    throw new Error("MONGODB_URI or DATABASE_URL is not set");
  }

  if (!clientPromise) {
    const client = new MongoClient(uri);
    clientPromise = client.connect();
  }

  const client = await clientPromise;
  let dbName = "chatleads";
  if (uri.includes("mongodb.net/")) {
    const afterHost = uri.split("mongodb.net/")[1].split("?")[0].replace(/^\/+|\/+$/g, "");
    if (afterHost) dbName = afterHost;
  }
  return client.db(dbName);
}

async function getAuthCollection() {
  if (collectionPromise) return collectionPromise;

  collectionPromise = (async () => {
    const db = await getDb();
    const col = db.collection("wa_auth");
    await col.createIndex({ sessionId: 1 });
    return col;
  })();

  return collectionPromise;
}

async function getMessagesCollection() {
  if (messagesCollectionPromise) return messagesCollectionPromise;

  messagesCollectionPromise = (async () => {
    const db = await getDb();
    const col = db.collection("wa_messages");
    await col.createIndex({ sessionId: 1, messageTimestamp: 1 });
    await col.createIndex({ createdAt: 1 }, { expireAfterSeconds: 30 * 24 * 60 * 60 });
    return col;
  })();

  return messagesCollectionPromise;
}

async function useMongoDBAuthState(sessionId) {
  const col = await getAuthCollection();

  const readData = async (id) => {
    const doc = await col.findOne({ _id: `${sessionId}:${id}` });
    if (!doc || !doc.data) return null;
    return JSON.parse(doc.data, BufferJSON.reviver);
  };

  const writeData = async (id, data) => {
    const serialized = JSON.stringify(data, BufferJSON.replacer);
    await col.replaceOne(
      { _id: `${sessionId}:${id}` },
      { _id: `${sessionId}:${id}`, sessionId, data: serialized, updatedAt: new Date() },
      { upsert: true }
    );
  };

  const creds = (await readData("creds")) || initAuthCreds();

  return {
    state: {
      creds,
      keys: {
        get: async (type, ids) => {
          const data = {};
          if (!ids || ids.length === 0) return data;

          const docIds = ids.map((id) => `${sessionId}:${type}-${id}`);
          const docs = await col.find({ _id: { $in: docIds } }).toArray();
          const byId = new Map(docs.map((d) => [d._id, d.data]));

          for (const id of ids) {
            const raw = byId.get(`${sessionId}:${type}-${id}`);
            let value = raw ? JSON.parse(raw, BufferJSON.reviver) : null;
            if (type === "app-state-sync-key" && value) {
              value = proto.Message.AppStateSyncKeyData.fromObject(value);
            }
            data[id] = value;
          }
          return data;
        },
        set: async (data) => {
          const ops = [];
          for (const category of Object.keys(data)) {
            for (const id of Object.keys(data[category])) {
              const value = data[category][id];
              const docId = `${sessionId}:${category}-${id}`;
              if (value) {
                ops.push({
                  replaceOne: {
                    filter: { _id: docId },
                    replacement: {
                      _id: docId,
                      sessionId,
                      data: JSON.stringify(value, BufferJSON.replacer),
                      updatedAt: new Date(),
                    },
                    upsert: true,
                  },
                });
              } else {
                ops.push({
                  deleteOne: { filter: { _id: docId } },
                });
              }
            }
          }
          if (ops.length > 0) {
            await col.bulkWrite(ops, { ordered: false });
          }
        },
      },
    },
    saveCreds: async () => {
      await writeData("creds", creds);
    },
  };
}

async function clearMongoAuth(sessionId) {
  try {
    if (!getMongoUri()) return;
    const col = await getAuthCollection();
    const res = await col.deleteMany({ sessionId });
    console.log(`[${sessionId}] 🗑️ Cleared ${res.deletedCount} MongoDB auth record(s).`);
  } catch (err) {
    console.error(`[${sessionId}] ⚠️ Failed to clear MongoDB auth:`, err.message);
  }
}

async function listMongoAuthSessions() {
  try {
    if (!getMongoUri()) return [];
    const col = await getAuthCollection();
    const docs = await col
      .find({ _id: { $regex: /:creds$/ } }, { projection: { sessionId: 1 } })
      .toArray();
    const ids = new Set();
    for (const d of docs) {
      if (d.sessionId) {
        ids.add(d.sessionId);
      } else if (typeof d._id === "string" && d._id.endsWith(":creds")) {
        ids.add(d._id.slice(0, -":creds".length));
      }
    }
    return Array.from(ids);
  } catch (err) {
    console.error("⚠️ Failed to list MongoDB auth sessions:", err.message);
    return [];
  }
}

async function saveArchivedMessage(sessionId, msgId, payload) {
  try {
    if (!getMongoUri() || !msgId) return;
    const col = await getMessagesCollection();
    const docId = `${sessionId}:${msgId}`;
    await col.replaceOne(
      { _id: docId },
      {
        _id: docId,
        sessionId,
        msgId,
        messageTimestamp: Number(payload.message_timestamp || Math.floor(Date.now() / 1000)),
        payload,
        createdAt: new Date(),
      },
      { upsert: true }
    );
  } catch (err) {
    console.error(`[${sessionId}] ⚠️ Failed to archive message:`, err.message);
  }
}

async function getArchivedMessages(sessionId, startTs, endTs) {
  try {
    if (!getMongoUri()) return [];
    const col = await getMessagesCollection();
    const filter = {
      messageTimestamp: { $gte: Number(startTs), $lte: Number(endTs) },
    };
    if (sessionId) {
      filter.sessionId = sessionId;
    }
    const docs = await col.find(filter).sort({ messageTimestamp: 1 }).toArray();
    return docs.map((d) => d.payload).filter(Boolean);
  } catch (err) {
    console.error("⚠️ Failed to query archived messages:", err.message);
    return [];
  }
}

module.exports = {
  useMongoDBAuthState,
  clearMongoAuth,
  listMongoAuthSessions,
  saveArchivedMessage,
  getArchivedMessages,
  getMongoUri,
};
