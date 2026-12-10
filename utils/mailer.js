const nodemailer = require('nodemailer');
const mongoose = require('mongoose');
const Settings = require('../models/Settings');

const getCredentials = () => {
  const user = (
    process.env.GMAIL_USER ||
    process.env.SMTP_USER ||
    process.env.MAIL_USER ||
    process.env.EMAIL_USER ||
    ''
  ).trim();
  const rawPass =
    process.env.GMAIL_APP_PASSWORD ||
    process.env.SMTP_PASS ||
    process.env.MAIL_PASS ||
    process.env.EMAIL_PASS ||
    '';
  const pass = rawPass.replace(/\s+/g, '').trim();
  return { user, pass };
};

const isMailerConfigured = () => {
  const { user, pass } = getCredentials();
  return Boolean(user && pass);
};

const createTransporter = () => {
  const { user, pass } = getCredentials();
  if (!user || !pass) return null;
  if (process.env.SMTP_HOST) {
    return nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 587),
      secure: Number(process.env.SMTP_PORT) === 465,
      auth: { user, pass },
      connectionTimeout: 15000,
      greetingTimeout: 15000,
      socketTimeout: 20000,
    });
  }
  return nodemailer.createTransport({
    host: 'smtp.gmail.com',
    port: 465,
    secure: true,
    auth: { user, pass },
    connectionTimeout: 15000,
    greetingTimeout: 15000,
    socketTimeout: 20000,
  });
};

const wrapHtml = ({ schoolName = 'School ERP Institution', title, bodyHtml }) => `
  <div style="font-family:'Segoe UI',Arial,sans-serif;max-width:560px;margin:0 auto;border:1px solid #e2e8f0;border-radius:14px;overflow:hidden;background:#ffffff;">
    <div style="background:linear-gradient(135deg,#0B3B78,#1D63B8);padding:20px 24px;color:#ffffff;">
      <div style="font-size:12px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:#FCD34D;">${schoolName}</div>
      <h2 style="margin:6px 0 0;font-size:20px;font-weight:800;">${title}</h2>
    </div>
    <div style="padding:24px;color:#1e293b;font-size:14px;line-height:1.6;">
      ${bodyHtml}
    </div>
    <div style="background:#f8fafc;border-top:1px solid #e2e8f0;padding:14px 24px;font-size:11px;color:#64748b;text-align:center;">
      Automated Notification • ${schoolName} ERP Portal
    </div>
  </div>
`;

/**
 * Sends email synchronously when caller needs confirmation (e.g. OTP),
 * returning { sent: true/false }.
 */
const sendMail = async ({ to, subject, title, bodyHtml, text }) => {
  const recipients = Array.isArray(to) ? to.filter(Boolean) : [to].filter(Boolean);
  const unique = [...new Set(recipients.map((e) => String(e).trim().toLowerCase()).filter((e) => e.includes('@')))];
  if (unique.length === 0) return { sent: false, reason: 'No valid recipient email' };

  const transporter = createTransporter();
  if (!transporter) {
    console.log(`[Mailer Preview - SMTP not set] To: ${unique.join(', ')} | Subject: ${subject}`);
    return { sent: false, reason: 'Gmail SMTP credentials not set in .env' };
  }

  const settings =
    mongoose.connection.readyState === 1
      ? await Settings.findOne().select('schoolName').lean().catch(() => null)
      : null;
  const schoolName = settings?.schoolName || 'School ERP Institution';
  const { user } = getCredentials();

  const html = wrapHtml({ schoolName, title: title || subject, bodyHtml });
  const plainText = text || String(bodyHtml || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

  const info = await transporter.sendMail({
    from: `"${schoolName}" <${user}>`,
    replyTo: user,
    to: unique.join(', '),
    subject,
    text: plainText,
    html,
  });

  return { sent: true, messageId: info.messageId };
};

/**
 * Fire-and-forget notification helper so API responses remain instant and smooth.
 */
const notifyAsync = (payload) => {
  setImmediate(() => {
    sendMail(payload).catch((err) => {
      console.error('[Mailer Error]', err.message);
    });
  });
};

const getAdminNotificationEmail = async () => {
  const settings =
    mongoose.connection.readyState === 1
      ? await Settings.findOne().select('email').lean().catch(() => null)
      : null;
  const { user } = getCredentials();
  return settings?.email || user || '';
};

module.exports = {
  isMailerConfigured,
  sendMail,
  notifyAsync,
  getAdminNotificationEmail,
};
