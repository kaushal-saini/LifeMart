const pool = require('../config/database');

const auditLogger = async (req, res, next) => {
  const originalSend = res.send;
  
  res.send = function(data) {
    // Log successful operations
    if (res.statusCode < 400 && req.user) {
      const action = `${req.method} ${req.path}`;
      const ip = req.ip || req.connection.remoteAddress;
      const userAgent = req.get('User-Agent');

      pool.query(
        `INSERT INTO audit_logs (user_id, action, ip_address, user_agent) 
         VALUES ($1, $2, $3, $4)`,
        [req.user.id, action, ip, userAgent]
      ).catch(err => console.error('Audit log error:', err));
    }
    
    originalSend.call(this, data);
  };

  next();
};

module.exports = { auditLogger };