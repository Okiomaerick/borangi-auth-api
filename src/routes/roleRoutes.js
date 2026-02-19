const express = require('express');
const router = express.Router();
const {
  // Role management
  getRoles,
  createRole,
  getRole,
  updateRole,
  deleteRole,
  assignPermission,
  removePermission,
  getPermissions,
  
  // User role management
  assignUserRole,
  removeUserRole,
  getUserRoles,
  getUserPermissions
} = require('../controllers/roleController');

// Role Management Routes

// Get all roles for tenant
router.get('/', getRoles);

// Create new role
router.post('/', createRole);

// Get specific role
router.get('/:id', getRole);

// Update role
router.put('/:id', updateRole);

// Delete role
router.delete('/:id', deleteRole);

// Permission Management for Roles

// Assign permission to role
router.post('/:id/permissions', assignPermission);

// Remove permission from role
router.delete('/:id/permissions/:permissionId', removePermission);

// Get all available permissions
router.get('/permissions/all', getPermissions);

// User Role Management Routes

// Assign role to user
router.post('/users/:userId/roles', assignUserRole);

// Remove role from user
router.delete('/users/:userId/roles/:roleId', removeUserRole);

// Get user's roles
router.get('/users/:userId/roles', getUserRoles);

// Get user's permissions
router.get('/users/:userId/permissions', getUserPermissions);

module.exports = router;
