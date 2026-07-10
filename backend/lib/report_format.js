// ============================================================================
//  Presentation helpers for the weekly Discord report.
//  Pure functions only (no I/O) so they're trivially testable and never throw.
//  ADHD-friendly output = short, high-contrast, scannable: trend arrows,
//  sparklines, and fixed-width bars.
// ============================================================================

// Trend arrow for a change. Up isn't always "good" (e.g. bounces) — callers
// decide the emoji sentiment separately; this is direction only.
function arrow(delta) {
  if (delta > 0) return '▲';
  if (delta < 0) return '▼';
  return '▬';
}

// Green/red/grey dot keyed to whether a direction is GOOD.
// higherIsBetter=false flips it (bounces, unsubscribes, errors).
function sentiment(delta, higherIsBetter = true) {
  if (delta === 0) return '⚪';
  const good = higherIsBetter ? delta > 0 : delta < 0;
  return good ? '🟢' : '🔴';
}

// Signed percent change vs a previous value. Returns e.g. "+22%", "-8%",
// "new" when there was nothing before, or "—" when both are zero.
function pct(cur, prev) {
  cur = Number(cur) || 0;
  prev = Number(prev) || 0;
  if (prev === 0) return cur === 0 ? '—' : 'new';
  const change = Math.round(((cur - prev) / prev) * 100);
  return `${change >= 0 ? '+' : ''}${change}%`;
}

// Whole line for one metric: "▲ +22%".
function trend(cur, prev, higherIsBetter = true) {
  cur = Number(cur) || 0;
  prev = Number(prev) || 0;
  const d = cur - prev;
  return `${sentiment(d, higherIsBetter)} ${arrow(d)} ${pct(cur, prev)}`;
}

// Unicode sparkline from a numeric series (daily counts). Scales to the max.
const SPARK = '▁▂▃▄▅▆▇█';
function sparkline(series) {
  const nums = (series || []).map((n) => Number(n) || 0);
  if (!nums.length) return '░'.repeat(7);
  const max = Math.max(...nums);
  if (max === 0) return '▁'.repeat(nums.length);
  return nums
    .map((n) => SPARK[Math.min(SPARK.length - 1, Math.round((n / max) * (SPARK.length - 1)))])
    .join('');
}

// Fixed-width horizontal bar (for funnels / rates). width = number of cells.
function bar(value, max, width = 10) {
  value = Number(value) || 0;
  max = Number(max) || 0;
  const filled = max > 0 ? Math.round((value / max) * width) : 0;
  return '█'.repeat(Math.max(0, Math.min(width, filled))) +
         '░'.repeat(Math.max(0, width - filled));
}

// "45%" from a numerator/denominator (0 when denom is 0).
function rate(num, denom) {
  num = Number(num) || 0;
  denom = Number(denom) || 0;
  if (denom === 0) return '0%';
  return `${Math.round((num / denom) * 100)}%`;
}

// Thousands separator; "—" for null/undefined so missing data reads honestly.
function fmt(n) {
  if (n == null || Number.isNaN(Number(n))) return '—';
  return Number(n).toLocaleString('en-US');
}

module.exports = { arrow, sentiment, pct, trend, sparkline, bar, rate, fmt, SPARK };
