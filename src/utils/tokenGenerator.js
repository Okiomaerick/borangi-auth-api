const jwt = require('jsonwebtoken');
const User = require('../models/User');

const generateToken = async (user) => {
  // Get user roles and permissions
  const userRoles = await User.getRoles(user.id);
  const userPermissions = await User.getPermissions(user.id);
  
  const payload = {
    id: user.id,
    email: user.email,
    tenant_id: user.tenant_id,
    roles: userRoles.map(role => ({
      id: role.id,
      name: role.name
    })),
    permissions: userPermissions
  };
  
  const options = {
    expiresIn: process.env.JWT_EXPIRES_IN || '15m'
  };
  
  return jwt.sign(payload, process.env.JWT_SECRET, options);
};

module.exports = {
  generateToken
};
