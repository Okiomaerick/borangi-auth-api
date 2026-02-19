require('dotenv').config();
const bcrypt = require('bcrypt');
const { pool } = require('../src/config/database');

/**
 * Seed Super Admin System
 * Creates default super admin account and initial system settings
 */

const seedSuperAdmin = async () => {
  try {
    console.log('🌱 Starting Super Admin system seeding...\n');
    
    // Connect to database
    await pool.query('SELECT 1');
    console.log('✅ Database connected successfully');
    
    // 1. Create super admin tables if they don't exist
    console.log('📋 Creating super admin tables...');
    const fs = require('fs');
    const path = require('path');
    
    const sqlPath = path.join(__dirname, 'add-super-admin.sql');
    const sql = fs.readFileSync(sqlPath, 'utf8');
    
    await pool.query(sql);
    console.log('✅ Super admin tables created/verified');
    
    // 2. Check if default super admin exists
    console.log('👤 Checking default super admin...');
    const adminCheck = await pool.query(
      'SELECT id, email FROM super_admins WHERE email = $1',
      ['admin@borangi.com']
    );
    
    if (adminCheck.rows.length === 0) {
      console.log('⚠️  Default super admin not found, creating...');
      
      // Create default super admin with password "Admin123!"
      const defaultPassword = 'Admin123!';
      const saltRounds = parseInt(process.env.BCRYPT_ROUNDS) || 12;
      const passwordHash = await bcrypt.hash(defaultPassword, saltRounds);
      
      await pool.query(`
        INSERT INTO super_admins (email, password_hash, first_name, last_name, role)
        VALUES ($1, $2, $3, $4)
      `, [
        'admin@borangi.com',
        passwordHash,
        'Borangi',
        'Admin',
        'super_admin'
      ]);
      
      console.log('✅ Default super admin created:');
      console.log('   Email: admin@borangi.com');
      console.log(`   Password: ${defaultPassword}`);
      console.log('   ⚠️  Please change this password after first login!');
    } else {
      console.log('✅ Default super admin already exists');
    }
    
    // 3. Insert/update system settings
    console.log('⚙️  Setting up system settings...');
    
    const settings = [
      {
        key: 'system_name',
        value: '"Borangi Auth API"',
        description: 'System name displayed in admin panel'
      },
      {
        key: 'allow_new_tenants',
        value: 'true',
        description: 'Allow public tenant registration'
      },
      {
        key: 'default_tenant_plan',
        value: '"free"',
        description: 'Default plan for new tenants'
      },
      {
        key: 'maintenance_mode',
        value: 'false',
        description: 'Put system in maintenance mode'
      },
      {
        key: 'max_tenants',
        value: '1000',
        description: 'Maximum number of tenants allowed'
      },
      {
        key: 'default_rate_limit',
        value: '100',
        description: 'Default rate limit per tenant'
      },
      {
        key: 'support_email',
        value: '"support@borangi.com"',
        description: 'Support contact email'
      },
      {
        key: 'api_version',
        value: '"1.0.0"',
        description: 'Current API version'
      },
      {
        key: 'session_timeout',
        value: '3600',
        description: 'Session timeout in seconds'
      },
      {
        key: 'enable_analytics',
        value: 'true',
        description: 'Enable analytics tracking'
      }
    ];
    
    for (const setting of settings) {
      await pool.query(`
        INSERT INTO system_settings (key, value, description)
        VALUES ($1, $2, $3)
        ON CONFLICT (key) DO UPDATE SET
          value = EXCLUDED.value,
          description = EXCLUDED.description,
          updated_at = CURRENT_TIMESTAMP
      `, [setting.key, setting.value, setting.description]);
    }
    
    console.log('✅ System settings configured');
    
    // 4. Skip analytics data creation for now
    console.log('ℹ️  Skipping analytics data creation (can be created later)');
    
    // 5. Verify setup
    console.log('\n🔍 Verifying setup...');
    
    const adminCount = await pool.query('SELECT COUNT(*) as count FROM super_admins');
    const settingsCount = await pool.query('SELECT COUNT(*) as count FROM system_settings');
    const statsCount = await pool.query('SELECT COUNT(*) as count FROM tenant_stats');
    
    console.log(`✅ Super Admins: ${adminCount.rows[0].count}`);
    console.log(`✅ System Settings: ${settingsCount.rows[0].count}`);
    console.log(`✅ Analytics Records: ${statsCount.rows[0].count}`);
    
    console.log('\n🎉 Super Admin system seeded successfully!');
    console.log('\n📝 Next steps:');
    console.log('   1. Start the server: npm run dev');
    console.log('   2. Visit admin dashboard: http://localhost:3000/admin');
    console.log('   3. Login with: admin@borangi.com / Admin123!');
    console.log('   4. Change the default password immediately');
    
  } catch (error) {
    console.error('❌ Seeding failed:', error);
    process.exit(1);
  } finally {
    await pool.end();
  }
};

// Run seeder
if (require.main === module) {
  seedSuperAdmin();
}

module.exports = { seedSuperAdmin };
