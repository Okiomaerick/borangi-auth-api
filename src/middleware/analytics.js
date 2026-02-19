const { pool } = require('../config/database');

/**
 * Analytics Middleware for tracking tenant usage
 */

// Track API calls per tenant
const trackApiCall = async (req, res, next) => {
  try {
    // Only track API calls, not static files
    if (req.path.startsWith('/api/') && req.tenant) {
      const tenantId = req.tenant.id;
      
      // Update tenant stats asynchronously (don't block request)
      updateTenantStats(tenantId, 'API_CALL').catch(error => {
        console.error('Analytics tracking error:', error);
      });
    }
    
    next();
  } catch (error) {
    console.error('Analytics middleware error:', error);
    next(); // Don't block requests on analytics errors
  }
};

// Track user login events
const trackUserLogin = async (req, res, next) => {
  try {
    if (req.tenant && req.user) {
      const tenantId = req.tenant.id;
      
      // Update login stats
      updateTenantStats(tenantId, 'USER_LOGIN').catch(error => {
        console.error('Login tracking error:', error);
      });
    }
    
    next();
  } catch (error) {
    console.error('Login tracking error:', error);
    next();
  }
};

// Track user registration events
const trackUserRegistration = async (req, res, next) => {
  try {
    // Track successful registrations
    const originalSend = res.send;
    res.send = function(data) {
      // Check if this was a successful registration
      if (res.statusCode === 201 && req.tenant) {
        const tenantId = req.tenant.id;
        
        updateTenantStats(tenantId, 'USER_REGISTRATION').catch(error => {
          console.error('Registration tracking error:', error);
        });
      }
      
      originalSend.call(this, data);
    };
    
    next();
  } catch (error) {
    console.error('Registration tracking error:', error);
    next();
  }
};

// Helper function to update tenant stats
const updateTenantStats = async (tenantId, eventType) => {
  const client = await pool.connect();
  
  try {
    await client.query('BEGIN');
    
    // Use the PostgreSQL function we created in the SQL schema
    await client.query('SELECT update_tenant_stats($1, $2)', [tenantId, eventType]);
    
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

// Get tenant usage statistics
const getTenantUsage = async (tenantId, dateRange = {}) => {
  const { start_date, end_date, granularity = 'daily' } = dateRange;
  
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
  
  // Adjust granularity
  if (granularity === 'weekly') {
    query = `
      SELECT 
        date_trunc('week', date) as week,
        SUM(api_calls) as api_calls,
        AVG(active_users) as active_users,
        SUM(new_users) as new_users,
        MAX(storage_used) as storage_used
      FROM tenant_stats
      WHERE tenant_id = $1
    `;
    
    if (start_date) {
      query += ` AND date >= $2`;
      values.push(start_date);
    }
    
    if (end_date) {
      query += ` AND date <= $3`;
      values.push(end_date);
    }
    
    query += ` GROUP BY date_trunc('week', date) ORDER BY week ASC`;
  } else if (granularity === 'monthly') {
    query = `
      SELECT 
        date_trunc('month', date) as month,
        SUM(api_calls) as api_calls,
        AVG(active_users) as active_users,
        SUM(new_users) as new_users,
        MAX(storage_used) as storage_used
      FROM tenant_stats
      WHERE tenant_id = $1
    `;
    
    if (start_date) {
      query += ` AND date >= $2`;
      values.push(start_date);
    }
    
    if (end_date) {
      query += ` AND date <= $3`;
      values.push(end_date);
    }
    
    query += ` GROUP BY date_trunc('month', date) ORDER BY month ASC`;
  } else {
    query += ` ORDER BY date ASC`;
  }
  
  try {
    const result = await pool.query(query, values);
    return result.rows;
  } catch (error) {
    throw error;
  }
};

// Get system-wide analytics
const getSystemAnalytics = async (dateRange = {}) => {
  const { start_date, end_date } = dateRange;
  
  let query = `
    SELECT 
      DATE(tal.created_at) as date,
      COUNT(*) as total_events,
      COUNT(CASE WHEN tal.event_type = 'TENANT_CREATED' THEN 1 END) as new_tenants,
      COUNT(CASE WHEN tal.event_type = 'TENANT_DELETED' THEN 1 END) as deleted_tenants,
      COUNT(CASE WHEN tal.event_type = 'TENANT_UPDATED' THEN 1 END) as updated_tenants
    FROM tenant_audit_log tal
    WHERE 1=1
  `;
  const values = [];
  
  if (start_date) {
    query += ` AND DATE(tal.created_at) >= $${values.length + 1}`;
    values.push(start_date);
  }
  
  if (end_date) {
    query += ` AND DATE(tal.created_at) <= $${values.length + 1}`;
    values.push(end_date);
  }
  
  query += ` GROUP BY DATE(tal.created_at) ORDER BY date DESC`;
  
  try {
    const result = await pool.query(query, values);
    return result.rows;
  } catch (error) {
    throw error;
  }
};

// Get API usage trends
const getApiUsageTrends = async (days = 30) => {
  const query = `
    SELECT 
      DATE(ts.created_at) as date,
      COUNT(*) as api_calls
    FROM tenant_stats ts
    WHERE ts.date >= NOW() - INTERVAL '${days} days'
    GROUP BY DATE(ts.date)
    ORDER BY date ASC
  `;
  
  try {
    const result = await pool.query(query);
    return result.rows;
  } catch (error) {
    throw error;
  }
};

// Get top active tenants
const getTopActiveTenants = async (metric = 'api_calls', days = 7, limit = 10) => {
  const validMetrics = ['api_calls', 'active_users', 'new_users'];
  const sortMetric = validMetrics.includes(metric) ? metric : 'api_calls';
  
  const query = `
    SELECT 
      t.id,
      t.name,
      t.subdomain,
      COALESCE(SUM(ts.${sortMetric}), 0) as ${sortMetric}
    FROM tenants t
    LEFT JOIN tenant_stats ts ON t.id = ts.tenant_id
      AND ts.date >= NOW() - INTERVAL '${days} days'
    WHERE t.is_active = TRUE
    GROUP BY t.id, t.name, t.subdomain
    ORDER BY ${sortMetric} DESC
    LIMIT $1
  `;
  
  try {
    const result = await pool.query(query, [limit]);
    return result.rows;
  } catch (error) {
    throw error;
  }
};

// Cleanup old analytics data
const cleanupOldAnalytics = async (daysToKeep = 365) => {
  const query = `
    DELETE FROM tenant_stats 
    WHERE date < NOW() - INTERVAL '${daysToKeep} days'
  `;
  
  try {
    const result = await pool.query(query);
    console.log(`🧹 Cleaned up ${result.rowCount} old analytics records`);
    return result.rowCount;
  } catch (error) {
    throw error;
  }
};

module.exports = {
  // Middleware
  trackApiCall,
  trackUserLogin,
  trackUserRegistration,
  
  // Analytics functions
  getTenantUsage,
  getSystemAnalytics,
  getApiUsageTrends,
  getTopActiveTenants,
  cleanupOldAnalytics
};
