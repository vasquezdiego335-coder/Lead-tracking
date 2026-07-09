// ============================================================================
//  Lead-capture API server (Railway).
//  Endpoints:
//    GET  /health
//    POST /api/leads
//    GET  /api/track/open | /click | /unsubscribe
//    PATCH/GET /api/admin/... (token-protected)
// ============================================================================

require('dotenv').config();

const express = require('express');
const cors = require('cors');
const rateLimit = require('express-rate-limit');

const logger = require('./lib/logger');
const { pool } = require('./db');
const leadsRouter = require('./routes/leads');
const trackRouter = require('./routes/track');
const adminRouter = require('./routes/admin');

const app = express();

// Railway runs behind a proxy — required for correct client IPs + rate limiting.
app.set('trust proxy', 1);

app.use(express.json({ limit: '32kb' }));

// --- CORS: only allow your Vercel site(s) to POST -------------------------
const allowedOrigins = (process.env.ALLOWED_ORIGINS || '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

app.use(
  cors({
    origin(origin, cb) {
      // Allow same-origin / server-to-server / curl (no Origin header).
      if (!origin) return cb(null, true);
      if (allowedOrigins.length === 0 || allowedOrigins.includes(origin)) {
        return cb(null, true);
      }
      return cb(new Error('origin_not_allowed'));
    },
    methods: ['GET', 'POST', 'PATCH', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'x-admin-token'],
  })
);

// --- Rate limit the public write endpoint ---------------------------------
const leadLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: Number(process.env.RATE_LIMIT_PER_MIN || 20),
  standardHeaders: true,
  legacyHeaders: false,
  message: { ok: false, error: 'rate_limited' },
});

// --- Routes ----------------------------------------------------------------
app.get('/health', async (_req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ ok: true, service: 'moving-leads-backend' });
  } catch (e) {
    logger.error('health check db fail', { msg: e.message });
    res.status(500).json({ ok: false });
  }
});

app.use('/api/leads', leadLimiter, leadsRouter);
app.use('/api/track', trackRouter);
app.use('/api/admin', adminRouter);

// --- Central error handler -------------------------------------------------
// eslint-disable-next-line no-unused-vars
app.use((err, _req, res, _next) => {
  if (err && err.message === 'origin_not_allowed') {
    return res.status(403).json({ ok: false, error: 'origin_not_allowed' });
  }
  logger.error('unhandled error', { msg: err && err.message });
  res.status(500).json({ ok: false, error: 'server_error' });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  logger.info(`Lead API listening on :${PORT}`, {
    allowedOrigins: allowedOrigins.length ? allowedOrigins : '(all — set ALLOWED_ORIGINS!)',
  });
});
