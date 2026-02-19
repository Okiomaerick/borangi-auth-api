const jwt = require('jsonwebtoken');
const SuperAdmin = require('../models/SuperAdmin');
const { logAdminAction } = require('../utils/auditLogger');

/**
 * Super Admin Authentication Middleware
 */

// Authenticate super admin token
const authenticateAdminToken = (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({
        success: false,
        message: 'Access token required'
      });
    }
    
    const token = authHeader.substring(7); // Remove 'Bearer ' prefix
    
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    
    // Check if this is an admin token
    if (decoded.type !== 'admin') {
      return res.status(401).json({
        success: false,
        message: 'Invalid token type'
      });
    }
    
    req.admin = decoded;
    next();
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({
        success: false,
        message: 'Token expired'
      });
    }
    
    if (error.name === 'JsonWebTokenError') {
      return res.status(401).json({
        success: false,
        message: 'Invalid token'
      });
    }
    
    console.error('Admin auth error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

// Check if user is super admin
const requireSuperAdmin = async (req, res, next) => {
  try {
    // Ensure admin is authenticated
    if (!req.admin || !req.admin.id) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required'
      });
    }
    
    // Get fresh admin data
    const admin = await SuperAdmin.findById(req.admin.id);
    if (!admin) {
      return res.status(401).json({
        success: false,
        message: 'Admin not found'
      });
    }
    
    // Check if admin is active
    if (!admin.is_active) {
      return res.status(403).json({
        success: false,
        message: 'Admin account is inactive'
      });
    }
    
    // Check if admin has super admin role
    if (admin.role !== 'super_admin') {
      await logAdminAction(req, 'UNAUTHORIZED_SUPER_ADMIN_ACCESS', {
        attempted_action: req.path,
        admin_role: admin.role
      });
      
      return res.status(403).json({
        success: false,
        message: 'Super admin access required'
      });
    }
    
    // Update req.admin with fresh data
    req.admin = admin;
    next();
  } catch (error) {
    console.error('Super admin check error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

// Check if user has specific admin role
const requireAdminRole = (allowedRoles) => {
  return async (req, res, next) => {
    try {
      // Ensure admin is authenticated
      if (!req.admin || !req.admin.id) {
        return res.status(401).json({
          success: false,
          message: 'Authentication required'
        });
      }
      
      // Get fresh admin data
      const admin = await SuperAdmin.findById(req.admin.id);
      if (!admin) {
        return res.status(401).json({
          success: false,
          message: 'Admin not found'
        });
      }
      
      // Check if admin is active
      if (!admin.is_active) {
        return res.status(403).json({
          success: false,
          message: 'Admin account is inactive'
        });
      }
      
      // Normalize allowed roles to array
      const roles = Array.isArray(allowedRoles) ? allowedRoles : [allowedRoles];
      
      // Check if admin has required role
      if (!roles.includes(admin.role)) {
        await logAdminAction(req, 'UNAUTHORIZED_ROLE_ACCESS', {
          attempted_action: req.path,
          admin_role: admin.role,
          required_roles: roles
        });
        
        return res.status(403).json({
          success: false,
          message: 'Insufficient admin role access',
          required_roles: roles
        });
      }
      
      // Update req.admin with fresh data
      req.admin = admin;
      next();
    } catch (error) {
      console.error('Admin role check error:', error);
      res.status(500).json({
        success: false,
        message: 'Internal server error'
      });
    }
  };
};

// Check if admin can access specific tenant (for tenant-specific operations)
const canAccessTenant = (req, res, next) => {
  try {
    // Super admins can access any tenant
    if (req.admin && req.admin.role === 'super_admin') {
      return next();
    }
    
    // Other admin roles have restricted access
    return res.status(403).json({
      success: false,
      message: 'Super admin access required for tenant operations'
    });
  } catch (error) {
    console.error('Tenant access check error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

// Rate limiting for admin endpoints
const adminRateLimit = (req, res, next) => {
  // More restrictive rate limiting for admin endpoints
  const adminIp = req.ip || req.connection.remoteAddress;
  
  // TODO: Implement Redis-based rate limiting for production
  // For now, just pass through
  next();
};

// Validate admin input
const validateAdminInput = (req, res, next) => {
  try {
    // Basic input sanitization for admin endpoints
    if (req.body) {
      // Remove potentially dangerous fields
      delete req.body.password_hash;
      delete req.body.id;
      delete req.body.created_at;
      delete req.body.updated_at;
      delete req.body.last_login;
    }
    
    next();
  } catch (error) {
    console.error('Admin input validation error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

module.exports = {
  authenticateAdminToken,
  requireSuperAdmin,
  requireAdminRole,
  canAccessTenant,
  adminRateLimit,
  validateAdminInput
};
