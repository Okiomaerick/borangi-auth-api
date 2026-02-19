// Email validation regex
const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Common weak passwords blacklist
const commonPasswords = [
  'password', '123456', '123456789', 'qwerty', 'abc123', 'password123',
  'admin', 'letmein', 'welcome', 'monkey', '1234567890', 'password1',
  '123123', '000000', 'iloveyou', '1234', '111111', '12345',
  'dragon', 'master', 'sunshine', 'princess', 'football', 'baseball'
];

// Enhanced password validation: min 8 chars, 1 uppercase, 1 lowercase, 1 number, 1 special char
const passwordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{8,}$/;

const validateEmail = (email) => {
  if (!email) {
    return { valid: false, message: 'Email is required' };
  }
  
  if (!emailRegex.test(email)) {
    return { valid: false, message: 'Invalid email format' };
  }
  
  return { valid: true };
};

const validatePassword = (password) => {
  if (!password) {
    return { valid: false, message: 'Password is required' };
  }
  
  if (password.length < 8) {
    return { valid: false, message: 'Password must be at least 8 characters long' };
  }
  
  if (password.length > 128) {
    return { valid: false, message: 'Password must be less than 128 characters' };
  }
  
  // Check for common weak passwords
  const lowerPassword = password.toLowerCase();
  if (commonPasswords.includes(lowerPassword)) {
    return { valid: false, message: 'Password is too common. Please choose a stronger password' };
  }
  
  // Check if password contains the word "password"
  if (lowerPassword.includes('password')) {
    return { valid: false, message: 'Password cannot contain the word "password"' };
  }
  
  // Enhanced password requirements
  if (!passwordRegex.test(password)) {
    return { valid: false, message: 'Password must contain at least 1 uppercase letter, 1 lowercase letter, 1 number, and 1 special character (@$!%*?&)' };
  }
  
  // Check for sequential characters
  const hasSequentialChars = (str) => {
    for (let i = 0; i < str.length - 2; i++) {
      const char1 = str.charCodeAt(i);
      const char2 = str.charCodeAt(i + 1);
      const char3 = str.charCodeAt(i + 2);
      
      if (char2 === char1 + 1 && char3 === char2 + 1) {
        return true;
      }
    }
    return false;
  };
  
  if (hasSequentialChars(password)) {
    return { valid: false, message: 'Password cannot contain sequential characters (e.g., "abc", "123")' };
  }
  
  return { valid: true };
};

const validateName = (name, fieldName) => {
  if (!name || name.trim().length === 0) {
    return { valid: false, message: `${fieldName} is required` };
  }
  
  if (name.length > 100) {
    return { valid: false, message: `${fieldName} must be less than 100 characters` };
  }
  
  return { valid: true };
};

const validateRegistration = (userData) => {
  const { email, password, first_name, last_name } = userData;
  const errors = [];
  
  // Validate email
  const emailValidation = validateEmail(email);
  if (!emailValidation.valid) {
    errors.push(emailValidation.message);
  }
  
  // Validate password
  const passwordValidation = validatePassword(password);
  if (!passwordValidation.valid) {
    errors.push(passwordValidation.message);
  }
  
  // Validate first name
  const firstNameValidation = validateName(first_name, 'First name');
  if (!firstNameValidation.valid) {
    errors.push(firstNameValidation.message);
  }
  
  // Validate last name
  const lastNameValidation = validateName(last_name, 'Last name');
  if (!lastNameValidation.valid) {
    errors.push(lastNameValidation.message);
  }
  
  return {
    isValid: errors.length === 0,
    errors
  };
};

const validateLogin = (userData) => {
  const { email, password } = userData;
  const errors = [];
  
  // Validate email
  const emailValidation = validateEmail(email);
  if (!emailValidation.valid) {
    errors.push(emailValidation.message);
  }
  
  // For login, just check if password exists (no format validation)
  if (!password) {
    errors.push('Password is required');
  }
  
  return {
    isValid: errors.length === 0,
    errors
  };
};

module.exports = {
  validateEmail,
  validatePassword,
  validateName,
  validateRegistration,
  validateLogin
};
