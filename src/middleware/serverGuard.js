/**
 * @file Server guard middleware for Impacta_Bot
 * Validates that events/commands are from the target server
 */

const { config, get } = require('../config');
const logger = require('../logger');

/**
 * Server guard middleware
 * Checks if the guild matches the configured SERVER_ID
 * @param {Object} [options={}] - Options
 * @param {boolean} [options.allowDms=false] - Allow DMs (no guild)
 * @param {string[]} [options.exemptEvents=[]] - Event names to exempt from guard
 * @returns {Function} Middleware function
 */
function serverGuard(options = {}) {
  const { allowDms = false, exemptEvents = [] } = options;
  const serverId = get('SERVER_ID');

  // If no server ID configured, allow all (multi-server mode)
  if (!serverId) {
    logger.debug('Server guard: No SERVER_ID configured, allowing all');
    return () => true;
  }

  /**
   * Middleware function
   * @param {Object} context - Context object (message, interaction, event data)
   * @param {string} [eventName] - Name of the event (for exemptions)
   * @returns {boolean} True if allowed
   */
  return function guard(context, eventName) {
    // Check exemptions
    if (eventName && exemptEvents.includes(eventName)) {
      return true;
    }

    // Handle DMs
    const guildId = context.guildId || context.guild?.id;
    if (!guildId) {
      if (allowDms) return true;
      logger.debug('Server guard: Blocked DM (no guild)');
      return false;
    }

    // Check if it's the target server
    const allowed = guildId === serverId;
    if (!allowed) {
      logger.debug('Server guard: Blocked non-target server', {
        guildId,
        targetServerId: serverId,
        event: eventName,
      });
    }
    return allowed;
  };
}

/**
 * Creates a message handler wrapper with server guard
 * @param {Function} handler - Original message handler
 * @param {Object} [options={}] - Guard options
 * @returns {Function} Wrapped handler
 */
function withServerGuard(handler, options = {}) {
  const guard = serverGuard(options);

  return async function guardedHandler(message, ...args) {
    if (!guard(message, 'MessageCreate')) {
      return; // Silently ignore
    }
    return handler(message, ...args);
  };
}

/**
 * Creates an interaction handler wrapper with server guard
 * @param {Function} handler - Original interaction handler
 * @param {Object} [options={}] - Guard options
 * @returns {Function} Wrapped handler
 */
function withInteractionGuard(handler, options = {}) {
  const guard = serverGuard(options);

  return async function guardedHandler(interaction, ...args) {
    if (!guard(interaction, 'InteractionCreate')) {
      return; // Silently ignore
    }
    return handler(interaction, ...args);
  };
}

/**
 * Creates an event handler wrapper with server guard
 * @param {Function} handler - Original event handler
 * @param {string} eventName - Event name
 * @param {Object} [options={}] - Guard options
 * @returns {Function} Wrapped handler
 */
function withEventGuard(handler, eventName, options = {}) {
  const guard = serverGuard(options);

  return async function guardedHandler(...args) {
    // First argument usually contains guildId
    const context = args[0];
    if (!guard(context, eventName)) {
      return;
    }
    return handler(...args);
  };
}

/**
 * Middleware for Express/HTTP routes to validate server
 * @param {Object} req - Express request
 * @param {Object} res - Express response
 * @param {Function} next - Next middleware
 */
function httpServerGuard(req, res, next) {
  const serverId = get('SERVER_ID');

  // If no server ID configured, allow all
  if (!serverId) return next();

  // Check for server ID in query, body, or headers
  const guildId = req.query.guild_id || req.body?.guild_id || req.headers['x-guild-id'];

  if (!guildId) {
    return res.status(400).json({ error: 'Missing guild_id parameter' });
  }

  if (guildId !== serverId) {
    return res.status(403).json({ error: 'Not authorized for this server' });
  }

  next();
}

module.exports = {
  serverGuard,
  withServerGuard,
  withInteractionGuard,
  withEventGuard,
  httpServerGuard,
};