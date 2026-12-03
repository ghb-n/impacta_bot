/**
 * @file Logger module for Impacta_Bot
 * Provides structured logging with levels and file output
 */

const fs = require('fs');
const path = require('path');
const { getConfig } = require('./config');

const LOG_LEVELS = { debug: 0, info: 1, warn: 2, error: 3 };

let logFilePath = null;
let currentLogLevel = LOG_LEVELS.info;

/**
 * Initializes the logger with config
 */
function initLogger() {
  const config = getConfig();
  currentLogLevel = LOG_LEVELS[config.LOG_LEVEL] ?? LOG_LEVELS.info;
  logFilePath = path.join(config.DATA_DIR, 'bot.log');
}

/**
 * Writes log entry to file
 * @param {string} level - Log level
 * @param {string} message - Log message
 * @param {Object} meta - Additional metadata
 */
function writeLogFile(level, message, meta = {}) {
  if (!logFilePath) initLogger();

  const timestamp = new Date().toISOString();
  const metaStr = Object.keys(meta).length ? ` ${JSON.stringify(meta)}` : '';
  const line = `[${timestamp}] [${level.toUpperCase()}] ${message}${metaStr}\n`;

  try {
    fs.appendFileSync(logFilePath, line);
  } catch (e) {
    // Silent - don't break the bot if logging fails
  }
}

/**
 * Creates a log method for a specific level
 * @param {string} level - Log level name
 * @param {number} levelValue - Log level numeric value
 * @returns {Function} Log function
 */
function createLogMethod(level, levelValue) {
  return (message, meta) => {
    if (currentLogLevel <= levelValue) {
      const prefix = `[${level.toUpperCase()}]`;
      if (meta && Object.keys(meta).length > 0) {
        console.log(prefix, message, meta);
      } else {
        console.log(prefix, message);
      }
      writeLogFile(level, message, meta);
    }
  };
}

// Lazy initialization flag
let loggerInitialized = false;

/**
 * Ensures logger is initialized
 */
function ensureInitialized() {
  if (!loggerInitialized) {
    initLogger();
    loggerInitialized = true;
  }
}

/**
 * Logger instance with all levels
 * @type {Object}
 */
const logger = {
  debug: (...args) => { ensureInitialized(); return createLogMethod('debug', LOG_LEVELS.debug)(...args); },
  info: (...args) => { ensureInitialized(); return createLogMethod('info', LOG_LEVELS.info)(...args); },
  warn: (...args) => { ensureInitialized(); return createLogMethod('warn', LOG_LEVELS.warn)(...args); },
  error: (...args) => { ensureInitialized(); return createLogMethod('error', LOG_LEVELS.error)(...args); },

  /**
   * Updates log level at runtime
   * @param {string} level - New log level
   */
  setLevel(level) {
    ensureInitialized();
    if (LOG_LEVELS[level] !== undefined) {
      currentLogLevel = LOG_LEVELS[level];
    }
  },

  /**
   * Gets current log level name
   * @returns {string}
   */
  getLevel() {
    return Object.keys(LOG_LEVELS).find(k => LOG_LEVELS[k] === currentLogLevel) || 'info';
  },
};

module.exports = { logger, LOG_LEVELS, initLogger };