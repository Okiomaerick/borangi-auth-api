require('dotenv').config();
const express = require('express');
const { testConnection } = require('./config/database');
const { extractTenant } = require('./middleware/tenant');
const { 
  helmet, 
  cors, 
  rateLimiters, 
  addSecurityHeaders, 
  addCorsHeaders,
  securityErrorHandler 
} = require('./middleware/security');
const { sanitizeBody } = require('./middleware/sanitize');
const { trackApiCall, trackUserLogin, trackUserRegistration } = require('./middleware/analytics');
const { authenticateToken } = require('./middleware/auth');
const { isAdmin, requireAnyRole } = require('./middleware/permissions');
const { authenticateAdminToken } = require('./middleware/superAdmin');
const authRoutes = require('./routes/authRoutes');
const tenantRoutes = require('./routes/tenantRoutes');
const roleRoutes = require('./routes/roleRoutes');
const superAdminRoutes = require('./routes/superAdminRoutes');
const { getSystemHealth } = require('./controllers/healthController');

const app = express();
const PORT = process.env.PORT || 3000;

// Trust first proxy (Render.com)
app.set('trust proxy', 1);

// Security middleware (order matters!)
app.use(helmet);
app.use(cors);
app.use(addSecurityHeaders);
app.use(addCorsHeaders);

// Middleware to parse JSON
app.use(express.json({ limit: '10mb' })); // Limit request body size

// Input sanitization
app.use(sanitizeBody);

// Analytics tracking
app.use(trackApiCall);

// Serve static files from public directory
app.use(express.static('public'));

// Hello World route (API endpoint)
app.get('/api', (req, res) => {
  res.json({ message: 'Hello World from Borangi Technologies Auth API!' });
});

// Health check route
app.get('/health', (req, res) => {
  res.json({ 
    status: 'OK', 
    timestamp: new Date(),
    service: 'borangi-auth-api'
  });
});

// Test database connection endpoint
app.get('/test-db', async (req, res) => {
  try {
    const isConnected = await testConnection();
    if (isConnected) {
      res.json({ 
        status: 'Database connected successfully',
        timestamp: new Date()
      });
    } else {
      res.status(500).json({ 
        status: 'Database connection failed',
        timestamp: new Date()
      });
    }
  } catch (error) {
    res.status(500).json({ 
      status: 'Database test error',
      error: error.message,
      timestamp: new Date()
    });
  }
});

// API Routes with rate limiting
app.use('/api/v1/tenants', rateLimiters.public, tenantRoutes);
app.use('/api/v1/auth', rateLimiters.auth, extractTenant, trackUserLogin, trackUserRegistration, authRoutes);
app.use('/api/v1/roles', rateLimiters.public, authenticateToken, extractTenant, roleRoutes);
app.use('/api/admin', rateLimiters.public, superAdminRoutes);

// System health endpoint
app.get('/api/admin/health', getSystemHealth);

// Example protected routes
app.get('/api/v1/admin/dashboard', authenticateToken, extractTenant, isAdmin, (req, res) => {
  res.json({
    success: true,
    message: 'Admin dashboard access granted',
    data: {
      user: req.user,
      tenant: req.tenant
    }
  });
});

app.get('/api/v1/staff/reports', authenticateToken, extractTenant, requireAnyRole(['Admin', 'Staff']), (req, res) => {
  res.json({
    success: true,
    message: 'Staff reports access granted',
    data: {
      user: req.user,
      tenant: req.tenant
    }
  });
});

app.get('/api/v1/user/profile', authenticateToken, extractTenant, (req, res) => {
  res.json({
    success: true,
    message: 'User profile access granted',
    data: {
      user: req.user,
      tenant: req.tenant
    }
  });
});

// Security error handler (must be last)
app.use(securityErrorHandler);

// Start the server
app.listen(PORT, async () => {
  console.log(`Server is running on port ${PORT}`);
  console.log(`Environment: ${process.env.NODE_ENV || 'development'}`);
  
  // Test database connection on startup
  await testConnection();
});
