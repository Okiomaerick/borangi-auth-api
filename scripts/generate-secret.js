#!/usr/bin/env node

const crypto = require('crypto');

/**
 * Generate a cryptographically secure random string for JWT secret
 * Uses Node.js built-in crypto module with 256 bits of entropy
 */

function generateSecureSecret(length = 64) {
  return crypto.randomBytes(length).toString('hex');
}

console.log('🔐 JWT Secret Generator');
console.log('====================');
console.log('');

// Generate 64-character hex string (256 bits of entropy)
const secret = generateSecureSecret(32); // 32 bytes = 64 hex chars
console.log('Generated JWT Secret:');
console.log(secret);
console.log('');

console.log('📋 Instructions:');
console.log('1. Copy the secret above');
console.log('2. Update your .env file with:');
console.log(`   JWT_SECRET=${secret}`);
console.log('3. Restart your server to apply changes');
console.log('');

console.log('⚠️  Security Notes:');
console.log('- Store this secret securely and never commit to version control');
console.log('- Use different secrets for development, staging, and production');
console.log('- Rotate secrets regularly (every 90 days recommended)');
console.log('- Use environment variables or secret management services');
console.log('');

console.log('🔒 Secret Strength:');
console.log('- Length: 64 characters (256 bits)');
console.log('- Algorithm: cryptographically secure random');
console.log('- Format: hexadecimal string');
