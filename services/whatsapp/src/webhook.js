const axios = require("axios");

const BACKEND_URL = (process.env.BACKEND_URL || 'http://localhost:8000').replace(/\/$/, '');
const SESSION_ID = process.env.SESSION_ID || 'primary_account';

async function notifyBackend(data, maxAttempts = 6, delayMs = 5000) {
  const payload = {
    session_id: data.session_id || SESSION_ID,
    ...data
  };

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const response = await axios.post(`${BACKEND_URL}/webhooks/whatsapp`, payload, { timeout: 15000 });
      return response.data;
    } catch (err) {
      const status = err.response?.status;
      const isRetryable = !status || status >= 500 || err.code === 'ECONNABORTED' || err.code === 'ECONNREFUSED';
      if (!isRetryable || attempt === maxAttempts) {
        console.error(`Backend notify error (attempt ${attempt}/${maxAttempts}):`, err.message);
        return null;
      }
      console.warn(`⏳ Backend unreachable (${err.message}). Retrying webhook (${attempt}/${maxAttempts}) in ${delayMs / 1000}s...`);
      await new Promise((r) => setTimeout(r, delayMs));
    }
  }
  return null;
}

module.exports = { notifyBackend };
