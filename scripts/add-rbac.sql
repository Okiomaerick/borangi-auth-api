-- ===========================================
-- Role-Based Access Control (RBAC) Schema
-- ===========================================

-- Create roles table
CREATE TABLE IF NOT EXISTS roles (
    id SERIAL PRIMARY KEY,
    name VARCHAR(50) NOT NULL,
    description TEXT,
    tenant_id INTEGER REFERENCES tenants(id) ON DELETE CASCADE,
    is_system BOOLEAN DEFAULT FALSE, -- System roles that can't be deleted
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(tenant_id, name) -- Role names unique per tenant
);

-- Create permissions table
CREATE TABLE IF NOT EXISTS permissions (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL UNIQUE, -- 'user.create', 'user.delete', etc.
    resource VARCHAR(50) NOT NULL, -- 'users', 'tenants', 'roles'
    action VARCHAR(50) NOT NULL, -- 'create', 'read', 'update', 'delete'
    description TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Create role_permissions junction table
CREATE TABLE IF NOT EXISTS role_permissions (
    role_id INTEGER REFERENCES roles(id) ON DELETE CASCADE,
    permission_id INTEGER REFERENCES permissions(id) ON DELETE CASCADE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (role_id, permission_id)
);

-- Create user_roles junction table
CREATE TABLE IF NOT EXISTS user_roles (
    user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
    role_id INTEGER REFERENCES roles(id) ON DELETE CASCADE,
    assigned_by INTEGER REFERENCES users(id),
    assigned_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, role_id)
);

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_roles_tenant_id ON roles(tenant_id);
CREATE INDEX IF NOT EXISTS idx_role_permissions_role_id ON role_permissions(role_id);
CREATE INDEX IF NOT EXISTS idx_role_permissions_permission_id ON role_permissions(permission_id);
CREATE INDEX IF NOT EXISTS idx_user_roles_user_id ON user_roles(user_id);
CREATE INDEX IF NOT EXISTS idx_user_roles_role_id ON user_roles(role_id);

-- Insert default system permissions
INSERT INTO permissions (name, resource, action, description) VALUES
    ('user.create', 'users', 'create', 'Create new users'),
    ('user.read', 'users', 'read', 'View user details'),
    ('user.update', 'users', 'update', 'Update user information'),
    ('user.delete', 'users', 'delete', 'Delete users'),
    ('user.list', 'users', 'read', 'List all users'),
    ('role.create', 'roles', 'create', 'Create new roles'),
    ('role.read', 'roles', 'read', 'View roles'),
    ('role.update', 'roles', 'update', 'Update roles'),
    ('role.delete', 'roles', 'delete', 'Delete roles'),
    ('role.list', 'roles', 'read', 'List all roles'),
    ('role.assign', 'roles', 'update', 'Assign roles to users'),
    ('tenant.settings', 'tenants', 'update', 'Update tenant settings'),
    ('tenant.read', 'tenants', 'read', 'View tenant information'),
    ('dashboard.view', 'dashboard', 'read', 'View dashboard'),
    ('reports.generate', 'reports', 'create', 'Generate reports'),
    ('reports.read', 'reports', 'read', 'View reports'),
    ('audit.read', 'audit', 'read', 'View audit logs'),
    ('system.admin', 'system', 'admin', 'Full system administration')
ON CONFLICT (name) DO NOTHING;

-- Function to create default roles for a new tenant
CREATE OR REPLACE FUNCTION create_default_tenant_roles(tenant_id_param INTEGER)
RETURNS VOID AS $$
DECLARE
    admin_role_id INTEGER;
    staff_role_id INTEGER;
    user_role_id INTEGER;
BEGIN
    -- Create Admin role with all permissions
    INSERT INTO roles (name, description, tenant_id, is_system)
    VALUES ('Admin', 'Full administrative access', tenant_id_param, TRUE)
    RETURNING id INTO admin_role_id;
    
    -- Assign all permissions to Admin role
    INSERT INTO role_permissions (role_id, permission_id)
    SELECT admin_role_id, id FROM permissions;
    
    -- Create Staff role with limited permissions
    INSERT INTO roles (name, description, tenant_id, is_system)
    VALUES ('Staff', 'Staff access with limited permissions', tenant_id_param, TRUE)
    RETURNING id INTO staff_role_id;
    
    -- Assign specific permissions to Staff role
    INSERT INTO role_permissions (role_id, permission_id)
    SELECT staff_role_id, id FROM permissions 
    WHERE name IN (
        'user.read', 'user.update', 'user.list',
        'role.read', 'role.list',
        'dashboard.view', 'reports.read'
    );
    
    -- Create User role with basic permissions
    INSERT INTO roles (name, description, tenant_id, is_system)
    VALUES ('User', 'Basic user access', tenant_id_param, TRUE)
    RETURNING id INTO user_role_id;
    
    -- Assign basic permissions to User role
    INSERT INTO role_permissions (role_id, permission_id)
    SELECT user_role_id, id FROM permissions 
    WHERE name IN (
        'user.read', 'user.update', 'dashboard.view'
    );
    
    -- Create first admin user for the tenant (if tenant has admin_email)
    -- This would be called separately during tenant registration
END;
$$ LANGUAGE plpgsql;

-- Trigger to automatically create default roles when a new tenant is created
CREATE OR REPLACE FUNCTION create_tenant_default_roles()
RETURNS TRIGGER AS $$
BEGIN
    PERFORM create_default_tenant_roles(NEW.id);
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create trigger (only if it doesn't exist)
DROP TRIGGER IF EXISTS tenant_roles_trigger ON tenants;
CREATE TRIGGER tenant_roles_trigger
    AFTER INSERT ON tenants
    FOR EACH ROW
    EXECUTE FUNCTION create_tenant_default_roles();

-- Update existing tenants to have default roles
DO $$
DECLARE
    tenant_record RECORD;
BEGIN
    FOR tenant_record IN SELECT id FROM tenants WHERE id NOT IN (
        SELECT DISTINCT tenant_id FROM roles WHERE tenant_id IS NOT NULL
    ) LOOP
        PERFORM create_default_tenant_roles(tenant_record.id);
    END LOOP;
END $$;
