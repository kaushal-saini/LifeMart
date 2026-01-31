const express = require('express');
const { body, validationResult } = require('express-validator');
const pool = require('../config/database');
const { authenticateToken, requireRole } = require('../middleware/auth');
const { notifyDonors } = require('../services/notificationService');

const router = express.Router();

// Create donation request
router.post('/', authenticateToken, requireRole(['requester']), [
  body('requestType').isIn(['blood', 'organ']),
  body('urgency').isIn(['normal', 'urgent', 'emergency']),
  body('patientName').notEmpty().trim(),
  body('hospitalName').notEmpty().trim(),
  body('hospitalAddress').notEmpty().trim(),
  body('hospitalLatitude').isFloat({ min: -90, max: 90 }),
  body('hospitalLongitude').isFloat({ min: -180, max: 180 }),
  body('contactPhone').isMobilePhone()
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const {
      requestType, bloodGroup, organType, urgency, patientName,
      hospitalName, hospitalAddress, hospitalLatitude, hospitalLongitude,
      contactPhone, description
    } = req.body;

    // Validate blood group for blood requests
    if (requestType === 'blood' && !bloodGroup) {
      return res.status(400).json({ error: 'Blood group required for blood requests' });
    }

    // Validate organ type for organ requests
    if (requestType === 'organ' && !organType) {
      return res.status(400).json({ error: 'Organ type required for organ requests' });
    }

    // Set expiration based on urgency
    let expiresAt;
    switch (urgency) {
      case 'emergency':
        expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24 hours
        break;
      case 'urgent':
        expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 days
        break;
      default:
        expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000); // 30 days
    }

    const result = await pool.query(
      `INSERT INTO requests 
       (requester_id, request_type, blood_group, organ_type, urgency, patient_name,
        hospital_name, hospital_address, hospital_latitude, hospital_longitude,
        contact_phone, description, expires_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
       RETURNING *`,
      [req.user.id, requestType, bloodGroup, organType, urgency, patientName,
       hospitalName, hospitalAddress, hospitalLatitude, hospitalLongitude,
       contactPhone, description, expiresAt]
    );

    const request = result.rows[0];

    // Find and notify matching donors
    await notifyDonors(request);

    res.status(201).json(request);
  } catch (error) {
    console.error('Create request error:', error);
    res.status(500).json({ error: 'Failed to create request' });
  }
});

// Get user's requests
router.get('/my-requests', authenticateToken, requireRole(['requester']), async (req, res) => {
  try {
    const { status, limit = 20, offset = 0 } = req.query;

    let query = `
      SELECT r.*, COUNT(m.id) as match_count
      FROM requests r
      LEFT JOIN matches m ON r.id = m.request_id
      WHERE r.requester_id = $1
    `;

    const params = [req.user.id];
    let paramCount = 2;

    if (status) {
      query += ` AND r.status = $${paramCount}`;
      params.push(status);
      paramCount++;
    }

    query += `
      GROUP BY r.id
      ORDER BY r.created_at DESC
      LIMIT $${paramCount} OFFSET $${paramCount + 1}
    `;

    params.push(limit, offset);

    const result = await pool.query(query, params);
    res.json(result.rows);
  } catch (error) {
    console.error('Get requests error:', error);
    res.status(500).json({ error: 'Failed to get requests' });
  }
});

// Get request details
router.get('/:id', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;

    const result = await pool.query(
      `SELECT r.*, u.email as requester_email
       FROM requests r
       JOIN users u ON r.requester_id = u.id
       WHERE r.id = $1`,
      [id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Request not found' });
    }

    const request = result.rows[0];

    // Check permissions
    if (req.user.role !== 'admin' && req.user.id !== request.requester_id) {
      // Check if user is a matched donor
      const matchResult = await pool.query(
        `SELECT m.id FROM matches m
         JOIN donor_profiles dp ON m.donor_id = dp.id
         WHERE m.request_id = $1 AND dp.user_id = $2`,
        [id, req.user.id]
      );

      if (matchResult.rows.length === 0) {
        return res.status(403).json({ error: 'Access denied' });
      }
    }

    res.json(request);
  } catch (error) {
    console.error('Get request error:', error);
    res.status(500).json({ error: 'Failed to get request' });
  }
});

// Update request status
router.put('/:id/status', authenticateToken, requireRole(['requester', 'admin']), [
  body('status').isIn(['active', 'fulfilled', 'expired', 'cancelled'])
], async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    // Check ownership for non-admin users
    let query = 'UPDATE requests SET status = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2';
    let params = [status, id];

    if (req.user.role !== 'admin') {
      query += ' AND requester_id = $3';
      params.push(req.user.id);
    }

    query += ' RETURNING *';

    const result = await pool.query(query, params);

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Request not found or access denied' });
    }

    res.json(result.rows[0]);
  } catch (error) {
    console.error('Update request status error:', error);
    res.status(500).json({ error: 'Failed to update request status' });
  }
});

// Get active requests (for donors to see)
router.get('/active/nearby', authenticateToken, requireRole(['donor']), async (req, res) => {
  try {
    const { latitude, longitude, radius = 50, limit = 20 } = req.query;

    if (!latitude || !longitude) {
      return res.status(400).json({ error: 'Location coordinates required' });
    }

    // Get donor profile to check compatibility
    const donorResult = await pool.query(
      'SELECT blood_group, donor_type FROM donor_profiles WHERE user_id = $1',
      [req.user.id]
    );

    if (donorResult.rows.length === 0) {
      return res.status(404).json({ error: 'Donor profile not found' });
    }

    const donor = donorResult.rows[0];

    let query = `
      SELECT r.*, u.email as requester_email,
             (6371 * acos(cos(radians($1)) * cos(radians(r.hospital_latitude)) * 
              cos(radians(r.hospital_longitude) - radians($2)) + 
              sin(radians($1)) * sin(radians(r.hospital_latitude)))) AS distance
      FROM requests r
      JOIN users u ON r.requester_id = u.id
      WHERE r.status = 'active' AND r.expires_at > NOW()
    `;

    const params = [latitude, longitude];
    let paramCount = 3;

    // Filter by compatibility
    if (donor.donor_type === 'blood' || donor.donor_type === 'both') {
      query += ` AND (r.request_type = 'blood' AND r.blood_group = $${paramCount})`;
      params.push(donor.blood_group);
      paramCount++;
    }

    if (donor.donor_type === 'organ' || donor.donor_type === 'both') {
      query += ` OR r.request_type = 'organ'`;
    }

    query += `
      HAVING distance <= $${paramCount}
      ORDER BY 
        CASE r.urgency 
          WHEN 'emergency' THEN 1 
          WHEN 'urgent' THEN 2 
          ELSE 3 
        END,
        distance ASC
      LIMIT $${paramCount + 1}
    `;

    params.push(radius, limit);

    const result = await pool.query(query, params);
    res.json(result.rows);
  } catch (error) {
    console.error('Get nearby requests error:', error);
    res.status(500).json({ error: 'Failed to get nearby requests' });
  }
});

module.exports = router;