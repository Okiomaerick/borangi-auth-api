const { pool } = require('../config/database');

class Permission {
  // Get all permissions
  static async getAll() {
    const query = `
      SELECT * FROM permissions 
      ORDER BY resource, action
    `;
    
    try {
      const result = await pool.query(query);
      return result.rows;
    } catch (error) {
      throw error;
    }
  }
  
  // Get permissions for a specific role
  static async findByRole(roleId) {
    const query = `
      SELECT p.* 
      FROM permissions p
      JOIN role_permissions rp ON p.id = rp.permission_id
      WHERE rp.role_id = $1
      ORDER BY p.resource, p.action
    `;
    
    try {
      const result = await pool.query(query, [roleId]);
      return result.rows;
    } catch (error) {
      throw error;
    }
  }
  
  // Get all permissions for a user (across all their roles)
  static async findByUser(userId) {
    const query = `
      SELECT DISTINCT p.*
      FROM permissions p
      JOIN role_permissions rp ON p.id = rp.permission_id
      JOIN user_roles ur ON rp.role_id = ur.role_id
      WHERE ur.user_id = $1
      ORDER BY p.resource, p.action
    `;
    
    try {
      const result = await pool.query(query, [userId]);
      return result.rows;
    } catch (error) {
      throw error;
    }
  }
  
  // Get permission names for a user (as array)
  static async getPermissionNames(userId) {
    const query = `
      SELECT DISTINCT p.name
      FROM permissions p
      JOIN role_permissions rp ON p.id = rp.permission_id
      JOIN user_roles ur ON rp.role_id = ur.role_id
      WHERE ur.user_id = $1
    `;
    
    try {
      const result = await pool.query(query, [userId]);
      return result.rows.map(row => row.name);
    } catch (error) {
      throw error;
    }
  }
  
  // Check if user has specific permission
  static async hasPermission(userId, permissionName) {
    const query = `
      SELECT EXISTS(
        SELECT 1
        FROM permissions p
        JOIN role_permissions rp ON p.id = rp.permission_id
        JOIN user_roles ur ON rp.role_id = ur.role_id
        WHERE ur.user_id = $1 AND p.name = $2
      )
    `;
    
    try {
      const result = await pool.query(query, [userId, permissionName]);
      return result.rows[0].exists;
    } catch (error) {
      throw error;
    }
  }
  
  // Check if user has any of the specified permissions
  static async hasAnyPermission(userId, permissionNames) {
    if (!Array.isArray(permissionNames) || permissionNames.length === 0) {
      return false;
    }
    
    const query = `
      SELECT EXISTS(
        SELECT 1
        FROM permissions p
        JOIN role_permissions rp ON p.id = rp.permission_id
        JOIN user_roles ur ON rp.role_id = ur.role_id
        WHERE ur.user_id = $1 AND p.name = ANY($2)
      )
    `;
    
    try {
      const result = await pool.query(query, [userId, permissionNames]);
      return result.rows[0].exists;
    } catch (error) {
      throw error;
    }
  }
  
  // Check if user has all specified permissions
  static async hasAllPermissions(userId, permissionNames) {
    if (!Array.isArray(permissionNames) || permissionNames.length === 0) {
      return false;
    }
    
    const query = `
      SELECT COUNT(*) as matched_permissions
      FROM permissions p
      JOIN role_permissions rp ON p.id = rp.permission_id
      JOIN user_roles ur ON rp.role_id = ur.role_id
      WHERE ur.user_id = $1 AND p.name = ANY($2)
    `;
    
    try {
      const result = await pool.query(query, [userId, permissionNames]);
      return result.rows[0].matched_permissions === permissionNames.length;
    } catch (error) {
      throw error;
    }
  }
  
  // Get permissions grouped by resource
  static async getByResource() {
    const query = `
      SELECT 
        resource,
        array_agg(
          json_build_object(
            'name', name,
            'action', action,
            'description', description
          )
        ) as actions
      FROM permissions
      GROUP BY resource
      ORDER BY resource
    `;
    
    try {
      const result = await pool.query(query);
      return result.rows;
    } catch (error) {
      throw error;
    }
  }
  
  // Find permission by name
  static async findByName(name) {
    const query = `
      SELECT * FROM permissions 
      WHERE name = $1
    `;
    
    try {
      const result = await pool.query(query, [name]);
      return result.rows[0] || null;
    } catch (error) {
      throw error;
    }
  }
  
  // Get permission statistics
  static async getStats() {
    const query = `
      SELECT 
        COUNT(*) as total_permissions,
        COUNT(DISTINCT resource) as resources,
        COUNT(DISTINCT action) as action_types
      FROM permissions
    `;
    
    try {
      const result = await pool.query(query);
      return result.rows[0];
    } catch (error) {
      throw error;
    }
  }
}

module.exports = Permission;
