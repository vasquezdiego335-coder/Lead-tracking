// ============================================================================
//  Discord transport for rich embeds.
//  Primary path: an incoming WEBHOOK (DISCORD_WEBHOOK_URL) — no bot needed,
//  full embed support. Optional path: a BOT token + channel id
//  (DISCORD_BOT_TOKEN + DISCORD_CHANNEL_ID) if you'd rather post as the bot.
//
//  Handles Discord's hard limits: max 10 embeds per message (we chunk), and
//  429 rate limits (respects retry_after once). Never throws to the caller.
// ============================================================================

const logger = require('./logger');

const WEBHOOK = () => process.env.DISCORD_WEBHOOK_URL;
const BOT_TOKEN = () => process.env.DISCORD_BOT_TOKEN;
const CHANNEL = () => process.env.DISCORD_CHANNEL_ID;

const MAX_EMBEDS = 10;

function chunk(arr, size) {
  const out = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

async function postOnce(url, body, headers) {
  const resp = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });
  // Rate limited — wait the advised time and try one more time.
  if (resp.status === 429) {
    let retry = 1;
    try { retry = (await resp.clone().json()).retry_after || 1; } catch (_) {}
    await new Promise((r) => setTimeout(r, Math.min(10, retry) * 1000));
    return fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(body),
    });
  }
  return resp;
}

/**
 * Send a batch of embeds. Splits into <=10-embed messages, in order.
 * @param {{embeds:Array, content?:string, username?:string}} payload
 * @returns {Promise<{ok:boolean, sent:number, error?:string}>}
 */
async function sendReport({ embeds = [], content, username }) {
  const groups = chunk(embeds, MAX_EMBEDS);
  if (!groups.length) groups.push([]); // allow a content-only ping

  let sent = 0;
  for (let i = 0; i < groups.length; i++) {
    // content only on the first message so it isn't repeated per chunk
    const body = { embeds: groups[i] };
    if (i === 0 && content) body.content = content;

    try {
      let resp;
      if (WEBHOOK()) {
        if (username) body.username = username;
        resp = await postOnce(`${WEBHOOK()}?wait=true`, body, {});
      } else if (BOT_TOKEN() && CHANNEL()) {
        resp = await postOnce(
          `https://discord.com/api/v10/channels/${CHANNEL()}/messages`,
          body,
          { Authorization: `Bot ${BOT_TOKEN()}` }
        );
      } else {
        logger.error('discord: no DISCORD_WEBHOOK_URL (or BOT_TOKEN+CHANNEL_ID) set');
        return { ok: false, sent, error: 'no_discord_target' };
      }

      if (!resp.ok) {
        const detail = await resp.text().catch(() => '');
        logger.error('discord: send failed', { status: resp.status, detail: detail.slice(0, 300) });
        return { ok: false, sent, error: `http_${resp.status}` };
      }
      sent += 1;
    } catch (e) {
      logger.error('discord: fetch error', { msg: e.message });
      return { ok: false, sent, error: e.message };
    }
  }
  logger.info('discord: report sent', { messages: sent, embeds: embeds.length });
  return { ok: true, sent };
}

module.exports = { sendReport };
