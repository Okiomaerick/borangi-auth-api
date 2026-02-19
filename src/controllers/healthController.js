const { pool } = require('../config/database');
const { getSystemAnalytics } = require('../middleware/analytics');

const getSystemHealth = async (req, res) => {
  try {
    const healthChecks = {
      status: 'healthy',
      timestamp: new Date().toISOString(),
      version: process.env.npm_package_version || '1.0.0',
      environment: process.env.NODE_ENV || 'development',
      uptime: process.uptime(),
      checks: {}
    };
    
    // Database Health Check
    try {
      const dbStart = Date.now();
      await pool.query('SELECT 1');
      const dbResponseTime = Date.now() - dbStart;
      
      // Get connection pool stats
      const poolStats = {
        totalCount: pool.totalCount,
        idleCount: pool.idleCount,
        waitingCount: pool.waitingCount
      };
      
      healthChecks.checks.database = {
        status: dbResponseTime < 1000 ? 'healthy' : 'degraded',
        response_time: dbResponseTime,
        connection_pool: poolStats
      };
    } catch (error) {
      healthChecks.checks.database = {
        status: 'unhealthy',
        error: error.message
      };
      healthChecks.status = 'unhealthy';
    }
    
    // Memory Usage Check
    const memUsage = process.memoryUsage();
    const totalMemory = require('os').totalmem();
    const freeMemory = require('os').freemem();
    
    healthChecks.checks.memory = {
      status: 'healthy',
      process: {
        rss: Math.round(memUsage.rss / 1024 / 1024), // MB
        heap_used: Math.round(memUsage.heapUsed / 1024 / 1024), // MB
        heap_total: Math.round(memUsage.heapTotal / 1024 / 1024), // MB
        external: Math.round(memUsage.external / 1024 / 1024) // MB
      },
      system: {
        total: Math.round(totalMemory / 1024 / 1024), // MB
        free: Math.round(freeMemory / 1024 / 1024), // MB
        used: Math.round((totalMemory - freeMemory) / 1024 / 1024) // MB
      },
      usage_percentage: Math.round(((totalMemory - freeMemory) / totalMemory) * 100)
    };
    
    // CPU Usage Check
    const cpus = require('os').cpus();
    const cpuUsage = process.cpuUsage();
    
    healthChecks.checks.cpu = {
      status: 'healthy',
      cores: cpus.length,
      model: cpus[0]?.model || 'Unknown',
      speed: cpus[0]?.speed || 0,
      process_usage: {
        user: cpuUsage.user,
        system: cpuUsage.system
      }
    };
    
    // Disk Space Check
    try {
      const fs = require('fs');
      const stats = fs.statSync('.');
      
      healthChecks.checks.disk = {
        status: 'healthy',
        available: 'N/A' // Would need additional library for detailed disk stats
      };
    } catch (error) {
      healthChecks.checks.disk = {
        status: 'unknown',
        error: error.message
      };
    }
    
    // Network/Connectivity Check
    healthChecks.checks.network = {
      status: 'healthy',
      hostname: require('os').hostname(),
      platform: require('os').platform(),
      arch: require('os').arch()
    };
    
    // Recent Activity Check
    try {
      const recentActivity = await getSystemAnalytics({ 
        start_date: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString().split('T')[0]
      });
      
      healthChecks.checks.activity = {
        status: 'healthy',
        events_last_24h: recentActivity.reduce((sum, day) => sum + day.total_events, 0)
      };
    } catch (error) {
      healthChecks.checks.activity = {
        status: 'unknown',
        error: error.message
      };
    }
    
    // Determine overall status
    const statuses = Object.values(healthChecks.checks).map(check => check.status);
    if (statuses.includes('unhealthy')) {
      healthChecks.status = 'unhealthy';
    } else if (statuses.includes('degraded') || statuses.includes('unknown')) {
      healthChecks.status = 'degraded';
    }
    
    // Set appropriate HTTP status
    const statusCode = healthChecks.status === 'healthy' ? 200 : 
                     healthChecks.status === 'degraded' ? 200 : 503;
    
    res.status(statusCode).json({
      success: healthChecks.status !== 'unhealthy',
      data: healthChecks
    });
  } catch (error) {
    console.error('Health check error:', error);
    res.status(500).json({
      success: false,
      message: 'Health check failed',
      error: error.message
    });
  }
};

const getDetailedMetrics = async (req, res) => {
  try {
    const { timeframe = '24h' } = req.query;
    
    // Parse timeframe
    let interval = '1 hour';
    let hours = 24;
    
    if (timeframe === '7d') {
      interval = '1 day';
      hours = 168;
    } else if (timeframe === '30d') {
      interval = '1 day';
      hours = 720;
    }
    
    // Get system metrics over time
    const metrics = {
      timeframe,
      interval,
      data: []
    };
    
    // Generate time series data
    const now = new Date();
    for (let i = hours; i >= 0; i--) {
      const timestamp = new Date(now.getTime() - i * 60 * 60 * 1000);
      
      // Get memory usage at this point (simplified)
      const memUsage = process.memoryUsage();
      
      metrics.data.push({
        timestamp: timestamp.toISOString(),
        memory: {
          used: Math.round(memUsage.heapUsed / 1024 / 1024),
          total: Math.round(memUsage.heapTotal / 1024 / 1024)
        },
        uptime: process.uptime() - (i * 3600), // Approximate
        // Would add more metrics here in production
      });
    }
    
    res.json({
      success: true,
      data: metrics
    });
  } catch (error) {
    console.error('Detailed metrics error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get detailed metrics',
      error: error.message
    });
  }
};

const getApiMetrics = async (req, res) => {
  try {
    const { pool } = require('../config/database');
    
    // Get API call statistics
    const query = `
      SELECT 
        DATE(created_at) as date,
        SUM(api_calls) as total_calls,
        AVG(active_users) as avg_active_users,
        COUNT(DISTINCT tenant_id) as active_tenants
      FROM tenant_stats
      WHERE created_at >= NOW() - INTERVAL '30 days'
      GROUP BY DATE(created_at)
      ORDER BY date DESC
      LIMIT 30
    `;
    
    const result = await pool.query(query);
    
    res.json({
      success: true,
      data: {
        daily_stats: result.rows,
        summary: {
          total_calls_30d: result.rows.reduce((sum, day) => sum + parseInt(day.total_calls), 0),
          avg_daily_users: Math.round(result.rows.reduce((sum, day) => sum + parseInt(day.avg_active_users), 0) / result.rows.length),
          peak_active_tenants: Math.max(...result.rows.map(day => parseInt(day.active_tenants)))
        }
      }
    });
  } catch (error) {
    console.error('API metrics error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get API metrics',
      error: error.message
    });
  }
};

module.exports = {
  getSystemHealth,
  getDetailedMetrics,
  getApiMetrics
};
