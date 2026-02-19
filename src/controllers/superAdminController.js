const TenantAdmin = require('../models/TenantAdmin');
const SuperAdmin = require('../models/SuperAdmin');
const { logAdminAction } = require('../utils/auditLogger');

// Dashboard Overview

const getDashboardStats = async (req, res) => {
  try {
    // Get tenant statistics
    const tenantStats = await TenantAdmin.getSystemStats();
    
    // Get admin statistics
    const adminStats = await SuperAdmin.getStats();
    
    // Get recent activity
    const recentActivity = await getRecentActivity();
    
    // Get top tenants
    const topTenants = await TenantAdmin.getTopTenants('api_calls', 5);
    
    // Get tenant growth data
    const growthData = await TenantAdmin.getTenantGrowth(30);
    
    res.json({
      success: true,
      data: {
        overview: {
          total_tenants: tenantStats.total_tenants,
          active_tenants: tenantStats.active_tenants,
          new_tenants_30d: tenantStats.new_tenants_30d,
          new_tenants_7d: tenantStats.new_tenants_7d,
          new_tenants_1d: tenantStats.new_tenants_1d,
          total_admins: adminStats.total_admins,
          active_admins: adminStats.active_admins,
          recent_logins: adminStats.recent_logins
        },
        recent_activity: recentActivity,
        top_tenants: topTenants,
        growth_data: growthData
      }
    });
  } catch (error) {
    console.error('Dashboard stats error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

const getRecentActivity = async () => {
  const { pool } = require('../config/database');
  
  const query = `
    SELECT 
      tal.event_type,
      tal.event_data,
      tal.created_at,
      t.name as tenant_name
    FROM tenant_audit_log tal
    LEFT JOIN tenants t ON tal.tenant_id = t.id
    ORDER BY tal.created_at DESC
    LIMIT 10
  `;
  
  try {
    const result = await pool.query(query);
    return result.rows;
  } catch (error) {
    console.error('Recent activity error:', error);
    return [];
  }
};

const getSystemHealth = async (req, res) => {
  try {
    const { pool } = require('../config/database');
    
    // Check database health
    let dbHealth = 'unhealthy';
    let dbResponseTime = null;
    
    try {
      const start = Date.now();
      await pool.query('SELECT 1');
      dbResponseTime = Date.now() - start;
      dbHealth = dbResponseTime < 1000 ? 'healthy' : 'degraded';
    } catch (error) {
      dbHealth = 'unhealthy';
    }
    
    // Get system stats
    const memUsage = process.memoryUsage();
    const uptime = process.uptime();
    
    const healthData = {
      status: 'healthy',
      timestamp: new Date().toISOString(),
      database: {
        status: dbHealth,
        response_time: dbResponseTime
      },
      server: {
        uptime: Math.floor(uptime),
        memory_usage: {
          rss: Math.round(memUsage.rss / 1024 / 1024), // MB
          heap_used: Math.round(memUsage.heapUsed / 1024 / 1024), // MB
          heap_total: Math.round(memUsage.heapTotal / 1024 / 1024) // MB
        },
        node_version: process.version,
        platform: process.platform
      }
    };
    
    // Overall status based on components
    if (dbHealth === 'unhealthy') {
      healthData.status = 'unhealthy';
    } else if (dbHealth === 'degraded') {
      healthData.status = 'degraded';
    }
    
    res.json({
      success: true,
      data: healthData
    });
  } catch (error) {
    console.error('System health error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

// Tenant Management

const getAllTenants = async (req, res) => {
  try {
    const { 
      page = 1, 
      limit = 20, 
      search, 
      is_active, 
      sort_by = 'created_at',
      sort_order = 'DESC'
    } = req.query;
    
    const offset = (page - 1) * limit;
    
    const filters = {
      search,
      is_active: is_active !== undefined ? is_active === 'true' : undefined,
      limit: parseInt(limit),
      offset: parseInt(offset),
      sort_by,
      sort_order
    };
    
    const tenants = await TenantAdmin.getAllTenants(filters);
    
    // Get total count for pagination
    const totalCount = await TenantAdmin.getAllTenants({ 
      search, 
      is_active: is_active !== undefined ? is_active === 'true' : undefined,
      limit: null,
      offset: null
    });
    
    res.json({
      success: true,
      data: {
        tenants,
        pagination: {
          page: parseInt(page),
          limit: parseInt(limit),
          total: totalCount.length,
          pages: Math.ceil(totalCount.length / limit)
        }
      }
    });
  } catch (error) {
    console.error('Get tenants error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

const getTenantDetails = async (req, res) => {
  try {
    const { id } = req.params;
    
    const tenant = await TenantAdmin.getTenantDetails(id);
    if (!tenant) {
      return res.status(404).json({
        success: false,
        message: 'Tenant not found'
      });
    }
    
    res.json({
      success: true,
      data: tenant
    });
  } catch (error) {
    console.error('Get tenant details error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

const updateTenantStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { is_active } = req.body;
    
    if (typeof is_active !== 'boolean') {
      return res.status(400).json({
        success: false,
        message: 'is_active must be a boolean'
      });
    }
    
    const updatedTenant = await TenantAdmin.updateTenantStatus(id, is_active);
    if (!updatedTenant) {
      return res.status(404).json({
        success: false,
        message: 'Tenant not found'
      });
    }
    
    // Log status change
    await logAdminAction(req, 'TENANT_STATUS_UPDATE', {
      tenant_id: parseInt(id),
      new_status: is_active,
      tenant_name: updatedTenant.name
    });
    
    res.json({
      success: true,
      message: `Tenant ${is_active ? 'activated' : 'suspended'} successfully`,
      data: updatedTenant
    });
  } catch (error) {
    console.error('Update tenant status error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

const deleteTenant = async (req, res) => {
  try {
    const { id } = req.params;
    
    // Get tenant details before deletion for logging
    const tenant = await TenantAdmin.getTenantDetails(id);
    if (!tenant) {
      return res.status(404).json({
        success: false,
        message: 'Tenant not found'
      });
    }
    
    const deletedTenant = await TenantAdmin.deleteTenant(id);
    
    // Log tenant deletion
    await logAdminAction(req, 'TENANT_DELETE', {
      tenant_id: parseInt(id),
      tenant_name: deletedTenant.name,
      tenant_subdomain: deletedTenant.subdomain
    });
    
    res.json({
      success: true,
      message: 'Tenant deleted successfully',
      data: {
        id: parseInt(id),
        name: deletedTenant.name
      }
    });
  } catch (error) {
    console.error('Delete tenant error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

const createTenant = async (req, res) => {
  try {
    const {
      name,
      subdomain,
      admin_email,
      admin_password,
      admin_first_name,
      admin_last_name,
      plan = 'free',
      description,
      send_welcome_email = true
    } = req.body;
    
    // Validation
    if (!name || !subdomain || !admin_email || !admin_password || !admin_first_name || !admin_last_name) {
      return res.status(400).json({
        success: false,
        message: 'All required fields must be provided'
      });
    }
    
    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(admin_email)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid admin email format'
      });
    }
    
    // Validate subdomain format (letters, numbers, hyphens only)
    const subdomainRegex = /^[a-zA-Z0-9-]+$/;
    if (!subdomainRegex.test(subdomain)) {
      return res.status(400).json({
        success: false,
        message: 'Subdomain must contain only letters, numbers, and hyphens'
      });
    }
    
    // Check if subdomain is already taken
    const { pool } = require('../config/database');
    const existingTenant = await pool.query(
      'SELECT id FROM tenants WHERE subdomain = $1',
      [subdomain]
    );
    
    if (existingTenant.rows.length > 0) {
      return res.status(409).json({
        success: false,
        message: 'Subdomain is already taken'
      });
    }
    
    // Create tenant with admin user
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      
      // Insert tenant
      const tenantResult = await client.query(`
        INSERT INTO tenants (name, subdomain, is_active, created_at, updated_at)
        VALUES ($1, $2, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
        RETURNING id, name, subdomain, is_active, created_at
      `, [name, subdomain]);
      
      const tenantId = tenantResult.rows[0].id;
      
      // Insert admin user for the tenant
      const bcrypt = require('bcrypt');
      const passwordHash = await bcrypt.hash(admin_password, 12);
      
      await client.query(`
        INSERT INTO users (tenant_id, email, password_hash, first_name, last_name, is_active, created_at)
        VALUES ($1, $2, $3, $4, $5, true, CURRENT_TIMESTAMP)
        RETURNING id, email, first_name, last_name, tenant_id
      `, [tenantId, admin_email, passwordHash, admin_first_name, admin_last_name]);
      
      // Log tenant creation
      await logAdminAction(req, 'TENANT_CREATE', {
        tenant_id: tenantId,
        tenant_name: name,
        tenant_subdomain: subdomain,
        admin_email: admin_email,
        plan: plan
      });
      
      await client.query('COMMIT');
      
      // TODO: Send welcome email if send_welcome_email is true
      
      res.status(201).json({
        success: true,
        message: 'Tenant created successfully',
        data: {
          id: tenantId,
          name,
          subdomain,
          admin_email,
          plan,
          is_active: true,
          created_at: new Date().toISOString()
        }
      });
      
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
    
  } catch (error) {
    console.error('Create tenant error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

const getTenantUsers = async (req, res) => {
  try {
    const { id } = req.params;
    const { page = 1, limit = 20, search } = req.query;
    
    const offset = (page - 1) * limit;
    
    const filters = {
      limit: parseInt(limit),
      offset: parseInt(offset),
      search
    };
    
    const users = await TenantAdmin.getTenantUsers(id, filters);
    
    res.json({
      success: true,
      data: {
        users,
        pagination: {
          page: parseInt(page),
          limit: parseInt(limit),
          total: users.length,
          pages: Math.ceil(users.length / limit)
        }
      }
    });
  } catch (error) {
    console.error('Get tenant users error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

const getTenantUsage = async (req, res) => {
  try {
    const { id } = req.params;
    const { start_date, end_date } = req.query;
    
    const usage = await TenantAdmin.getTenantStats(id, { start_date, end_date });
    
    res.json({
      success: true,
      data: usage
    });
  } catch (error) {
    console.error('Get tenant usage error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

// Admin Management

const getAllAdmins = async (req, res) => {
  try {
    const { role, is_active, page = 1, limit = 20 } = req.query;
    
    const filters = {
      role,
      is_active: is_active !== undefined ? is_active === 'true' : undefined,
      limit: parseInt(limit),
      offset: (page - 1) * parseInt(limit)
    };
    
    const admins = await SuperAdmin.getAllAdmins(filters);
    
    res.json({
      success: true,
      data: {
        admins,
        pagination: {
          page: parseInt(page),
          limit: parseInt(limit),
          total: admins.length,
          pages: Math.ceil(admins.length / limit)
        }
      }
    });
  } catch (error) {
    console.error('Get admins error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

const createAdmin = async (req, res) => {
  try {
    const { email, password, first_name, last_name, role = 'support' } = req.body;
    
    // Validation
    if (!email || !password || !first_name || !last_name) {
      return res.status(400).json({
        success: false,
        message: 'All fields are required'
      });
    }
    
    if (!['support', 'billing'].includes(role)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid role. Must be support or billing'
      });
    }
    
    const newAdmin = await SuperAdmin.create({
      email,
      password,
      first_name,
      last_name,
      role
    });
    
    // Log admin creation
    await logAdminAction(req, 'ADMIN_CREATE', {
      new_admin_id: newAdmin.id,
      new_admin_email: newAdmin.email,
      new_admin_role: newAdmin.role
    });
    
    res.status(201).json({
      success: true,
      message: 'Admin created successfully',
      data: newAdmin
    });
  } catch (error) {
    console.error('Create admin error:', error);
    if (error.code === '23505') { // Unique constraint violation
      return res.status(409).json({
        success: false,
        message: 'Email already exists'
      });
    }
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

const updateAdmin = async (req, res) => {
  try {
    const { id } = req.params;
    const { first_name, last_name, role, is_active } = req.body;
    
    const updatedAdmin = await SuperAdmin.update(id, {
      first_name,
      last_name,
      role,
      is_active
    });
    
    if (!updatedAdmin) {
      return res.status(404).json({
        success: false,
        message: 'Admin not found'
      });
    }
    
    // Log admin update
    await logAdminAction(req, 'ADMIN_UPDATE', {
      admin_id: parseInt(id),
      updated_fields: { first_name, last_name, role, is_active }
    });
    
    res.json({
      success: true,
      message: 'Admin updated successfully',
      data: updatedAdmin
    });
  } catch (error) {
    console.error('Update admin error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

const deleteAdmin = async (req, res) => {
  try {
    const { id } = req.params;
    
    // Prevent self-deletion
    if (parseInt(id) === req.admin.id) {
      return res.status(400).json({
        success: false,
        message: 'Cannot delete your own account'
      });
    }
    
    const deleted = await SuperAdmin.delete(id);
    
    if (!deleted) {
      return res.status(404).json({
        success: false,
        message: 'Admin not found or cannot be deleted'
      });
    }
    
    // Log admin deletion
    await logAdminAction(req, 'ADMIN_DELETE', {
      deleted_admin_id: parseInt(id)
    });
    
    res.json({
      success: true,
      message: 'Admin deleted successfully'
    });
  } catch (error) {
    console.error('Delete admin error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

module.exports = {
  // Dashboard
  getDashboardStats,
  getSystemHealth,
  
  // Tenant Management
  getAllTenants,
  createTenant,
  getTenantDetails,
  updateTenantStatus,
  deleteTenant,
  getTenantUsers,
  getTenantUsage,
  
  // Admin Management
  getAllAdmins,
  createAdmin,
  updateAdmin,
  deleteAdmin
};
