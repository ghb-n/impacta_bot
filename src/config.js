/**
 * @file Configuration module for Impacta_Bot
 * Centralizes all environment variables with validation, defaults, and type coercion
 */

const fs = require('fs');
const path = require('path');

let configCache = null;

/**
 * Configuration schema with validation rules
 * @typedef {Object} ConfigSchema
 * @property {string} FLUXER_BOT_TOKEN - Bot token (required)
 * @property {string} OWNER_ID - Owner user ID (required for owner-only commands)
 * @property {string} SERVER_ID - Target server ID for single-server mode
 * @property {string} VERIFIED_ROLE_ID - Role ID for verification reaction role
 * @property {string} WELCOME_CHANNEL_ID - Channel ID for welcome messages
 * @property {string} LOG_CHANNEL_ID - Channel ID for audit logs
 * @property {string} AUTO_ROLE_ID - Role ID to assign on member join
 * @property {string} LOG_LEVEL - Log level (debug, info, warn, error)
 * @property {number} HEALTH_PORT - HTTP health check port
 * @property {number} COMMAND_COOLDOWN_MS - Global command cooldown in milliseconds
 * @property {string} REACTION_ROLES_FILE - Path to reaction roles JSON file
 * @property {string} CASES_FILE - Path to cases/modlog JSON file
 * @property {string} REMINDERS_FILE - Path to reminders JSON file
 * @property {string} CUSTOM_COMMANDS_FILE - Path to custom commands JSON file
 * @property {string} DATA_DIR - Base directory for persistent data (PVC support)
 * @property {boolean} DEVELOPMENT - Enable development mode
 * @property {string} NODE_ENV - Node environment
 * @property {string} PREFIX - Command prefix
 */

/**
 * @type {ConfigSchema}
 */
const config = {
  // Core (required)
  FLUXER_BOT_TOKEN: process.env.FLUXER_BOT_TOKEN,
  OWNER_ID: process.env.OWNER_ID,

  // Server targeting
  SERVER_ID: process.env.SERVER_ID || null,

  // Feature toggles / IDs
  VERIFIED_ROLE_ID: process.env.VERIFIED_ROLE_ID || null,
  WELCOME_CHANNEL_ID: process.env.WELCOME_CHANNEL_ID || null,
  LOG_CHANNEL_ID: process.env.LOG_CHANNEL_ID || null,
  AUTO_ROLE_ID: process.env.AUTO_ROLE_ID || null,
  TICKET_CATEGORY_ID: process.env.TICKET_CATEGORY_ID || null,

  // Logging
  LOG_LEVEL: (process.env.LOG_LEVEL || 'info').toLowerCase(),

  // Health & performance
  HEALTH_PORT: parseInt(process.env.HEALTH_PORT || '3000', 10),
  COMMAND_COOLDOWN_MS: parseInt(process.env.COMMAND_COOLDOWN_MS || '3000', 10),
  HEALTH_CORS_ORIGIN: process.env.HEALTH_CORS_ORIGIN || 'none',

  // Storage paths (support PVC via DATA_DIR)
  DATA_DIR: process.env.DATA_DIR || path.join(__dirname, '..', '..'),
  REACTION_ROLES_FILE: process.env.REACTION_ROLES_FILE || '',
  CASES_FILE: process.env.CASES_FILE || '',
  REMINDERS_FILE: process.env.REMINDERS_FILE || '',
  CUSTOM_COMMANDS_FILE: process.env.CUSTOM_COMMANDS_FILE || '',

  // Environment
  DEVELOPMENT: process.env.NODE_ENV === 'development',
  NODE_ENV: process.env.NODE_ENV || 'production',
  PREFIX: process.env.PREFIX || '!',
  APPLICATION_ID: process.env.APPLICATION_ID || null,
};

/**
 * Resolves storage file paths, using DATA_DIR as base if set
 * @returns {ConfigSchema} Config with resolved paths
 */
function resolvePaths() {
  const baseDir = config.DATA_DIR;
  config.REACTION_ROLES_FILE = config.REACTION_ROLES_FILE || path.join(baseDir, 'reactionroles.json');
  config.CASES_FILE = config.CASES_FILE || path.join(baseDir, 'cases.json');
  config.REMINDERS_FILE = config.REMINDERS_FILE || path.join(baseDir, 'reminders.json');
  config.CUSTOM_COMMANDS_FILE = config.CUSTOM_COMMANDS_FILE || path.join(baseDir, 'customcommands.json');
  return config;
}

/**
 * Validates configuration and throws on critical errors
 * @returns {ConfigSchema} Validated config
 * @throws {Error} If required config is missing or invalid
 */
function validate() {
  const errors = [];
  const warnings = [];

  // Required
  if (!config.FLUXER_BOT_TOKEN) {
    errors.push('FLUXER_BOT_TOKEN is required');
  }

  if (!config.OWNER_ID) {
    warnings.push('OWNER_ID not set - owner-only commands will not work');
  } else if (!/^\d{17,19}$/.test(config.OWNER_ID)) {
    errors.push('OWNER_ID must be a valid snowflake ID');
  }

  // Optional but validated if present
  const snowflakeFields = [
    'SERVER_ID', 'VERIFIED_ROLE_ID', 'WELCOME_CHANNEL_ID',
    'LOG_CHANNEL_ID', 'AUTO_ROLE_ID', 'TICKET_CATEGORY_ID'
  ];
  for (const field of snowflakeFields) {
    if (config[field] && !/^\d{17,19}$/.test(config[field])) {
      errors.push(`${field} must be a valid snowflake ID`);
    }
  }

  // Log level validation
  const validLogLevels = ['debug', 'info', 'warn', 'error'];
  if (!validLogLevels.includes(config.LOG_LEVEL)) {
    warnings.push(`Invalid LOG_LEVEL "${config.LOG_LEVEL}", defaulting to "info"`);
    config.LOG_LEVEL = 'info';
  }

  // Numeric validation
  if (isNaN(config.HEALTH_PORT) || config.HEALTH_PORT < 1 || config.HEALTH_PORT > 65535) {
    errors.push('HEALTH_PORT must be a valid port number (1-65535)');
  }

  if (isNaN(config.COMMAND_COOLDOWN_MS) || config.COMMAND_COOLDOWN_MS < 0) {
    errors.push('COMMAND_COOLDOWN_MS must be a non-negative number');
  }

  // Ensure data directory exists
  try {
    if (!fs.existsSync(config.DATA_DIR)) {
      fs.mkdirSync(config.DATA_DIR, { recursive: true });
    }
  } catch (e) {
    errors.push(`Cannot create DATA_DIR "${config.DATA_DIR}": ${e.message}`);
  }

  // Output warnings
  for (const warn of warnings) {
    console.warn(`[CONFIG WARN] ${warn}`);
  }

  // Throw on errors
  if (errors.length > 0) {
    const msg = 'Configuration validation failed:\n' + errors.map(e => `  - ${e}`).join('\n');
    throw new Error(msg);
  }

  return config;
}

/**
 * Initializes configuration: resolves paths and validates
 * Call this once at startup
 * @returns {ConfigSchema} Fully initialized config
 */
function init() {
  if (configCache) return configCache;
  resolvePaths();
  configCache = validate();
  return configCache;
}

/**
 * Gets a config value with optional default (does not trigger validation)
 * @param {string} key - Config key
 * @param {*} defaultValue - Default if not set
 * @returns {*} Config value or default
 */
function get(key, defaultValue = undefined) {
  // Use cached validated config if available, otherwise use raw config
  const source = configCache || config;
  return source[key] !== undefined ? source[key] : defaultValue;
}

/**
 * Gets the full config object (initializes if needed)
 * @returns {ConfigSchema}
 */
function getConfig() {
  if (!configCache) init();
  return configCache;
}

/**
 * Checks if running in development mode (does not trigger validation)
 * @returns {boolean}
 */
function isDevelopment() {
  const source = configCache || config;
  return source.DEVELOPMENT;
}

/**
 * Checks if single-server mode is enabled (does not trigger validation)
 * @returns {boolean}
 */
function isSingleServerMode() {
  const source = configCache || config;
  return !!source.SERVER_ID;
}

module.exports = {
  config,
  init,
  get,
  getConfig,
  validate,
  resolvePaths,
  isDevelopment,
  isSingleServerMode,
};