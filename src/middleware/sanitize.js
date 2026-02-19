/**
 * Input Sanitization Middleware
 * Prevents XSS attacks and normalizes user input
 */

// DOMPurify would be ideal, but for now we'll use basic sanitization
// In production, consider installing: npm install dompurify jsdom

const sanitizeString = (str) => {
  if (typeof str !== 'string') return str;
  
  return str
    // Remove potentially dangerous characters
    .replace(/[<>]/g, '')
    // Normalize whitespace
    .trim()
    // Remove control characters
    .replace(/[\x00-\x1F\x7F]/g, '')
    // Limit length to prevent DoS attacks
    .substring(0, 1000);
};

const sanitizeEmail = (email) => {
  if (!email || typeof email !== 'string') return email;
  
  // Basic email normalization
  const normalized = email.toLowerCase().trim();
  
  // Basic email format validation
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(normalized)) {
    return null; // Invalid email
  }
  
  return normalized;
};

const sanitizePassword = (password) => {
  // Passwords should not be sanitized too aggressively
  // Just remove control characters and limit length
  if (typeof password !== 'string') return password;
  
  return password
    .replace(/[\x00-\x1F\x7F]/g, '') // Remove control characters
    .substring(0, 128); // Limit length
};

const sanitizeName = (name) => {
  if (!name || typeof name !== 'string') return name;
  
  return name
    // Allow letters, numbers, spaces, hyphens, apostrophes
    .replace(/[^a-zA-Z0-9\s\-']/g, '')
    .trim()
    .substring(0, 100);
};

const sanitizeSubdomain = (subdomain) => {
  if (!subdomain || typeof subdomain !== 'string') return subdomain;
  
  return subdomain
    .toLowerCase()
    // Allow only letters, numbers, and hyphens
    .replace(/[^a-z0-9-]/g, '')
    // No leading or trailing hyphens
    .replace(/^[-]+|[-]+$/g, '')
    .substring(0, 63); // RFC 1035 limit
};

const sanitizeObject = (obj) => {
  if (!obj || typeof obj !== 'object') return obj;
  
  const sanitized = {};
  
  for (const [key, value] of Object.entries(obj)) {
    switch (key) {
      case 'email':
        sanitized[key] = sanitizeEmail(value);
        break;
      case 'password':
      case 'password_hash':
        sanitized[key] = sanitizePassword(value);
        break;
      case 'first_name':
      case 'last_name':
      case 'name':
        sanitized[key] = sanitizeName(value);
        break;
      case 'subdomain':
        sanitized[key] = sanitizeSubdomain(value);
        break;
      default:
        // For other fields, use basic string sanitization
        if (typeof value === 'string') {
          sanitized[key] = sanitizeString(value);
        } else {
          sanitized[key] = value;
        }
    }
  }
  
  return sanitized;
};

// Middleware to sanitize request body
const sanitizeBody = (req, res, next) => {
  try {
    if (req.body) {
      req.body = sanitizeObject(req.body);
    }
    
    if (req.params) {
      req.params = sanitizeObject(req.params);
    }
    
    if (req.query) {
      req.query = sanitizeObject(req.query);
    }
    
    next();
  } catch (error) {
    console.error('Sanitization error:', error);
    res.status(400).json({
      success: false,
      message: 'Invalid input data',
      error: 'SANITIZATION_ERROR'
    });
  }
};

// Middleware to validate sanitized data
const validateSanitizedData = (req, res, next) => {
  // Check if email was invalidated during sanitization
  if (req.body.email === null) {
    return res.status(400).json({
      success: false,
      message: 'Invalid email format',
      error: 'INVALID_EMAIL'
    });
  }
  
  // Check if required fields are empty after sanitization
  const requiredFields = ['email', 'password', 'first_name', 'last_name'];
  for (const field of requiredFields) {
    if (req.body[field] && req.body[field].trim() === '') {
      return res.status(400).json({
        success: false,
        message: `${field.replace('_', ' ')} is required`,
        error: 'MISSING_REQUIRED_FIELD'
      });
    }
  }
  
  next();
};

module.exports = {
  sanitizeBody,
  validateSanitizedData,
  sanitizeString,
  sanitizeEmail,
  sanitizePassword,
  sanitizeName,
  sanitizeSubdomain,
  sanitizeObject
};
