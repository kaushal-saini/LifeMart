const express = require('express');
const { body, validationResult } = require('express-validator');
const pool = require('../config/database');
const { authenticateToken, requireRole } = require('../middleware/auth');

const router = express.Router();

// Get matches for a request (requester view)
router.get('/request/:requestId', authenticateToken, requireRole(['requester', 'admin']), async (req, res) => {
  try {
    const { requestId } = req.params;

    // Verify request ownership for non-admin users
    if (req.user.role !== 'admin') {
      const requestResult = await pool.query(
        'SELECT id FROM requests WHERE id = $1 AND requester_id = $2',
        [requestId, req.user.id]
      );

      if (requestResult.rows.length === 0) {
        return res.status(404).json({ error: 'Request not found or access denied' });
      }
    }

    const result = await pool.query(
      `SELECT m.*, dp.first_name, dp.last_name, dp.blood_group, dp.donor_type,
              dp.city, dp.state, u.email as donor_email, u.phone as donor_phone
       FROM matches m
       JOIN donor_profiles dp ON m.donor_id = dp.id
       JOIN users u ON dp.user_id = u.id
       WHERE m.request_id = $1
       ORDER BY m.match_score DESC, m.distance_km ASC`,
      [requestId]
    );

    res.json(result.rows);
  } catch (error) {
    console.error('Get request matches error:', error);
    res.status(500).json({ error: 'Failed to get matches' });
  }
});

// Get matches for a donor (donor view)
router.get('/donor/my-matches', authenticateToken, requireRole(['donor']), async (req, res) => {
  try {
    // Get donor profile ID
    const donorResult = await pool.query(
      'SELECT id FROM donor_profiles WHERE user_id = $1',
      [req.user.id]
    );

    if (donorResult.rows.length === 0) {
      return res.status(404).json({ error: 'Donor profile not found' });
    }

    const donorId = donorResult.rows[0].id;

    const result = await pool.query(
      `SELECT m.*, r.request_type, r.blood_group, r.organ_type, r.urgency,
              r.patient_name, r.hospital_name, r.hospital_address, r.description,
              r.created_at as request_created_at, u.email as requester_email
       FROM matches m
       JOIN requests r ON m.request_id = r.id
       JOIN users u ON r.requester_id = u.id
       WHERE m.donor_id = $1 AND r.status = 'active'
       ORDER BY r.urgency = 'emergency' DESC, r.urgency = 'urgent' DESC, m.created_at DESC`,
      [donorId]
    );

    res.json(result.rows);
  } catch (error) {
    console.error('Get donor matches error:', error);
    res.status(500).json({ error: 'Failed to get matches' });
  }
});

// Respond to match (donor action)
router.put('/:matchId/respond', authenticateToken, requireRole(['donor']), [
  body('status').isIn(['accepted', 'declined'])
], async (req, res) => {
  try {
    const { matchId } = req.params;
    const { status } = req.body;

    // Verify match belongs to donor
    const matchResult = await pool.query(
      `SELECT m.id FROM matches m
       JOIN donor_profiles dp ON m.donor_id = dp.id
       WHERE m.id = $1 AND dp.user_id = $2`,
      [matchId, req.user.id]
    );

    if (matchResult.rows.length === 0) {
      return res.status(404).json({ error: 'Match not found or access denied' });
    }

    const result = await pool.query(
      `UPDATE matches 
       SET status = $1, response_at = CURRENT_TIMESTAMP
       WHERE id = $2 RETURNING *`,
      [status, matchId]
    );

    res.json(result.rows[0]);
  } catch (error) {
    console.error('Respond to match error:', error);
    res.status(500).json({ error: 'Failed to respond to match' });
  }
});

// Contact donor (requester action)
router.put('/:matchId/contact', authenticateToken, requireRole(['requester']), async (req, res) => {
  try {
    const { matchId } = req.params;

    // Verify match belongs to requester's request
    const matchResult = await pool.query(
      `SELECT m.id FROM matches m
       JOIN requests r ON m.request_id = r.id
       WHERE m.id = $1 AND r.requester_id = $2`,
      [matchId, req.user.id]
    );

    if (matchResult.rows.length === 0) {
      return res.status(404).json({ error: 'Match not found or access denied' });
    }

    const result = await pool.query(
      `UPDATE matches 
       SET status = 'contacted', contacted_at = CURRENT_TIMESTAMP
       WHERE id = $1 RETURNING *`,
      [matchId]
    );

    res.json(result.rows[0]);
  } catch (error) {
    console.error('Contact donor error:', error);
    res.status(500).json({ error: 'Failed to contact donor' });
  }
});

// Get match details
router.get('/:matchId', authenticateToken, async (req, res) => {
  try {
    const { matchId } = req.params;

    const result = await pool.query(
      `SELECT m.*, r.request_type, r.blood_group, r.organ_type, r.urgency,
              r.patient_name, r.hospital_name, r.hospital_address, r.description,
              r.contact_phone, dp.first_name, dp.last_name, dp.blood_group as donor_blood_group,
              dp.donor_type, dp.city, dp.state, u1.email as requester_email,
              u2.email as donor_email, u2.phone as donor_phone
       FROM matches m
       JOIN requests r ON m.request_id = r.id
       JOIN donor_profiles dp ON m.donor_id = dp.id
       JOIN users u1 ON r.requester_id = u1.id
       JOIN users u2 ON dp.user_id = u2.id
       WHERE m.id = $1`,
      [matchId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Match not found' });
    }

    const match = result.rows[0];

    // Check permissions
    const hasAccess = req.user.role === 'admin' ||
                     req.user.id === match.requester_id ||
                     req.user.id === match.donor_user_id;

    if (!hasAccess) {
      return res.status(403).json({ error: 'Access denied' });
    }

    res.json(match);
  } catch (error) {
    console.error('Get match details error:', error);
    res.status(500).json({ error: 'Failed to get match details' });
  }
});

// Get match statistics (admin)
router.get('/stats/overview', authenticateToken, requireRole(['admin']), async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT 
        COUNT(*) as total_matches,
        COUNT(CASE WHEN status = 'pending' THEN 1 END) as pending_matches,
        COUNT(CASE WHEN status = 'accepted' THEN 1 END) as accepted_matches,
        COUNT(CASE WHEN status = 'declined' THEN 1 END) as declined_matches,
        COUNT(CASE WHEN status = 'contacted' THEN 1 END) as contacted_matches,
        AVG(distance_km) as avg_distance,
        AVG(match_score) as avg_match_score
      FROM matches
      WHERE created_at >= NOW() - INTERVAL '30 days'
    `);

    res.json(result.rows[0]);
  } catch (error) {
    console.error('Get match stats error:', error);
    res.status(500).json({ error: 'Failed to get match statistics' });
  }
});

module.exports = router;