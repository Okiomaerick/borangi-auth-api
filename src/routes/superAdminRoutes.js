const express = require('express');
const router = express.Router();
const {
  // Authentication
  login,
  refreshToken,
  changePassword,
  forgotPassword,
  getProfile,
  updateProfile
} = require('../controllers/superAdminAuthController');

const {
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
} = require('../controllers/superAdminController');

const {
  authenticateAdminToken,
  requireSuperAdmin,
  requireAdminRole,
  validateAdminInput
} = require('../middleware/superAdmin');

// Authentication Routes (no auth required)
router.post('/auth/login', login);
router.post('/auth/forgot-password', forgotPassword);

// Protected Routes (require admin authentication)
router.use(authenticateAdminToken);

// Profile Management
router.get('/auth/profile', getProfile);
router.put('/auth/profile', validateAdminInput, updateProfile);
router.post('/auth/refresh-token', refreshToken);
router.put('/auth/change-password', validateAdminInput, changePassword);

// Dashboard Routes
router.get('/dashboard/stats', requireSuperAdmin, getDashboardStats);
router.get('/dashboard/health', requireSuperAdmin, getSystemHealth);

// Tenant Management Routes (super admin only)
router.get('/tenants', requireSuperAdmin, getAllTenants);
router.post('/tenants', requireSuperAdmin, validateAdminInput, createTenant);
router.get('/tenants/:id', requireSuperAdmin, getTenantDetails);
router.put('/tenants/:id/status', requireSuperAdmin, validateAdminInput, updateTenantStatus);
router.delete('/tenants/:id', requireSuperAdmin, deleteTenant);
router.get('/tenants/:id/users', requireSuperAdmin, getTenantUsers);
router.get('/tenants/:id/usage', requireSuperAdmin, getTenantUsage);

// Admin Management Routes (super admin only)
router.get('/admins', requireSuperAdmin, getAllAdmins);
router.post('/admins', requireSuperAdmin, validateAdminInput, createAdmin);
router.put('/admins/:id', requireSuperAdmin, validateAdminInput, updateAdmin);
router.delete('/admins/:id', requireSuperAdmin, deleteAdmin);

module.exports = router;
