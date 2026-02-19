-- ===========================================
-- Super Admin System Database Schema
-- ===========================================

-- Create super_admin table (separate from tenants)
CREATE TABLE IF NOT EXISTS super_admins (
    id SERIAL PRIMARY KEY,
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    first_name VARCHAR(100),
    last_name VARCHAR(100),
    role VARCHAR(50) DEFAULT 'super_admin', -- super_admin, support, billing
    is_active BOOLEAN DEFAULT TRUE,
    last_login TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Create system_settings table
CREATE TABLE IF NOT EXISTS system_settings (
    id SERIAL PRIMARY KEY,
    key VARCHAR(100) UNIQUE NOT NULL,
    value JSONB,
    description TEXT,
    updated_by INTEGER REFERENCES super_admins(id),
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Create tenant_audit_log (for super admin view)
CREATE TABLE IF NOT EXISTS tenant_audit_log (
    id SERIAL PRIMARY KEY,
    tenant_id INTEGER REFERENCES tenants(id) ON DELETE CASCADE,
    event_type VARCHAR(50),
    event_data JSONB,
    ip_address INET,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Create tenant_stats table for analytics
CREATE TABLE IF NOT EXISTS tenant_stats (
    id SERIAL PRIMARY KEY,
    tenant_id INTEGER REFERENCES tenants(id) ON DELETE CASCADE,
    date DATE NOT NULL,
    api_calls INTEGER DEFAULT 0,
    active_users INTEGER DEFAULT 0,
    new_users INTEGER DEFAULT 0,
    storage_used BIGINT DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(tenant_id, date)
);

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_super_admins_email ON super_admins(email);
CREATE INDEX IF NOT EXISTS idx_super_admins_role ON super_admins(role);
CREATE INDEX IF NOT EXISTS idx_super_admins_active ON super_admins(is_active);
CREATE INDEX IF NOT EXISTS idx_system_settings_key ON system_settings(key);
CREATE INDEX IF NOT EXISTS idx_tenant_audit_tenant_id ON tenant_audit_log(tenant_id);
CREATE INDEX IF NOT EXISTS idx_tenant_audit_created_at ON tenant_audit_log(created_at);
CREATE INDEX IF NOT EXISTS idx_tenant_stats_tenant_id ON tenant_stats(tenant_id);
CREATE INDEX IF NOT EXISTS idx_tenant_stats_date ON tenant_stats(date);

-- Insert default system settings
INSERT INTO system_settings (key, value, description) VALUES
    ('system_name', '"Borangi Auth API"', 'System name'),
    ('allow_new_tenants', 'true', 'Allow public tenant registration'),
    ('default_tenant_plan', '"free"', 'Default plan for new tenants'),
    ('maintenance_mode', 'false', 'Put system in maintenance mode'),
    ('max_tenants', '1000', 'Maximum number of tenants allowed'),
    ('default_rate_limit', '100', 'Default rate limit per tenant'),
    ('support_email', '"support@borangi.com"', 'Support contact email'),
    ('api_version', '"1.0.0"', 'Current API version')
ON CONFLICT (key) DO NOTHING;

-- Create default super admin (you'll change password later)
-- Password: Admin123! (hash with bcrypt, 12 rounds)
INSERT INTO super_admins (email, password_hash, first_name, last_name, role)
VALUES (
    'admin@borangi.com',
    '$2b$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN8/LewdBPj2NqKxKpK3y', -- "Admin123!"
    'Borangi',
    'Admin',
    'super_admin'
) ON CONFLICT (email) DO NOTHING;

-- Function to update tenant stats
CREATE OR REPLACE FUNCTION update_tenant_stats(tenant_id_param INTEGER, event_type_param VARCHAR(50))
RETURNS VOID AS $$
DECLARE
    today_date DATE := CURRENT_DATE;
    api_calls_increment INTEGER := 0;
    users_increment INTEGER := 0;
BEGIN
    -- Determine what to increment based on event type
    CASE event_type_param
        WHEN 'API_CALL' THEN api_calls_increment := 1;
        WHEN 'USER_LOGIN' THEN users_increment := 1;
        WHEN 'USER_REGISTRATION' THEN users_increment := 1;
    END CASE;
    
    -- Update or insert today's stats
    INSERT INTO tenant_stats (tenant_id, date, api_calls, active_users, new_users)
    VALUES (tenant_id_param, today_date, api_calls_increment, users_increment, users_increment)
    ON CONFLICT (tenant_id, date) 
    DO UPDATE SET
        api_calls = tenant_stats.api_calls + api_calls_increment,
        active_users = GREATEST(tenant_stats.active_users, users_increment),
        new_users = tenant_stats.new_users + users_increment;
END;
$$ LANGUAGE plpgsql;

-- Trigger to automatically log tenant events
CREATE OR REPLACE FUNCTION log_tenant_event()
RETURNS TRIGGER AS $$
BEGIN
    -- Log to tenant audit log
    INSERT INTO tenant_audit_log (tenant_id, event_type, event_data, ip_address)
    VALUES (
        NEW.id,
        TG_OP,
        row_to_json(NEW),
        COALESCE(NEW.ip_address, 'system')
    );
    
    -- Update stats
    PERFORM update_tenant_stats(NEW.id, TG_OP);
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create trigger for tenant events
DROP TRIGGER IF EXISTS tenant_audit_trigger ON tenants;
CREATE TRIGGER tenant_audit_trigger
    AFTER INSERT OR UPDATE ON tenants
    FOR EACH ROW
    EXECUTE FUNCTION log_tenant_event();

-- View for tenant overview with stats
CREATE OR REPLACE VIEW tenant_overview AS
SELECT 
    t.id,
    t.name,
    t.subdomain,
    t.is_active,
    t.created_at,
    COALESCE(s.total_api_calls, 0) as total_api_calls,
    COALESCE(s.active_users_today, 0) as active_users_today,
    COALESCE(s.new_users_today, 0) as new_users_today,
    COALESCE(s.storage_used_today, 0) as storage_used_today,
    COALESCE(u.total_users, 0) as total_users
FROM tenants t
LEFT JOIN (
    SELECT 
        tenant_id,
        SUM(api_calls) as total_api_calls,
        SUM(CASE WHEN date = CURRENT_DATE THEN active_users ELSE 0 END) as active_users_today,
        SUM(CASE WHEN date = CURRENT_DATE THEN new_users ELSE 0 END) as new_users_today,
        SUM(CASE WHEN date = CURRENT_DATE THEN storage_used ELSE 0 END) as storage_used_today
    FROM tenant_stats
    GROUP BY tenant_id
) s ON t.id = s.tenant_id
LEFT JOIN (
    SELECT tenant_id, COUNT(*) as total_users
    FROM users
    GROUP BY tenant_id
) u ON t.id = u.tenant_id
ORDER BY t.created_at DESC;
