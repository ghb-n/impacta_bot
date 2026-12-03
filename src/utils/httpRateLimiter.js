/**
 * @file HTTP Rate Limiter for Health Endpoints
 * Protects /health, /metrics, /stats endpoints from abuse
 */

const { recordRateLimitHit, recordHealthRequest, setHttpRateLimitRemaining, setHealthActiveConnections, recordSecurityEvent } = require('./metrics');

/**
 * Simple in-memory rate limiter using sliding window
 */
class HttpRateLimiter {
  /**
   * @param {Object} options
   * @param {number} options.windowMs - Time window in milliseconds
   * @param {number} options.maxRequests - Maximum requests per window
   * @param {string} options.endpoint - Endpoint name for metrics
   */
  constructor(options = {}) {
    this.windowMs = options.windowMs || 60000; // 1 minute default
    this.maxRequests = options.maxRequests || 60; // 60 requests per minute default
    this.endpoint = options.endpoint || 'unknown';
    this.requests = new Map(); // ip -> { timestamps: [], blocked: false }
    this.cleanupInterval = setInterval(() => this.cleanup(), this.windowMs);
  }

  /**
   * Check if request is allowed
   * @param {string} ip - Client IP address
   * @returns {Object} { allowed: boolean, remaining: number, resetTime: number }
   */
  check(ip) {
    const now = Date.now();
    const windowStart = now - this.windowMs;

    // Get or create client record
    let record = this.requests.get(ip);
    if (!record) {
      record = { timestamps: [] };
      this.requests.set(ip, record);
    }

    // Remove old timestamps outside window
    record.timestamps = record.timestamps.filter(ts => ts > windowStart);

    const remaining = Math.max(0, this.maxRequests - record.timestamps.length);
    const resetTime = record.timestamps.length > 0 ? record.timestamps[0] + this.windowMs : now + this.windowMs;

    if (record.timestamps.length >= this.maxRequests) {
      // Rate limited
      return { allowed: false, remaining: 0, resetTime };
    }

    // Allow request
    record.timestamps.push(now);
    return { allowed: true, remaining, resetTime };
  }

  /**
   * Clean up old entries
   */
  cleanup() {
    const now = Date.now();
    const windowStart = now - this.windowMs;
    for (const [ip, record] of this.requests.entries()) {
      record.timestamps = record.timestamps.filter(ts => ts > windowStart);
      if (record.timestamps.length === 0) {
        this.requests.delete(ip);
      }
    }
  }

  /**
   * Reset all data
   */
  reset() {
    this.requests.clear();
  }

  /**
   * Get current stats
   */
  getStats() {
    return {
      endpoint: this.endpoint,
      maxRequests: this.maxRequests,
      windowMs: this.windowMs,
      activeClients: this.requests.size,
    };
  }
}

// Create rate limiters for each endpoint
const healthLimiter = new HttpRateLimiter({
  windowMs: 60000, // 1 minute
  maxRequests: 120, // 120 requests per minute (2/sec)
  endpoint: 'health',
});

const metricsLimiter = new HttpRateLimiter({
  windowMs: 60000,
  maxRequests: 60, // 60 requests per minute (1/sec)
  endpoint: 'metrics',
});

const statsLimiter = new HttpRateLimiter({
  windowMs: 60000,
  maxRequests: 30, // 30 requests per minute
  endpoint: 'stats',
});

/**
 * Get client IP from request
 * @param {http.IncomingMessage} req
 * @returns {string}
 */
function getClientIp(req) {
  // Check various headers for real IP (behind proxy)
  const forwarded = req.headers['x-forwarded-for'];
  if (forwarded) {
    return forwarded.split(',')[0].trim();
  }
  const realIp = req.headers['x-real-ip'];
  if (realIp) {
    return realIp;
  }
  return req.socket?.remoteAddress || 'unknown';
}

/**
 * Rate limiter middleware for health endpoints
 * @param {http.IncomingMessage} req
 * @param {http.ServerResponse} res
 * @param {Function} next - Next handler
 */
function rateLimitMiddleware(req, res, next) {
  const startTime = Date.now();
  const ip = getClientIp(req);
  const endpoint = req.url.split('?')[0].replace('/', '') || 'health';

  // Select appropriate limiter
  let limiter;
  if (req.url.includes('/metrics')) {
    limiter = metricsLimiter;
  } else if (req.url.includes('/stats')) {
    limiter = statsLimiter;
  } else {
    limiter = healthLimiter;
  }

  // Check rate limit
  const result = limiter.check(ip);

  // Update metrics
  setHttpRateLimitRemaining(endpoint, result.remaining);

  if (!result.allowed) {
    // Rate limited
    recordRateLimitHit('http', 'global');
    recordHealthRequest(endpoint, 'rate_limited');
    recordSecurityEvent('http_rate_limit_exceeded', 'medium');

    res.setHeader('Retry-After', Math.ceil((result.resetTime - Date.now()) / 1000));
    res.setHeader('X-RateLimit-Limit', limiter.maxRequests);
    res.setHeader('X-RateLimit-Remaining', 0);
    res.setHeader('X-RateLimit-Reset', Math.ceil(result.resetTime / 1000));

    res.writeHead(429, {
      'Content-Type': 'application/json',
      'Retry-After': Math.ceil((result.resetTime - Date.now()) / 1000),
    });
    res.end(JSON.stringify({
      error: 'Too Many Requests',
      message: 'Rate limit exceeded. Please try again later.',
      retryAfter: Math.ceil((result.resetTime - Date.now()) / 1000),
    }));
    return;
  }

  // Track active connections
  setHealthActiveConnections(healthLimiter.requests.size + metricsLimiter.requests.size + statsLimiter.requests.size);

  // Add rate limit headers
  res.setHeader('X-RateLimit-Limit', limiter.maxRequests);
  res.setHeader('X-RateLimit-Remaining', result.remaining);
  res.setHeader('X-RateLimit-Reset', Math.ceil(result.resetTime / 1000));

  // Wrap response to record metrics
  const originalEnd = res.end;
  res.end = function(chunk, encoding) {
    const duration = Date.now() - startTime;
    const statusCode = res.statusCode;

    // Record metrics
    recordHealthRequest(endpoint, statusCode >= 400 ? 'error' : 'success');

    // Call original end
    originalEnd.call(this, chunk, encoding);
  };

  next();
}

/**
 * Get all limiter stats
 * @returns {Object}
 */
function getAllStats() {
  return {
    health: healthLimiter.getStats(),
    metrics: metricsLimiter.getStats(),
    stats: statsLimiter.getStats(),
  };
}

/**
 * Reset all limiters (for testing)
 */
function resetAll() {
  healthLimiter.reset();
  metricsLimiter.reset();
  statsLimiter.reset();
}

module.exports = {
  HttpRateLimiter,
  healthLimiter,
  metricsLimiter,
  statsLimiter,
  rateLimitMiddleware,
  getClientIp,
  getAllStats,
  resetAll,
};