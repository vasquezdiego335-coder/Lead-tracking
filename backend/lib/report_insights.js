// ============================================================================
//  "Claude Agent Analysis" — deterministic, data-grounded insights.
//  No LLM call (keeps the cron free + never hallucinates a number): each line
//  is derived straight from the collected deltas, ranked by importance, and
//  capped so the section stays skimmable. Honest by construction — it only
//  states what the data shows.
// ============================================================================

const { rate, pct } = require('./report_format');

const num = (v) => Number(v) || 0;

/**
 * @param {ReturnType<typeof import('./report_data').collectReportData>} data
 * @returns {{bullets: string[], recommendation: string}}
 */
function generateInsights(data) {
  const L = data.leads, E = data.email, Q = data.quality, F = data.funnel;
  const leadsNow = num(L.this.leads), leadsPrev = num(L.last.leads);
  const opensNow = num(E.this.opens), opensPrev = num(E.last.opens);
  const clicksNow = num(E.this.clicks);
  const sentNow = num(E.this.sent);
  const bounces = E.sgThis.ok ? num(E.sgThis.bounces) : null;
  const unsubNow = num(E.this.unsubscribes) || (E.sgThis.ok ? num(E.sgThis.unsubscribes) : 0);

  const scored = []; // {weight, text}

  // Lead volume swing
  if (leadsNow || leadsPrev) {
    const d = leadsNow - leadsPrev;
    if (leadsPrev > 0 && Math.abs(d) / leadsPrev >= 0.15) {
      scored.push({
        weight: Math.abs(d) + 5,
        text: d > 0
          ? `📈 Lead flow is **up ${pct(leadsNow, leadsPrev)}** (${leadsPrev}→${leadsNow}). Whatever drove traffic this week is working.`
          : `📉 Lead flow **dropped ${pct(leadsNow, leadsPrev)}** (${leadsPrev}→${leadsNow}). Check traffic sources / ad spend for the dip.`,
      });
    } else if (leadsPrev === 0 && leadsNow > 0) {
      scored.push({ weight: leadsNow, text: `🌱 First leads are landing (**${leadsNow}** this week). Baseline established.` });
    }
  }

  // Open-rate read
  if (sentNow > 0) {
    const or = opensNow / sentNow;
    if (or >= 0.35) scored.push({ weight: 8, text: `📬 Strong **${rate(opensNow, sentNow)} open rate** — subject lines are landing in the inbox.` });
    else if (or > 0) scored.push({ weight: 7, text: `📭 Open rate is **${rate(opensNow, sentNow)}** — below the ~35% target. Test shorter, more specific subject lines.` });
  }

  // Click-through
  if (opensNow > 0) {
    const ctr = clicksNow / opensNow;
    if (ctr >= 0.15) scored.push({ weight: 6, text: `🔗 **${rate(clicksNow, opensNow)}** of openers clicked through — the CTA is pulling its weight.` });
    else if (clicksNow === 0 && opensNow >= 5) scored.push({ weight: 9, text: `⚠️ People open but **nobody clicked** (${opensNow} opens, 0 clicks). The "Book Your Move" CTA needs work.` });
  }

  // Open-rate WoW
  if (opensPrev > 0 && Math.abs(opensNow - opensPrev) / opensPrev >= 0.2) {
    scored.push({ weight: 4, text: `Opens ${opensNow > opensPrev ? 'climbed' : 'fell'} **${pct(opensNow, opensPrev)}** week-over-week.` });
  }

  // Deliverability red flags
  if (bounces != null && sentNow > 0 && bounces / Math.max(sentNow, 1) >= 0.05) {
    scored.push({ weight: 12, text: `🚨 **${rate(bounces, sentNow)} bounce rate** — clean the list / verify domain auth before it hurts sender reputation.` });
  }
  if (unsubNow >= 3 && leadsNow > 0 && unsubNow / leadsNow >= 0.1) {
    scored.push({ weight: 10, text: `🔕 Unsubscribes (**${unsubNow}**) are high relative to new leads — the drip cadence may feel pushy.` });
  }

  // Funnel / conversion
  const totalLeads = num(F.total_leads), booked = num(F.booked_leads);
  if (totalLeads >= 5) {
    const br = booked / totalLeads;
    if (booked === 0) scored.push({ weight: 6, text: `🎯 **0 bookings** recorded against ${totalLeads} leads. If bookings ARE happening, wire the booked-flag from your booking system (PATCH /api/admin/leads/:id/booked).` });
    else if (br >= 0.1) scored.push({ weight: 5, text: `🏆 **${rate(booked, totalLeads)} lead→booking rate** across ${totalLeads} leads — healthy for a moving funnel.` });
    else scored.push({ weight: 5, text: `Lead→booking rate is **${rate(booked, totalLeads)}**. A stronger email-3 offer could lift it.` });
  }

  // Pipeline quality
  const hot = num(Q.hot), fresh = num(Q.fresh);
  if (hot >= 3) scored.push({ weight: 3, text: `🟢 **${hot} hot leads** (opened + clicked) are primed — a quick personal follow-up could close them.` });
  if (fresh >= 5) scored.push({ weight: 3, text: `🆕 **${fresh} fresh leads** haven't been emailed yet — the welcome send should catch them automatically.` });

  scored.sort((a, b) => b.weight - a.weight);
  const bullets = scored.slice(0, 4).map((s) => s.text);
  if (!bullets.length) bullets.push('Not enough activity this week to surface a trend yet — check back after more sends.');

  // Single sharp recommendation = the highest-weight actionable item.
  const recommendation = pickRecommendation(scored, data);

  return { bullets, recommendation };
}

function pickRecommendation(scored, data) {
  const sentNow = num(data.email.this.sent);
  const opensNow = num(data.email.this.opens);
  const clicksNow = num(data.email.this.clicks);

  if (sentNow > 0 && opensNow / sentNow < 0.35 && opensNow > 0)
    return 'Focus next week on subject-line testing — open rate is the current bottleneck.';
  if (opensNow >= 5 && clicksNow === 0)
    return 'Rewrite the email CTA button/section — opens are fine but clicks are missing.';
  if (num(data.leads.this.leads) < num(data.leads.last.leads))
    return 'Investigate the traffic dip (ad spend, UTM sources) before it compounds.';
  if (num(data.funnel.booked_leads) === 0 && num(data.funnel.total_leads) >= 5)
    return 'Connect the booking system to the booked-flag so conversion actually shows here.';
  return 'Keep the current cadence — metrics are stable. Revisit if opens or leads move >20%.';
}

module.exports = { generateInsights };
