const User = require('../models/User');
const { logTokenValidation, logSuspiciousActivity } = require('../utils/auditLogger');

/**
 * Permission-based access control middleware
 */

// Check if user has specific permission
const hasPermission = (permission) => {
  return async (req, res, next) => {
    try {
      // Ensure user is authenticated
      if (!req.user || !req.user.id) {
        return res.status(401).json({
          success: false,
          message: 'Authentication required'
        });
      }

      const userId = req.user.id;
      const hasPerm = await User.hasPermission(userId, permission);
      
      if (!hasPerm) {
        // Log failed permission check
        await logTokenValidation(req, false, `Missing permission: ${permission}`);
        
        return res.status(403).json({ 
          success: false, 
          message: 'Insufficient permissions',
          required_permission: permission
        });
      }
      
      next();
    } catch (error) {
      console.error('Permission check error:', error);
      next(error);
    }
  };
};

// Check if user has any of the specified permissions
const hasAnyPermission = (permissions) => {
  return async (req, res, next) => {
    try {
      // Ensure user is authenticated
      if (!req.user || !req.user.id) {
        return res.status(401).json({
          success: false,
          message: 'Authentication required'
        });
      }

      if (!Array.isArray(permissions) || permissions.length === 0) {
        return res.status(400).json({
          success: false,
          message: 'Invalid permissions array'
        });
      }

      const userId = req.user.id;
      const userPermissions = await User.getPermissions(userId);
      
      const hasAny = permissions.some(p => userPermissions.includes(p));
      
      if (!hasAny) {
        // Log failed permission check
        await logTokenValidation(req, false, `Missing any of permissions: ${permissions.join(', ')}`);
        
        return res.status(403).json({ 
          success: false, 
          message: 'Insufficient permissions',
          required_permissions: permissions
        });
      }
      
      next();
    } catch (error) {
      console.error('Permission check error:', error);
      next(error);
    }
  };
};

// Check if user has all specified permissions
const hasAllPermissions = (permissions) => {
  return async (req, res, next) => {
    try {
      // Ensure user is authenticated
      if (!req.user || !req.user.id) {
        return res.status(401).json({
          success: false,
          message: 'Authentication required'
        });
      }

      if (!Array.isArray(permissions) || permissions.length === 0) {
        return res.status(400).json({
          success: false,
          message: 'Invalid permissions array'
        });
      }

      const userId = req.user.id;
      const userPermissions = await User.getPermissions(userId);
      
      const hasAll = permissions.every(p => userPermissions.includes(p));
      
      if (!hasAll) {
        // Log failed permission check
        await logTokenValidation(req, false, `Missing all permissions: ${permissions.join(', ')}`);
        
        return res.status(403).json({ 
          success: false, 
          message: 'Insufficient permissions',
          required_permissions: permissions
        });
      }
      
      next();
    } catch (error) {
      console.error('Permission check error:', error);
      next(error);
    }
  };
};

// Check if user is admin
const isAdmin = async (req, res, next) => {
  try {
    // Ensure user is authenticated
    if (!req.user || !req.user.id) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required'
      });
    }

    const userId = req.user.id;
    const admin = await User.isAdmin(userId);
    
    if (!admin) {
      // Log failed admin access attempt
      await logSuspiciousActivity(req, 'ADMIN_ACCESS_DENIED', {
        attempted_action: 'admin_access',
        user_role: 'non_admin'
      });
      
      return res.status(403).json({ 
        success: false, 
        message: 'Admin access required'
      });
    }
    
    next();
  } catch (error) {
    console.error('Admin check error:', error);
    next(error);
  }
};

// Check if user can access their own resource or has admin permissions
const canAccessOwnResource = (resourceUserId) => {
  return async (req, res, next) => {
    try {
      // Ensure user is authenticated
      if (!req.user || !req.user.id) {
        return res.status(401).json({
          success: false,
          message: 'Authentication required'
        });
      }

      const currentUserId = req.user.id;
      
      // Allow access if user is accessing their own resource
      if (currentUserId === parseInt(resourceUserId)) {
        return next();
      }
      
      // Otherwise, check if user has admin permissions
      const admin = await User.isAdmin(currentUserId);
      
      if (!admin) {
        await logSuspiciousActivity(req, 'UNAUTHORIZED_RESOURCE_ACCESS', {
          attempted_user_id: resourceUserId,
          current_user_id: currentUserId
        });
        
        return res.status(403).json({ 
          success: false, 
          message: 'Can only access own resources or need admin permissions'
        });
      }
      
      next();
    } catch (error) {
      console.error('Resource access check error:', error);
      next(error);
    }
  };
};

// Role-based access control for different user types
const requireRole = (roleName) => {
  return async (req, res, next) => {
    try {
      // Ensure user is authenticated
      if (!req.user || !req.user.id) {
        return res.status(401).json({
          success: false,
          message: 'Authentication required'
        });
      }

      const userId = req.user.id;
      const userRoles = await User.getRoles(userId);
      
      const hasRole = userRoles.some(role => role.name === roleName);
      
      if (!hasRole) {
        return res.status(403).json({ 
          success: false, 
          message: `${roleName} role required`,
          required_role: roleName
        });
      }
      
      next();
    } catch (error) {
      console.error('Role check error:', error);
      next(error);
    }
  };
};

// Multiple role check (user must have any of these roles)
const requireAnyRole = (roleNames) => {
  return async (req, res, next) => {
    try {
      // Ensure user is authenticated
      if (!req.user || !req.user.id) {
        return res.status(401).json({
          success: false,
          message: 'Authentication required'
        });
      }

      if (!Array.isArray(roleNames) || roleNames.length === 0) {
        return res.status(400).json({
          success: false,
          message: 'Invalid role names array'
        });
      }

      const userId = req.user.id;
      const userRoles = await User.getRoles(userId);
      
      const hasAnyRole = roleNames.some(roleName => 
        userRoles.some(userRole => userRole.name === roleName)
      );
      
      if (!hasAnyRole) {
        return res.status(403).json({ 
          success: false, 
          message: 'Insufficient role access',
          required_roles: roleNames
        });
      }
      
      next();
    } catch (error) {
      console.error('Role check error:', error);
      next(error);
    }
  };
};

module.exports = {
  hasPermission,
  hasAnyPermission,
  hasAllPermissions,
  isAdmin,
  canAccessOwnResource,
  requireRole,
  requireAnyRole
};
