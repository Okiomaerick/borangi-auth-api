const { pool } = require('../config/database');

class Role {
  // Create a new role
  static async create(roleData) {
    const { name, description, tenant_id } = roleData;
    
    const query = `
      INSERT INTO roles (name, description, tenant_id)
      VALUES ($1, $2, $3)
      RETURNING id, name, description, tenant_id, is_system, created_at
    `;
    
    const values = [name, description, tenant_id];
    
    try {
      const result = await pool.query(query, values);
      return result.rows[0];
    } catch (error) {
      throw error;
    }
  }
  
  // Find all roles for a tenant
  static async findByTenant(tenantId) {
    const query = `
      SELECT r.*, 
             COUNT(rp.permission_id) as permission_count
      FROM roles r
      LEFT JOIN role_permissions rp ON r.id = rp.role_id
      WHERE r.tenant_id = $1
      GROUP BY r.id
      ORDER BY r.name
    `;
    
    try {
      const result = await pool.query(query, [tenantId]);
      return result.rows;
    } catch (error) {
      throw error;
    }
  }
  
  // Find role by ID
  static async findById(id) {
    const query = `
      SELECT r.*, 
             array_agg(p.name) as permissions
      FROM roles r
      LEFT JOIN role_permissions rp ON r.id = rp.role_id
      LEFT JOIN permissions p ON rp.permission_id = p.id
      WHERE r.id = $1
      GROUP BY r.id
    `;
    
    try {
      const result = await pool.query(query, [id]);
      return result.rows[0] || null;
    } catch (error) {
      throw error;
    }
  }
  
  // Update role
  static async update(id, data) {
    const { name, description } = data;
    
    // Check if it's a system role (can't update system roles)
    const checkQuery = 'SELECT is_system FROM roles WHERE id = $1';
    const checkResult = await pool.query(checkQuery, [id]);
    
    if (checkResult.rows[0]?.is_system) {
      throw new Error('Cannot modify system roles');
    }
    
    const query = `
      UPDATE roles 
      SET name = $1, description = $2, updated_at = CURRENT_TIMESTAMP
      WHERE id = $3 AND is_system = FALSE
      RETURNING id, name, description, updated_at
    `;
    
    const values = [name, description, id];
    
    try {
      const result = await pool.query(query, values);
      return result.rows[0] || null;
    } catch (error) {
      throw error;
    }
  }
  
  // Delete role
  static async delete(id) {
    // Check if it's a system role (can't delete system roles)
    const checkQuery = 'SELECT is_system FROM roles WHERE id = $1';
    const checkResult = await pool.query(checkQuery, [id]);
    
    if (checkResult.rows[0]?.is_system) {
      throw new Error('Cannot delete system roles');
    }
    
    const query = 'DELETE FROM roles WHERE id = $1 AND is_system = FALSE';
    
    try {
      const result = await pool.query(query, [id]);
      return result.rowCount > 0;
    } catch (error) {
      throw error;
    }
  }
  
  // Assign permission to role
  static async assignPermission(roleId, permissionId) {
    const query = `
      INSERT INTO role_permissions (role_id, permission_id)
      VALUES ($1, $2)
      ON CONFLICT (role_id, permission_id) DO NOTHING
      RETURNING role_id, permission_id
    `;
    
    const values = [roleId, permissionId];
    
    try {
      const result = await pool.query(query, values);
      return result.rows[0] || null;
    } catch (error) {
      throw error;
    }
  }
  
  // Remove permission from role
  static async removePermission(roleId, permissionId) {
    const query = `
      DELETE FROM role_permissions 
      WHERE role_id = $1 AND permission_id = $2
      RETURNING role_id, permission_id
    `;
    
    const values = [roleId, permissionId];
    
    try {
      const result = await pool.query(query, values);
      return result.rows[0] || null;
    } catch (error) {
      throw error;
    }
  }
  
  // Get all permissions for a role
  static async getPermissions(roleId) {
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
  
  // Check if role name exists in tenant
  static async nameExists(name, tenantId, excludeId = null) {
    let query = `
      SELECT id FROM roles 
      WHERE name = $1 AND tenant_id = $2
    `;
    const values = [name, tenantId];
    
    if (excludeId) {
      query += ' AND id != $3';
      values.push(excludeId);
    }
    
    try {
      const result = await pool.query(query, values);
      return result.rows.length > 0;
    } catch (error) {
      throw error;
    }
  }
  
  // Get role statistics
  static async getStats(tenantId) {
    const query = `
      SELECT 
        COUNT(*) as total_roles,
        COUNT(CASE WHEN is_system = TRUE THEN 1 END) as system_roles,
        COUNT(CASE WHEN is_system = FALSE THEN 1 END) as custom_roles,
        COUNT(DISTINCT ur.user_id) as users_with_roles
      FROM roles r
      LEFT JOIN user_roles ur ON r.id = ur.role_id
      WHERE r.tenant_id = $1
    `;
    
    try {
      const result = await pool.query(query, [tenantId]);
      return result.rows[0];
    } catch (error) {
      throw error;
    }
  }
}

module.exports = Role;
