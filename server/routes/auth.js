const express = require('express');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const { body, validationResult } = require('express-validator');
const pool = require('../config/database');
const { sendOTP } = require('../services/otpService');
const { authenticateToken } = require('../middleware/auth');

const router = express.Router();

// Register
router.post('/register', [
  body('email').isEmail().normalizeEmail(),
  body('password').isLength({ min: 8 }),
  body('phone').isMobilePhone(),
  body('role').isIn(['donor', 'requester'])
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { email, password, phone, role } = req.body;

    // Check if user exists
    const existingUser = await pool.query(
      'SELECT id FROM users WHERE email = $1',
      [email]
    );

    if (existingUser.rows.length > 0) {
      return res.status(409).json({ error: 'User already exists' });
    }

    // Hash password
    const saltRounds = 12;
    const passwordHash = await bcrypt.hash(password, saltRounds);

    // Create user
    const result = await pool.query(
      `INSERT INTO users (email, password_hash, phone, role) 
       VALUES ($1, $2, $3, $4) RETURNING id, email, role`,
      [email, passwordHash, phone, role]
    );

    // Send verification OTP
    await sendOTP(email, 'verification');

    res.status(201).json({
      message: 'User registered successfully. Please verify your email.',
      user: result.rows[0]
    });
  } catch (error) {
    console.error('Registration error:', error);
    res.status(500).json({ error: 'Registration failed' });
  }
});

// Login
router.post('/login', [
  body('email').isEmail().normalizeEmail(),
  body('password').notEmpty()
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { email, password } = req.body;

    // Get user
    const result = await pool.query(
      'SELECT id, email, password_hash, role, is_verified, is_active FROM users WHERE email = $1',
      [email]
    );

    if (result.rows.length === 0) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const user = result.rows[0];

    if (!user.is_active) {
      return res.status(401).json({ error: 'Account deactivated' });
    }

    // Verify password
    const validPassword = await bcrypt.compare(password, user.password_hash);
    if (!validPassword) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    // Update last login
    await pool.query(
      'UPDATE users SET last_login = CURRENT_TIMESTAMP WHERE id = $1',
      [user.id]
    );

    // Generate JWT
    const token = jwt.sign(
      { userId: user.id, email: user.email, role: user.role },
      process.env.JWT_SECRET,
      { expiresIn: '24h' }
    );

    res.json({
      token,
      user: {
        id: user.id,
        email: user.email,
        role: user.role,
        isVerified: user.is_verified
      }
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Login failed' });
  }
});

// Send OTP
router.post('/send-otp', [
  body('email').isEmail().normalizeEmail(),
  body('purpose').isIn(['verification', 'password_reset'])
], async (req, res) => {
  try {
    const { email, purpose } = req.body;
    await sendOTP(email, purpose);
    res.json({ message: 'OTP sent successfully' });
  } catch (error) {
    console.error('OTP send error:', error);
    res.status(500).json({ error: 'Failed to send OTP' });
  }
});

// Verify OTP
router.post('/verify-otp', [
  body('email').isEmail().normalizeEmail(),
  body('token').isLength({ min: 6, max: 6 }),
  body('purpose').isIn(['verification', 'password_reset'])
], async (req, res) => {
  try {
    const { email, token, purpose } = req.body;

    const result = await pool.query(
      `SELECT id FROM otp_tokens 
       WHERE email = $1 AND token = $2 AND purpose = $3 
       AND expires_at > NOW() AND used = FALSE`,
      [email, token, purpose]
    );

    if (result.rows.length === 0) {
      return res.status(400).json({ error: 'Invalid or expired OTP' });
    }

    // Mark OTP as used
    await pool.query(
      'UPDATE otp_tokens SET used = TRUE WHERE id = $1',
      [result.rows[0].id]
    );

    if (purpose === 'verification') {
      // Verify user account
      await pool.query(
        'UPDATE users SET is_verified = TRUE WHERE email = $1',
        [email]
      );
    }

    res.json({ message: 'OTP verified successfully' });
  } catch (error) {
    console.error('OTP verification error:', error);
    res.status(500).json({ error: 'OTP verification failed' });
  }
});

// Reset password
router.post('/reset-password', [
  body('email').isEmail().normalizeEmail(),
  body('token').isLength({ min: 6, max: 6 }),
  body('newPassword').isLength({ min: 8 })
], async (req, res) => {
  try {
    const { email, token, newPassword } = req.body;

    // Verify OTP
    const otpResult = await pool.query(
      `SELECT id FROM otp_tokens 
       WHERE email = $1 AND token = $2 AND purpose = 'password_reset' 
       AND expires_at > NOW() AND used = FALSE`,
      [email, token]
    );

    if (otpResult.rows.length === 0) {
      return res.status(400).json({ error: 'Invalid or expired OTP' });
    }

    // Hash new password
    const passwordHash = await bcrypt.hash(newPassword, 12);

    // Update password
    await pool.query(
      'UPDATE users SET password_hash = $1 WHERE email = $2',
      [passwordHash, email]
    );

    // Mark OTP as used
    await pool.query(
      'UPDATE otp_tokens SET used = TRUE WHERE id = $1',
      [otpResult.rows[0].id]
    );

    res.json({ message: 'Password reset successfully' });
  } catch (error) {
    console.error('Password reset error:', error);
    res.status(500).json({ error: 'Password reset failed' });
  }
});

// Get current user
router.get('/me', authenticateToken, async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT u.id, u.email, u.phone, u.role, u.is_verified, u.created_at,
              dp.first_name, dp.last_name, dp.blood_group, dp.donor_type
       FROM users u
       LEFT JOIN donor_profiles dp ON u.id = dp.user_id
       WHERE u.id = $1`,
      [req.user.id]
    );

    res.json(result.rows[0]);
  } catch (error) {
    console.error('Get user error:', error);
    res.status(500).json({ error: 'Failed to get user data' });
  }
});

module.exports = router;