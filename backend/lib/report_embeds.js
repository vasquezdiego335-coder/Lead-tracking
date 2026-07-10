// ============================================================================
//  Discord embed DESIGN for the weekly report.
//  ADHD-friendly principles applied here:
//    - One idea per card. Each section is its OWN embed with a brand-colored
//      left bar (Discord allows one color per embed, so multi-embed = multi-
//      color = instant visual chunking).
//    - Big numbers first, detail second. Trend arrows + traffic-light dots do
//      the "is this good?" work so the eye doesn't have to.
//    - Sparklines / bars instead of tables where a shape reads faster.
//    - Short labels, generous emoji anchors, nothing below the fold.
//
//  Brand palette (exact hex -> the embed color bars):
//    Navy #0A1A2F  Bone #F7F4EF  Ember #FF6A3D  Gold #D4AF37
//  (Bone is near-white — unusable as a dark-theme sidebar — so it's the light
//   TEXT/reference tone; the three readable hues carry the color-coding.)
// ============================================================================

const F = require('./report_format');
const { generateInsights } = require('./report_insights');

const COLOR = {
  NAVY:  0x0A1A2F,
  BONE:  0xF7F4EF,
  EMBER: 0xFF6A3D,
  GOLD:  0xD4AF37,
};

const num = (v) => Number(v) || 0;

function dateRange(range) {
  const opt = { month: 'short', day: 'numeric' };
  const a = new Date(range.thisStart).toLocaleDateString('en-US', opt);
  const b = new Date(range.thisEnd).toLocaleDateString('en-US', opt);
  return `${a} – ${b}`;
}

// "value   🟢 ▲ +22%"
function metricLine(cur, prev, higherIsBetter = true) {
  return `**${F.fmt(cur)}**  ${F.trend(cur, prev, higherIsBetter)}`;
}

function buildEmbeds(data) {
  const L = data.leads, E = data.email, Q = data.quality, Fu = data.funnel;
  const embeds = [];

  // ── 1. HEADER (Navy) ─────────────────────────────────────────────────────
  const leadsNow = num(L.this.leads), leadsPrev = num(L.last.leads);
  const opensNow = num(E.this.opens);
  embeds.push({
    color: COLOR.NAVY,
    title: '📊 Weekly Marketing Report',
    description:
      `**${dateRange(data.range)}**\n` +
      `\`\`\`\nDaily leads  ${F.sparkline(L.daily)}  (${leadsNow} this week)\n\`\`\`\n` +
      `TL;DR — **${F.fmt(leadsNow)}** new leads ${F.trend(leadsNow, leadsPrev)}, ` +
      `**${F.fmt(opensNow)}** email opens, **${F.fmt(num(Fu.week_booked))}** bookings.`,
    footer: { text: 'We Move It. We Clear It. · Lead-tracking analytics' },
    timestamp: new Date().toISOString(),
  });

  // ── 2. QUICK STATS (Ember) ───────────────────────────────────────────────
  embeds.push({
    color: COLOR.EMBER,
    title: '⚡ Quick Stats — this week vs last',
    fields: [
      { name: '🧲 New Leads',  value: metricLine(leadsNow, leadsPrev), inline: true },
      { name: '📤 Emails Sent', value: metricLine(num(E.this.sent), num(E.last.sent)), inline: true },
      { name: '📬 Opens',      value: metricLine(opensNow, num(E.last.opens)), inline: true },
      { name: '🔗 Clicks',     value: metricLine(num(E.this.clicks), num(E.last.clicks)), inline: true },
      { name: '🚚 Bookings',   value: `**${F.fmt(num(Fu.week_booked))}** this week`, inline: true },
      { name: '📈 Attributed', value: `**${F.rate(num(L.this.attributed), leadsNow)}** of leads`, inline: true },
    ],
  });

  // ── 3. EMAIL PERFORMANCE (Gold) ──────────────────────────────────────────
  const sentNow = num(E.this.sent);
  const clicksNow = num(E.this.clicks);
  const bounces = E.sgThis.ok ? num(E.sgThis.bounces) : null;
  const bouncesPrev = E.sgLast.ok ? num(E.sgLast.bounces) : null;
  const unsubNow = num(E.this.unsubscribes) || (E.sgThis.ok ? num(E.sgThis.unsubscribes) : 0);
  const unsubPrev = num(E.last.unsubscribes) || (E.sgLast.ok ? num(E.sgLast.unsubscribes) : 0);
  embeds.push({
    color: COLOR.GOLD,
    title: '📧 Email Performance',
    description:
      '```\n' +
      `Open rate   ${F.bar(opensNow, sentNow)}  ${F.rate(opensNow, sentNow)}\n` +
      `Click rate  ${F.bar(clicksNow, opensNow)}  ${F.rate(clicksNow, opensNow)} of opens\n` +
      '```',
    fields: [
      { name: '📬 Opens',        value: metricLine(opensNow, num(E.last.opens)), inline: true },
      { name: '🔗 Clicks',       value: metricLine(clicksNow, num(E.last.clicks)), inline: true },
      { name: '↩️ Bounces',      value: bounces == null ? '— *(SendGrid)*' : metricLine(bounces, bouncesPrev, false), inline: true },
      { name: '🔕 Unsubscribes', value: metricLine(unsubNow, unsubPrev, false), inline: true },
      { name: '⚠️ Send Errors',  value: metricLine(num(E.this.errors), num(E.last.errors), false), inline: true },
      { name: '✅ Delivered',    value: E.sgThis.ok ? `**${F.fmt(num(E.sgThis.delivered))}**` : '— *(SendGrid)*', inline: true },
    ],
    footer: { text: bounces == null ? 'Bounce/delivered need SENDGRID_API_KEY stats access' : 'Bounces/delivered from SendGrid · opens/clicks from our tracker' },
  });

  // ── 4. LEADS — SOURCE & QUALITY (Navy) ───────────────────────────────────
  const qr = data.external.qr;
  const topSrc = (L.sources || []).map((s) => `\`${s.src}\` ${s.n}`).join(' · ') || '—';
  const hot = num(Q.hot), warm = num(Q.warm), cold = num(Q.cold), fresh = num(Q.fresh);
  const qMax = Math.max(hot, warm, cold, fresh, 1);
  embeds.push({
    color: COLOR.NAVY,
    title: '🧲 Leads — Source & Quality',
    fields: [
      {
        name: '📥 Popup vs QR (this week)',
        value:
          `Popup  **${F.fmt(leadsNow)}**\n` +
          `QR     ${qr.configured ? `**${F.fmt(qr.leads)}**` : '— *(connect tracker DB)*'}`,
        inline: true,
      },
      {
        name: '📱 Device split',
        value:
          `Mobile ${F.fmt(num(L.this.mobile))} · Desktop ${F.fmt(num(L.this.desktop))} · Tablet ${F.fmt(num(L.this.tablet))}`,
        inline: true,
      },
      {
        name: '🎯 Pipeline quality (active leads)',
        value:
          '```\n' +
          `🟢 Hot   ${F.bar(hot, qMax, 8)} ${hot}\n` +
          `🟡 Warm  ${F.bar(warm, qMax, 8)} ${warm}\n` +
          `🔴 Cold  ${F.bar(cold, qMax, 8)} ${cold}\n` +
          `🆕 Fresh ${F.bar(fresh, qMax, 8)} ${fresh}\n` +
          '```',
        inline: false,
      },
      { name: '🔎 Top sources', value: topSrc, inline: false },
    ],
  });

  // ── 5. BOOKING FUNNEL (Ember) ────────────────────────────────────────────
  const b = data.external.bookings;
  const totalLeads = num(Fu.total_leads);
  const booked = b.configured ? num(b.bookings) : num(Fu.booked_leads);
  const approvals = b.configured ? b.approvals : null;
  const paid = b.configured ? b.paid : null;
  const fRow = (label, val, note) =>
    `${label.padEnd(10)} ${F.bar(num(val), totalLeads || 1, 12)} ${val == null ? `— ${note || ''}` : F.fmt(val)}`;
  embeds.push({
    color: COLOR.EMBER,
    title: '🚚 Booking Funnel',
    description:
      '```\n' +
      fRow('Leads', totalLeads) + '\n' +
      fRow('Bookings', booked) + '\n' +
      fRow('Approvals', approvals, '(bookings DB)') + '\n' +
      fRow('Paid jobs', paid, '(bookings DB)') + '\n' +
      '```\n' +
      (b.configured
        ? `Lead→booking **${F.rate(booked, totalLeads)}**`
        : '_Approvals & paid jobs live in the booking system — set `BOOKINGS_DATABASE_URL` to light them up._'),
  });

  // ── 6. CLAUDE AGENT ANALYSIS (Gold) ──────────────────────────────────────
  const { bullets, recommendation } = generateInsights(data);
  embeds.push({
    color: COLOR.GOLD,
    title: '🤖 Claude Agent Analysis',
    description:
      bullets.map((b2) => `• ${b2}`).join('\n') +
      `\n\n**👉 Recommendation:** ${recommendation}`,
    footer: { text: `Generated ${new Date().toLocaleString('en-US')}` },
  });

  return embeds;
}

module.exports = { buildEmbeds, COLOR };
