// Optional e-mail sending. Nothing is sent (and password reset is switched off) until SMTP_HOST is set.
// Works with any SMTP provider, for example Brevo, Mailjet, Gmail app passwords or Amazon SES.
const nodemailer = require('nodemailer');

const enabled = () => !!process.env.SMTP_HOST;
let transport;
const getTransport = () => {
  if (!transport) {
    const port = Number(process.env.SMTP_PORT || 587);
    transport = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port,
      secure: port === 465,
      auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined
    });
  }
  return transport;
};

async function sendMail({ to, subject, text }) {
  if (!enabled()) throw new Error('E-mail is not configured.');
  await getTransport().sendMail({ from: process.env.MAIL_FROM || process.env.SMTP_USER, to, subject, text });
}

module.exports = { enabled, sendMail };
