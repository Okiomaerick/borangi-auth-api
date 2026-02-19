const { Pool } = require('pg');
require('dotenv').config();

let pool;
let config;

// Check if we're using a single DATABASE_URL (Render) or individual params
if (process.env.DATABASE_URL) {
    // For Render.com - use single connection string with SSL
    config = {
        connectionString: process.env.DATABASE_URL,
        ssl: {
            rejectUnauthorized: false // Required for Render PostgreSQL
        }
    };
} else {
    // For local development - use individual params
    config = {
        host: process.env.DB_HOST || 'localhost',
        port: process.env.DB_PORT || 5432,
        database: process.env.DB_NAME || 'borangi_auth',
        user: process.env.DB_USER || 'postgres',
        password: process.env.DB_PASSWORD || 'postgres',
    };
    
    // Add SSL for production even with individual params
    if (process.env.NODE_ENV === 'production') {
        config.ssl = {
            rejectUnauthorized: false
        };
    }
}

// Add pool settings
config.max = 20; // Maximum number of clients in the pool
config.idleTimeoutMillis = 30000; // How long a client can be idle before being closed
config.connectionTimeoutMillis = 2000; // How long to wait for a connection

pool = new Pool(config);

// Test connection
const testConnection = async () => {
    try {
        const client = await pool.connect();
        console.log('✅ Connected to PostgreSQL database');
        client.release();
        return true;
    } catch (error) {
        console.error('❌ Database connection failed:', error.message);
        return false;
    }
};

// Event listeners for pool
pool.on('connect', () => {
    console.log('New client connected to PostgreSQL pool');
});

pool.on('error', (err) => {
    console.error('Database pool error:', err);
});

module.exports = { pool, testConnection };
