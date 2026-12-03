/**
 * @file Health check HTTP server
 * Provides /health, /metrics, and /stats endpoints with rate limiting and security metrics
 */

const http = require('http');
const { getConfig } = require('./config');
const { logger } = require('./logger');
const { rateLimitMiddleware, getClientIp } = require('./utils/httpRateLimiter');
const { recordAuthFailure, recordHealthRequest, recordSecurityEvent, setHealthActiveConnections } = require('./utils/metrics');

let healthServer = null;

/**
 * Starts the health check HTTP server
 * @param {Client} client - Fluxer client instance
 * @returns {http.Server} HTTP server instance
 */
function startHealthServer(client) {
  const config = getConfig();
  const port = config.HEALTH_PORT;

  if (healthServer) {
    logger.warn('Health server already running');
    return healthServer;
  }

  healthServer = http.createServer(async (req, res) => {
    // Track active connections
    setHealthActiveConnections(1); // Simplified - in production track per endpoint
    
    // Apply rate limiting
    rateLimitMiddleware(req, res, async () => {
      // Security headers
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('X-Frame-Options', 'DENY');
      res.setHeader('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none';");
      
      // CORS - restrict to same origin or monitoring tools (configure via env if needed)
      const corsOrigin = process.env.HEALTH_CORS_ORIGIN || 'none';
      if (corsOrigin !== 'none') {
        res.setHeader('Access-Control-Allow-Origin', corsOrigin);
      }
      res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

      if (req.method === 'OPTIONS') {
        res.writeHead(204);
        res.end();
        return;
      }

      const startTime = Date.now();
      const endpoint = req.url.split('?')[0].replace('/', '') || 'health';

      try {
        if (req.url === '/health' && req.method === 'GET') {
          await handleHealth(req, res, client);
        } else if (req.url === '/metrics' && req.method === 'GET') {
          await handleMetrics(req, res, client);
        } else if (req.url === '/stats' && req.method === 'GET') {
          await handleStats(req, res, client);
        } else {
          recordHealthRequest(endpoint, 'not_found');
          res.writeHead(404, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Not Found' }));
        }
        
        // Record successful request
        const duration = Date.now() - startTime;
        logger.debug(`Health request completed`, { endpoint, duration, status: res.statusCode });
      } catch (error) {
        const duration = Date.now() - startTime;
        logger.error('Health server error', { error: error.message, url: req.url, duration });
        recordHealthRequest(endpoint, 'error');
        recordSecurityEvent('health_server_error', 'high');
        
        if (!res.headersSent) {
          res.writeHead(500, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Internal Server Error' }));
        }
      }
    });

  healthServer.listen(port, () => {
    logger.info(`Health server listening on port ${port}`);
  });

  healthServer.on('error', (error) => {
    if (error.code === 'EADDRINUSE') {
      logger.error(`Health server port ${port} already in use`);
    } else {
      logger.error('Health server error', { error: error.message });
    }
  }); // End healthServer.on('error')

  // End http.createServer callback
  }); 

  return healthServer;
}

/**
 * Handles /health endpoint
 * @param {http.IncomingMessage} req
 * @param {http.ServerResponse} res
 * @param {Client} client
 */
async function handleHealth(req, res, client) {
  const config = getConfig();
  const guild = config.SERVER_ID ? client.guilds.cache.get(config.SERVER_ID) : null;

  const health = {
    status: 'ok',
    uptime: process.uptime(),
    memory: process.memoryUsage(),
    guilds: client.guilds.cache.size,
    targetGuild: guild ? {
      id: guild.id,
      name: guild.name,
      members: guild.memberCount,
    } : null,
    wsPing: client.ws?.ping ?? -1,
    timestamp: new Date().toISOString(),
    version: process.env.npm_package_version || '1.0.0',
    nodeVersion: process.version,
    environment: config.NODE_ENV,
  };

  res.writeHead(200, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(health));
}

/**
 * Handles /metrics endpoint (Prometheus format)
 * @param {http.IncomingMessage} req
 * @param {http.ServerResponse} res
 * @param {Client} client
 */
async function handleMetrics(req, res, client) {
  const config = getConfig();
  const mem = process.memoryUsage();

  // Try to use prom-client if available
  let metricsOutput = '';
  try {
    const promClient = require('prom-client');
    const register = promClient.register;
    metricsOutput = await register.metrics();
  } catch (e) {
    // Fallback to basic metrics if prom-client not available
    metricsOutput = `# HELP process_uptime_seconds Process uptime in seconds
# TYPE process_uptime_seconds gauge
process_uptime_seconds ${process.uptime().toFixed(3)}

# HELP process_memory_bytes Process memory usage in bytes
# TYPE process_memory_bytes gauge
process_memory_bytes{type="rss"} ${mem.rss}
process_memory_bytes{type="heapUsed"} ${mem.heapUsed}
process_memory_bytes{type="heapTotal"} ${mem.heapTotal}
process_memory_bytes{type="external"} ${mem.external}

# HELP bot_guilds_total Number of guilds bot is in
# TYPE bot_guilds_total gauge
bot_guilds_total ${client.guilds.cache.size}

# HELP bot_users_cached Number of users in cache
# TYPE bot_users_cached gauge
bot_users_cached ${client.users.cache.size}

# HELP bot_channels_cached Number of channels in cache
# TYPE bot_channels_cached gauge
bot_channels_cached ${client.channels.cache.size}

# HELP bot_ws_ping WebSocket ping in milliseconds
# TYPE bot_ws_ping gauge
bot_ws_ping ${client.ws?.ping ?? -1}
`;
  }

  res.writeHead(200, { 'Content-Type': 'text/plain; version=0.0.4; charset=utf-8' });
  res.end(metricsOutput);
}

/**
 * Handles /stats endpoint (detailed bot stats)
 * @param {http.IncomingMessage} req
 * @param {http.ServerResponse} res
 * @param {Client} client
 */
async function handleStats(req, res, client) {
  const cacheStats = client.cache.stats();

  const stats = {
    cache: cacheStats,
    cooldowns: global.cooldowns?.size ?? 0,
    reactionRoles: global.reactionRoles?.size ?? 0,
    uptime: process.uptime(),
    memory: process.memoryUsage(),
    guilds: client.guilds.cache.size,
    users: client.users.cache.size,
    channels: client.channels.cache.size,
    wsPing: client.ws?.ping ?? -1,
    timestamp: new Date().toISOString(),
  };

  res.writeHead(200, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(stats, null, 2));
}

/**
 * Stops the health server
 * @returns {Promise<void>}
 */
function stopHealthServer() {
  return new Promise((resolve) => {
    if (healthServer) {
      healthServer.close(() => {
        healthServer = null;
        logger.info('Health server stopped');
        resolve();
      });
    } else {
      resolve();
    }
  });
}

module.exports = { startHealthServer, stopHealthServer };