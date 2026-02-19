const rateLimit = require('express-rate-limit');
const helmet = require('helmet');
const cors = require('cors');

/**
 * Security Middleware Configuration
 * Provides rate limiting, CORS, and security headers
 */

// Parse CORS origins from environment variable
const parseCorsOrigins = () => {
  const origins = process.env.CORS_ORIGINS;
  if (!origins) return ['http://localhost:3000'];
  
  return origins.split(',').map(origin => origin.trim());
};

// Custom rate limiter factory
const createRateLimiter = (windowMs, max, message) => {
  return rateLimit({
    windowMs,
    max,
    message: {
      success: false,
      message: message || 'Too many requests, please try again later.',
      retryAfter: Math.ceil(windowMs / 1000)
    },
    standardHeaders: true,
    legacyHeaders: false,
    // Skip successful requests
    skipSuccessfulRequests: false,
    // Skip failed requests
    skipFailedRequests: false
    // Let express-rate-limit handle key generation automatically
  });
};

// Different rate limiters for different endpoint types
const rateLimiters = {
  // Strict rate limiting for authentication endpoints
  auth: createRateLimiter(
    15 * 60 * 1000, // 15 minutes
    parseInt(process.env.RATE_LIMIT_AUTH_MAX) || 5,
    'Too many authentication attempts. Please try again later.'
  ),
  
  // Moderate rate limiting for public endpoints
  public: createRateLimiter(
    15 * 60 * 1000, // 15 minutes
    parseInt(process.env.RATE_LIMIT_MAX) || 100,
    'Too many requests. Please try again later.'
  ),
  
  // Strict rate limiting for admin endpoints
  admin: createRateLimiter(
    15 * 60 * 1000, // 15 minutes
    3, // Very strict for admin operations
    'Too many admin requests. Please try again later.'
  ),
  
  // Per-tenant rate limiting
  tenant: createRateLimiter(
    15 * 60 * 1000, // 15 minutes
    parseInt(process.env.RATE_LIMIT_TENANT_MAX) || 200,
    'Tenant rate limit exceeded. Please try again later.'
  )
};

// CORS configuration
const corsOptions = {
  origin: (origin, callback) => {
    const allowedOrigins = parseCorsOrigins();
    
    // Allow requests with no origin (mobile apps, curl, etc.)
    if (!origin) return callback(null, true);
    
    if (allowedOrigins.includes(origin)) {
      callback(null, true);
    } else {
      callback(new Error('CORS policy: Origin not allowed'));
    }
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Tenant-Subdomain', 'X-Tenant-ID'],
  exposedHeaders: ['X-RateLimit-Limit', 'X-RateLimit-Remaining', 'X-RateLimit-Reset']
};

// Helmet configuration for security headers
const helmetConfig = {
  // Content Security Policy
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      styleSrc: [
        "'self'", 
        "'unsafe-inline'", 
        "https://cdn.jsdelivr.net",
        "https://cdn.tailwindcss.com",
        "https://cdnjs.cloudflare.com",
        "https://fonts.googleapis.com"
      ],
      fontSrc: [
        "'self'", 
        "https://cdnjs.cloudflare.com", 
        "https://fonts.gstatic.com"
      ],
      imgSrc: ["'self'", "data:", "https:"],
      scriptSrc: [
        "'self'", 
        "'unsafe-inline'", 
        "'unsafe-eval'",
        "https://cdn.jsdelivr.net",
        "https://cdn.tailwindcss.com",
        "https://cdnjs.cloudflare.com"
      ],
      scriptSrcAttr: ["'unsafe-inline'"],
      connectSrc: ["'self'", "http://localhost:3000"],
      frameSrc: ["'none'"],
      objectSrc: ["'none'"],
      mediaSrc: ["'self'"],
      manifestSrc: ["'self'"]
    }
  },
  
  // HTTP Strict Transport Security (only in production)
  hsts: process.env.NODE_ENV === 'production' ? {
    maxAge: 31536000, // 1 year
    includeSubDomains: true,
    preload: true
  } : false,
  
  // Other security headers
  noSniff: true,
  frameguard: { action: 'deny' },
  xssFilter: true,
  referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
  
  // Disable X-Powered-By header
  hidePoweredBy: true
};

// Custom middleware to add security headers
const addSecurityHeaders = (req, res, next) => {
  // Remove server information
  res.removeHeader('X-Powered-By');
  
  // Add custom security headers
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-XSS-Protection', '1; mode=block');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  
  // Add API version information
  res.setHeader('API-Version', process.env.API_VERSION || 'v1');
  
  next();
};

// Error handler for CORS and rate limiting
const securityErrorHandler = (err, req, res, next) => {
  if (err.message.includes('CORS policy')) {
    return res.status(403).json({
      success: false,
      message: 'CORS policy: Origin not allowed',
      error: 'FORBIDDEN_ORIGIN'
    });
  }
  
  if (err.message.includes('Too many requests')) {
    return res.status(429).json({
      success: false,
      message: err.message,
      error: 'RATE_LIMIT_EXCEEDED',
      retryAfter: err.retryAfter || 60
    });
  }
  
  next(err);
};

module.exports = {
  rateLimiters,
  cors: cors(corsOptions),
  helmet: helmet(helmetConfig),
  addSecurityHeaders,
  securityErrorHandler,
  parseCorsOrigins
};
