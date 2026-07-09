// Send yourself a real branded template to confirm SendGrid + domain auth.
//   railway run npm run email:test -- you@example.com 1
//   (arg 1 = recipient, arg 2 = template 1..4, default 1). No database needed.
require('dotenv').config();

const { verifyTransport, sendEmail } = require('../lib/email');
const { renderEmail } = require('../lib/templates');
const logger = require('../lib/logger');

const SUBJECTS = {
  1: "Thanks for signing up — here's your 10% off",
  2: 'Are you ready to book your move?',
  3: 'Your 10% discount is still active',
  4: 'We can schedule your move today',
};

async function main() {
  const to = process.argv[2];
  const stage = Number(process.argv[3] || 1);

  if (!to || !SUBJECTS[stage]) {
    console.error('Usage: railway run npm run email:test -- you@example.com [1-4]');
    process.exit(1);
  }

  const ok = await verifyTransport();
  if (!ok) {
    console.error('SENDGRID_API_KEY is missing — set it and retry.');
    process.exit(1);
  }

  try {
    const html = renderEmail(stage, { id: 0, email: to });
    const result = await sendEmail({ to, subject: SUBJECTS[stage], html });
    logger.info('test email sent', result);   // expect statusCode 202 + a messageId
    process.exit(0);
  } catch (e) {
    logger.error('test email failed', {
      detail: (e && e.response && e.response.body) || e.message,
    });
    process.exit(1);
  }
}

main();
