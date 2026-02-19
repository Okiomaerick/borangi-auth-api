const express = require('express');
const router = express.Router();
const { registerTenant, getTenants } = require('../controllers/tenantController');

// Tenant registration route
router.post('/register', registerTenant);

// Get all tenants (admin route)
router.get('/', getTenants);

module.exports = router;
