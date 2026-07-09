// ============================================================================
//  Small admin surface, protected by a shared secret (ADMIN_TOKEN).
//    PATCH /api/admin/leads/:id/booked   -> mark a lead booked (stops emails)
//    GET   /api/admin/stats              -> quick funnel numbers
//  This is where YOUR booking system tells the campaign a lead converted.
//  Send header:  x-admin-token: <ADMIN_TOKEN>
// ============================================================================

const express = require('express');
const router = express.Router();

const { pool } = require('../db');
const logger = require('../lib/logger');

router.use((req, res, next) => {
  const token = req.get('x-admin-token');
  if (!process.env.ADMIN_TOKEN || token !== process.env.ADMIN_TOKEN) {
    return res.status(401).json({ ok: false, error: 'unauthorized' });
  }
  next();
});

// Mark a lead as booked -> excluded from all future follow-up emails.
router.patch('/leads/:id/booked', async (req, res) => {
  try {
    const { rowCount } = await pool.query(
      `UPDATE leads SET booked = TRUE, booked_at = NOW() WHERE id = $1`,
      [req.params.id]
    );
    if (!rowCount) return res.status(404).json({ ok: false, error: 'not_found' });
    logger.info('lead marked booked', { leadId: req.params.id });
    return res.json({ ok: true });
  } catch (e) {
    logger.error('mark booked failed', { msg: e.message });
    return res.status(500).json({ ok: false, error: 'server_error' });
  }
});

router.get('/stats', async (_req, res) => {
  try {
    const { rows } = await pool.query('SELECT * FROM lead_funnel');
    return res.json({ ok: true, funnel: rows[0] });
  } catch (e) {
    logger.error('stats failed', { msg: e.message });
    return res.status(500).json({ ok: false, error: 'server_error' });
  }
});

module.exports = router;
