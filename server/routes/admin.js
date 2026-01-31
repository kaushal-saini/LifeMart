const express = require('express');
const { body, validationResult } = require('express-validator');
const pool = require('../config/database');
const { authenticateToken, requireRole } = require('../middleware/auth');

const router = express.Router();

// Get dashboard statistics
router.get('/dashboard', authenticateToken, requireRole(['admin']), async (req, res) => {
  try {
    const stats = await pool.query(`
      SELECT 
        (SELECT COUNT(*) FROM users WHERE role = 'donor') as total_donors,
        (SELECT COUNT(*) FROM users WHERE role = 'requester') as total_requesters,
        (SELECT COUNT(*) FROM users WHERE is_verified = TRUE) as verified_users,
        (SELECT COUNT(*) FROM requests WHERE status = 'active') as active_requests,
        (SELECT COUNT(*) FROM requests WHERE urgency = 'emergency' AND status = 'active') as emergency_requests,
        (SELECT COUNT(*) FROM matches WHERE status = 'accepted') as successful_matches,
        (SELECT COUNT(*) FROM donor_profiles dp JOIN availability_status av ON dp.id = av.donor_id WHERE av.is_available = TRUE) as available_donors
    `);

    const recentActivity = await pool.query(`
      SELECT 'user_registration' as type, email as description, created_at
      FROM users 
      WHERE created_at >= NOW() - INTERVAL '7 days'
      UNION ALL
      SELECT 'request_created' as type, 
             CONCAT(request_type, ' request for ', patient_name) as description, 
             created_at
      FROM requests 
      WHERE created_at >= NOW() - INTERVAL '7 days'
      UNION ALL
      SELECT 'match_accepted' as type, 'Donor accepted match' as description, response_at as created_at
      FROM matches 
      WHERE status = 'accepted' AND response_at >= NOW() - INTERVAL '7 days'
      ORDER BY created_at DESC
      LIMIT 10
    `);

    res.json({
      statistics: stats.rows[0],
      recentActivity: recentActivity.rows
    });
  } catch (error) {
    console.error('Get dashboard error:', error);
    res.status(500).json({ error: 'Failed to get dashboard data' });
  }
});

// Get all users with pagination
router.get('/users', authenticateToken, requireRole(['admin']), async (req, res) => {
  try {
    const { role, verified, active, limit = 20, offset = 0, search } = req.query;

    let query = `
      SELECT u.id, u.email, u.phone, u.role, u.is_verified, u.is_active, 
             u.created_at, u.last_login,
             dp.first_name, dp.last_name, dp.blood_group, dp.donor_type
      FROM users u
      LEFT JOIN donor_profiles dp ON u.id = dp.user_id
      WHERE 1=1
    `;

    const params = [];
    let paramCount = 1;

    if (role) {
      query += ` AND u.role = $${paramCount}`;
      params.push(role);
      paramCount++;
    }

    if (verified !== undefined) {
      query += ` AND u.is_verified = $${paramCount}`;
      params.push(verified === 'true');
      paramCount++;
    }

    if (active !== undefined) {
      query += ` AND u.is_active = $${paramCount}`;
      params.push(active === 'true');
      paramCount++;
    }

    if (search) {
      query += ` AND (u.email ILIKE $${paramCount} OR dp.first_name ILIKE $${paramCount} OR dp.last_name ILIKE $${paramCount})`;
      params.push(`%${search}%`);
      paramCount++;
    }

    query += ` ORDER BY u.created_at DESC LIMIT $${paramCount} OFFSET $${paramCount + 1}`;
    params.push(limit, offset);

    const result = await pool.query(query, params);

    // Get total count
    let countQuery = 'SELECT COUNT(*) FROM users u LEFT JOIN donor_profiles dp ON u.id = dp.user_id WHERE 1=1';
    const countParams = params.slice(0, -2); // Remove limit and offset

    if (role) countQuery += ' AND u.role = $1';
    if (verified !== undefined) countQuery += ` AND u.is_verified = $${countParams.length}`;
    if (active !== undefined) countQuery += ` AND u.is_active = $${countParams.length}`;
    if (search) countQuery += ` AND (u.email ILIKE $${countParams.length} OR dp.first_name ILIKE $${countParams.length} OR dp.last_name ILIKE $${countParams.length})`;

    const countResult = await pool.query(countQuery, countParams);

    res.json({
      users: result.rows,
      total: parseInt(countResult.rows[0].count),
      limit: parseInt(limit),
      offset: parseInt(offset)
    });
  } catch (error) {
    console.error('Get users error:', error);
    res.status(500).json({ error: 'Failed to get users' });
  }
});

// Update user status
router.put('/users/:userId/status', authenticateToken, requireRole(['admin']), [
  body('isActive').isBoolean(),
  body('isVerified').isBoolean().optional()
], async (req, res) => {
  try {
    const { userId } = req.params;
    const { isActive, isVerified } = req.body;

    const updates = ['is_active = $2'];
    const params = [userId, isActive];
    let paramCount = 3;

    if (isVerified !== undefined) {
      updates.push(`is_verified = $${paramCount}`);
      params.push(isVerified);
      paramCount++;
    }

    const result = await pool.query(
      `UPDATE users SET ${updates.join(', ')}, updated_at = CURRENT_TIMESTAMP 
       WHERE id = $1 RETURNING id, email, is_active, is_verified`,
      params
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    res.json(result.rows[0]);
  } catch (error) {
    console.error('Update user status error:', error);
    res.status(500).json({ error: 'Failed to update user status' });
  }
});

// Get all requests with filters
router.get('/requests', authenticateToken, requireRole(['admin']), async (req, res) => {
  try {
    const { status, urgency, requestType, limit = 20, offset = 0 } = req.query;

    let query = `
      SELECT r.*, u.email as requester_email, u.phone as requester_phone,
             COUNT(m.id) as match_count
      FROM requests r
      JOIN users u ON r.requester_id = u.id
      LEFT JOIN matches m ON r.id = m.request_id
      WHERE 1=1
    `;

    const params = [];
    let paramCount = 1;

    if (status) {
      query += ` AND r.status = $${paramCount}`;
      params.push(status);
      paramCount++;
    }

    if (urgency) {
      query += ` AND r.urgency = $${paramCount}`;
      params.push(urgency);
      paramCount++;
    }

    if (requestType) {
      query += ` AND r.request_type = $${paramCount}`;
      params.push(requestType);
      paramCount++;
    }

    query += `
      GROUP BY r.id, u.email, u.phone
      ORDER BY r.created_at DESC
      LIMIT $${paramCount} OFFSET $${paramCount + 1}
    `;

    params.push(limit, offset);

    const result = await pool.query(query, params);
    res.json(result.rows);
  } catch (error) {
    console.error('Get admin requests error:', error);
    res.status(500).json({ error: 'Failed to get requests' });
  }
});

// Get verification requests
router.get('/verification-requests', authenticateToken, requireRole(['admin']), async (req, res) => {
  try {
    const { status = 'pending', limit = 20, offset = 0 } = req.query;

    const result = await pool.query(
      `SELECT vr.*, dp.first_name, dp.last_name, u.email, u.phone
       FROM verification_requests vr
       JOIN donor_profiles dp ON vr.donor_id = dp.id
       JOIN users u ON dp.user_id = u.id
       WHERE vr.status = $1
       ORDER BY vr.created_at ASC
       LIMIT $2 OFFSET $3`,
      [status, limit, offset]
    );

    res.json(result.rows);
  } catch (error) {
    console.error('Get verification requests error:', error);
    res.status(500).json({ error: 'Failed to get verification requests' });
  }
});

// Process verification request
router.put('/verification-requests/:requestId', authenticateToken, requireRole(['admin']), [
  body('status').isIn(['approved', 'rejected']),
  body('adminNotes').optional().trim()
], async (req, res) => {
  try {
    const { requestId } = req.params;
    const { status, adminNotes } = req.body;

    const result = await pool.query(
      `UPDATE verification_requests 
       SET status = $1, admin_notes = $2, reviewed_by = $3, reviewed_at = CURRENT_TIMESTAMP
       WHERE id = $4 RETURNING *`,
      [status, adminNotes, req.user.id, requestId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Verification request not found' });
    }

    // If approved, mark user as verified
    if (status === 'approved') {
      await pool.query(
        `UPDATE users SET is_verified = TRUE 
         WHERE id = (SELECT dp.user_id FROM donor_profiles dp WHERE dp.id = $1)`,
        [result.rows[0].donor_id]
      );
    }

    res.json(result.rows[0]);
  } catch (error) {
    console.error('Process verification error:', error);
    res.status(500).json({ error: 'Failed to process verification request' });
  }
});

// Get audit logs
router.get('/audit-logs', authenticateToken, requireRole(['admin']), async (req, res) => {
  try {
    const { userId, action, limit = 50, offset = 0 } = req.query;

    let query = `
      SELECT al.*, u.email as user_email
      FROM audit_logs al
      LEFT JOIN users u ON al.user_id = u.id
      WHERE 1=1
    `;

    const params = [];
    let paramCount = 1;

    if (userId) {
      query += ` AND al.user_id = $${paramCount}`;
      params.push(userId);
      paramCount++;
    }

    if (action) {
      query += ` AND al.action ILIKE $${paramCount}`;
      params.push(`%${action}%`);
      paramCount++;
    }

    query += ` ORDER BY al.created_at DESC LIMIT $${paramCount} OFFSET $${paramCount + 1}`;
    params.push(limit, offset);

    const result = await pool.query(query, params);
    res.json(result.rows);
  } catch (error) {
    console.error('Get audit logs error:', error);
    res.status(500).json({ error: 'Failed to get audit logs' });
  }
});

// Generate reports
router.get('/reports/:reportType', authenticateToken, requireRole(['admin']), async (req, res) => {
  try {
    const { reportType } = req.params;
    const { startDate, endDate } = req.query;

    let query;
    let params = [];

    switch (reportType) {
      case 'user-registrations':
        query = `
          SELECT DATE(created_at) as date, role, COUNT(*) as count
          FROM users
          WHERE created_at >= $1 AND created_at <= $2
          GROUP BY DATE(created_at), role
          ORDER BY date DESC
        `;
        params = [startDate, endDate];
        break;

      case 'request-statistics':
        query = `
          SELECT DATE(created_at) as date, request_type, urgency, COUNT(*) as count
          FROM requests
          WHERE created_at >= $1 AND created_at <= $2
          GROUP BY DATE(created_at), request_type, urgency
          ORDER BY date DESC
        `;
        params = [startDate, endDate];
        break;

      case 'match-success-rate':
        query = `
          SELECT DATE(m.created_at) as date, 
                 COUNT(*) as total_matches,
                 COUNT(CASE WHEN m.status = 'accepted' THEN 1 END) as accepted_matches,
                 ROUND(COUNT(CASE WHEN m.status = 'accepted' THEN 1 END) * 100.0 / COUNT(*), 2) as success_rate
          FROM matches m
          WHERE m.created_at >= $1 AND m.created_at <= $2
          GROUP BY DATE(m.created_at)
          ORDER BY date DESC
        `;
        params = [startDate, endDate];
        break;

      default:
        return res.status(400).json({ error: 'Invalid report type' });
    }

    const result = await pool.query(query, params);
    res.json(result.rows);
  } catch (error) {
    console.error('Generate report error:', error);
    res.status(500).json({ error: 'Failed to generate report' });
  }
});

module.exports = router;