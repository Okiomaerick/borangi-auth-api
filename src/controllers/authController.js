const User = require('../models/User');
const { validateRegistration, validateLogin } = require('../validations/authValidation');
const { generateToken } = require('../utils/tokenGenerator');
const { logLoginAttempt, logUserRegistration } = require('../utils/auditLogger');

const register = async (req, res) => {
  try {
    const { email, password, first_name, last_name, tenant_id } = req.body;
    
    // Get tenant from request (set by tenant middleware)
    const tenant = req.tenant;
    
    if (!tenant) {
      return res.status(400).json({
        success: false,
        message: 'Tenant information required'
      });
    }
    
    // Validate input data
    const validation = validateRegistration({ email, password, first_name, last_name });
    if (!validation.isValid) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: validation.errors
      });
    }
    
    // Check if user already exists in this tenant
    const existingUser = await User.findByEmail(email, tenant.id);
    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: 'User with this email already exists in this tenant'
      });
    }
    
    // Create new user (password is hashed in the User model)
    const newUser = await User.create({
      email,
      password,
      first_name,
      last_name,
      tenant_id: tenant.id
    });
    
    // Log successful registration
    await logUserRegistration(req, newUser.id, tenant.id, email);
    
    // Return success response (without password)
    res.status(201).json({
      success: true,
      message: 'User registered successfully',
      data: {
        id: newUser.id,
        email: newUser.email,
        first_name: newUser.first_name,
        last_name: newUser.last_name,
        tenant_id: newUser.tenant_id,
        created_at: newUser.created_at
      }
    });
    
  } catch (error) {
    console.error('Registration error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error during registration'
    });
  }
};

const login = async (req, res) => {
  try {
    const { email, password } = req.body;
    
    // Get tenant from request (set by tenant middleware)
    const tenant = req.tenant;
    
    if (!tenant) {
      return res.status(400).json({
        success: false,
        message: 'Tenant information required'
      });
    }
    
    // Validate input data
    const validation = validateLogin({ email, password });
    if (!validation.isValid) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: validation.errors
      });
    }
    
    // Find user by email within tenant
    const user = await User.findByEmail(email, tenant.id);
    if (!user) {
      // Log failed login attempt
      await logLoginAttempt(req, email, false, null, tenant.id, 'User not found');
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password'
      });
    }
    
    // Validate password
    const isValidPassword = await User.validatePassword(password, user.password_hash);
    if (!isValidPassword) {
      // Log failed login attempt
      await logLoginAttempt(req, email, false, user.id, tenant.id, 'Invalid password');
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password'
      });
    }
    
    // Log successful login
    await logLoginAttempt(req, email, true, user.id, tenant.id);
    
    // Generate JWT token with roles and permissions
    const token = await generateToken(user);
    
    // Return success response with token and user data
    res.json({
      success: true,
      message: 'Login successful',
      data: {
        token,
        user: {
          id: user.id,
          email: user.email,
          first_name: user.first_name,
          last_name: user.last_name,
          tenant_id: user.tenant_id
        },
        tenant: {
          id: tenant.id,
          name: tenant.name,
          subdomain: tenant.subdomain
        }
      }
    });
    
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error during login'
    });
  }
};

module.exports = {
  register,
  login
};
