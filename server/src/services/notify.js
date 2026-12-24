/**
 * Email alert when a visitor sends an inquiry or an admission application.
 * Off until SMTP_USER and SMTP_PASS are set. A mail problem never affects the visitor's request.
 */
const nodemailer = require('nodemailer');

const PORTAL = 'https://portal.pakskillshub.com/app';

function config() {
  const user = process.env.SMTP_USER, pass = process.env.SMTP_PASS;
  if (!user || !pass) return null;
  const port = Number(process.env.SMTP_PORT) || 465;
  return {
    to: process.env.NOTIFY_EMAIL || user,
    from: user,
    transport: { host: process.env.SMTP_HOST || 'smtp.hostinger.com', port, secure: port === 465, auth: { user, pass }, connectionTimeout: 10_000, socketTimeout: 20_000 },
  };
}

async function send(subject, lines) {
  const c = config();
  if (!c) return false;
  await nodemailer.createTransport(c.transport).sendMail({
    from: { name: 'Pak Skills Hub', address: c.from }, to: c.to, subject, text: lines.filter(Boolean).join('\n'),
  });
  return true;
}

/** Fire and forget: the caller does not wait. */
function alert(kind, d) {
  const where = kind === 'application' ? 'applications' : 'inquiries';
  send(`New ${kind}: ${d.name}`, [
    `Name: ${d.name}`, `Phone: ${d.phone}`, d.course && `Course: ${d.course}`, d.message && `Message: ${d.message}`,
    d.code && `Tracking code: ${d.code}`, '', `Open the portal: ${PORTAL}/${where}`,
  ]).catch((e) => console.error('[mail] alert not sent:', e.message));
}

module.exports = { alert, send, isConfigured: () => !!config() };
