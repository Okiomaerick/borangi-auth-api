const { pool } = require('../config/database');

/**
 * Security Audit Logger
 * Logs security events for monitoring and compliance
 */

// Create audit logs table if it doesn't exist
const createAuditTable = async () => {
  // First create the ENUM type for event types
  const createEnumQuery = `
    CREATE TYPE audit_event_type AS ENUM (
      'LOGIN_ATTEMPT',
      'USER_REGISTRATION',
      'PASSWORD_CHANGE',
      'TENANT_REGISTRATION',
      'TOKEN_VALIDATION',
      'SUSPICIOUS_ACTIVITY',
      'ADMIN_ACTION',
      'ROLE_CHANGE',
      'PERMISSION_CHANGE',
      'USER_ROLE_CHANGE'
    )
  `;
  
  const createTableQuery = `
    CREATE TABLE IF NOT EXISTS audit_logs (
      id SERIAL PRIMARY KEY,
      event_type audit_event_type NOT NULL,
      user_id INTEGER REFERENCES users(id),
      tenant_id INTEGER REFERENCES tenants(id),
      ip_address INET,
      user_agent TEXT,
      details JSONB,
      success BOOLEAN DEFAULT false,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `;
  
  const createIndexesQuery = `
    CREATE INDEX IF NOT EXISTS idx_audit_event_type ON audit_logs (event_type);
    CREATE INDEX IF NOT EXISTS idx_audit_user_id ON audit_logs (user_id);
    CREATE INDEX IF NOT EXISTS idx_audit_tenant_id ON audit_logs (tenant_id);
    CREATE INDEX IF NOT EXISTS idx_audit_created_at ON audit_logs (created_at);
  `;
  
  try {
    // Create ENUM type first (ignore if exists)
    await pool.query(createEnumQuery).catch(() => {});
    // Then create table
    await pool.query(createTableQuery);
    // Create indexes
    await pool.query(createIndexesQuery);
    console.log('Audit logs table ready');
  } catch (error) {
    console.error('Error creating audit table:', error);
  }
};

// Initialize audit table on startup
createAuditTable();

const logAuditEvent = async (eventType, data = {}) => {
  const {
    userId,
    tenantId,
    ipAddress,
    userAgent,
    details = {},
    success = false
  } = data;

  try {
    const query = `
      INSERT INTO audit_logs (event_type, user_id, tenant_id, ip_address, user_agent, details, success)
      VALUES ($1, $2, $3, $4, $5, $6, $7)
      RETURNING id, created_at
    `;

    const values = [
      eventType,
      userId || null,
      tenantId || null,
      ipAddress || null,
      userAgent || null,
      JSON.stringify(details),
      success
    ];

    const result = await pool.query(query, values);
    
    // Log to console for development
    if (process.env.NODE_ENV === 'development') {
      console.log(`🔍 AUDIT: ${eventType}`, {
        id: result.rows[0].id,
        userId,
        tenantId,
        ipAddress,
        success,
        timestamp: result.rows[0].created_at
      });
    }

    return result.rows[0];
  } catch (error) {
    console.error('Audit logging error:', error);
    // Don't throw error to avoid breaking main application flow
  }
};

// Specific audit event functions
const logLoginAttempt = async (req, email, success, userId = null, tenantId = null, reason = null) => {
  await logAuditEvent('LOGIN_ATTEMPT', {
    userId,
    tenantId,
    ipAddress: req.ip,
    userAgent: req.get('User-Agent'),
    details: {
      email,
      reason,
      endpoint: '/api/v1/auth/login'
    },
    success
  });
};

const logUserRegistration = async (req, userId, tenantId, email) => {
  await logAuditEvent('USER_REGISTRATION', {
    userId,
    tenantId,
    ipAddress: req.ip,
    userAgent: req.get('User-Agent'),
    details: {
      email,
      endpoint: '/api/v1/auth/register'
    },
    success: true
  });
};

const logPasswordChange = async (req, userId, tenantId) => {
  await logAuditEvent('PASSWORD_CHANGE', {
    userId,
    tenantId,
    ipAddress: req.ip,
    userAgent: req.get('User-Agent'),
    details: {
      endpoint: '/api/v1/auth/change-password'
    },
    success: true
  });
};

const logTenantRegistration = async (req, tenantId, name, subdomain) => {
  await logAuditEvent('TENANT_REGISTRATION', {
    tenantId,
    ipAddress: req.ip,
    userAgent: req.get('User-Agent'),
    details: {
      name,
      subdomain,
      endpoint: '/api/v1/tenants/register'
    },
    success: true
  });
};

const logTokenValidation = async (req, success, reason = null) => {
  await logAuditEvent('TOKEN_VALIDATION', {
    userId: req.user?.id || null,
    tenantId: req.tenant?.id || null,
    ipAddress: req.ip,
    userAgent: req.get('User-Agent'),
    details: {
      reason,
      endpoint: req.path
    },
    success
  });
};

const logSuspiciousActivity = async (req, eventType, details) => {
  await logAuditEvent('SUSPICIOUS_ACTIVITY', {
    userId: req.user?.id || null,
    tenantId: req.tenant?.id || null,
    ipAddress: req.ip,
    userAgent: req.get('User-Agent'),
    details: {
      ...details,
      endpoint: req.path,
      method: req.method
    },
    success: false
  });
};

const logAdminAction = async (req, action, details) => {
  await logAuditEvent('ADMIN_ACTION', {
    userId: req.user?.id || null,
    tenantId: req.tenant?.id || null,
    ipAddress: req.ip,
    userAgent: req.get('User-Agent'),
    details: {
      action,
      ...details,
      endpoint: req.path
    },
    success: true
  });
};

const logRoleChange = async (req, action, details) => {
  await logAuditEvent('ROLE_CHANGE', {
    userId: req.user?.id || null,
    tenantId: req.tenant?.id || null,
    ipAddress: req.ip,
    userAgent: req.get('User-Agent'),
    details: {
      action,
      ...details,
      endpoint: req.path
    },
    success: true
  });
};

const logPermissionChange = async (req, action, details) => {
  await logAuditEvent('PERMISSION_CHANGE', {
    userId: req.user?.id || null,
    tenantId: req.tenant?.id || null,
    ipAddress: req.ip,
    userAgent: req.get('User-Agent'),
    details: {
      action,
      ...details,
      endpoint: req.path
    },
    success: true
  });
};

const logUserRoleChange = async (req, action, details) => {
  await logAuditEvent('USER_ROLE_CHANGE', {
    userId: req.user?.id || null,
    tenantId: req.tenant?.id || null,
    ipAddress: req.ip,
    userAgent: req.get('User-Agent'),
    details: {
      action,
      ...details,
      endpoint: req.path
    },
    success: true
  });
};

// Get audit logs (for admin dashboard)
const getAuditLogs = async (filters = {}) => {
  const {
    eventType,
    userId,
    tenantId,
    limit = 100,
    offset = 0,
    startDate,
    endDate
  } = filters;

  let query = `
    SELECT al.*, u.email as user_email, t.name as tenant_name
    FROM audit_logs al
    LEFT JOIN users u ON al.user_id = u.id
    LEFT JOIN tenants t ON al.tenant_id = t.id
    WHERE 1=1
  `;
  
  const values = [];
  let paramIndex = 1;

  if (eventType) {
    query += ` AND al.event_type = $${paramIndex++}`;
    values.push(eventType);
  }

  if (userId) {
    query += ` AND al.user_id = $${paramIndex++}`;
    values.push(userId);
  }

  if (tenantId) {
    query += ` AND al.tenant_id = $${paramIndex++}`;
    values.push(tenantId);
  }

  if (startDate) {
    query += ` AND al.created_at >= $${paramIndex++}`;
    values.push(startDate);
  }

  if (endDate) {
    query += ` AND al.created_at <= $${paramIndex++}`;
    values.push(endDate);
  }

  query += ` ORDER BY al.created_at DESC LIMIT $${paramIndex++} OFFSET $${paramIndex++}`;
  values.push(limit, offset);

  try {
    const result = await pool.query(query, values);
    return result.rows;
  } catch (error) {
    console.error('Error fetching audit logs:', error);
    throw error;
  }
};

// Cleanup old audit logs (for maintenance)
const cleanupOldLogs = async (daysToKeep = 90) => {
  const query = `
    DELETE FROM audit_logs 
    WHERE created_at < NOW() - INTERVAL '${daysToKeep} days'
  `;

  try {
    const result = await pool.query(query);
    console.log(`🧹 Cleaned up ${result.rowCount} old audit logs`);
    return result.rowCount;
  } catch (error) {
    console.error('Error cleaning up audit logs:', error);
    throw error;
  }
};

module.exports = {
  logAuditEvent,
  logLoginAttempt,
  logUserRegistration,
  logPasswordChange,
  logTenantRegistration,
  logTokenValidation,
  logSuspiciousActivity,
  logAdminAction,
  logRoleChange,
  logPermissionChange,
  logUserRoleChange,
  getAuditLogs,
  cleanupOldLogs
};
