const Tenant = require('../models/Tenant');

const registerTenant = async (req, res) => {
  try {
    const { name, subdomain, settings } = req.body;
    
    // Basic validation
    if (!name || !subdomain) {
      return res.status(400).json({
        success: false,
        message: 'Name and subdomain are required'
      });
    }
    
    // Check if subdomain already exists
    const existingTenant = await Tenant.findBySubdomain(subdomain);
    if (existingTenant) {
      return res.status(409).json({
        success: false,
        message: 'Subdomain already exists'
      });
    }
    
    // Create new tenant
    const newTenant = await Tenant.create({
      name,
      subdomain,
      settings: settings || {}
    });
    
    res.status(201).json({
      success: true,
      message: 'Tenant registered successfully',
      data: newTenant
    });
    
  } catch (error) {
    console.error('Tenant registration error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error during tenant registration'
    });
  }
};

const getTenants = async (req, res) => {
  try {
    const tenants = await Tenant.findAll();
    
    res.json({
      success: true,
      data: tenants
    });
    
  } catch (error) {
    console.error('Get tenants error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
};

module.exports = {
  registerTenant,
  getTenants
};
