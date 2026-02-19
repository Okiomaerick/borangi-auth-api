const Tenant = require('../models/Tenant');

const extractTenant = async (req, res, next) => {
  try {
    // Method 1: Extract from subdomain (for web applications)
    const host = req.headers.host;
    if (host) {
      const subdomain = host.split('.')[0];
      if (subdomain && subdomain !== 'www' && subdomain !== 'localhost' && subdomain !== 'api') {
        const tenant = await Tenant.findBySubdomain(subdomain);
        if (tenant) {
          req.tenant = tenant;
          return next();
        }
      }
    }
    
    // Method 2: Extract from X-Tenant-Subdomain header (for API clients)
    const tenantSubdomain = req.headers['x-tenant-subdomain'];
    if (tenantSubdomain) {
      const tenant = await Tenant.findBySubdomain(tenantSubdomain);
      if (tenant) {
        req.tenant = tenant;
        return next();
      }
    }
    
    // Method 3: Extract from X-Tenant-ID header (for API clients)
    const tenantId = req.headers['x-tenant-id'];
    if (tenantId) {
      const tenant = await Tenant.findById(parseInt(tenantId));
      if (tenant) {
        req.tenant = tenant;
        return next();
      }
    }
    
    // Method 4: Default tenant for development/testing
    if (process.env.NODE_ENV === 'development') {
      const defaultTenant = await Tenant.findBySubdomain('default');
      if (defaultTenant) {
        req.tenant = defaultTenant;
        return next();
      }
    }
    
    // No tenant found - return error
    return res.status(400).json({
      success: false,
      message: 'Tenant information required. Provide subdomain, X-Tenant-Subdomain, or X-Tenant-ID header'
    });
    
  } catch (error) {
    console.error('Tenant extraction error:', error);
    return res.status(500).json({
      success: false,
      message: 'Internal server error during tenant extraction'
    });
  }
};

module.exports = {
  extractTenant
};
