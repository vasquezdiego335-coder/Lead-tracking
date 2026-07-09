// Email validation + input hygiene helpers.

function normalizeEmail(v) {
  return typeof v === 'string' ? v.trim().toLowerCase() : '';
}

// Pragmatic email regex — rejects the obvious junk without being so strict it
// blocks real addresses. Deep RFC validation belongs to your ESP.
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function isValidEmail(v) {
  if (!v || typeof v !== 'string') return false;
  if (v.length > 254) return false;
  return EMAIL_RE.test(v);
}

// Trim a string field to a safe length (or return null for non-strings).
function trunc(v, max = 512) {
  if (typeof v !== 'string') return null;
  const s = v.trim();
  return s ? s.slice(0, max) : null;
}

module.exports = { normalizeEmail, isValidEmail, trunc };
