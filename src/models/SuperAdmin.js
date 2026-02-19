const bcrypt = require('bcrypt');
const { pool } = require('../config/database');

class SuperAdmin {
  // Find admin by email
  static async findByEmail(email) {
    const query = `
      SELECT * FROM super_admins 
      WHERE email = $1 AND is_active = TRUE
    `;
    
    try {
      const result = await pool.query(query, [email]);
      return result.rows[0] || null;
    } catch (error) {
      throw error;
    }
  }
  
  // Find admin by ID
  static async findById(id) {
    const query = `
      SELECT id, email, first_name, last_name, role, is_active, last_login, created_at, updated_at
      FROM super_admins 
      WHERE id = $1
    `;
    
    try {
      const result = await pool.query(query, [id]);
      return result.rows[0] || null;
    } catch (error) {
      throw error;
    }
  }
  
  // Create new admin
  static async create(adminData) {
    const { email, password, first_name, last_name, role = 'support' } = adminData;
    
    // Hash the password with 12 salt rounds
    const password_hash = await bcrypt.hash(password, 12);
    
    const query = `
      INSERT INTO super_admins (email, password_hash, first_name, last_name, role)
      VALUES ($1, $2, $3, $4, $5)
      RETURNING id, email, first_name, last_name, role, is_active, created_at
    `;
    
    const values = [email, password_hash, first_name, last_name, role];
    
    try {
      const result = await pool.query(query, values);
      return result.rows[0];
    } catch (error) {
      throw error;
    }
  }
  
  // Update admin
  static async update(id, data) {
    const { first_name, last_name, role, is_active } = data;
    const updates = [];
    const values = [];
    let paramIndex = 1;
    
    if (first_name !== undefined) {
      updates.push(`first_name = $${paramIndex++}`);
      values.push(first_name);
    }
    
    if (last_name !== undefined) {
      updates.push(`last_name = $${paramIndex++}`);
      values.push(last_name);
    }
    
    if (role !== undefined) {
      updates.push(`role = $${paramIndex++}`);
      values.push(role);
    }
    
    if (is_active !== undefined) {
      updates.push(`is_active = $${paramIndex++}`);
      values.push(is_active);
    }
    
    if (updates.length === 0) {
      throw new Error('No valid fields to update');
    }
    
    updates.push(`updated_at = CURRENT_TIMESTAMP`);
    values.push(id);
    
    const query = `
      UPDATE super_admins 
      SET ${updates.join(', ')}
      WHERE id = $${paramIndex}
      RETURNING id, email, first_name, last_name, role, is_active, updated_at
    `;
    
    try {
      const result = await pool.query(query, values);
      return result.rows[0] || null;
    } catch (error) {
      throw error;
    }
  }
  
  // Validate password
  static async validatePassword(plainPassword, hashedPassword) {
    try {
      return await bcrypt.compare(plainPassword, hashedPassword);
    } catch (error) {
      throw error;
    }
  }
  
  // Update last login
  static async updateLastLogin(id) {
    const query = `
      UPDATE super_admins 
      SET last_login = CURRENT_TIMESTAMP
      WHERE id = $1
      RETURNING last_login
    `;
    
    try {
      const result = await pool.query(query, [id]);
      return result.rows[0]?.last_login;
    } catch (error) {
      throw error;
    }
  }
  
  // Get all admins (super admin only)
  static async getAllAdmins(filters = {}) {
    const { role: filterRole, is_active: filterActive, limit = 100, offset = 0 } = filters;
    
    let query = `
      SELECT id, email, first_name, last_name, role, is_active, last_login, created_at
      FROM super_admins
      WHERE 1=1
    `;
    const values = [];
    let paramIndex = 1;
    
    if (filterRole) {
      query += ` AND role = $${paramIndex++}`;
      values.push(filterRole);
    }
    
    if (filterActive !== undefined) {
      query += ` AND is_active = $${paramIndex++}`;
      values.push(filterActive);
    }
    
    query += ` ORDER BY created_at DESC LIMIT $${paramIndex++} OFFSET $${paramIndex++}`;
    values.push(limit, offset);
    
    try {
      const result = await pool.query(query, values);
      return result.rows;
    } catch (error) {
      throw error;
    }
  }
  
  // Change password
  static async changePassword(id, newPassword) {
    const password_hash = await bcrypt.hash(newPassword, 12);
    
    const query = `
      UPDATE super_admins 
      SET password_hash = $1, updated_at = CURRENT_TIMESTAMP
      WHERE id = $2
      RETURNING id, updated_at
    `;
    
    try {
      const result = await pool.query(query, [password_hash, id]);
      return result.rows[0] || null;
    } catch (error) {
      throw error;
    }
  }
  
  // Delete admin (super admin only)
  static async delete(id) {
    const query = 'DELETE FROM super_admins WHERE id = $1 AND role != \'super_admin\'';
    
    try {
      const result = await pool.query(query, [id]);
      return result.rowCount > 0;
    } catch (error) {
      throw error;
    }
  }
  
  // Get admin statistics
  static async getStats() {
    const query = `
      SELECT 
        COUNT(*) as total_admins,
        COUNT(CASE WHEN role = 'super_admin' THEN 1 END) as super_admins,
        COUNT(CASE WHEN role = 'support' THEN 1 END) as support_staff,
        COUNT(CASE WHEN role = 'billing' THEN 1 END) as billing_staff,
        COUNT(CASE WHEN is_active = TRUE THEN 1 END) as active_admins,
        COUNT(CASE WHEN last_login > NOW() - INTERVAL '24 hours' THEN 1 END) as recent_logins
      FROM super_admins
    `;
    
    try {
      const result = await pool.query(query);
      return result.rows[0];
    } catch (error) {
      throw error;
    }
  }
}

module.exports = SuperAdmin;
