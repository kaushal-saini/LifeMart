const express = require('express');
const { body, validationResult } = require('express-validator');
const pool = require('../config/database');
const { authenticateToken, requireRole } = require('../middleware/auth');

const router = express.Router();

// Create donor profile
router.post('/profile', authenticateToken, requireRole(['donor']), [
  body('firstName').notEmpty().trim(),
  body('lastName').notEmpty().trim(),
  body('dateOfBirth').isISO8601(),
  body('gender').isIn(['male', 'female', 'other']),
  body('bloodGroup').isIn(['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-']),
  body('donorType').isIn(['blood', 'organ', 'both']),
  body('address').notEmpty().trim(),
  body('city').notEmpty().trim(),
  body('state').notEmpty().trim(),
  body('country').notEmpty().trim(),
  body('postalCode').notEmpty().trim(),
  body('latitude').isFloat({ min: -90, max: 90 }),
  body('longitude').isFloat({ min: -180, max: 180 })
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const {
      firstName, lastName, dateOfBirth, gender, bloodGroup, donorType,
      address, city, state, country, postalCode, latitude, longitude,
      emergencyContactName, emergencyContactPhone
    } = req.body;

    // Check if profile already exists
    const existing = await pool.query(
      'SELECT id FROM donor_profiles WHERE user_id = $1',
      [req.user.id]
    );

    if (existing.rows.length > 0) {
      return res.status(409).json({ error: 'Profile already exists' });
    }

    const result = await pool.query(
      `INSERT INTO donor_profiles 
       (user_id, first_name, last_name, date_of_birth, gender, blood_group, 
        donor_type, address, city, state, country, postal_code, latitude, longitude,
        emergency_contact_name, emergency_contact_phone)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
       RETURNING *`,
      [req.user.id, firstName, lastName, dateOfBirth, gender, bloodGroup, 
       donorType, address, city, state, country, postalCode, latitude, longitude,
       emergencyContactName, emergencyContactPhone]
    );

    // Create initial availability status
    await pool.query(
      'INSERT INTO availability_status (donor_id, is_available) VALUES ($1, TRUE)',
      [result.rows[0].id]
    );

    res.status(201).json(result.rows[0]);
  } catch (error) {
    console.error('Create profile error:', error);
    res.status(500).json({ error: 'Failed to create profile' });
  }
});

// Update donor profile
router.put('/profile', authenticateToken, requireRole(['donor']), async (req, res) => {
  try {
    const updates = [];
    const values = [];
    let paramCount = 1;

    const allowedFields = [
      'first_name', 'last_name', 'gender', 'blood_group', 'donor_type',
      'address', 'city', 'state', 'country', 'postal_code', 'latitude', 'longitude',
      'emergency_contact_name', 'emergency_contact_phone'
    ];

    for (const [key, value] of Object.entries(req.body)) {
      const dbField = key.replace(/([A-Z])/g, '_$1').toLowerCase();
      if (allowedFields.includes(dbField)) {
        updates.push(`${dbField} = $${paramCount}`);
        values.push(value);
        paramCount++;
      }
    }

    if (updates.length === 0) {
      return res.status(400).json({ error: 'No valid fields to update' });
    }

    values.push(req.user.id);
    const result = await pool.query(
      `UPDATE donor_profiles SET ${updates.join(', ')}, updated_at = CURRENT_TIMESTAMP 
       WHERE user_id = $${paramCount} RETURNING *`,
      values
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Profile not found' });
    }

    res.json(result.rows[0]);
  } catch (error) {
    console.error('Update profile error:', error);
    res.status(500).json({ error: 'Failed to update profile' });
  }
});

// Get donor profile
router.get('/profile', authenticateToken, requireRole(['donor']), async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT dp.*, mi.weight_kg, mi.height_cm, mi.medical_conditions, 
              mi.medications, mi.allergies, mi.last_donation_date, mi.eligible_organs,
              av.is_available, av.availability_type, av.available_until, av.notes
       FROM donor_profiles dp
       LEFT JOIN medical_info mi ON dp.id = mi.donor_id
       LEFT JOIN availability_status av ON dp.id = av.donor_id
       WHERE dp.user_id = $1`,
      [req.user.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Profile not found' });
    }

    res.json(result.rows[0]);
  } catch (error) {
    console.error('Get profile error:', error);
    res.status(500).json({ error: 'Failed to get profile' });
  }
});

// Update medical info
router.put('/medical-info', authenticateToken, requireRole(['donor']), async (req, res) => {
  try {
    const {
      weightKg, heightCm, medicalConditions, medications, allergies,
      lastDonationDate, eligibleOrgans
    } = req.body;

    // Get donor profile ID
    const donorResult = await pool.query(
      'SELECT id FROM donor_profiles WHERE user_id = $1',
      [req.user.id]
    );

    if (donorResult.rows.length === 0) {
      return res.status(404).json({ error: 'Donor profile not found' });
    }

    const donorId = donorResult.rows[0].id;

    // Upsert medical info
    const result = await pool.query(
      `INSERT INTO medical_info 
       (donor_id, weight_kg, height_cm, medical_conditions, medications, allergies, 
        last_donation_date, eligible_organs)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       ON CONFLICT (donor_id) DO UPDATE SET
       weight_kg = EXCLUDED.weight_kg,
       height_cm = EXCLUDED.height_cm,
       medical_conditions = EXCLUDED.medical_conditions,
       medications = EXCLUDED.medications,
       allergies = EXCLUDED.allergies,
       last_donation_date = EXCLUDED.last_donation_date,
       eligible_organs = EXCLUDED.eligible_organs,
       updated_at = CURRENT_TIMESTAMP
       RETURNING *`,
      [donorId, weightKg, heightCm, medicalConditions || [], medications || [], 
       allergies || [], lastDonationDate, eligibleOrgans || []]
    );

    res.json(result.rows[0]);
  } catch (error) {
    console.error('Update medical info error:', error);
    res.status(500).json({ error: 'Failed to update medical info' });
  }
});

// Update availability
router.put('/availability', authenticateToken, requireRole(['donor']), [
  body('isAvailable').isBoolean(),
  body('availabilityType').isIn(['normal', 'emergency_only', 'unavailable'])
], async (req, res) => {
  try {
    const { isAvailable, availabilityType, availableUntil, notes } = req.body;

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
      `UPDATE availability_status 
       SET is_available = $1, availability_type = $2, available_until = $3, 
           notes = $4, updated_at = CURRENT_TIMESTAMP
       WHERE donor_id = $5 RETURNING *`,
      [isAvailable, availabilityType, availableUntil, notes, donorId]
    );

    res.json(result.rows[0]);
  } catch (error) {
    console.error('Update availability error:', error);
    res.status(500).json({ error: 'Failed to update availability' });
  }
});

// Search donors (for requesters)
router.get('/search', authenticateToken, requireRole(['requester', 'admin']), async (req, res) => {
  try {
    const {
      bloodGroup, organType, latitude, longitude, radius = 50,
      urgency = 'normal', limit = 20
    } = req.query;

    let query = `
      SELECT dp.id, dp.first_name, dp.last_name, dp.blood_group, dp.donor_type,
             dp.city, dp.state, dp.latitude, dp.longitude,
             av.is_available, av.availability_type,
             (6371 * acos(cos(radians($1)) * cos(radians(dp.latitude)) * 
              cos(radians(dp.longitude) - radians($2)) + 
              sin(radians($1)) * sin(radians(dp.latitude)))) AS distance
      FROM donor_profiles dp
      JOIN availability_status av ON dp.id = av.donor_id
      JOIN users u ON dp.user_id = u.id
      WHERE u.is_verified = TRUE AND u.is_active = TRUE
    `;

    const params = [latitude, longitude];
    let paramCount = 3;

    if (bloodGroup) {
      query += ` AND dp.blood_group = $${paramCount}`;
      params.push(bloodGroup);
      paramCount++;
    }

    if (organType) {
      query += ` AND dp.donor_type IN ('organ', 'both')`;
      // Add organ-specific filtering if needed
    }

    // Availability filtering based on urgency
    if (urgency === 'emergency') {
      query += ` AND (av.is_available = TRUE OR av.availability_type = 'emergency_only')`;
    } else {
      query += ` AND av.is_available = TRUE AND av.availability_type != 'unavailable'`;
    }

    query += ` 
      HAVING distance <= $${paramCount}
      ORDER BY distance ASC
      LIMIT $${paramCount + 1}
    `;

    params.push(radius, limit);

    const result = await pool.query(query, params);
    res.json(result.rows);
  } catch (error) {
    console.error('Search donors error:', error);
    res.status(500).json({ error: 'Failed to search donors' });
  }
});

module.exports = router;