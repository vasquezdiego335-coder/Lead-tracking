// Tiny dependency-free structured logger.
// Emits one JSON line per event so Railway's log viewer stays searchable.

function line(level, msg, meta) {
  const rec = { t: new Date().toISOString(), level, msg };
  if (meta !== undefined && meta !== null) {
    rec.meta = meta instanceof Error ? { msg: meta.message, stack: meta.stack } : meta;
  }
  const out = JSON.stringify(rec);
  if (level === 'error') console.error(out);
  else console.log(out);
}

module.exports = {
  info: (msg, meta) => line('info', msg, meta),
  warn: (msg, meta) => line('warn', msg, meta),
  error: (msg, meta) => line('error', msg, meta),
};
