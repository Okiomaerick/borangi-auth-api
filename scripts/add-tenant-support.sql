-- Create tenants table
CREATE TABLE IF NOT EXISTS tenants (
    id SERIAL PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    subdomain VARCHAR(100) UNIQUE NOT NULL,
    settings JSONB DEFAULT '{}',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Add tenant_id to users table
ALTER TABLE users ADD COLUMN IF NOT EXISTS tenant_id INTEGER REFERENCES tenants(id) ON DELETE CASCADE;

-- Drop existing unique constraint on email if it exists
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_email_key;

-- Add new unique constraint for tenant_id + email combination
ALTER TABLE users ADD CONSTRAINT users_tenant_email_unique UNIQUE (tenant_id, email);

-- Create index for better performance
CREATE INDEX IF NOT EXISTS idx_users_tenant_id ON users(tenant_id);
CREATE INDEX IF NOT EXISTS idx_tenants_subdomain ON tenants(subdomain);

-- Insert a default tenant for existing users
INSERT INTO tenants (name, subdomain, settings) 
VALUES ('Default', 'default', '{"plan": "free"}') 
ON CONFLICT (subdomain) DO NOTHING;

-- Update existing users to belong to default tenant
UPDATE users SET tenant_id = (SELECT id FROM tenants WHERE subdomain = 'default') WHERE tenant_id IS NULL;
