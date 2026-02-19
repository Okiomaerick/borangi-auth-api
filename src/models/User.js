const bcrypt = require('bcrypt');
const { pool } = require('../config/database');
const { logUserRegistration, logPasswordChange } = require('../utils/auditLogger');
const Permission = require('./Permission');

class User {
  // Create a new user
  static async create(userData) {
    const { email, password, first_name, last_name, tenant_id } = userData;
    
    // Use configurable bcrypt rounds from environment
    const saltRounds = parseInt(process.env.BCRYPT_ROUNDS) || 12;
    const password_hash = await bcrypt.hash(password, saltRounds);
    
    const query = `
      INSERT INTO users (email, password_hash, first_name, last_name, tenant_id)
      VALUES ($1, $2, $3, $4, $5)
      RETURNING id, email, first_name, last_name, tenant_id, created_at
    `;
    
    const values = [email, password_hash, first_name, last_name, tenant_id];
    
    try {
      const result = await pool.query(query, values);
      return result.rows[0];
    } catch (error) {
      throw error;
    }
  }
  
  // Find user by email within a specific tenant
  static async findByEmail(email, tenant_id) {
    const query = `
      SELECT id, email, password_hash, first_name, last_name, tenant_id, created_at, updated_at
      FROM users
      WHERE email = $1 AND tenant_id = $2
    `;
    
    try {
      const result = await pool.query(query, [email, tenant_id]);
      return result.rows[0] || null;
    } catch (error) {
      throw error;
    }
  }
  
  // Find user by ID (ensures tenant isolation)
  static async findById(id, tenant_id) {
    const query = `
      SELECT id, email, first_name, last_name, tenant_id, created_at, updated_at
      FROM users
      WHERE id = $1 AND tenant_id = $2
    `;
    
    try {
      const result = await pool.query(query, [id, tenant_id]);
      return result.rows[0] || null;
    } catch (error) {
      throw error;
    }
  }
  
  // Get all users in a tenant
  static async findByTenant(tenant_id) {
    const query = `
      SELECT id, email, first_name, last_name, created_at, updated_at
      FROM users
      WHERE tenant_id = $1
      ORDER BY created_at DESC
    `;
    
    try {
      const result = await pool.query(query, [tenant_id]);
      return result.rows;
    } catch (error) {
      throw error;
    }
  }
  
  // Validate password against hash
  static async validatePassword(plainPassword, hashedPassword) {
    try {
      return await bcrypt.compare(plainPassword, hashedPassword);
    } catch (error) {
      throw error;
    }
  }
  
  // Assign role to user
  static async assignRole(userId, roleId, assignedBy) {
    const query = `
      INSERT INTO user_roles (user_id, role_id, assigned_by)
      VALUES ($1, $2, $3)
      ON CONFLICT (user_id, role_id) DO NOTHING
      RETURNING user_id, role_id, assigned_at
    `;
    
    const values = [userId, roleId, assignedBy];
    
    try {
      const result = await pool.query(query, values);
      return result.rows[0] || null;
    } catch (error) {
      throw error;
    }
  }
  
  // Remove role from user
  static async removeRole(userId, roleId) {
    const query = `
      DELETE FROM user_roles 
      WHERE user_id = $1 AND role_id = $2
      RETURNING user_id, role_id
    `;
    
    const values = [userId, roleId];
    
    try {
      const result = await pool.query(query, values);
      return result.rows[0] || null;
    } catch (error) {
      throw error;
    }
  }
  
  // Get all roles for a user
  static async getRoles(userId) {
    const query = `
      SELECT r.*, ur.assigned_at, ur.assigned_by,
             assigner.email as assigned_by_email,
             assigner.first_name as assigned_by_first_name
      FROM roles r
      JOIN user_roles ur ON r.id = ur.role_id
      LEFT JOIN users assigner ON ur.assigned_by = assigner.id
      WHERE ur.user_id = $1
      ORDER BY ur.assigned_at DESC
    `;
    
    try {
      const result = await pool.query(query, [userId]);
      return result.rows;
    } catch (error) {
      throw error;
    }
  }
  
  // Get all permissions for a user
  static async getPermissions(userId) {
    return await Permission.getPermissionNames(userId);
  }
  
  // Check if user has specific permission
  static async hasPermission(userId, permission) {
    return await Permission.hasPermission(userId, permission);
  }
  
  // Check if user has any of the specified permissions
  static async hasAnyPermission(userId, permissions) {
    return await Permission.hasAnyPermission(userId, permissions);
  }
  
  // Check if user has all specified permissions
  static async hasAllPermissions(userId, permissions) {
    return await Permission.hasAllPermissions(userId, permissions);
  }
  
  // Check if user is admin (has system.admin permission)
  static async isAdmin(userId) {
    return await Permission.hasPermission(userId, 'system.admin');
  }
  
  // Get users with their roles for a tenant
  static async getUsersWithRoles(tenantId) {
    const query = `
      SELECT u.id, u.email, u.first_name, u.last_name, u.created_at,
             array_agg(r.name) as roles,
             array_agg(r.id) as role_ids
      FROM users u
      LEFT JOIN user_roles ur ON u.id = ur.user_id
      LEFT JOIN roles r ON ur.role_id = r.id
      WHERE u.tenant_id = $1
      GROUP BY u.id, u.email, u.first_name, u.last_name, u.created_at
      ORDER BY u.created_at DESC
    `;
    
    try {
      const result = await pool.query(query, [tenantId]);
      return result.rows;
    } catch (error) {
      throw error;
    }
  }
  
  // Get user with roles and permissions
  static async findByIdWithRoles(userId, tenantId) {
    const query = `
      SELECT u.id, u.email, u.first_name, u.last_name, u.tenant_id, u.created_at,
             array_agg(r.name) as roles,
             array_agg(DISTINCT p.name) as permissions
      FROM users u
      LEFT JOIN user_roles ur ON u.id = ur.user_id
      LEFT JOIN roles r ON ur.role_id = r.id
      LEFT JOIN role_permissions rp ON r.id = rp.role_id
      LEFT JOIN permissions p ON rp.permission_id = p.id
      WHERE u.id = $1 AND u.tenant_id = $2
      GROUP BY u.id, u.email, u.first_name, u.last_name, u.tenant_id, u.created_at
    `;
    
    try {
      const result = await pool.query(query, [userId, tenantId]);
      return result.rows[0] || null;
    } catch (error) {
      throw error;
    }
  }
}

module.exports = User;
