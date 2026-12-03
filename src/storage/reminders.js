/**
 * @file Reminders storage for Impacta_Bot
 * Handles reminders with JSON persistence and restart recovery
 */

const fs = require('fs');
const path = require('path');
const { config, get } = require('../config');
const { logger } = require('../logger');

/**
 * RemindersStorage class
 * Manages user reminders with persistence and automatic recovery on restart
 */
class RemindersStorage {
  /**
   * Creates a new RemindersStorage
   * @param {Object} [options={}] - Options
   * @param {string} [options.filePath] - Custom file path (defaults to config)
   * @param {boolean} [options.autoSave=true] - Auto-save on changes
   * @param {Function} [options.onTrigger] - Callback when reminder triggers (for recovery)
   */
  constructor(options = {}) {
    this.filePath = options.filePath || get('REMINDERS_FILE');
    this.autoSave = options.autoSave !== false;
    this.onTrigger = options.onTrigger || (() => {});
    this.reminders = new Map(); // id -> reminder
    this.timeouts = new Map(); // id -> timeout handle

    // Ensure directory exists
    const dir = path.dirname(this.filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }

  /**
   * Loads reminders from JSON file and recovers active ones
   * @returns {Promise<Map>} Loaded reminders
   */
  async load() {
    try {
      if (fs.existsSync(this.filePath)) {
        const content = fs.readFileSync(this.filePath, 'utf-8');
        const parsed = JSON.parse(content);

        if (Array.isArray(parsed)) {
          this.reminders.clear();
          const now = Date.now();

          for (const reminder of parsed) {
            if (!reminder.id || !reminder.userId || !reminder.guildId || !reminder.triggerAt) {
              continue;
            }

            this.reminders.set(reminder.id, reminder);

            // Recover active reminders
            if (reminder.triggerAt > now && !reminder.completed) {
              this.scheduleReminder(reminder);
            } else if (!reminder.completed) {
              // Trigger immediately if overdue
              this.triggerReminder(reminder.id);
            }
          }

          logger.debug(`${this.reminders.size} reminders loaded, ${this.timeouts.size} active`);
        } else {
          logger.warn('Invalid format in reminders file, expected array');
        }
      } else {
        logger.debug('Reminders file does not exist, starting empty');
      }
    } catch (error) {
      logger.error('Failed to load reminders', { error: error.message, file: this.filePath });
      this.reminders.clear();
    }
    return this.reminders;
  }

  /**
   * Saves reminders to JSON file
   * @returns {Promise<boolean>} True if saved successfully
   */
  async save() {
    if (!this.autoSave) return true;

    try {
      const data = Array.from(this.reminders.values());
      const tempPath = `${this.filePath}.tmp`;
      fs.writeFileSync(tempPath, JSON.stringify(data, null, 2), 'utf-8');
      fs.renameSync(tempPath, this.filePath);

      logger.debug(`${data.length} reminders saved to JSON`);
      return true;
    } catch (error) {
      logger.error('Failed to save reminders', { error: error.message, file: this.filePath });
      return false;
    }
  }

  /**
   * Adds a new reminder
   * @param {Object} reminderData - Reminder data
   * @param {string} reminderData.userId - User ID
   * @param {string} reminderData.guildId - Guild ID
   * @param {string} reminderData.channelId - Channel ID to send reminder
   * @param {string} reminderData.message - Reminder message
   * @param {number} reminderData.triggerAt - Unix timestamp (ms) when to trigger
   * @param {Object} [reminderData.metadata] - Additional metadata
   * @returns {Promise<Object>} Created reminder with ID
   */
  async add(reminderData) {
    const { userId, guildId, channelId, message, triggerAt, metadata } = reminderData;

    if (!userId || !guildId || !channelId || !message || !triggerAt) {
      throw new Error('Missing required reminder fields');
    }

    if (triggerAt <= Date.now()) {
      throw new Error('Trigger time must be in the future');
    }

    const id = this.generateId();
    const reminder = {
      id,
      userId,
      guildId,
      channelId,
      message,
      triggerAt,
      metadata: metadata || {},
      completed: false,
      createdAt: Date.now(),
    };

    this.reminders.set(id, reminder);
    this.scheduleReminder(reminder);

    if (this.autoSave) {
      await this.save();
    }

    return reminder;
  }

  /**
   * Schedules a reminder timeout
   * @param {Object} reminder - Reminder object
   * @private
   */
  scheduleReminder(reminder) {
    const delay = reminder.triggerAt - Date.now();
    if (delay <= 0) {
      this.triggerReminder(reminder.id);
      return;
    }

    const timeout = setTimeout(() => {
      this.triggerReminder(reminder.id);
    }, delay);

    this.timeouts.set(reminder.id, timeout);
  }

  /**
   * Triggers a reminder (calls callback and marks completed)
   * @param {string} id - Reminder ID
   * @private
   */
  async triggerReminder(id) {
    const reminder = this.reminders.get(id);
    if (!reminder || reminder.completed) return;

    reminder.completed = true;
    this.timeouts.delete(id);

    try {
      await this.onTrigger(reminder);
    } catch (e) {
      logger.error('Reminder trigger callback failed', { error: e.message, reminderId: id });
    }

    if (this.autoSave) {
      await this.save();
    }
  }

  /**
   * Gets a reminder by ID
   * @param {string} id - Reminder ID
   * @returns {Object|null} Reminder or null
   */
  get(id) {
    return this.reminders.get(id) || null;
  }

  /**
   * Gets all reminders for a user
   * @param {string} userId - User ID
   * @param {string} [guildId] - Optional guild filter
   * @param {boolean} [includeCompleted=false] - Include completed reminders
   * @returns {Array} Reminders array (soonest first)
   */
  getByUser(userId, guildId = null, includeCompleted = false) {
    let reminders = Array.from(this.reminders.values())
      .filter(r => r.userId === userId);

    if (guildId) {
      reminders = reminders.filter(r => r.guildId === guildId);
    }

    if (!includeCompleted) {
      reminders = reminders.filter(r => !r.completed);
    }

    return reminders.sort((a, b) => a.triggerAt - b.triggerAt);
  }

  /**
   * Gets all reminders for a guild
   * @param {string} guildId - Guild ID
   * @param {boolean} [includeCompleted=false] - Include completed reminders
   * @returns {Array} Reminders array (soonest first)
   */
  getByGuild(guildId, includeCompleted = false) {
    let reminders = Array.from(this.reminders.values())
      .filter(r => r.guildId === guildId);

    if (!includeCompleted) {
      reminders = reminders.filter(r => !r.completed);
    }

    return reminders.sort((a, b) => a.triggerAt - b.triggerAt);
  }

  /**
   * Gets all pending (not completed) reminders
   * @returns {Array} Pending reminders (soonest first)
   */
  getPending() {
    return Array.from(this.reminders.values())
      .filter(r => !r.completed)
      .sort((a, b) => a.triggerAt - b.triggerAt);
  }

  /**
   * Gets all completed reminders
   * @returns {Array} Completed reminders (newest first)
   */
  getCompleted() {
    return Array.from(this.reminders.values())
      .filter(r => r.completed)
      .sort((a, b) => b.triggerAt - a.triggerAt);
  }

  /**
   * Cancels a reminder
   * @param {string} id - Reminder ID
   * @returns {Promise<boolean>} True if cancelled
   */
  async cancel(id) {
    const reminder = this.reminders.get(id);
    if (!reminder) return false;

    // Clear timeout if active
    const timeout = this.timeouts.get(id);
    if (timeout) {
      clearTimeout(timeout);
      this.timeouts.delete(id);
    }

    this.reminders.delete(id);

    if (this.autoSave) {
      await this.save();
    }
    return true;
  }

  /**
   * Updates a reminder's trigger time or message
   * @param {string} id - Reminder ID
   * @param {Object} updates - Fields to update (triggerAt, message, metadata)
   * @returns {Promise<boolean>} True if updated
   */
  async update(id, updates) {
    const reminder = this.reminders.get(id);
    if (!reminder || reminder.completed) return false;

    const oldTriggerAt = reminder.triggerAt;

    // Apply updates
    if (updates.triggerAt !== undefined) reminder.triggerAt = updates.triggerAt;
    if (updates.message !== undefined) reminder.message = updates.message;
    if (updates.metadata !== undefined) reminder.metadata = { ...reminder.metadata, ...updates.metadata };

    // Reschedule if trigger time changed
    if (updates.triggerAt !== undefined && updates.triggerAt !== oldTriggerAt) {
      const timeout = this.timeouts.get(id);
      if (timeout) {
        clearTimeout(timeout);
      }
      this.scheduleReminder(reminder);
    }

    if (this.autoSave) {
      await this.save();
    }
    return true;
  }

  /**
   * Clears all completed reminders
   * @returns {Promise<number>} Number of cleared reminders
   */
  async clearCompleted() {
    const completedIds = Array.from(this.reminders.entries())
      .filter(([, r]) => r.completed)
      .map(([id]) => id);

    for (const id of completedIds) {
      this.reminders.delete(id);
    }

    if (completedIds.length > 0 && this.autoSave) {
      await this.save();
    }

    return completedIds.length;
  }

  /**
   * Clears all reminders for a user
   * @param {string} userId - User ID
   * @returns {Promise<number>} Number of cleared reminders
   */
  async clearUser(userId) {
    const userReminders = Array.from(this.reminders.entries())
      .filter(([, r]) => r.userId === userId);

    for (const [id, reminder] of userReminders) {
      const timeout = this.timeouts.get(id);
      if (timeout) clearTimeout(timeout);
      this.timeouts.delete(id);
      this.reminders.delete(id);
    }

    if (userReminders.length > 0 && this.autoSave) {
      await this.save();
    }

    return userReminders.length;
  }

  /**
   * Generates a unique ID
   * @returns {string} Unique ID
   */
  generateId() {
    return `rem_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
  }

  /**
   * Gets the count of pending reminders
   * @returns {number}
   */
  get pendingCount() {
    let count = 0;
    for (const reminder of this.reminders.values()) {
      if (!reminder.completed) count++;
    }
    return count;
  }

  /**
   * Gets the total count
   * @returns {number}
   */
  get size() {
    return this.reminders.size;
  }

  /**
   * Shuts down the storage (clears all timeouts)
   * @returns {Promise<void>}
   */
  async shutdown() {
    for (const timeout of this.timeouts.values()) {
      clearTimeout(timeout);
    }
    this.timeouts.clear();
    if (this.autoSave) {
      await this.save();
    }
  }

  /**
   * Reloads from file
   * @returns {Promise<Map>} Reloaded reminders
   */
  async reload() {
    // Clear existing timeouts
    for (const timeout of this.timeouts.values()) {
      clearTimeout(timeout);
    }
    this.timeouts.clear();
    this.reminders.clear();
    return this.load();
  }
}

module.exports = {
  RemindersStorage,
};