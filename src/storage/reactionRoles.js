/**
 * @file ReactionRoles storage for Impacta_Bot
 * Handles loading/saving reaction roles to JSON with PVC support
 */

const fs = require('fs');
const path = require('path');
const { config, get } = require('../config');
const { logger } = require('../logger');

/**
 * ReactionRolesStorage class
 * Manages reaction role configurations with JSON persistence
 */
class ReactionRolesStorage {
  /**
   * Creates a new ReactionRolesStorage
   * @param {Object} [options={}] - Options
   * @param {string} [options.filePath] - Custom file path (defaults to config)
   * @param {boolean} [options.autoSave=true] - Auto-save on changes
   */
  constructor(options = {}) {
    this.filePath = options.filePath || get('REACTION_ROLES_FILE');
    this.autoSave = options.autoSave !== false;
    this.data = new Map();

    // Ensure directory exists
    const dir = path.dirname(this.filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }

  /**
   * Loads reaction roles from JSON file
   * @returns {Promise<Map>} Loaded reaction roles map
   */
  async load() {
    try {
      if (fs.existsSync(this.filePath)) {
        const content = fs.readFileSync(this.filePath, 'utf-8');
        const parsed = JSON.parse(content);

        if (Array.isArray(parsed)) {
          this.data.clear();
          for (const entry of parsed) {
            if (entry.messageId && entry.roleId && entry.emoji) {
              this.data.set(entry.messageId, {
                roleId: entry.roleId,
                emoji: entry.emoji,
                channelId: entry.channelId || null,
                guildId: entry.guildId || null,
                createdAt: entry.createdAt || Date.now(),
              });
            }
          }
          logger.debug(`${this.data.size} reaction role(s) loaded from JSON`);
        } else {
          logger.warn('Invalid format in reaction roles file, expected array');
        }
      } else {
        logger.debug('Reaction roles file does not exist, starting empty');
      }
    } catch (error) {
      logger.error('Failed to load reaction roles', { error: error.message, file: this.filePath });
      this.data.clear();
    }
    return this.data;
  }

  /**
   * Saves reaction roles to JSON file
   * @returns {Promise<boolean>} True if saved successfully
   */
  async save() {
    if (!this.autoSave) return true;

    try {
      const data = Array.from(this.data.entries()).map(([messageId, config]) => ({
        messageId,
        roleId: config.roleId,
        emoji: config.emoji,
        channelId: config.channelId,
        guildId: config.guildId,
        createdAt: config.createdAt,
      }));

      // Write atomically using temp file
      const tempPath = `${this.filePath}.tmp`;
      fs.writeFileSync(tempPath, JSON.stringify(data, null, 2), 'utf-8');
      fs.renameSync(tempPath, this.filePath);

      logger.debug(`${this.data.size} reaction role(s) saved to JSON`);
      return true;
    } catch (error) {
      logger.error('Failed to save reaction roles', { error: error.message, file: this.filePath });
      return false;
    }
  }

  /**
   * Adds or updates a reaction role
   * @param {string} messageId - Message ID
   * @param {Object} config - Reaction role config { roleId, emoji, channelId?, guildId? }
   * @returns {Promise<boolean>} True if added/updated
   */
  async set(messageId, config) {
    if (!messageId || !config?.roleId || !config?.emoji) {
      logger.warn('Invalid reaction role config', { messageId, config });
      return false;
    }

    this.data.set(messageId, {
      roleId: config.roleId,
      emoji: config.emoji,
      channelId: config.channelId || null,
      guildId: config.guildId || null,
      createdAt: Date.now(),
    });

    return this.autoSave ? this.save() : true;
  }

  /**
   * Gets a reaction role configuration
   * @param {string} messageId - Message ID
   * @returns {Object|null} Config or null if not found
   */
  get(messageId) {
    return this.data.get(messageId) || null;
  }

  /**
   * Alias for get() - compatibility with event handlers
   * @param {string} messageId - Message ID
   * @returns {Object|null} Config or null if not found
   */
  getReactionRole(messageId) {
    return this.get(messageId);
  }

  /**
   * Alias for set() - compatibility with event handlers
   * @param {string} messageId - Message ID
   * @param {Object} config - Reaction role config
   * @returns {Promise<boolean>} True if added/updated
   */
  setReactionRole(messageId, config) {
    return this.set(messageId, config);
  }

  /**
   * Checks if a reaction role exists
   * @param {string} messageId - Message ID
   * @returns {boolean}
   */
  has(messageId) {
    return this.data.has(messageId);
  }

  /**
   * Removes a reaction role
   * @param {string} messageId - Message ID
   * @returns {Promise<boolean>} True if removed
   */
  async delete(messageId) {
    const deleted = this.data.delete(messageId);
    if (deleted && this.autoSave) {
      return this.save();
    }
    return deleted;
  }

  /**
   * Gets all reaction roles
   * @returns {Map} All reaction roles
   */
  getAll() {
    return new Map(this.data);
  }

  /**
   * Gets reaction roles for a specific guild
   * @param {string} guildId - Guild ID
   * @returns {Array} Array of { messageId, config }
   */
  getByGuild(guildId) {
    const result = [];
    for (const [messageId, config] of this.data.entries()) {
      if (config.guildId === guildId) {
        result.push({ messageId, ...config });
      }
    }
    return result;
  }

  /**
   * Gets reaction roles for a specific channel
   * @param {string} channelId - Channel ID
   * @returns {Array} Array of { messageId, config }
   */
  getByChannel(channelId) {
    const result = [];
    for (const [messageId, config] of this.data.entries()) {
      if (config.channelId === channelId) {
        result.push({ messageId, ...config });
      }
    }
    return result;
  }

  /**
   * Clears all reaction roles
   * @returns {Promise<number>} Number of cleared entries
   */
  async clear() {
    const count = this.data.size;
    this.data.clear();
    if (this.autoSave) {
      await this.save();
    }
    return count;
  }

  /**
   * Gets the count of reaction roles
   * @returns {number}
   */
  get size() {
    return this.data.size;
  }

  /**
   * Reloads from file (discards unsaved changes)
   * @returns {Promise<Map>} Reloaded data
   */
  async reload() {
    this.data.clear();
    return this.load();
  }

  /**
   * Exports data as JSON string
   * @returns {string} JSON string
   */
  toJSON() {
    return JSON.stringify(Array.from(this.data.entries()), null, 2);
  }
}

module.exports = {
  ReactionRolesStorage,
};