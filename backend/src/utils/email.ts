export {};
const nodemailer = require('nodemailer');
const emailService = (process.env.EMAIL_SERVICE || 'gmail').toLowerCase();

/**
 * Genera un código numérico de 6 dígitos para 2FA
 */
function generateTwoFACode() {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

/**
 * Envía el código de verificación 2FA por email
 */
async function sendTwoFACode(email, code) {
  const html = `
      <div style="font-family: Arial, sans-serif; max-width: 400px; margin: 0 auto;">
        <h2 style="color: #2563eb;">DENTALIS</h2>
        <p>Tu código de verificación es:</p>
        <h1 style="font-size: 2rem; letter-spacing: 0.5rem; color: #1e40af;">${code}</h1>
        <p style="color: #6b7280;">Este código expira en <strong>10 minutos</strong>.</p>
        <p style="color: #6b7280; font-size: 0.85rem;">
          Si no solicitaste este código, ignorá este mensaje.
        </p>
      </div>
    `;

  const mailOptions = {
    from: `"DENTALIS" <${process.env.EMAIL_USER}>`,
    to: email,
    subject: 'Código de verificación - DENTALIS',
    html,
  };

  if (emailService === 'brevo') {
    if (!process.env.BREVO_API_KEY || !process.env.EMAIL_USER) {
      const error: any = new Error('Falta configurar BREVO_API_KEY o el remitente EMAIL_USER en Render.');
      error.status = 503;
      throw error;
    }

    const response = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        accept: 'application/json',
        'api-key': process.env.BREVO_API_KEY,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        sender: { name: 'DENTALIS', email: process.env.EMAIL_USER },
        to: [{ email }],
        subject: mailOptions.subject,
        htmlContent: html,
      }),
    });

    if (!response.ok) {
      console.error(`[Email API] Brevo rechazó el envío (HTTP ${response.status}).`);
      const error: any = new Error('Brevo rechazó el envío del código de verificación. Revisá el remitente y la clave API.');
      error.status = 502;
      throw error;
    }
    return;
  }

  const transporter = nodemailer.createTransport({
    service: emailService,
    auth: {
      user: process.env.EMAIL_USER,
      pass: process.env.EMAIL_PASSWORD,
    },
  });
  await transporter.sendMail(mailOptions);
}

module.exports = { generateTwoFACode, sendTwoFACode };
