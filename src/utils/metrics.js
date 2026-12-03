/**
 * @file Prometheus metrics for Impacta_Bot
 * Provides counters, histograms, and gauges for monitoring
 */

const { config, get } = require('../config');

/** @type {Object|null} Prometheus client */
let promClient = null;

/** @type {Object|null} Prometheus registry */
let register = null;

/** @type {boolean} Whether metrics are enabled */
let metricsEnabled = false;

/** @type {Object} Metric instances */
const metrics = {};

/**
 * Initializes Prometheus metrics
 * Call this once at startup after config is loaded
 * @returns {boolean} True if initialization succeeded
 */
function initMetrics() {
  if (metricsEnabled) return true;

  try {
    // eslint-disable-next-line global-require
    promClient = require('prom-client');
    register = new promClient.Registry();

    // Add default metrics (CPU, memory, etc.)
    promClient.collectDefaultMetrics({ register, prefix: 'bot_' });

    // ==========================================
    // COUNTERS
    // ==========================================

    /** Total commands executed */
    metrics.commandsTotal = new promClient.Counter({
      name: 'bot_commands_total',
      help: 'Total number of commands executed',
      labelNames: ['command', 'guild_id', 'success'],
      registers: [register],
    });

    /** Total messages processed */
    metrics.messagesProcessed = new promClient.Counter({
      name: 'bot_messages_processed_total',
      help: 'Total number of messages processed',
      labelNames: ['guild_id', 'type'], // type: command, reaction, join, leave, etc.
      registers: [register],
    });

    /** Total errors */
    metrics.errorsTotal = new promClient.Counter({
      name: 'bot_errors_total',
      help: 'Total number of errors',
      labelNames: ['type', 'command'], // type: command, event, api, internal
      registers: [register],
    });

    /** Total reaction role assignments */
    metrics.reactionRolesAssigned = new promClient.Counter({
      name: 'bot_reaction_roles_assigned_total',
      help: 'Total number of reaction roles assigned',
      labelNames: ['guild_id', 'role_id', 'action'], // action: add, remove
      registers: [register],
    });

    /** Total moderation actions */
    metrics.modActionsTotal = new promClient.Counter({
      name: 'bot_mod_actions_total',
      help: 'Total number of moderation actions',
      labelNames: ['action', 'guild_id', 'success'], // action: kick, ban, timeout, etc.
      registers: [register],
    });

    /** Total custom commands executed */
    metrics.customCommandsTotal = new promClient.Counter({
      name: 'bot_custom_commands_total',
      help: 'Total number of custom commands executed',
      labelNames: ['command', 'guild_id'],
      registers: [register],
    });

    /** Total reminders triggered */
    metrics.remindersTriggered = new promClient.Counter({
      name: 'bot_reminders_triggered_total',
      help: 'Total number of reminders triggered',
      labelNames: ['guild_id'],
      registers: [register],
    });

    // ==========================================
    // HISTOGRAMS
    // ==========================================

    /** Command execution duration in seconds */
    metrics.commandDuration = new promClient.Histogram({
      name: 'bot_command_duration_seconds',
      help: 'Command execution duration in seconds',
      labelNames: ['command', 'guild_id'],
      buckets: [0.01, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10],
      registers: [register],
    });

    /** API request duration in seconds */
    metrics.apiRequestDuration = new promClient.Histogram({
      name: 'bot_api_request_duration_seconds',
      help: 'Fluxer API request duration in seconds',
      labelNames: ['method', 'endpoint', 'status'],
      buckets: [0.01, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10],
      registers: [register],
    });

    /** Message processing duration in seconds */
    metrics.messageProcessDuration = new promClient.Histogram({
      name: 'bot_message_process_duration_seconds',
      help: 'Message processing duration in seconds',
      labelNames: ['type'],
      buckets: [0.001, 0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1],
      registers: [register],
    });

    // ==========================================
    // GAUGES
    // ==========================================

    /** Active reaction roles */
    metrics.reactionRolesActive = new promClient.Gauge({
      name: 'bot_reaction_roles_active',
      help: 'Number of active reaction role configurations',
      labelNames: ['guild_id'],
      registers: [register],
    });

    /** Guild member count */
    metrics.guildMembers = new promClient.Gauge({
      name: 'bot_guild_members',
      help: 'Number of members in the guild',
      labelNames: ['guild_id'],
      registers: [register],
    });

    /** WebSocket ping in milliseconds */
    metrics.wsPing = new promClient.Gauge({
      name: 'bot_ws_ping_ms',
      help: 'WebSocket ping in milliseconds',
      registers: [register],
    });

    /** Heap memory used in bytes */
    metrics.heapUsedBytes = new promClient.Gauge({
      name: 'bot_heap_used_bytes',
      help: 'Heap memory used in bytes',
      registers: [register],
    });

    /** Heap memory total in bytes */
    metrics.heapTotalBytes = new promClient.Gauge({
      name: 'bot_heap_total_bytes',
      help: 'Total heap memory in bytes',
      registers: [register],
    });

    /** External memory in bytes */
    metrics.externalMemoryBytes = new promClient.Gauge({
      name: 'bot_external_memory_bytes',
      help: 'External memory used in bytes',
      registers: [register],
    });

    /** RSS memory in bytes */
    metrics.rssBytes = new promClient.Gauge({
      name: 'bot_rss_bytes',
      help: 'Resident Set Size memory in bytes',
      registers: [register],
    });

    /** Bot uptime in seconds */
    metrics.uptimeSeconds = new promClient.Gauge({
      name: 'bot_uptime_seconds',
      help: 'Bot uptime in seconds',
      registers: [register],
    });

    /** Connected guilds count */
    metrics.guildsConnected = new promClient.Gauge({
      name: 'bot_guilds_connected',
      help: 'Number of connected guilds',
      registers: [register],
    });

    /** Active cooldowns */
    metrics.activeCooldowns = new promClient.Gauge({
      name: 'bot_active_cooldowns',
      help: 'Number of active command cooldowns',
      registers: [register],
    });

    /** Pending reminders */
    metrics.pendingReminders = new promClient.Gauge({
      name: 'bot_pending_reminders',
      help: 'Number of pending reminders',
      registers: [register],
    });

    /** Custom commands count */
    metrics.customCommandsCount = new promClient.Gauge({
      name: 'bot_custom_commands_count',
      help: 'Number of custom commands',
      labelNames: ['guild_id'],
      registers: [register],
    });

    // ==========================================
    // SECURITY METRICS
    // ==========================================

    /** Failed authentication attempts */
    metrics.authFailuresTotal = new promClient.Counter({
      name: 'bot_auth_failures_total',
      help: 'Total number of failed authentication attempts',
      labelNames: ['reason'], // invalid_token, missing_token, expired_token
      registers: [register],
    });

    /** Permission denied events */
    metrics.permissionDeniedTotal = new promClient.Counter({
      name: 'bot_permission_denied_total',
      help: 'Total number of permission denied events',
      labelNames: ['command', 'guild_id', 'required_permission'],
      registers: [register],
    });

    /** Rate limit hits (command cooldown) */
    metrics.rateLimitHitsTotal = new promClient.Counter({
      name: 'bot_rate_limit_hits_total',
      help: 'Total number of rate limit hits',
      labelNames: ['type', 'guild_id'], // type: command, http
      registers: [register],
    });

    /** Health endpoint requests */
    metrics.healthEndpointRequestsTotal = new promClient.Counter({
      name: 'bot_health_endpoint_requests_total',
      help: 'Total number of health endpoint requests',
      labelNames: ['endpoint', 'status'], // endpoint: health, metrics, stats; status: success, error
      registers: [register],
    });

    /** Security events (generic) */
    metrics.securityEventsTotal = new promClient.Counter({
      name: 'bot_security_events_total',
      help: 'Total number of security events',
      labelNames: ['event_type', 'severity'], // event_type: unauthorized_access, suspicious_activity, etc.; severity: low, medium, high, critical
      registers: [register],
    });

    /** Active HTTP connections to health endpoint */
    metrics.healthActiveConnections = new promClient.Gauge({
      name: 'bot_health_active_connections',
      help: 'Number of active connections to health endpoints',
      registers: [register],
    });

    /** HTTP rate limit remaining */
    metrics.httpRateLimitRemaining = new promClient.Gauge({
      name: 'bot_http_rate_limit_remaining',
      help: 'Remaining HTTP requests in current rate limit window',
      labelNames: ['endpoint'],
      registers: [register],
    });

    /** Cache statistics */
    metrics.cacheSize = new promClient.Gauge({
      name: 'bot_cache_size',
      help: 'Cache size by type',
      labelNames: ['type'], // guilds, channels, messages, members, users
      registers: [register],
    });

    metricsEnabled = true;
    return true;
  } catch (e) {
    // prom-client not available, metrics disabled
    metricsEnabled = false;
    return false;
  }
}

/**
 * Records a command execution
 * @param {string} command - Command name
 * @param {string} guildId - Guild ID
 * @param {boolean} success - Whether command succeeded
 * @param {number} [durationMs] - Duration in milliseconds
 * @returns {void}
 */
function recordCommand(command, guildId, success, durationMs) {
  if (!metricsEnabled) return;
  try {
    metrics.commandsTotal.inc({ command, guild_id: guildId, success: String(success) });
    if (durationMs !== undefined) {
      metrics.commandDuration.observe({ command, guild_id: guildId }, durationMs / 1000);
    }
  } catch (e) {
    // Ignore metrics errors
  }
}

/**
 * Records a message processed
 * @param {string} guildId - Guild ID
 * @param {string} type - Message type (command, reaction, join, leave, etc.)
 * @returns {void}
 */
function recordMessageProcessed(guildId, type) {
  if (!metricsEnabled) return;
  try {
    metrics.messagesProcessed.inc({ guild_id: guildId, type });
  } catch (e) {
    // Ignore
  }
}

/**
 * Records an error
 * @param {string} type - Error type (command, event, api, internal)
 * @param {string} [command] - Command name if applicable
 * @returns {void}
 */
function recordError(type, command) {
  if (!metricsEnabled) return;
  try {
    metrics.errorsTotal.inc({ type, command: command || 'unknown' });
  } catch (e) {
    // Ignore
  }
}

/**
 * Records a reaction role assignment
 * @param {string} guildId - Guild ID
 * @param {string} roleId - Role ID
 * @param {string} action - Action (add, remove)
 * @returns {void}
 */
function recordReactionRole(guildId, roleId, action) {
  if (!metricsEnabled) return;
  try {
    metrics.reactionRolesAssigned.inc({ guild_id: guildId, role_id: roleId, action });
  } catch (e) {
    // Ignore
  }
}

/**
 * Records a moderation action
 * @param {string} action - Action (kick, ban, timeout, untimeout, purge, slowmode)
 * @param {string} guildId - Guild ID
 * @param {boolean} success - Whether action succeeded
 * @returns {void}
 */
function recordModAction(action, guildId, success) {
  if (!metricsEnabled) return;
  try {
    metrics.modActionsTotal.inc({ action, guild_id: guildId, success: String(success) });
  } catch (e) {
    // Ignore
  }
}

/**
 * Records a custom command execution
 * @param {string} command - Command name
 * @param {string} guildId - Guild ID
 * @returns {void}
 */
function recordCustomCommand(command, guildId) {
  if (!metricsEnabled) return;
  try {
    metrics.customCommandsTotal.inc({ command, guild_id: guildId });
  } catch (e) {
    // Ignore
  }
}

/**
 * Records a reminder triggered
 * @param {string} guildId - Guild ID
 * @returns {void}
 */
function recordReminderTriggered(guildId) {
  if (!metricsEnabled) return;
  try {
    metrics.remindersTriggered.inc({ guild_id: guildId });
  } catch (e) {
    // Ignore
  }
}

/**
 * Records a failed authentication attempt
 * @param {string} reason - Reason for failure (invalid_token, missing_token, expired_token, invalid_signature)
 * @returns {void}
 */
function recordAuthFailure(reason) {
  if (!metricsEnabled) return;
  try {
    metrics.authFailuresTotal.inc({ reason });
  } catch (e) {
    // Ignore
  }
}

/**
 * Records a permission denied event
 * @param {string} command - Command name
 * @param {string} guildId - Guild ID
 * @param {string} requiredPermission - Required permission that was missing
 * @returns {void}
 */
function recordPermissionDenied(command, guildId, requiredPermission) {
  if (!metricsEnabled) return;
  try {
    metrics.permissionDeniedTotal.inc({ command, guild_id: guildId, required_permission: requiredPermission });
  } catch (e) {
    // Ignore
  }
}

/**
 * Records a rate limit hit
 * @param {string} type - Rate limit type (command, http)
 * @param {string} guildId - Guild ID
 * @returns {void}
 */
function recordRateLimitHit(type, guildId) {
  if (!metricsEnabled) return;
  try {
    metrics.rateLimitHitsTotal.inc({ type, guild_id: guildId || 'global' });
  } catch (e) {
    // Ignore
  }
}

/**
 * Records a health endpoint request
 * @param {string} endpoint - Endpoint name (health, metrics, stats)
 * @param {string} status - Request status (success, error)
 * @returns {void}
 */
function recordHealthRequest(endpoint, status) {
  if (!metricsEnabled) return;
  try {
    metrics.healthEndpointRequestsTotal.inc({ endpoint, status });
  } catch (e) {
    // Ignore
  }
}

/**
 * Records a security event
 * @param {string} eventType - Type of security event (unauthorized_access, suspicious_activity, invalid_input, etc.)
 * @param {string} severity - Severity (low, medium, high, critical)
 * @returns {void}
 */
function recordSecurityEvent(eventType, severity) {
  if (!metricsEnabled) return;
  try {
    metrics.securityEventsTotal.inc({ event_type: eventType, severity });
  } catch (e) {
    // Ignore
  }
}

/**
 * Sets active health connections count
 * @param {number} count - Number of active connections
 * @returns {void}
 */
function setHealthActiveConnections(count) {
  if (!metricsEnabled) return;
  try {
    metrics.healthActiveConnections.set(count);
  } catch (e) {
    // Ignore
  }
}

/**
 * Sets HTTP rate limit remaining
 * @param {string} endpoint - Endpoint name
 * @param {number} remaining - Remaining requests
 * @returns {void}
 */
function setHttpRateLimitRemaining(endpoint, remaining) {
  if (!metricsEnabled) return;
  try {
    metrics.httpRateLimitRemaining.set({ endpoint }, remaining);
  } catch (e) {
    // Ignore
  }
}

/**
 * Records API request duration
 * @param {string} method - HTTP method
 * @param {string} endpoint - API endpoint
 * @param {number} status - HTTP status code
 * @param {number} durationMs - Duration in milliseconds
 * @returns {void}
 */
function recordApiRequest(method, endpoint, status, durationMs) {
  if (!metricsEnabled) return;
  try {
    metrics.apiRequestDuration.observe({ method, endpoint, status: String(status) }, durationMs / 1000);
  } catch (e) {
    // Ignore
  }
}

/**
 * Records message processing duration
 * @param {string} type - Message type
 * @param {number} durationMs - Duration in milliseconds
 * @returns {void}
 */
function recordMessageProcessDuration(type, durationMs) {
  if (!metricsEnabled) return;
  try {
    metrics.messageProcessDuration.observe({ type }, durationMs / 1000);
  } catch (e) {
    // Ignore
  }
}

/**
 * Updates gauge metrics from bot state
 * @param {Object} state - Current bot state
 * @returns {void}
 */
function updateGauges(state) {
  if (!metricsEnabled) return;

  try {
    if (state.reactionRoles !== undefined) {
      metrics.reactionRolesActive.set({ guild_id: state.guildId || 'global' }, state.reactionRoles);
    }
    if (state.guildMembers !== undefined) {
      metrics.guildMembers.set({ guild_id: state.guildId }, state.guildMembers);
    }
    if (state.wsPing !== undefined) {
      metrics.wsPing.set(state.wsPing);
    }
    if (state.memory) {
      metrics.heapUsedBytes.set(state.memory.heapUsed);
      metrics.heapTotalBytes.set(state.memory.heapTotal);
      metrics.externalMemoryBytes.set(state.memory.external || 0);
      metrics.rssBytes.set(state.memory.rss);
    }
    if (state.uptime !== undefined) {
      metrics.uptimeSeconds.set(state.uptime);
    }
    if (state.guildsConnected !== undefined) {
      metrics.guildsConnected.set(state.guildsConnected);
    }
    if (state.activeCooldowns !== undefined) {
      metrics.activeCooldowns.set(state.activeCooldowns);
    }
    if (state.pendingReminders !== undefined) {
      metrics.pendingReminders.set(state.pendingReminders);
    }
    if (state.customCommandsCount !== undefined) {
      metrics.customCommandsCount.set({ guild_id: state.guildId || 'global' }, state.customCommandsCount);
    }
    if (state.cache) {
      for (const [type, size] of Object.entries(state.cache)) {
        metrics.cacheSize.set({ type }, size);
      }
    }
  } catch (e) {
    // Ignore
  }
}

/**
 * Gets the Prometheus registry for /metrics endpoint
 * @returns {Object|null} Prometheus registry or null if not initialized
 */
function getRegistry() {
  return register;
}

/**
 * Gets metrics as Prometheus text format
 * @returns {Promise<string>} Metrics in Prometheus format
 */
async function getMetrics() {
  if (!metricsEnabled || !register) {
    return '# Metrics not enabled\n';
  }
  try {
    return await register.metrics();
  } catch (e) {
    return `# Error generating metrics: ${e.message}\n`;
  }
}

/**
 * Gets content type for Prometheus metrics
 * @returns {string} Content type
 */
function getContentType() {
  if (!metricsEnabled || !promClient) {
    return 'text/plain; version=0.0.4; charset=utf-8';
  }
  return promClient.register.contentType;
}

/**
 * Checks if metrics are enabled
 * @returns {boolean}
 */
function isEnabled() {
  return metricsEnabled;
}

/**
 * Resets all metrics (for testing)
 * @returns {void}
 */
function resetMetrics() {
  if (!metricsEnabled || !register) return;
  try {
    register.clear();
  } catch (e) {
    // Ignore
  }
}

module.exports = {
  initMetrics,
  recordCommand,
  recordMessageProcessed,
  recordError,
  recordReactionRole,
  recordModAction,
  recordCustomCommand,
  recordReminderTriggered,
  recordApiRequest,
  recordMessageProcessDuration,
  updateGauges,
  getRegistry,
  getMetrics,
  getContentType,
  isEnabled,
  resetMetrics,
  metrics, // Expose raw metrics for advanced use
  // Security metrics
  recordAuthFailure,
  recordPermissionDenied,
  recordRateLimitHit,
  recordHealthRequest,
  recordSecurityEvent,
  setHealthActiveConnections,
  setHttpRateLimitRemaining,
};