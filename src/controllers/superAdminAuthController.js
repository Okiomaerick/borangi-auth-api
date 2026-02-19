const SuperAdmin = require('../models/SuperAdmin');
const { generateAdminToken } = require('../utils/adminTokenGenerator');
const { logAdminAction } = require('../utils/auditLogger');

const login = async (req, res) => {
  try {
    const { email, password } = req.body;
    
    // Validation
    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: 'Email and password are required'
      });
    }
    
    // Find admin by email
    const admin = await SuperAdmin.findByEmail(email);
    if (!admin) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password'
      });
    }
    
    // Validate password
    const isValidPassword = await SuperAdmin.validatePassword(password, admin.password_hash);
    if (!isValidPassword) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password'
      });
    }
    
    // Update last login
    await SuperAdmin.updateLastLogin(admin.id);
    
    // Generate JWT token
    const token = generateAdminToken(admin);
    
    // Log successful login
    await logAdminAction(req, 'ADMIN_LOGIN', {
      admin_id: admin.id,
      admin_email: admin.email,
      admin_role: admin.role
    });
    
    res.json({
      success: true,
      message: 'Login successful',
      data: {
        token,
        admin: {
          id: admin.id,
          email: admin.email,
          first_name: admin.first_name,
          last_name: admin.last_name,
          role: admin.role,
          last_login: admin.last_login
        }
      }
    });
  } catch (error) {
    console.error('Super admin login error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

const refreshToken = async (req, res) => {
  try {
    const admin = req.admin; // From admin middleware
    
    // Generate new token
    const token = generateAdminToken(admin);
    
    res.json({
      success: true,
      message: 'Token refreshed successfully',
      data: { token }
    });
  } catch (error) {
    console.error('Token refresh error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

const changePassword = async (req, res) => {
  try {
    const { current_password, new_password, confirm_password } = req.body;
    const admin = req.admin;
    
    // Validation
    if (!current_password || !new_password || !confirm_password) {
      return res.status(400).json({
        success: false,
        message: 'All password fields are required'
      });
    }
    
    if (new_password !== confirm_password) {
      return res.status(400).json({
        success: false,
        message: 'New passwords do not match'
      });
    }
    
    if (new_password.length < 8) {
      return res.status(400).json({
        success: false,
        message: 'Password must be at least 8 characters long'
      });
    }
    
    // Get current admin data to verify current password
    const currentAdmin = await SuperAdmin.findById(admin.id);
    if (!currentAdmin) {
      return res.status(404).json({
        success: false,
        message: 'Admin not found'
      });
    }
    
    // Verify current password
    const isValidCurrentPassword = await SuperAdmin.validatePassword(
      current_password, 
      currentAdmin.password_hash
    );
    
    if (!isValidCurrentPassword) {
      return res.status(401).json({
        success: false,
        message: 'Current password is incorrect'
      });
    }
    
    // Update password
    await SuperAdmin.changePassword(admin.id, new_password);
    
    // Log password change
    await logAdminAction(req, 'ADMIN_PASSWORD_CHANGE', {
      admin_id: admin.id,
      admin_email: admin.email
    });
    
    res.json({
      success: true,
      message: 'Password changed successfully'
    });
  } catch (error) {
    console.error('Password change error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

const forgotPassword = async (req, res) => {
  try {
    const { email } = req.body;
    
    if (!email) {
      return res.status(400).json({
        success: false,
        message: 'Email is required'
      });
    }
    
    // Find admin by email
    const admin = await SuperAdmin.findByEmail(email);
    if (!admin) {
      // Don't reveal if email exists for security
      return res.json({
        success: true,
        message: 'If the email exists, a reset link has been sent'
      });
    }
    
    // TODO: Implement actual email sending with reset token
    // For now, just log the request
    await logAdminAction(req, 'ADMIN_PASSWORD_RESET_REQUEST', {
      admin_id: admin.id,
      admin_email: admin.email
    });
    
    res.json({
      success: true,
      message: 'If the email exists, a reset link has been sent'
    });
  } catch (error) {
    console.error('Forgot password error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

const getProfile = async (req, res) => {
  try {
    const admin = req.admin;
    
    // Get fresh admin data
    const adminData = await SuperAdmin.findById(admin.id);
    if (!adminData) {
      return res.status(404).json({
        success: false,
        message: 'Admin not found'
      });
    }
    
    res.json({
      success: true,
      data: adminData
    });
  } catch (error) {
    console.error('Get profile error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

const updateProfile = async (req, res) => {
  try {
    const { first_name, last_name } = req.body;
    const admin = req.admin;
    
    // Validation
    if (!first_name || !last_name) {
      return res.status(400).json({
        success: false,
        message: 'First name and last name are required'
      });
    }
    
    // Update admin profile
    const updatedAdmin = await SuperAdmin.update(admin.id, {
      first_name,
      last_name
    });
    
    if (!updatedAdmin) {
      return res.status(404).json({
        success: false,
        message: 'Admin not found'
      });
    }
    
    // Log profile update
    await logAdminAction(req, 'ADMIN_PROFILE_UPDATE', {
      admin_id: admin.id,
      admin_email: admin.email
    });
    
    res.json({
      success: true,
      message: 'Profile updated successfully',
      data: updatedAdmin
    });
  } catch (error) {
    console.error('Update profile error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

module.exports = {
  login,
  refreshToken,
  changePassword,
  forgotPassword,
  getProfile,
  updateProfile
};
