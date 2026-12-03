/**
 * @file Cases storage for Impacta_Bot
 * Handles moderation cases/modlogs with JSON persistence and SQLite-ready interface
 */

const fs = require('fs');
const path = require('path');
const { config, get } = require('../config');
const { logger } = require('../logger');

/**
 * Case types
 * @readonly
 * @enum {string}
 */
const CASE_TYPES = {
  WARN: 'warn',
  KICK: 'kick',
  BAN: 'ban',
  UNBAN: 'unban',
  TIMEOUT: 'timeout',
  UNTIMEOUT: 'untimeout',
  PURGE: 'purge',
  SLOWMODE: 'slowmode',
  ROLE_ADD: 'role_add',
  ROLE_REMOVE: 'role_remove',
  NICKNAME: 'nickname',
  CUSTOM: 'custom',
};

/**
 * CasesStorage class
 * Manages moderation cases with JSON persistence (SQLite-ready interface)
 */
class CasesStorage {
  /**
   * Creates a new CasesStorage
   * @param {Object} [options={}] - Options
   * @param {string} [options.filePath] - Custom file path (defaults to config)
   * @param {boolean} [options.autoSave=true] - Auto-save on changes
   * @param {number} [options.maxCases=10000] - Maximum cases to keep in memory
   */
  constructor(options = {}) {
    this.filePath = options.filePath || get('CASES_FILE');
    this.autoSave = options.autoSave !== false;
    this.maxCases = options.maxCases || 10000;
    this.cases = [];
    this.caseCounter = 0;

    // Ensure directory exists
    const dir = path.dirname(this.filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }

  /**
   * Loads cases from JSON file
   * @returns {Promise<Array>} Loaded cases
   */
  async load() {
    try {
      if (fs.existsSync(this.filePath)) {
        const content = fs.readFileSync(this.filePath, 'utf-8');
        const parsed = JSON.parse(content);

        if (Array.isArray(parsed)) {
          this.cases = parsed;
          // Update counter to avoid collisions
          this.caseCounter = this.cases.length > 0
            ? Math.max(...this.cases.map(c => c.caseId || 0))
            : 0;
          logger.debug(`${this.cases.length} cases loaded from JSON`);
        } else {
          logger.warn('Invalid format in cases file, expected array');
          this.cases = [];
        }
      } else {
        logger.debug('Cases file does not exist, starting empty');
        this.cases = [];
      }
    } catch (error) {
      logger.error('Failed to load cases', { error: error.message, file: this.filePath });
      this.cases = [];
    }
    return this.cases;
  }

  /**
   * Saves cases to JSON file
   * @returns {Promise<boolean>} True if saved successfully
   */
  async save() {
    if (!this.autoSave) return true;

    try {
      // Keep only the most recent cases if we exceed max
      const casesToSave = this.cases.slice(-this.maxCases);

      const tempPath = `${this.filePath}.tmp`;
      fs.writeFileSync(tempPath, JSON.stringify(casesToSave, null, 2), 'utf-8');
      fs.renameSync(tempPath, this.filePath);

      logger.debug(`${casesToSave.length} cases saved to JSON`);
      return true;
    } catch (error) {
      logger.error('Failed to save cases', { error: error.message, file: this.filePath });
      return false;
    }
  }

  /**
   * Adds a new case
   * @param {Object} caseData - Case data
   * @param {string} caseData.type - Case type (from CASE_TYPES)
   * @param {string} caseData.guildId - Guild ID
   * @param {string} caseData.moderatorId - Moderator user ID
   * @param {string} caseData.targetId - Target user ID
   * @param {string} [caseData.reason] - Reason
   * @param {Object} [caseData.metadata] - Additional metadata
   * @returns {Promise<Object>} Created case with caseId
   */
  async add(caseData) {
    const { type, guildId, moderatorId, targetId, reason, metadata } = caseData;

    if (!type || !guildId || !moderatorId || !targetId) {
      throw new Error('Missing required case fields: type, guildId, moderatorId, targetId');
    }

    this.caseCounter++;
    const newCase = {
      caseId: this.caseCounter,
      type,
      guildId,
      moderatorId,
      targetId,
      reason: reason || 'Não informado',
      metadata: metadata || {},
      timestamp: Date.now(),
    };

    this.cases.push(newCase);

    // Trim if over max
    if (this.cases.length > this.maxCases) {
      this.cases = this.cases.slice(-this.maxCases);
    }

    if (this.autoSave) {
      await this.save();
    }

    return newCase;
  }

  /**
   * Gets a case by ID
   * @param {number} caseId - Case ID
   * @returns {Object|null} Case or null
   */
  get(caseId) {
    return this.cases.find(c => c.caseId === caseId) || null;
  }

  /**
   * Gets cases for a specific user
   * @param {string} userId - User ID
   * @param {string} [guildId] - Optional guild filter
   * @param {number} [limit=50] - Maximum results
   * @returns {Array} Cases array (newest first)
   */
  getByUser(userId, guildId = null, limit = 50) {
    let filtered = this.cases.filter(c => c.targetId === userId);
    if (guildId) {
      filtered = filtered.filter(c => c.guildId === guildId);
    }
    return filtered
      .sort((a, b) => b.timestamp - a.timestamp)
      .slice(0, limit);
  }

  /**
   * Gets cases for a specific guild
   * @param {string} guildId - Guild ID
   * @param {number} [limit=100] - Maximum results
   * @returns {Array} Cases array (newest first)
   */
  getByGuild(guildId, limit = 100) {
    return this.cases
      .filter(c => c.guildId === guildId)
      .sort((a, b) => b.timestamp - a.timestamp)
      .slice(0, limit);
  }

  /**
   * Gets cases by type
   * @param {string} type - Case type
   * @param {string} [guildId] - Optional guild filter
   * @param {number} [limit=100] - Maximum results
   * @returns {Array} Cases array (newest first)
   */
  getByType(type, guildId = null, limit = 100) {
    let filtered = this.cases.filter(c => c.type === type);
    if (guildId) {
      filtered = filtered.filter(c => c.guildId === guildId);
    }
    return filtered
      .sort((a, b) => b.timestamp - a.timestamp)
      .slice(0, limit);
  }

  /**
   * Gets recent cases across all guilds
   * @param {number} [limit=50] - Maximum results
   * @returns {Array} Cases array (newest first)
   */
  getRecent(limit = 50) {
    return this.cases
      .sort((a, b) => b.timestamp - a.timestamp)
      .slice(0, limit);
  }

  /**
   * Updates a case (e.g., to add appeal info)
   * @param {number} caseId - Case ID
   * @param {Object} updates - Fields to update
   * @returns {Promise<boolean>} True if updated
   */
  async update(caseId, updates) {
    const index = this.cases.findIndex(c => c.caseId === caseId);
    if (index === -1) return false;

    // Don't allow modifying core fields
    const { caseId: _, timestamp, ...allowedUpdates } = updates;
    this.cases[index] = { ...this.cases[index], ...allowedUpdates };

    if (this.autoSave) {
      await this.save();
    }
    return true;
  }

  /**
   * Deletes a case
   * @param {number} caseId - Case ID
   * @returns {Promise<boolean>} True if deleted
   */
  async delete(caseId) {
    const index = this.cases.findIndex(c => c.caseId === caseId);
    if (index === -1) return false;

    this.cases.splice(index, 1);

    if (this.autoSave) {
      await this.save();
    }
    return true;
  }

  /**
   * Gets case statistics for a guild
   * @param {string} guildId - Guild ID
   * @returns {Object} Statistics
   */
  getStats(guildId) {
    const guildCases = this.cases.filter(c => c.guildId === guildId);
    const byType = {};

    for (const c of guildCases) {
      byType[c.type] = (byType[c.type] || 0) + 1;
    }

    return {
      total: guildCases.length,
      byType,
      oldest: guildCases.length > 0 ? Math.min(...guildCases.map(c => c.timestamp)) : null,
      newest: guildCases.length > 0 ? Math.max(...guildCases.map(c => c.timestamp)) : null,
    };
  }

  /**
   * Clears all cases for a guild
   * @param {string} guildId - Guild ID
   * @returns {Promise<number>} Number of deleted cases
   */
  async clearGuild(guildId) {
    const initialLength = this.cases.length;
    this.cases = this.cases.filter(c => c.guildId !== guildId);
    const deleted = initialLength - this.cases.length;

    if (deleted > 0 && this.autoSave) {
      await this.save();
    }
    return deleted;
  }

  /**
   * Clears all cases
   * @returns {Promise<number>} Number of deleted cases
   */
  async clearAll() {
    const count = this.cases.length;
    this.cases = [];
    this.caseCounter = 0;
    if (this.autoSave) {
      await this.save();
    }
    return count;
  }

  /**
   * Gets the total case count
   * @returns {number}
   */
  get size() {
    return this.cases.length;
  }

  /**
   * Reloads from file
   * @returns {Promise<Array>} Reloaded cases
   */
  async reload() {
    this.cases = [];
    this.caseCounter = 0;
    return this.load();
  }

  // ==========================================
  // SQLITE-READY INTERFACE (for future migration)
  // ==========================================

  /**
   * Initializes database schema (placeholder for SQLite)
   * @returns {Promise<void>}
   */
  async initSchema() {
    // In JSON mode, this is a no-op
    // When migrating to SQLite, implement table creation here
    logger.debug('CasesStorage: initSchema called (JSON mode)');
  }

  /**
   * Executes a raw query (placeholder for SQLite)
   * @param {string} sql - SQL query
   * @param {Array} params - Query parameters
   * @returns {Promise<Array>} Results
   */
  async query(sql, params) {
    throw new Error('Raw queries not supported in JSON mode. Use the provided methods.');
  }

  /**
   * Begins a transaction (placeholder for SQLite)
   * @returns {Promise<Object>} Transaction object
   */
  async beginTransaction() {
    return {
      commit: async () => {},
      rollback: async () => {},
    };
  }
}

module.exports = {
  CasesStorage,
  CASE_TYPES,
};