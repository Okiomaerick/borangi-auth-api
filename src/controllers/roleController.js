const Role = require('../models/Role');
const Permission = require('../models/Permission');
const User = require('../models/User');
const { logAdminAction } = require('../utils/auditLogger');

// Role Management Controllers

const getRoles = async (req, res) => {
  try {
    const { tenant_id } = req.tenant;
    const roles = await Role.findByTenant(tenant_id);
    
    res.json({
      success: true,
      data: roles
    });
  } catch (error) {
    console.error('Get roles error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

const createRole = async (req, res) => {
  try {
    const { name, description } = req.body;
    const { tenant_id } = req.tenant;
    
    // Validation
    if (!name || name.trim() === '') {
      return res.status(400).json({
        success: false,
        message: 'Role name is required'
      });
    }
    
    // Check if role name already exists
    const nameExists = await Role.nameExists(name, tenant_id);
    if (nameExists) {
      return res.status(409).json({
        success: false,
        message: 'Role name already exists'
      });
    }
    
    const newRole = await Role.create({
      name: name.trim(),
      description: description || '',
      tenant_id
    });
    
    // Log role creation
    await logAdminAction(req, 'ROLE_CREATE', {
      role_id: newRole.id,
      role_name: newRole.name
    });
    
    res.status(201).json({
      success: true,
      message: 'Role created successfully',
      data: newRole
    });
  } catch (error) {
    console.error('Create role error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

const getRole = async (req, res) => {
  try {
    const { id } = req.params;
    const role = await Role.findById(id);
    
    if (!role) {
      return res.status(404).json({
        success: false,
        message: 'Role not found'
      });
    }
    
    // Ensure user can only view roles from their tenant
    if (role.tenant_id !== req.tenant.tenant_id) {
      return res.status(403).json({
        success: false,
        message: 'Access denied'
      });
    }
    
    res.json({
      success: true,
      data: role
    });
  } catch (error) {
    console.error('Get role error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

const updateRole = async (req, res) => {
  try {
    const { id } = req.params;
    const { name, description } = req.body;
    const { tenant_id } = req.tenant;
    
    // Validation
    if (!name || name.trim() === '') {
      return res.status(400).json({
        success: false,
        message: 'Role name is required'
      });
    }
    
    // Check if role exists and belongs to tenant
    const existingRole = await Role.findById(id);
    if (!existingRole || existingRole.tenant_id !== tenant_id) {
      return res.status(404).json({
        success: false,
        message: 'Role not found'
      });
    }
    
    // Check if new name conflicts with existing roles
    const nameExists = await Role.nameExists(name, tenant_id, id);
    if (nameExists) {
      return res.status(409).json({
        success: false,
        message: 'Role name already exists'
      });
    }
    
    const updatedRole = await Role.update(id, {
      name: name.trim(),
      description: description || ''
    });
    
    if (!updatedRole) {
      return res.status(400).json({
        success: false,
        message: 'Cannot update system roles'
      });
    }
    
    // Log role update
    await logAdminAction(req, 'ROLE_UPDATE', {
      role_id: updatedRole.id,
      role_name: updatedRole.name
    });
    
    res.json({
      success: true,
      message: 'Role updated successfully',
      data: updatedRole
    });
  } catch (error) {
    console.error('Update role error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

const deleteRole = async (req, res) => {
  try {
    const { id } = req.params;
    const { tenant_id } = req.tenant;
    
    // Check if role exists and belongs to tenant
    const existingRole = await Role.findById(id);
    if (!existingRole || existingRole.tenant_id !== tenant_id) {
      return res.status(404).json({
        success: false,
        message: 'Role not found'
      });
    }
    
    const deleted = await Role.delete(id);
    
    if (!deleted) {
      return res.status(400).json({
        success: false,
        message: 'Cannot delete system roles'
      });
    }
    
    // Log role deletion
    await logAdminAction(req, 'ROLE_DELETE', {
      role_id: existingRole.id,
      role_name: existingRole.name
    });
    
    res.json({
      success: true,
      message: 'Role deleted successfully'
    });
  } catch (error) {
    console.error('Delete role error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

// Permission Management for Roles

const assignPermission = async (req, res) => {
  try {
    const { id } = req.params;
    const { permission_id } = req.body;
    const { tenant_id } = req.tenant;
    
    // Check if role exists and belongs to tenant
    const role = await Role.findById(id);
    if (!role || role.tenant_id !== tenant_id) {
      return res.status(404).json({
        success: false,
        message: 'Role not found'
      });
    }
    
    const assignment = await Role.assignPermission(id, permission_id);
    
    if (!assignment) {
      return res.status(409).json({
        success: false,
        message: 'Permission already assigned to role'
      });
    }
    
    // Log permission assignment
    await logAdminAction(req, 'ROLE_PERMISSION_ASSIGN', {
      role_id: id,
      permission_id,
      role_name: role.name
    });
    
    res.status(201).json({
      success: true,
      message: 'Permission assigned to role successfully',
      data: assignment
    });
  } catch (error) {
    console.error('Assign permission error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

const removePermission = async (req, res) => {
  try {
    const { id, permissionId } = req.params;
    const { tenant_id } = req.tenant;
    
    // Check if role exists and belongs to tenant
    const role = await Role.findById(id);
    if (!role || role.tenant_id !== tenant_id) {
      return res.status(404).json({
        success: false,
        message: 'Role not found'
      });
    }
    
    const removal = await Role.removePermission(id, permissionId);
    
    if (!removal) {
      return res.status(404).json({
        success: false,
        message: 'Permission not found on role'
      });
    }
    
    // Log permission removal
    await logAdminAction(req, 'ROLE_PERMISSION_REMOVE', {
      role_id: id,
      permission_id,
      role_name: role.name
    });
    
    res.json({
      success: true,
      message: 'Permission removed from role successfully',
      data: removal
    });
  } catch (error) {
    console.error('Remove permission error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

// User Role Management

const assignUserRole = async (req, res) => {
  try {
    const { userId } = req.params;
    const { role_id } = req.body;
    const { tenant_id } = req.tenant;
    const assignedBy = req.user.id;
    
    // Check if user exists and belongs to tenant
    const user = await User.findById(userId, tenant_id);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }
    
    // Check if role exists and belongs to tenant
    const role = await Role.findById(role_id);
    if (!role || role.tenant_id !== tenant_id) {
      return res.status(404).json({
        success: false,
        message: 'Role not found'
      });
    }
    
    const assignment = await User.assignRole(userId, role_id, assignedBy);
    
    if (!assignment) {
      return res.status(409).json({
        success: false,
        message: 'User already has this role'
      });
    }
    
    // Log role assignment
    await logAdminAction(req, 'USER_ROLE_ASSIGN', {
      user_id: userId,
      role_id,
      user_email: user.email,
      role_name: role.name
    });
    
    res.status(201).json({
      success: true,
      message: 'Role assigned to user successfully',
      data: assignment
    });
  } catch (error) {
    console.error('Assign user role error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

const removeUserRole = async (req, res) => {
  try {
    const { userId, roleId } = req.params;
    const { tenant_id } = req.tenant;
    
    // Check if user exists and belongs to tenant
    const user = await User.findById(userId, tenant_id);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }
    
    const removal = await User.removeRole(userId, roleId);
    
    if (!removal) {
      return res.status(404).json({
        success: false,
        message: 'Role assignment not found'
      });
    }
    
    // Log role removal
    await logAdminAction(req, 'USER_ROLE_REMOVE', {
      user_id: userId,
      role_id: roleId,
      user_email: user.email
    });
    
    res.json({
      success: true,
      message: 'Role removed from user successfully',
      data: removal
    });
  } catch (error) {
    console.error('Remove user role error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

const getUserRoles = async (req, res) => {
  try {
    const { userId } = req.params;
    const { tenant_id } = req.tenant;
    
    // Check if user exists and belongs to tenant
    const user = await User.findById(userId, tenant_id);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }
    
    const roles = await User.getRoles(userId);
    
    res.json({
      success: true,
      data: roles
    });
  } catch (error) {
    console.error('Get user roles error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

const getUserPermissions = async (req, res) => {
  try {
    const { userId } = req.params;
    const { tenant_id } = req.tenant;
    
    // Check if user exists and belongs to tenant
    const user = await User.findById(userId, tenant_id);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }
    
    const permissions = await User.getPermissions(userId);
    
    res.json({
      success: true,
      data: permissions
    });
  } catch (error) {
    console.error('Get user permissions error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

// Get all available permissions
const getPermissions = async (req, res) => {
  try {
    const permissions = await Permission.getAll();
    
    res.json({
      success: true,
      data: permissions
    });
  } catch (error) {
    console.error('Get permissions error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

module.exports = {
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
};
