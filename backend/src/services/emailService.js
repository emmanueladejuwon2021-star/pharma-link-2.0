/**
 * Lightweight Resend email sender using native fetch (zero extra dependencies).
 * Gracefully no-ops when RESEND_API_KEY is not configured.
 */
function isEmailConfigured() {
  return Boolean((process.env.RESEND_API_KEY || '').trim());
}

async function sendEmail({ to, subject, html, text }) {
  const apiKey = (process.env.RESEND_API_KEY || '').trim();
  const from = (process.env.EMAIL_FROM || 'BD-Pharm <onboarding@resend.dev>').trim();
  if (!apiKey || !to) {
    return { sent: false, skipped: true };
  }

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        from,
        to: Array.isArray(to) ? to : [to],
        subject: subject || 'BD-Pharm Notification',
        html: html || undefined,
        text: text || undefined
      })
    });
    if (!res.ok) {
      const errBody = await res.text().catch(() => '');
      console.error('[Email] Resend API error:', res.status, errBody);
      return { sent: false, status: res.status };
    }
    return { sent: true };
  } catch (err) {
    console.error('[Email] Failed to send email:', err.message);
    return { sent: false, error: err.message };
  }
}

async function sendPasswordResetEmail({ to, fullName, resetUrl }) {
  const name = fullName || 'Student';
  const subject = 'Reset your BD-Pharm password';
  const text =
    `Hi ${name},\n\n` +
    `We received a request to reset your BD-Pharm password.\n` +
    `Use this one-time link (expires in 1 hour):\n${resetUrl}\n\n` +
    `If you did not request this, you can safely ignore this email.`;
  const html = `
    <div style="font-family:system-ui,-apple-system,sans-serif;max-width:520px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:12px;">
      <h2 style="margin:0 0 12px;color:#047857;">BD-Pharm Password Reset</h2>
      <p style="color:#334155;line-height:1.5;">Hi ${name},</p>
      <p style="color:#334155;line-height:1.5;">Tap the button below to set a new password. This link can only be used <strong>once</strong> and expires in <strong>1 hour</strong>.</p>
      <p style="margin:22px 0;">
        <a href="${resetUrl}" style="display:inline-block;background:#047857;color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:8px;font-weight:600;">Reset My Password</a>
      </p>
      <p style="color:#64748b;font-size:13px;">If you did not request this, you can safely ignore this email.</p>
    </div>
  `;
  return sendEmail({ to, subject, html, text });
}

module.exports = {
  isEmailConfigured,
  sendEmail,
  sendPasswordResetEmail
};
