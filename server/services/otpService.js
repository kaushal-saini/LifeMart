const nodemailer = require('nodemailer');
const pool = require('../config/database');

// Create transporter
const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST || 'smtp.gmail.com',
  port: process.env.SMTP_PORT || 587,
  secure: false,
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS
  }
});

// Generate OTP
const generateOTP = () => {
  return Math.floor(100000 + Math.random() * 900000).toString();
};

// Send OTP
const sendOTP = async (email, purpose) => {
  try {
    // Generate OTP
    const token = generateOTP();
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes

    // Store OTP in database
    await pool.query(
      'INSERT INTO otp_tokens (email, token, purpose, expires_at) VALUES ($1, $2, $3, $4)',
      [email, token, purpose, expiresAt]
    );

    // Email content based on purpose
    let subject, html;
    
    if (purpose === 'verification') {
      subject = 'LifeMart - Verify Your Email';
      html = `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <h2 style="color: #e53e3e;">LifeMart Email Verification</h2>
          <p>Thank you for registering with LifeMart. Please use the following OTP to verify your email address:</p>
          <div style="background: #f7fafc; padding: 20px; text-align: center; margin: 20px 0;">
            <h1 style="color: #2d3748; font-size: 32px; margin: 0;">${token}</h1>
          </div>
          <p>This OTP will expire in 10 minutes.</p>
          <p>If you didn't request this verification, please ignore this email.</p>
          <hr style="margin: 30px 0;">
          <p style="color: #718096; font-size: 14px;">
            LifeMart - Connecting Lives, Saving Lives<br>
            This is an automated message, please do not reply.
          </p>
        </div>
      `;
    } else if (purpose === 'password_reset') {
      subject = 'LifeMart - Password Reset';
      html = `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <h2 style="color: #e53e3e;">LifeMart Password Reset</h2>
          <p>You requested to reset your password. Please use the following OTP:</p>
          <div style="background: #f7fafc; padding: 20px; text-align: center; margin: 20px 0;">
            <h1 style="color: #2d3748; font-size: 32px; margin: 0;">${token}</h1>
          </div>
          <p>This OTP will expire in 10 minutes.</p>
          <p>If you didn't request this reset, please ignore this email and your password will remain unchanged.</p>
          <hr style="margin: 30px 0;">
          <p style="color: #718096; font-size: 14px;">
            LifeMart - Connecting Lives, Saving Lives<br>
            This is an automated message, please do not reply.
          </p>
        </div>
      `;
    }

    // Send email
    await transporter.sendMail({
      from: `"LifeMart" <${process.env.SMTP_USER}>`,
      to: email,
      subject: subject,
      html: html
    });

    console.log(`OTP sent to ${email} for ${purpose}`);
  } catch (error) {
    console.error('Send OTP error:', error);
    throw new Error('Failed to send OTP');
  }
};

// Verify OTP
const verifyOTP = async (email, token, purpose) => {
  try {
    const result = await pool.query(
      `SELECT id FROM otp_tokens 
       WHERE email = $1 AND token = $2 AND purpose = $3 
       AND expires_at > NOW() AND used = FALSE`,
      [email, token, purpose]
    );

    if (result.rows.length === 0) {
      return false;
    }

    // Mark as used
    await pool.query(
      'UPDATE otp_tokens SET used = TRUE WHERE id = $1',
      [result.rows[0].id]
    );

    return true;
  } catch (error) {
    console.error('Verify OTP error:', error);
    return false;
  }
};

// Clean expired OTPs (run periodically)
const cleanExpiredOTPs = async () => {
  try {
    await pool.query('DELETE FROM otp_tokens WHERE expires_at < NOW()');
    console.log('Expired OTPs cleaned');
  } catch (error) {
    console.error('Clean expired OTPs error:', error);
  }
};

module.exports = {
  sendOTP,
  verifyOTP,
  cleanExpiredOTPs
};