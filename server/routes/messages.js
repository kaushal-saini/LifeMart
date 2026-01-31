const express = require('express');
const { body, validationResult } = require('express-validator');
const pool = require('../config/database');
const { authenticateToken } = require('../middleware/auth');

const router = express.Router();

// Send message
router.post('/', authenticateToken, [
  body('matchId').isInt(),
  body('messageText').notEmpty().trim().isLength({ max: 1000 })
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { matchId, messageText } = req.body;

    // Verify user is part of this match
    const matchResult = await pool.query(
      `SELECT m.id, r.requester_id, dp.user_id as donor_user_id
       FROM matches m
       JOIN requests r ON m.request_id = r.id
       JOIN donor_profiles dp ON m.donor_id = dp.id
       WHERE m.id = $1`,
      [matchId]
    );

    if (matchResult.rows.length === 0) {
      return res.status(404).json({ error: 'Match not found' });
    }

    const match = matchResult.rows[0];
    const isRequester = req.user.id === match.requester_id;
    const isDonor = req.user.id === match.donor_user_id;

    if (!isRequester && !isDonor) {
      return res.status(403).json({ error: 'Access denied' });
    }

    // Insert message
    const result = await pool.query(
      `INSERT INTO messages (match_id, sender_id, message_text)
       VALUES ($1, $2, $3) RETURNING *`,
      [matchId, req.user.id, messageText]
    );

    res.status(201).json(result.rows[0]);
  } catch (error) {
    console.error('Send message error:', error);
    res.status(500).json({ error: 'Failed to send message' });
  }
});

// Get messages for a match
router.get('/match/:matchId', authenticateToken, async (req, res) => {
  try {
    const { matchId } = req.params;

    // Verify user is part of this match
    const matchResult = await pool.query(
      `SELECT m.id, r.requester_id, dp.user_id as donor_user_id
       FROM matches m
       JOIN requests r ON m.request_id = r.id
       JOIN donor_profiles dp ON m.donor_id = dp.id
       WHERE m.id = $1`,
      [matchId]
    );

    if (matchResult.rows.length === 0) {
      return res.status(404).json({ error: 'Match not found' });
    }

    const match = matchResult.rows[0];
    const isRequester = req.user.id === match.requester_id;
    const isDonor = req.user.id === match.donor_user_id;

    if (!isRequester && !isDonor && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Access denied' });
    }

    // Get messages
    const result = await pool.query(
      `SELECT m.*, u.email as sender_email,
              CASE 
                WHEN u.id = $2 THEN 'requester'
                WHEN u.id = $3 THEN 'donor'
                ELSE 'unknown'
              END as sender_type
       FROM messages m
       JOIN users u ON m.sender_id = u.id
       WHERE m.match_id = $1
       ORDER BY m.created_at ASC`,
      [matchId, match.requester_id, match.donor_user_id]
    );

    // Mark messages as read for current user
    await pool.query(
      `UPDATE messages 
       SET is_read = TRUE 
       WHERE match_id = $1 AND sender_id != $2`,
      [matchId, req.user.id]
    );

    res.json(result.rows);
  } catch (error) {
    console.error('Get messages error:', error);
    res.status(500).json({ error: 'Failed to get messages' });
  }
});

// Get user's conversations
router.get('/conversations', authenticateToken, async (req, res) => {
  try {
    let query;
    let params = [req.user.id];

    if (req.user.role === 'donor') {
      // Get conversations where user is the donor
      query = `
        SELECT DISTINCT m.match_id, ma.created_at as match_created_at,
               r.patient_name, r.hospital_name, r.urgency, r.request_type,
               u.email as requester_email,
               (SELECT COUNT(*) FROM messages msg 
                WHERE msg.match_id = m.match_id AND msg.sender_id != $1 AND msg.is_read = FALSE) as unread_count,
               (SELECT msg.message_text FROM messages msg 
                WHERE msg.match_id = m.match_id ORDER BY msg.created_at DESC LIMIT 1) as last_message,
               (SELECT msg.created_at FROM messages msg 
                WHERE msg.match_id = m.match_id ORDER BY msg.created_at DESC LIMIT 1) as last_message_at
        FROM messages m
        JOIN matches ma ON m.match_id = ma.id
        JOIN requests r ON ma.request_id = r.id
        JOIN users u ON r.requester_id = u.id
        JOIN donor_profiles dp ON ma.donor_id = dp.id
        WHERE dp.user_id = $1
        ORDER BY last_message_at DESC NULLS LAST, match_created_at DESC
      `;
    } else {
      // Get conversations where user is the requester
      query = `
        SELECT DISTINCT m.match_id, ma.created_at as match_created_at,
               dp.first_name, dp.last_name, dp.blood_group, dp.donor_type,
               u.email as donor_email,
               (SELECT COUNT(*) FROM messages msg 
                WHERE msg.match_id = m.match_id AND msg.sender_id != $1 AND msg.is_read = FALSE) as unread_count,
               (SELECT msg.message_text FROM messages msg 
                WHERE msg.match_id = m.match_id ORDER BY msg.created_at DESC LIMIT 1) as last_message,
               (SELECT msg.created_at FROM messages msg 
                WHERE msg.match_id = m.match_id ORDER BY msg.created_at DESC LIMIT 1) as last_message_at
        FROM messages m
        JOIN matches ma ON m.match_id = ma.id
        JOIN requests r ON ma.request_id = r.id
        JOIN donor_profiles dp ON ma.donor_id = dp.id
        JOIN users u ON dp.user_id = u.id
        WHERE r.requester_id = $1
        ORDER BY last_message_at DESC NULLS LAST, match_created_at DESC
      `;
    }

    const result = await pool.query(query, params);
    res.json(result.rows);
  } catch (error) {
    console.error('Get conversations error:', error);
    res.status(500).json({ error: 'Failed to get conversations' });
  }
});

// Mark messages as read
router.put('/match/:matchId/read', authenticateToken, async (req, res) => {
  try {
    const { matchId } = req.params;

    // Verify user is part of this match
    const matchResult = await pool.query(
      `SELECT m.id, r.requester_id, dp.user_id as donor_user_id
       FROM matches m
       JOIN requests r ON m.request_id = r.id
       JOIN donor_profiles dp ON m.donor_id = dp.id
       WHERE m.id = $1`,
      [matchId]
    );

    if (matchResult.rows.length === 0) {
      return res.status(404).json({ error: 'Match not found' });
    }

    const match = matchResult.rows[0];
    const isRequester = req.user.id === match.requester_id;
    const isDonor = req.user.id === match.donor_user_id;

    if (!isRequester && !isDonor) {
      return res.status(403).json({ error: 'Access denied' });
    }

    // Mark messages as read (messages sent by others)
    await pool.query(
      `UPDATE messages 
       SET is_read = TRUE 
       WHERE match_id = $1 AND sender_id != $2`,
      [matchId, req.user.id]
    );

    res.json({ message: 'Messages marked as read' });
  } catch (error) {
    console.error('Mark messages read error:', error);
    res.status(500).json({ error: 'Failed to mark messages as read' });
  }
});

// Get unread message count
router.get('/unread-count', authenticateToken, async (req, res) => {
  try {
    let query;
    let params = [req.user.id];

    if (req.user.role === 'donor') {
      query = `
        SELECT COUNT(*) as unread_count
        FROM messages m
        JOIN matches ma ON m.match_id = ma.id
        JOIN donor_profiles dp ON ma.donor_id = dp.id
        WHERE dp.user_id = $1 AND m.sender_id != $1 AND m.is_read = FALSE
      `;
    } else {
      query = `
        SELECT COUNT(*) as unread_count
        FROM messages m
        JOIN matches ma ON m.match_id = ma.id
        JOIN requests r ON ma.request_id = r.id
        WHERE r.requester_id = $1 AND m.sender_id != $1 AND m.is_read = FALSE
      `;
    }

    const result = await pool.query(query, params);
    res.json({ unreadCount: parseInt(result.rows[0].unread_count) });
  } catch (error) {
    console.error('Get unread count error:', error);
    res.status(500).json({ error: 'Failed to get unread count' });
  }
});

module.exports = router;