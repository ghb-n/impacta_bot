/**
 * @file Helper functions for Impacta_Bot
 * Common utilities: duration parsing, user mentions, validation, audit logs
 */

const { parseUserMention: fluxerParseUserMention } = require('@fluxerjs/core');
const { config, get } = require('../config');
const logger = require('../logger');

/**
 * Parses a duration string into milliseconds
 * Supports formats: 1s, 1m, 1h, 1d, 1w, or combinations like 1h30m
 * @param {string} input - Duration string
 * @returns {number|null} Milliseconds or null if invalid
 */
function parseDuration(input) {
  if (!input || typeof input !== 'string') return null;

  const regex = /^(\d+)([smhdw])/g;
  let totalMs = 0;
  let match;
  let hasMatch = false;

  while ((match = regex.exec(input)) !== null) {
    hasMatch = true;
    const value = parseInt(match[1], 10);
    const unit = match[2];

    switch (unit) {
      case 's': totalMs += value * 1000; break;
      case 'm': totalMs += value * 60 * 1000; break;
      case 'h': totalMs += value * 60 * 60 * 1000; break;
      case 'd': totalMs += value * 24 * 60 * 60 * 1000; break;
      case 'w': totalMs += value * 7 * 24 * 60 * 60 * 1000; break;
    }
  }

  // Also handle pure numbers as seconds
  if (!hasMatch && /^\d+$/.test(input)) {
    return parseInt(input, 10) * 1000;
  }

  return hasMatch ? totalMs : null;
}

/**
 * Formats milliseconds into a human-readable duration string
 * @param {number} ms - Duration in milliseconds
 * @param {Object} [options={}] - Options
 * @param {boolean} [options.short=false] - Use short format (1h vs 1 hour)
 * @param {number} [options.maxUnits=2] - Maximum units to show
 * @returns {string} Formatted duration
 */
function formatDuration(ms, options = {}) {
  const { short = false, maxUnits = 2 } = options;

  if (ms < 1000) return `${ms}ms`;

  const units = [
    { name: short ? 'w' : 'semana', ms: 7 * 24 * 60 * 60 * 1000 },
    { name: short ? 'd' : 'dia', ms: 24 * 60 * 60 * 1000 },
    { name: short ? 'h' : 'hora', ms: 60 * 60 * 1000 },
    { name: short ? 'm' : 'min', ms: 60 * 1000 },
    { name: short ? 's' : 'seg', ms: 1000 },
  ];

  let remaining = ms;
  const parts = [];

  for (const unit of units) {
    if (parts.length >= maxUnits) break;
    const value = Math.floor(remaining / unit.ms);
    if (value > 0) {
      parts.push(short ? `${value}${unit.name}` : `${value} ${unit.name}${value !== 1 ? 's' : ''}`);
      remaining -= value * unit.ms;
    }
  }

  return parts.length ? parts.join(short ? ' ' : ', ') : '0s';
}

/**
 * Parses a user mention or ID string
 * @param {string} input - User mention (<@123> or <@!123>) or raw ID
 * @returns {string|null} User ID or null if invalid
 */
function parseUserMention(input) {
  if (!input) return null;

  // Try Fluxer's built-in parser first
  const fluxerResult = fluxerParseUserMention(input);
  if (fluxerResult) return fluxerResult;

  // Fallback: check if it's a raw snowflake
  if (/^\d{17,19}$/.test(input)) return input;

  return null;
}

/**
 * Parses a role mention or ID string
 * @param {string} input - Role mention (<@&123>) or raw ID
 * @returns {string|null} Role ID or null if invalid
 */
function parseRoleMention(input) {
  if (!input) return null;

  // Role mention format: <@&123456789>
  const match = input.match(/^<@&(\d{17,19})>$/);
  if (match) return match[1];

  // Raw snowflake
  if (/^\d{17,19}$/.test(input)) return input;

  return null;
}

/**
 * Parses a channel mention or ID string
 * @param {string} input - Channel mention (<#123>) or raw ID
 * @returns {string|null} Channel ID or null if invalid
 */
function parseChannelMention(input) {
  if (!input) return null;

  const match = input.match(/^<#(\d{17,19})>$/);
  if (match) return match[1];

  if (/^\d{17,19}$/.test(input)) return input;

  return null;
}

/**
 * Validates if the bot should operate in the given guild
 * @param {string} guildId - Guild ID to check
 * @returns {boolean} True if valid (or single-server mode disabled)
 */
function isValidServer(guildId) {
  const serverId = get('SERVER_ID');
  if (!serverId) return true; // Multi-server mode
  return guildId === serverId;
}

/**
 * Validates if a guild is the target server
 * @param {Object} guild - Guild object
 * @returns {boolean} True if it's the target server
 */
function isTargetGuild(guild) {
  const serverId = get('SERVER_ID');
  if (!serverId) return false;
  return guild?.id === serverId;
}

/**
 * Sends an audit log embed to the configured log channel
 * @param {Object} client - Fluxer client
 * @param {EmbedBuilder} embed - Embed to send
 * @returns {Promise<boolean>} True if sent successfully
 */
async function sendAuditLog(client, embed) {
  const logChannelId = get('LOG_CHANNEL_ID');
  if (!logChannelId) return false;

  try {
    const channel = await client.channels.resolve(logChannelId);
    if (!channel) {
      logger.warn('Audit log channel not found in cache', { channelId: logChannelId });
      return false;
    }
    await channel.send({ embeds: [embed] });
    return true;
  } catch (e) {
    logger.error('Failed to send audit log', { error: e.message, channelId: logChannelId });
    return false;
  }
}

/**
 * Sends a simple text audit log
 * @param {Object} client - Fluxer client
 * @param {string} content - Message content
 * @returns {Promise<boolean>} True if sent successfully
 */
async function sendAuditLogText(client, content) {
  const logChannelId = get('LOG_CHANNEL_ID');
  if (!logChannelId) return false;

  try {
    const channel = await client.channels.resolve(logChannelId);
    if (!channel) return false;
    await channel.send({ content });
    return true;
  } catch (e) {
    logger.error('Failed to send audit log text', { error: e.message });
    return false;
  }
}

/**
 * Safely executes an async function and logs errors
 * @param {Function} fn - Async function to execute
 * @param {Object} [context={}] - Context for error logging
 * @returns {Promise<*>} Result or undefined on error
 */
async function safeExecute(fn, context = {}) {
  try {
    return await fn();
  } catch (e) {
    logger.error('Safe execute failed', { ...context, error: e.message, stack: e.stack });
    return undefined;
  }
}

/**
 * Retries an async function with exponential backoff
 * @param {Function} fn - Async function to retry
 * @param {Object} [options={}] - Options
 * @param {number} [options.maxRetries=3] - Maximum retries
 * @param {number} [options.baseDelay=1000] - Base delay in ms
 * @param {number} [options.maxDelay=10000] - Maximum delay in ms
 * @param {Function} [options.shouldRetry] - Function to determine if should retry
 * @returns {Promise<*>} Result
 */
async function retry(fn, options = {}) {
  const { maxRetries = 3, baseDelay = 1000, maxDelay = 10000, shouldRetry = () => true } = options;

  let lastError;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (e) {
      lastError = e;
      if (attempt === maxRetries || !shouldRetry(e)) break;

      const delay = Math.min(baseDelay * Math.pow(2, attempt), maxDelay);
      await new Promise(r => setTimeout(r, delay));
    }
  }
  throw lastError;
}

/**
 * Chunks an array into smaller arrays
 * @param {Array} array - Array to chunk
 * @param {number} size - Chunk size
 * @returns {Array<Array>} Chunked arrays
 */
function chunkArray(array, size) {
  const chunks = [];
  for (let i = 0; i < array.length; i += size) {
    chunks.push(array.slice(i, i + size));
  }
  return chunks;
}

/**
 * Capitalizes the first letter of a string
 * @param {string} str - String to capitalize
 * @returns {string} Capitalized string
 */
function capitalize(str) {
  if (!str) return '';
  return str.charAt(0).toUpperCase() + str.slice(1);
}

/**
 * Truncates a string to a maximum length
 * @param {string} str - String to truncate
 * @param {number} maxLength - Maximum length
 * @param {string} [suffix='...'] - Suffix to add
 * @returns {string} Truncated string
 */
function truncate(str, maxLength, suffix = '...') {
  if (!str || str.length <= maxLength) return str;
  return str.slice(0, maxLength - suffix.length) + suffix;
}

/**
 * Generates a random ID
 * @param {number} [length=8] - ID length
 * @returns {string} Random ID
 */
function generateId(length = 8) {
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
  let result = '';
  for (let i = 0; i < length; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
}

/**
 * Delays execution for a specified time
 * @param {number} ms - Milliseconds to wait
 * @returns {Promise<void>}
 */
function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * Creates a debounced function
 * @param {Function} fn - Function to debounce
 * @param {number} delay - Delay in ms
 * @returns {Function} Debounced function
 */
function debounce(fn, delay) {
  let timeoutId;
  return (...args) => {
    clearTimeout(timeoutId);
    timeoutId = setTimeout(() => fn(...args), delay);
  };
}

/**
 * Creates a throttled function
 * @param {Function} fn - Function to throttle
 * @param {number} limit - Time limit in ms
 * @returns {Function} Throttled function
 */
function throttle(fn, limit) {
  let inThrottle;
  return (...args) => {
    if (!inThrottle) {
      fn(...args);
      inThrottle = true;
      setTimeout(() => { inThrottle = false; }, limit);
    }
  };
}

/**
 * Deep clones an object
 * @param {*} obj - Object to clone
 * @returns {*} Cloned object
 */
function deepClone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

/**
 * Checks if an object is empty
 * @param {Object} obj - Object to check
 * @returns {boolean} True if empty
 */
function isEmpty(obj) {
  if (obj === null || obj === undefined) return true;
  if (Array.isArray(obj)) return obj.length === 0;
  if (typeof obj === 'object') return Object.keys(obj).length === 0;
  return true;
}

module.exports = {
  parseDuration,
  formatDuration,
  parseUserMention,
  parseRoleMention,
  parseChannelMention,
  isValidServer,
  isTargetGuild,
  sendAuditLog,
  sendAuditLogText,
  safeExecute,
  retry,
  chunkArray,
  capitalize,
  truncate,
  generateId,
  sleep,
  debounce,
  throttle,
  deepClone,
  isEmpty,
};