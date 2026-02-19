const jwt = require('jsonwebtoken');

const generateAdminToken = (admin) => {
  const payload = {
    id: admin.id,
    email: admin.email,
    role: admin.role,
    type: 'admin', // Differentiate from user tokens
    first_name: admin.first_name,
    last_name: admin.last_name
  };
  
  const options = {
    expiresIn: process.env.JWT_EXPIRES_IN || '24h' // Admin tokens last longer
  };
  
  return jwt.sign(payload, process.env.JWT_SECRET, options);
};

module.exports = {
  generateAdminToken
};
