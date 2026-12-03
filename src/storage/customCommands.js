/**
 * @file CustomCommands storage for Impacta_Bot
 * Handles custom commands with JSON persistence
 */

const fs = require('fs');
const path = require('path');
const { config, get } = require('../config');
const { logger } = require('../logger');

/**
 * CustomCommandsStorage class
 * Manages user-defined custom commands with JSON persistence
 */
class CustomCommandsStorage {
  /**
   * Creates a new CustomCommandsStorage
   * @param {Object} [options={}] - Options
   * @param {string} [options.filePath] - Custom file path (defaults to config)
   * @param {boolean} [options.autoSave=true] - Auto-save on changes
   * @param {number} [options.maxCommands=500] - Maximum commands per guild
   */
  constructor(options = {}) {
    this.filePath = options.filePath || get('CUSTOM_COMMANDS_FILE');
    this.autoSave = options.autoSave !== false;
    this.maxCommands = options.maxCommands || 500;
    this.commands = new Map(); // guildId -> Map<name, command>

    // Ensure directory exists
    const dir = path.dirname(this.filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }

  /**
   * Loads custom commands from JSON file
   * @returns {Promise<Map>} Loaded commands
   */
  async load() {
    try {
      if (fs.existsSync(this.filePath)) {
        const content = fs.readFileSync(this.filePath, 'utf-8');
        const parsed = JSON.parse(content);

        if (parsed && typeof parsed === 'object') {
          this.commands.clear();
          let totalCount = 0;

          for (const [guildId, guildCommands] of Object.entries(parsed)) {
            const guildMap = new Map();
            if (Array.isArray(guildCommands)) {
              for (const cmd of guildCommands) {
                if (cmd.name && cmd.response) {
                  guildMap.set(cmd.name.toLowerCase(), cmd);
                }
              }
            }
            this.commands.set(guildId, guildMap);
            totalCount += guildMap.size;
          }

          logger.debug(`${totalCount} custom command(s) loaded across ${this.commands.size} guild(s)`);
        } else {
          logger.warn('Invalid format in custom commands file, expected object');
        }
      } else {
        logger.debug('Custom commands file does not exist, starting empty');
      }
    } catch (error) {
      logger.error('Failed to load custom commands', { error: error.message, file: this.filePath });
      this.commands.clear();
    }
    return this.commands;
  }

  /**
   * Saves custom commands to JSON file
   * @returns {Promise<boolean>} True if saved successfully
   */
  async save() {
    if (!this.autoSave) return true;

    try {
      const output = {};
      for (const [guildId, guildMap] of this.commands.entries()) {
        output[guildId] = Array.from(guildMap.values());
      }

      const tempPath = `${this.filePath}.tmp`;
      fs.writeFileSync(tempPath, JSON.stringify(output, null, 2), 'utf-8');
      fs.renameSync(tempPath, this.filePath);

      logger.debug('Custom commands saved to JSON');
      return true;
    } catch (error) {
      logger.error('Failed to save custom commands', { error: error.message, file: this.filePath });
      return false;
    }
  }

  /**
   * Gets the command map for a guild (creates if not exists)
   * @param {string} guildId - Guild ID
   * @returns {Map} Command map
   */
  getGuildMap(guildId) {
    if (!this.commands.has(guildId)) {
      this.commands.set(guildId, new Map());
    }
    return this.commands.get(guildId);
  }

  /**
   * Adds or updates a custom command
   * @param {string} guildId - Guild ID
   * @param {Object} commandData - Command data
   * @param {string} commandData.name - Command name (no prefix)
   * @param {string} commandData.response - Response text/embed
   * @param {string} [commandData.description] - Description for help
   * @param {string} [commandData.createdBy] - Creator user ID
   * @param {Object} [commandData.metadata] - Additional metadata
   * @returns {Promise<Object>} Created/updated command
   */
  async add(guildId, commandData) {
    const { name, response, description, createdBy, metadata } = commandData;

    if (!name || !response) {
      throw new Error('Missing required fields: name, response');
    }

    // Validate name
    const normalizedName = name.toLowerCase().trim();
    if (!/^[a-z0-9_-]+$/.test(normalizedName)) {
      throw new Error('Command name can only contain letters, numbers, underscores, and hyphens');
    }

    if (normalizedName.length > 32) {
      throw new Error('Command name too long (max 32 characters)');
    }

    // Check reserved names
    const reserved = ['help', 'ping', 'eval', 'reload', 'stats', 'setbio', 'announce',
      'kick', 'ban', 'unban', 'timeout', 'untimeout', 'purge', 'slowmode',
      'warn', 'reactionrole', 'userinfo', 'serverinfo', 'roleinfo', 'avatar',
      'customcommand', 'cc', 'remind', 'reminder'];
    if (reserved.includes(normalizedName)) {
      throw new Error('This command name is reserved');
    }

    const guildMap = this.getGuildMap(guildId);

    // Check limit
    if (!guildMap.has(normalizedName) && guildMap.size >= this.maxCommands) {
      throw new Error(`Maximum custom commands reached (${this.maxCommands})`);
    }

    const command = {
      name: normalizedName,
      response,
      description: description || 'Custom command',
      createdBy: createdBy || null,
      metadata: metadata || {},
      createdAt: guildMap.has(normalizedName)
        ? guildMap.get(normalizedName).createdAt
        : Date.now(),
      updatedAt: Date.now(),
      uses: guildMap.has(normalizedName) ? guildMap.get(normalizedName).uses || 0 : 0,
    };

    guildMap.set(normalizedName, command);

    if (this.autoSave) {
      await this.save();
    }

    return command;
  }

  /**
   * Gets a custom command
   * @param {string} guildId - Guild ID
   * @param {string} name - Command name
   * @returns {Object|null} Command or null
   */
  get(guildId, name) {
    const guildMap = this.commands.get(guildId);
    if (!guildMap) return null;
    return guildMap.get(name.toLowerCase()) || null;
  }

  /**
   * Gets a custom command and increments use count
   * @param {string} guildId - Guild ID
   * @param {string} name - Command name
   * @returns {Object|null} Command or null
   */
  async execute(guildId, name) {
    const command = this.get(guildId, name);
    if (!command) return null;

    command.uses = (command.uses || 0) + 1;
    command.lastUsed = Date.now();

    if (this.autoSave) {
      await this.save();
    }

    return command;
  }

  /**
   * Deletes a custom command
   * @param {string} guildId - Guild ID
   * @param {string} name - Command name
   * @returns {Promise<boolean>} True if deleted
   */
  async delete(guildId, name) {
    const guildMap = this.commands.get(guildId);
    if (!guildMap) return false;

    const deleted = guildMap.delete(name.toLowerCase());

    // Clean up empty guild maps
    if (guildMap.size === 0) {
      this.commands.delete(guildId);
    }

    if (deleted && this.autoSave) {
      await this.save();
    }

    return deleted;
  }

  /**
   * Lists all custom commands for a guild
   * @param {string} guildId - Guild ID
   * @returns {Array} Array of commands
   */
  list(guildId) {
    const guildMap = this.commands.get(guildId);
    if (!guildMap) return [];
    return Array.from(guildMap.values()).sort((a, b) => a.name.localeCompare(b.name));
  }

  /**
   * Lists all custom commands across all guilds
   * @returns {Array} Array of { guildId, command }
   */
  listAll() {
    const result = [];
    for (const [guildId, guildMap] of this.commands.entries()) {
      for (const command of guildMap.values()) {
        result.push({ guildId, ...command });
      }
    }
    return result;
  }

  /**
   * Checks if a command name exists in a guild
   * @param {string} guildId - Guild ID
   * @param {string} name - Command name
   * @returns {boolean}
   */
  exists(guildId, name) {
    const guildMap = this.commands.get(guildId);
    return guildMap ? guildMap.has(name.toLowerCase()) : false;
  }

  /**
   * Gets the count of commands for a guild
   * @param {string} guildId - Guild ID
   * @returns {number}
   */
  count(guildId) {
    const guildMap = this.commands.get(guildId);
    return guildMap ? guildMap.size : 0;
  }

  /**
   * Gets the total command count across all guilds
   * @returns {number}
   */
  get totalCount() {
    let count = 0;
    for (const guildMap of this.commands.values()) {
      count += guildMap.size;
    }
    return count;
  }

  /**
   * Clears all commands for a guild
   * @param {string} guildId - Guild ID
   * @returns {Promise<number>} Number of deleted commands
   */
  async clearGuild(guildId) {
    const guildMap = this.commands.get(guildId);
    if (!guildMap) return 0;

    const count = guildMap.size;
    this.commands.delete(guildId);

    if (this.autoSave) {
      await this.save();
    }

    return count;
  }

  /**
   * Clears all commands
   * @returns {Promise<number>} Number of deleted commands
   */
  async clearAll() {
    const count = this.totalCount;
    this.commands.clear();

    if (this.autoSave) {
      await this.save();
    }

    return count;
  }

  /**
   * Imports commands from another guild
   * @param {string} sourceGuildId - Source guild ID
   * @param {string} targetGuildId - Target guild ID
   * @param {boolean} [overwrite=false] - Overwrite existing commands
   * @returns {Promise<number>} Number of imported commands
   */
  async importFromGuild(sourceGuildId, targetGuildId, overwrite = false) {
    const sourceMap = this.commands.get(sourceGuildId);
    if (!sourceMap || sourceMap.size === 0) return 0;

    const targetMap = this.getGuildMap(targetGuildId);
    let imported = 0;

    for (const [name, command] of sourceMap.entries()) {
      if (!targetMap.has(name) || overwrite) {
        targetMap.set(name, {
          ...command,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        });
        imported++;
      }
    }

    if (imported > 0 && this.autoSave) {
      await this.save();
    }

    return imported;
  }

  /**
   * Reloads from file
   * @returns {Promise<Map>} Reloaded commands
   */
  async reload() {
    this.commands.clear();
    return this.load();
  }
}

module.exports = {
  CustomCommandsStorage,
};