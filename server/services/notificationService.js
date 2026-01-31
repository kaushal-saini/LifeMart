const nodemailer = require('nodemailer');
const pool = require('../config/database');

// Create transporter
const transporter = nodemailer.createTransporter({
  host: process.env.SMTP_HOST || 'smtp.gmail.com',
  port: process.env.SMTP_PORT || 587,
  secure: false,
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS
  }
});

// Calculate match score
const calculateMatchScore = (donor, request) => {
  let score = 0.5; // Base score

  // Blood group compatibility
  if (request.request_type === 'blood' && donor.blood_group === request.blood_group) {
    score += 0.4;
  }

  // Donor type compatibility
  if (request.request_type === 'blood' && (donor.donor_type === 'blood' || donor.donor_type === 'both')) {
    score += 0.1;
  }

  if (request.request_type === 'organ' && (donor.donor_type === 'organ' || donor.donor_type === 'both')) {
    score += 0.1;
  }

  return Math.min(score, 1.0);
};

// Calculate distance between two points
const calculateDistance = (lat1, lon1, lat2, lon2) => {
  const R = 6371; // Earth's radius in km
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a = Math.sin(dLat/2) * Math.sin(dLat/2) +
            Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
            Math.sin(dLon/2) * Math.sin(dLon/2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
  return R * c;
};

// Find matching donors
const findMatchingDonors = async (request) => {
  try {
    let query = `
      SELECT dp.id, dp.user_id, dp.first_name, dp.last_name, dp.blood_group, 
             dp.donor_type, dp.latitude, dp.longitude, u.email, u.phone,
             av.is_available, av.availability_type
      FROM donor_profiles dp
      JOIN users u ON dp.user_id = u.id
      JOIN availability_status av ON dp.id = av.donor_id
      WHERE u.is_verified = TRUE AND u.is_active = TRUE
    `;

    const params = [];
    let paramCount = 1;

    // Filter by request type and compatibility
    if (request.request_type === 'blood') {
      query += ` AND dp.blood_group = $${paramCount} AND dp.donor_type IN ('blood', 'both')`;
      params.push(request.blood_group);
      paramCount++;
    } else if (request.request_type === 'organ') {
      query += ` AND dp.donor_type IN ('organ', 'both')`;
    }

    // Filter by availability based on urgency
    if (request.urgency === 'emergency') {
      query += ` AND (av.is_available = TRUE OR av.availability_type = 'emergency_only')`;
    } else {
      query += ` AND av.is_available = TRUE AND av.availability_type != 'unavailable'`;
    }

    const donors = await pool.query(query, params);

    // Calculate distances and match scores
    const matches = donors.rows.map(donor => {
      const distance = calculateDistance(
        request.hospital_latitude,
        request.hospital_longitude,
        donor.latitude,
        donor.longitude
      );

      const matchScore = calculateMatchScore(donor, request);

      return {
        ...donor,
        distance,
        matchScore
      };
    });

    // Filter by distance (within 100km for normal, 200km for urgent/emergency)
    const maxDistance = request.urgency === 'emergency' ? 200 : 
                       request.urgency === 'urgent' ? 150 : 100;

    return matches
      .filter(match => match.distance <= maxDistance)
      .sort((a, b) => {
        // Sort by urgency priority, then match score, then distance
        if (request.urgency === 'emergency') {
          return b.matchScore - a.matchScore || a.distance - b.distance;
        }
        return b.matchScore - a.matchScore || a.distance - b.distance;
      })
      .slice(0, 20); // Limit to top 20 matches

  } catch (error) {
    console.error('Find matching donors error:', error);
    return [];
  }
};

// Create matches in database
const createMatches = async (request, donors) => {
  try {
    const matches = [];

    for (const donor of donors) {
      const result = await pool.query(
        `INSERT INTO matches (request_id, donor_id, match_score, distance_km)
         VALUES ($1, $2, $3, $4) RETURNING *`,
        [request.id, donor.id, donor.matchScore, donor.distance]
      );

      matches.push({
        ...result.rows[0],
        donor
      });
    }

    return matches;
  } catch (error) {
    console.error('Create matches error:', error);
    return [];
  }
};

// Send notification email to donor
const sendDonorNotification = async (donor, request, match) => {
  try {
    const urgencyColors = {
      emergency: '#e53e3e',
      urgent: '#f56500',
      normal: '#38a169'
    };

    const urgencyLabels = {
      emergency: 'EMERGENCY',
      urgent: 'URGENT',
      normal: 'NORMAL'
    };

    const subject = `${urgencyLabels[request.urgency]} - ${request.request_type.toUpperCase()} Donation Request`;

    const html = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <div style="background: ${urgencyColors[request.urgency]}; color: white; padding: 20px; text-align: center;">
          <h1 style="margin: 0; font-size: 24px;">${urgencyLabels[request.urgency]} DONATION REQUEST</h1>
        </div>
        
        <div style="padding: 20px;">
          <h2>Hello ${donor.first_name},</h2>
          
          <p>A ${request.request_type} donation request has been posted that matches your profile:</p>
          
          <div style="background: #f7fafc; padding: 15px; border-radius: 5px; margin: 20px 0;">
            <h3 style="margin-top: 0; color: #2d3748;">Request Details:</h3>
            <p><strong>Type:</strong> ${request.request_type.charAt(0).toUpperCase() + request.request_type.slice(1)}</p>
            ${request.blood_group ? `<p><strong>Blood Group:</strong> ${request.blood_group}</p>` : ''}
            ${request.organ_type ? `<p><strong>Organ:</strong> ${request.organ_type}</p>` : ''}
            <p><strong>Patient:</strong> ${request.patient_name}</p>
            <p><strong>Hospital:</strong> ${request.hospital_name}</p>
            <p><strong>Location:</strong> ${request.hospital_address}</p>
            <p><strong>Distance:</strong> ${match.distance_km.toFixed(1)} km from you</p>
            <p><strong>Urgency:</strong> <span style="color: ${urgencyColors[request.urgency]}; font-weight: bold;">${urgencyLabels[request.urgency]}</span></p>
          </div>
          
          ${request.description ? `
            <div style="background: #edf2f7; padding: 15px; border-radius: 5px; margin: 20px 0;">
              <h4 style="margin-top: 0;">Additional Information:</h4>
              <p>${request.description}</p>
            </div>
          ` : ''}
          
          <div style="text-align: center; margin: 30px 0;">
            <a href="${process.env.CLIENT_URL}/donor/matches" 
               style="background: #e53e3e; color: white; padding: 15px 30px; text-decoration: none; border-radius: 5px; font-weight: bold;">
              VIEW REQUEST & RESPOND
            </a>
          </div>
          
          <div style="background: #fff5f5; border-left: 4px solid #e53e3e; padding: 15px; margin: 20px 0;">
            <p style="margin: 0; color: #742a2a;">
              <strong>Important:</strong> This platform facilitates contact between donors and recipients. 
              Please consult with medical professionals before making any donation decisions.
            </p>
          </div>
        </div>
        
        <div style="background: #f7fafc; padding: 20px; text-align: center; color: #718096; font-size: 14px;">
          <p>LifeMart - Connecting Lives, Saving Lives</p>
          <p>You can update your availability status anytime in your donor dashboard.</p>
          <p>This is an automated message, please do not reply to this email.</p>
        </div>
      </div>
    `;

    await transporter.sendMail({
      from: `"LifeMart Emergency" <${process.env.SMTP_USER}>`,
      to: donor.email,
      subject: subject,
      html: html,
      priority: request.urgency === 'emergency' ? 'high' : 'normal'
    });

    console.log(`Notification sent to donor ${donor.email} for request ${request.id}`);
  } catch (error) {
    console.error('Send donor notification error:', error);
  }
};

// Main function to notify donors
const notifyDonors = async (request) => {
  try {
    console.log(`Finding donors for ${request.urgency} ${request.request_type} request ${request.id}`);

    // Find matching donors
    const matchingDonors = await findMatchingDonors(request);
    
    if (matchingDonors.length === 0) {
      console.log(`No matching donors found for request ${request.id}`);
      return;
    }

    console.log(`Found ${matchingDonors.length} matching donors for request ${request.id}`);

    // Create matches in database
    const matches = await createMatches(request, matchingDonors);

    // Send notifications
    const notificationPromises = matches.map(match => 
      sendDonorNotification(match.donor, request, match)
    );

    await Promise.allSettled(notificationPromises);

    console.log(`Notifications sent for request ${request.id}`);
  } catch (error) {
    console.error('Notify donors error:', error);
  }
};

// Send request confirmation to requester
const sendRequestConfirmation = async (requester, request) => {
  try {
    const subject = 'LifeMart - Your Donation Request Has Been Posted';

    const html = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2 style="color: #e53e3e;">Request Confirmation</h2>
        
        <p>Dear ${requester.email},</p>
        
        <p>Your donation request has been successfully posted on LifeMart. We are now notifying compatible donors in your area.</p>
        
        <div style="background: #f7fafc; padding: 15px; border-radius: 5px; margin: 20px 0;">
          <h3 style="margin-top: 0;">Your Request Details:</h3>
          <p><strong>Request ID:</strong> #${request.id}</p>
          <p><strong>Type:</strong> ${request.request_type.charAt(0).toUpperCase() + request.request_type.slice(1)}</p>
          ${request.blood_group ? `<p><strong>Blood Group:</strong> ${request.blood_group}</p>` : ''}
          <p><strong>Patient:</strong> ${request.patient_name}</p>
          <p><strong>Hospital:</strong> ${request.hospital_name}</p>
          <p><strong>Urgency:</strong> ${request.urgency.toUpperCase()}</p>
        </div>
        
        <p>You will receive notifications when donors respond to your request. You can also check the status anytime in your dashboard.</p>
        
        <div style="text-align: center; margin: 30px 0;">
          <a href="${process.env.CLIENT_URL}/requester/requests" 
             style="background: #e53e3e; color: white; padding: 15px 30px; text-decoration: none; border-radius: 5px;">
            VIEW YOUR REQUESTS
          </a>
        </div>
        
        <hr style="margin: 30px 0;">
        <p style="color: #718096; font-size: 14px;">
          LifeMart - Connecting Lives, Saving Lives<br>
          This is an automated message, please do not reply.
        </p>
      </div>
    `;

    await transporter.sendMail({
      from: `"LifeMart" <${process.env.SMTP_USER}>`,
      to: requester.email,
      subject: subject,
      html: html
    });

  } catch (error) {
    console.error('Send request confirmation error:', error);
  }
};

module.exports = {
  notifyDonors,
  sendRequestConfirmation,
  findMatchingDonors
};