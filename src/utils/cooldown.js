/**
 * @file Cooldown manager for Impacta_Bot
 * Handles command cooldowns with Map-based storage and automatic cleanup
 */

const { config, get } = require('../config');

/** @type {number} Default cooldown in milliseconds */
const DEFAULT_COOLDOWN_MS = get('COMMAND_COOLDOWN_MS', 3000);

/** @type {number} Cleanup interval (check every N operations) */
const CLEANUP_INTERVAL = 100;

/** @type {number} Cooldown entry TTL in milliseconds (1 hour) */
const ENTRY_TTL_MS = 60 * 60 * 1000;

/**
 * CooldownManager class for managing command cooldowns
 */
class CooldownManager {
  /**
   * Creates a new CooldownManager
   * @param {Object} [options={}] - Options
   * @param {number} [options.defaultCooldown=DEFAULT_COOLDOWN_MS] - Default cooldown in ms
   * @param {number} [options.cleanupInterval=CLEANUP_INTERVAL] - Cleanup every N operations
   * @param {number} [options.entryTtl=ENTRY_TTL_MS] - Entry time-to-live in ms
   */
  constructor(options = {}) {
    this.defaultCooldown = options.defaultCooldown ?? DEFAULT_COOLDOWN_MS;
    this.cleanupInterval = options.cleanupInterval ?? CLEANUP_INTERVAL;
    this.entryTtl = options.entryTtl ?? ENTRY_TTL_MS;

    /** @type {Map<string, number>} Key -> timestamp */
    this.cooldowns = new Map();

    /** @type {number} Operation counter for periodic cleanup */
    this.operationCount = 0;

    /** @type {Map<string, number>} Custom cooldowns per command (command -> ms) */
    this.customCooldowns = new Map();
  }

  /**
   * Generates a cooldown key
   * @param {string} userId - User ID
   * @param {string} command - Command name or 'global'
   * @returns {string} Cooldown key
   */
  static generateKey(userId, command) {
    return `${userId}:${command}`;
  }

  /**
   * Checks if a user is on cooldown for a command
   * @param {string} userId - User ID
   * @param {string} command - Command name or 'global'
   * @param {number} [customCooldown] - Custom cooldown in ms (overrides default)
   * @returns {number} Remaining cooldown in seconds (0 if not on cooldown)
   */
  checkCooldown(userId, command, customCooldown) {
    const key = CooldownManager.generateKey(userId, command);
    const now = Date.now();
    const lastUsed = this.cooldowns.get(key) || 0;
    const cooldownMs = customCooldown ?? this.customCooldowns.get(command) ?? this.defaultCooldown;

    if (now - lastUsed < cooldownMs) {
      return Math.ceil((cooldownMs - (now - lastUsed)) / 1000);
    }

    // Not on cooldown, set new timestamp
    this.cooldowns.set(key, now);
    this.maybeCleanup();
    return 0;
  }

  /**
   * Sets a custom cooldown for a specific command
   * @param {string} command - Command name
   * @param {number} cooldownMs - Cooldown in milliseconds
   * @returns {CooldownManager} This instance for chaining
   */
  setCommandCooldown(command, cooldownMs) {
    if (cooldownMs < 0) cooldownMs = 0;
    this.customCooldowns.set(command, cooldownMs);
    return this;
  }

  /**
   * Removes a custom cooldown for a command (reverts to default)
   * @param {string} command - Command name
   * @returns {boolean} True if custom cooldown was removed
   */
  removeCommandCooldown(command) {
    return this.customCooldowns.delete(command);
  }

  /**
   * Gets the cooldown for a command (custom or default)
   * @param {string} command - Command name
   * @returns {number} Cooldown in milliseconds
   */
  getCommandCooldown(command) {
    return this.customCooldowns.get(command) ?? this.defaultCooldown;
  }

  /**
   * Resets cooldown for a user/command combination
   * @param {string} userId - User ID
   * @param {string} command - Command name or 'global'
   * @returns {boolean} True if cooldown was reset
   */
  resetCooldown(userId, command) {
    const key = CooldownManager.generateKey(userId, command);
    return this.cooldowns.delete(key);
  }

  /**
   * Resets all cooldowns for a user
   * @param {string} userId - User ID
   * @returns {number} Number of cooldowns cleared
   */
  resetUserCooldowns(userId) {
    let count = 0;
    const prefix = `${userId}:`;
    for (const key of this.cooldowns.keys()) {
      if (key.startsWith(prefix)) {
        this.cooldowns.delete(key);
        count++;
      }
    }
    return count;
  }

  /**
   * Clears all cooldowns
   * @returns {number} Number of cooldowns cleared
   */
  clearAll() {
    const count = this.cooldowns.size;
    this.cooldowns.clear();
    return count;
  }

  /**
   * Performs cleanup of expired entries
   * @returns {number} Number of entries removed
   */
  cleanup() {
    const now = Date.now();
    const cutoff = now - this.entryTtl;
    let removed = 0;

    for (const [key, timestamp] of this.cooldowns.entries()) {
      if (timestamp < cutoff) {
        this.cooldowns.delete(key);
        removed++;
      }
    }

    return removed;
  }

  /**
   * Runs cleanup periodically based on operation count
   * @private
   */
  maybeCleanup() {
    this.operationCount++;
    if (this.operationCount >= this.cleanupInterval) {
      this.operationCount = 0;
      this.cleanup();
    }
  }

  /**
   * Gets remaining cooldown for a user/command without updating timestamp
   * @param {string} userId - User ID
   * @param {string} command - Command name or 'global'
   * @returns {number} Remaining cooldown in seconds (0 if not on cooldown)
   */
  getRemainingCooldown(userId, command) {
    const key = CooldownManager.generateKey(userId, command);
    const now = Date.now();
    const lastUsed = this.cooldowns.get(key) || 0;
    const cooldownMs = this.customCooldowns.get(command) ?? this.defaultCooldown;

    if (now - lastUsed < cooldownMs) {
      return Math.ceil((cooldownMs - (now - lastUsed)) / 1000);
    }
    return 0;
  }

  /**
   * Gets all active cooldowns for a user
   * @param {string} userId - User ID
   * @returns {Array<{command: string, remaining: number}>} Active cooldowns
   */
  getUserCooldowns(userId) {
    const now = Date.now();
    const prefix = `${userId}:`;
    const result = [];

    for (const [key, timestamp] of this.cooldowns.entries()) {
      if (key.startsWith(prefix)) {
        const command = key.slice(prefix.length);
        const cooldownMs = this.customCooldowns.get(command) ?? this.defaultCooldown;
        const remaining = Math.ceil((cooldownMs - (now - timestamp)) / 1000);
        if (remaining > 0) {
          result.push({ command, remaining });
        }
      }
    }

    return result;
  }

  /**
   * Gets statistics about the cooldown manager
   * @returns {Object} Statistics
   */
  getStats() {
    return {
      totalEntries: this.cooldowns.size,
      customCommands: this.customCooldowns.size,
      defaultCooldown: this.defaultCooldown,
      entryTtl: this.entryTtl,
    };
  }

  /**
   * Sets the default cooldown
   * @param {number} cooldownMs - Cooldown in milliseconds
   * @returns {CooldownManager} This instance for chaining
   */
  setDefaultCooldown(cooldownMs) {
    this.defaultCooldown = Math.max(0, cooldownMs);
    return this;
  }
}

/**
 * Creates a cooldown manager with default settings
 * @returns {CooldownManager}
 */
function createCooldownManager() {
  return new CooldownManager();
}

module.exports = {
  CooldownManager,
  createCooldownManager,
  DEFAULT_COOLDOWN_MS,
};