const nodemailer = require('nodemailer');
const sgMail = require('@sendgrid/mail');
const logger = require('../utils/logger');

// Initialize SendGrid if API key is provided
if (process.env.SENDGRID_API_KEY) {
  sgMail.setApiKey(process.env.SENDGRID_API_KEY);
}

// Create Nodemailer transporter
const createNodemailerTransporter = () => {
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST || 'smtp.gmail.com',
    port: process.env.SMTP_PORT || 587,
    secure: process.env.SMTP_SECURE === 'true',
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS
    }
  });
};

// Email templates
const templates = {
  welcome: (name, appName = 'Masjid Khidmat') => ({
    subject: `Welcome to ${appName}`,
    html: `
      <!DOCTYPE html>
      <html>
      <head>
        <style>
          body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
          .container { max-width: 600px; margin: 0 auto; padding: 20px; }
          .header { background: #10B981; color: white; padding: 20px; text-align: center; border-radius: 8px 8px 0 0; }
          .content { background: #f9f9f9; padding: 20px; border-radius: 0 0 8px 8px; }
          .button { display: inline-block; background: #10B981; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; margin: 10px 0; }
          .footer { text-align: center; margin-top: 20px; color: #666; font-size: 12px; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h1>${appName}</h1>
          </div>
          <div class="content">
            <h2>Assalamu Alaikum, ${name}!</h2>
            <p>Welcome to ${appName}! We're excited to have you join our community.</p>
            <p>With ${appName}, you can:</p>
            <ul>
              <li>Connect with your local masjid</li>
              <li>Track donations and expenses</li>
              <li>Manage inventory and rentals</li>
              <li>Participate in community voting</li>
            </ul>
            <p>Start exploring the app now!</p>
          </div>
          <div class="footer">
            <p>JazakAllah Khair for joining us.</p>
            <p>&copy; ${new Date().getFullYear()} ${appName}. All rights reserved.</p>
          </div>
        </div>
      </body>
      </html>
    `,
    text: `Assalamu Alaikum ${name}! Welcome to ${appName}. We're excited to have you join our community.`
  }),

  passwordReset: (name, resetUrl) => ({
    subject: 'Password Reset Request - Masjid Khidmat',
    html: `
      <!DOCTYPE html>
      <html>
      <head>
        <style>
          body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
          .container { max-width: 600px; margin: 0 auto; padding: 20px; }
          .header { background: #EF4444; color: white; padding: 20px; text-align: center; border-radius: 8px 8px 0 0; }
          .content { background: #f9f9f9; padding: 20px; border-radius: 0 0 8px 8px; }
          .button { display: inline-block; background: #10B981; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; margin: 10px 0; }
          .warning { background: #FEF3C7; border-left: 4px solid #F59E0B; padding: 10px; margin: 10px 0; }
          .footer { text-align: center; margin-top: 20px; color: #666; font-size: 12px; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h1>Password Reset</h1>
          </div>
          <div class="content">
            <h2>Assalamu Alaikum, ${name}!</h2>
            <p>You requested to reset your password. Click the button below to set a new password:</p>
            <p style="text-align: center;">
              <a href="${resetUrl}" class="button">Reset Password</a>
            </p>
            <div class="warning">
              <strong>Important:</strong> This link is valid for only 10 minutes.
            </div>
            <p>If you didn't request this, please ignore this email. Your password will remain unchanged.</p>
          </div>
          <div class="footer">
            <p>&copy; ${new Date().getFullYear()} Masjid Khidmat. All rights reserved.</p>
          </div>
        </div>
      </body>
      </html>
    `,
    text: `Assalamu Alaikum ${name}! You requested to reset your password. Visit this link to reset: ${resetUrl}. This link is valid for 10 minutes. If you didn't request this, please ignore this email.`
  }),

  credentials: (name, email, password, masjidName, role) => ({
    subject: `Your Login Credentials - ${masjidName}`,
    html: `
      <!DOCTYPE html>
      <html>
      <head>
        <style>
          body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
          .container { max-width: 600px; margin: 0 auto; padding: 20px; }
          .header { background: #10B981; color: white; padding: 20px; text-align: center; border-radius: 8px 8px 0 0; }
          .content { background: #f9f9f9; padding: 20px; border-radius: 0 0 8px 8px; }
          .credentials { background: white; border: 2px solid #10B981; border-radius: 8px; padding: 20px; margin: 20px 0; }
          .credential-item { margin: 10px 0; }
          .credential-label { color: #666; font-size: 12px; text-transform: uppercase; }
          .credential-value { font-size: 18px; font-weight: bold; color: #333; }
          .role-badge { display: inline-block; background: #3B82F6; color: white; padding: 4px 12px; border-radius: 20px; font-size: 14px; }
          .warning { background: #FEF3C7; border-left: 4px solid #F59E0B; padding: 10px; margin: 10px 0; }
          .button { display: inline-block; background: #10B981; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; margin: 10px 0; }
          .footer { text-align: center; margin-top: 20px; color: #666; font-size: 12px; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h1>Welcome to ${masjidName}</h1>
          </div>
          <div class="content">
            <h2>Assalamu Alaikum, ${name}!</h2>
            <p>You have been added as a member of <strong>${masjidName}</strong>.</p>
            <p>Your role: <span class="role-badge">${role}</span></p>

            <div class="credentials">
              <h3>Your Login Credentials</h3>
              <div class="credential-item">
                <div class="credential-label">Email</div>
                <div class="credential-value">${email}</div>
              </div>
              <div class="credential-item">
                <div class="credential-label">Temporary Password</div>
                <div class="credential-value">${password}</div>
              </div>
            </div>

            <div class="warning">
              <strong>Important:</strong> Please change your password after your first login for security.
            </div>

            <p style="text-align: center;">
              <a href="#" class="button">Download App</a>
            </p>
          </div>
          <div class="footer">
            <p>JazakAllah Khair!</p>
            <p>&copy; ${new Date().getFullYear()} Masjid Khidmat. All rights reserved.</p>
          </div>
        </div>
      </body>
      </html>
    `,
    text: `Assalamu Alaikum ${name}! You have been added to ${masjidName} as ${role}. Your credentials - Email: ${email}, Password: ${password}. Please change your password after first login.`
  }),

  verifyEmail: (name, verifyUrl) => ({
    subject: 'Verify Your Email - Masjid Khidmat',
    html: `
      <!DOCTYPE html>
      <html>
      <head>
        <style>
          body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
          .container { max-width: 600px; margin: 0 auto; padding: 20px; }
          .header { background: #3B82F6; color: white; padding: 20px; text-align: center; border-radius: 8px 8px 0 0; }
          .content { background: #f9f9f9; padding: 20px; border-radius: 0 0 8px 8px; }
          .button { display: inline-block; background: #10B981; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; margin: 10px 0; }
          .footer { text-align: center; margin-top: 20px; color: #666; font-size: 12px; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h1>Verify Your Email</h1>
          </div>
          <div class="content">
            <h2>Assalamu Alaikum, ${name}!</h2>
            <p>Please verify your email address by clicking the button below:</p>
            <p style="text-align: center;">
              <a href="${verifyUrl}" class="button">Verify Email</a>
            </p>
            <p>This link will expire in 24 hours.</p>
            <p>If you didn't create an account, please ignore this email.</p>
          </div>
          <div class="footer">
            <p>&copy; ${new Date().getFullYear()} Masjid Khidmat. All rights reserved.</p>
          </div>
        </div>
      </body>
      </html>
    `,
    text: `Assalamu Alaikum ${name}! Please verify your email by visiting: ${verifyUrl}. This link will expire in 24 hours.`
  })
};

// Send email using configured provider
const sendEmail = async ({ to, subject, html, text }) => {
  const provider = process.env.EMAIL_PROVIDER || 'nodemailer';
  const from = process.env.EMAIL_FROM || 'noreply@masjidkhidmat.com';

  try {
    if (provider === 'sendgrid') {
      // Use SendGrid
      const msg = {
        to,
        from,
        subject,
        text,
        html
      };
      await sgMail.send(msg);
      logger.info(`Email sent via SendGrid to ${to}`);
    } else {
      // Use Nodemailer
      const transporter = createNodemailerTransporter();
      await transporter.sendMail({
        from,
        to,
        subject,
        text,
        html
      });
      logger.info(`Email sent via Nodemailer to ${to}`);
    }
    return { success: true };
  } catch (error) {
    logger.error(`Failed to send email to ${to}: ${error.message}`);
    throw error;
  }
};

// Exported functions
module.exports = {
  // Send welcome email
  sendWelcomeEmail: async (to, name) => {
    const template = templates.welcome(name);
    return sendEmail({ to, ...template });
  },

  // Send password reset email
  sendPasswordResetEmail: async (to, name, resetToken) => {
    const resetUrl = `${process.env.FRONTEND_URL || 'http://localhost:3000'}/reset-password/${resetToken}`;
    const template = templates.passwordReset(name, resetUrl);
    return sendEmail({ to, ...template });
  },

  // Send credentials email
  sendCredentialsEmail: async (to, name, email, password, masjidName, role) => {
    const roleLabels = {
      admin: 'Administrator',
      collector: 'Donation Collector',
      inventory_manager: 'Inventory Manager',
      expense_manager: 'Expense Manager',
      donation_manager: 'Donation Manager',
      member: 'Member'
    };
    const template = templates.credentials(name, email, password, masjidName, roleLabels[role] || role);
    return sendEmail({ to, ...template });
  },

  // Send email verification
  sendVerificationEmail: async (to, name, verifyToken) => {
    const verifyUrl = `${process.env.FRONTEND_URL || 'http://localhost:3000'}/verify-email/${verifyToken}`;
    const template = templates.verifyEmail(name, verifyUrl);
    return sendEmail({ to, ...template });
  },

  // Generic send email function
  sendEmail
};
