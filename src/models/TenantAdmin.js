const { pool } = require('../config/database');

class TenantAdmin {
  // Get all tenants with filters
  static async getAllTenants(filters = {}) {
    const { 
      is_active, 
      search, 
      limit = 50, 
      offset = 0,
      sort_by = 'created_at',
      sort_order = 'DESC'
    } = filters;
    
    let query = `
      SELECT * FROM tenant_overview
      WHERE 1=1
    `;
    const values = [];
    let paramIndex = 1;
    
    if (is_active !== undefined) {
      query += ` AND is_active = $${paramIndex++}`;
      values.push(is_active);
    }
    
    if (search) {
      query += ` AND (name ILIKE $${paramIndex++} OR subdomain ILIKE $${paramIndex++})`;
      values.push(`%${search}%`, `%${search}%`);
    }
    
    // Validate sort column to prevent SQL injection
    const validSortColumns = ['name', 'subdomain', 'created_at', 'total_users', 'total_api_calls'];
    const sortColumn = validSortColumns.includes(sort_by) ? sort_by : 'created_at';
    const sortDirection = sort_order.toUpperCase() === 'ASC' ? 'ASC' : 'DESC';
    
    query += ` ORDER BY ${sortColumn} ${sortDirection}`;
    query += ` LIMIT $${paramIndex++} OFFSET $${paramIndex++}`;
    values.push(limit, offset);
    
    try {
      const result = await pool.query(query, values);
      return result.rows;
    } catch (error) {
      throw error;
    }
  }
  
  // Get detailed tenant information
  static async getTenantDetails(tenantId) {
    const query = `
      SELECT 
        t.*,
        COALESCE(s.total_api_calls, 0) as total_api_calls,
        COALESCE(s.active_users_today, 0) as active_users_today,
        COALESCE(s.new_users_today, 0) as new_users_today,
        COALESCE(u.total_users, 0) as total_users,
        COALESCE(r.total_roles, 0) as total_roles
      FROM tenants t
      LEFT JOIN (
        SELECT 
          tenant_id,
          SUM(api_calls) as total_api_calls,
          SUM(CASE WHEN date = CURRENT_DATE THEN active_users ELSE 0 END) as active_users_today,
          SUM(CASE WHEN date = CURRENT_DATE THEN new_users ELSE 0 END) as new_users_today
        FROM tenant_stats
        GROUP BY tenant_id
      ) s ON t.id = s.tenant_id
      LEFT JOIN (
        SELECT tenant_id, COUNT(*) as total_users
        FROM users
        GROUP BY tenant_id
      ) u ON t.id = u.tenant_id
      LEFT JOIN (
        SELECT tenant_id, COUNT(*) as total_roles
        FROM roles
        GROUP BY tenant_id
      ) r ON t.id = r.tenant_id
      WHERE t.id = $1
    `;
    
    try {
      const result = await pool.query(query, [tenantId]);
      return result.rows[0] || null;
    } catch (error) {
      throw error;
    }
  }
  
  // Update tenant status (activate/suspend)
  static async updateTenantStatus(tenantId, isActive) {
    const query = `
      UPDATE tenants 
      SET is_active = $1, updated_at = CURRENT_TIMESTAMP
      WHERE id = $2
      RETURNING id, name, is_active, updated_at
    `;
    
    try {
      const result = await pool.query(query, [isActive, tenantId]);
      return result.rows[0] || null;
    } catch (error) {
      throw error;
    }
  }
  
  // Get tenant usage statistics
  static async getTenantStats(tenantId, dateRange = {}) {
    const { start_date, end_date } = dateRange;
    
    let query = `
      SELECT 
        date,
        api_calls,
        active_users,
        new_users,
        storage_used
      FROM tenant_stats
      WHERE tenant_id = $1
    `;
    const values = [tenantId];
    
    if (start_date) {
      query += ` AND date >= $2`;
      values.push(start_date);
    }
    
    if (end_date) {
      query += ` AND date <= $3`;
      values.push(end_date);
    }
    
    query += ` ORDER BY date DESC`;
    
    try {
      const result = await pool.query(query, values);
      return result.rows;
    } catch (error) {
      throw error;
    }
  }
  
  // Delete tenant and all data
  static async deleteTenant(tenantId) {
    const client = await pool.connect();
    
    try {
      await client.query('BEGIN');
      
      // Log tenant deletion before deletion
      await client.query(
        'INSERT INTO tenant_audit_log (tenant_id, event_type, event_data) VALUES ($1, $2, $3)',
        [tenantId, 'TENANT_DELETED', JSON.stringify({ deleted_at: new Date() })]
      );
      
      // Delete tenant (cascade will handle related data)
      const result = await client.query(
        'DELETE FROM tenants WHERE id = $1 RETURNING name',
        [tenantId]
      );
      
      await client.query('COMMIT');
      return result.rows[0];
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }
  
  // Get system-wide tenant statistics
  static async getSystemStats() {
    const query = `
      SELECT 
        COUNT(*) as total_tenants,
        COUNT(CASE WHEN is_active = TRUE THEN 1 END) as active_tenants,
        COUNT(CASE WHEN created_at > NOW() - INTERVAL '30 days' THEN 1 END) as new_tenants_30d,
        COUNT(CASE WHEN created_at > NOW() - INTERVAL '7 days' THEN 1 END) as new_tenants_7d,
        COUNT(CASE WHEN created_at > NOW() - INTERVAL '1 day' THEN 1 END) as new_tenants_1d
      FROM tenants
    `;
    
    try {
      const result = await pool.query(query);
      return result.rows[0];
    } catch (error) {
      throw error;
    }
  }
  
  // Get tenant growth data for charts
  static async getTenantGrowth(days = 30) {
    const query = `
      SELECT 
        DATE(created_at) as date,
        COUNT(*) as new_tenants
      FROM tenants
      WHERE created_at >= NOW() - INTERVAL '${days} days'
      GROUP BY DATE(created_at)
      ORDER BY date ASC
    `;
    
    try {
      const result = await pool.query(query);
      return result.rows;
    } catch (error) {
      throw error;
    }
  }
  
  // Get top tenants by usage
  static async getTopTenants(metric = 'api_calls', limit = 10) {
    const validMetrics = ['api_calls', 'active_users', 'total_users'];
    const sortMetric = validMetrics.includes(metric) ? metric : 'api_calls';
    
    const query = `
      SELECT 
        t.id,
        t.name,
        t.subdomain,
        COALESCE(s.total_${sortMetric}, 0) as ${sortMetric}
      FROM tenants t
      LEFT JOIN (
        SELECT 
          tenant_id,
          SUM(api_calls) as total_api_calls,
          SUM(active_users) as total_active_users,
          MAX(active_users) as max_active_users
        FROM tenant_stats
        WHERE date >= NOW() - INTERVAL '30 days'
        GROUP BY tenant_id
      ) s ON t.id = s.tenant_id
      WHERE t.is_active = TRUE
      ORDER BY ${sortMetric} DESC
      LIMIT $1
    `;
    
    try {
      const result = await pool.query(query, [limit]);
      return result.rows;
    } catch (error) {
      throw error;
    }
  }
  
  // Get tenant's users
  static async getTenantUsers(tenantId, filters = {}) {
    const { limit = 50, offset = 0, search } = filters;
    
    let query = `
      SELECT 
        u.id, u.email, u.first_name, u.last_name, u.created_at,
        array_agg(r.name) as roles
      FROM users u
      LEFT JOIN user_roles ur ON u.id = ur.user_id
      LEFT JOIN roles r ON ur.role_id = r.id
      WHERE u.tenant_id = $1
    `;
    const values = [tenantId];
    
    if (search) {
      query += ` AND (u.email ILIKE $2 OR u.first_name ILIKE $2 OR u.last_name ILIKE $2)`;
      values.push(`%${search}%`);
    }
    
    query += ` GROUP BY u.id, u.email, u.first_name, u.last_name, u.created_at`;
    query += ` ORDER BY u.created_at DESC LIMIT $${values.length + 1} OFFSET $${values.length + 2}`;
    values.push(limit, offset);
    
    try {
      const result = await pool.query(query, values);
      return result.rows;
    } catch (error) {
      throw error;
    }
  }
}

module.exports = TenantAdmin;
