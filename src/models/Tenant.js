const { pool } = require('../config/database');

class Tenant {
  // Create a new tenant
  static async create(tenantData) {
    const { name, subdomain, settings = {} } = tenantData;
    
    const query = `
      INSERT INTO tenants (name, subdomain, settings)
      VALUES ($1, $2, $3)
      RETURNING id, name, subdomain, settings, created_at
    `;
    
    const values = [name, subdomain, settings];
    
    try {
      const result = await pool.query(query, values);
      return result.rows[0];
    } catch (error) {
      throw error;
    }
  }
  
  // Find tenant by subdomain
  static async findBySubdomain(subdomain) {
    const query = `
      SELECT id, name, subdomain, settings, created_at, updated_at
      FROM tenants
      WHERE subdomain = $1
    `;
    
    try {
      const result = await pool.query(query, [subdomain]);
      return result.rows[0] || null;
    } catch (error) {
      throw error;
    }
  }
  
  // Find tenant by ID
  static async findById(id) {
    const query = `
      SELECT id, name, subdomain, settings, created_at, updated_at
      FROM tenants
      WHERE id = $1
    `;
    
    try {
      const result = await pool.query(query, [id]);
      return result.rows[0] || null;
    } catch (error) {
      throw error;
    }
  }
  
  // Get all tenants (for admin purposes)
  static async findAll() {
    const query = `
      SELECT id, name, subdomain, settings, created_at, updated_at
      FROM tenants
      ORDER BY created_at DESC
    `;
    
    try {
      const result = await pool.query(query);
      return result.rows;
    } catch (error) {
      throw error;
    }
  }
  
  // Update tenant settings
  static async updateSettings(id, settings) {
    const query = `
      UPDATE tenants 
      SET settings = $1, updated_at = CURRENT_TIMESTAMP
      WHERE id = $2
      RETURNING id, name, subdomain, settings, updated_at
    `;
    
    try {
      const result = await pool.query(query, [settings, id]);
      return result.rows[0] || null;
    } catch (error) {
      throw error;
    }
  }
}

module.exports = Tenant;
