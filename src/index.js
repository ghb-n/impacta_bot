/**
 * @file Main entry point for Impacta_Bot
 * Initializes config, logger, storage, client, events, and health server
 */

require('dotenv').config();

// ==========================================
// NODE VERSION CHECK
// ==========================================
// @fluxerjs/core v3.4.0 requires Node 22+ (undici v8 with zstd support)
const REQUIRED_NODE_VERSION = 22;
const currentMajor = parseInt(process.version.slice(1).split('.')[0], 10);
if (currentMajor < REQUIRED_NODE_VERSION) {
  console.error(`[FATAL] Node.js ${REQUIRED_NODE_VERSION}+ is required. Current: ${process.version}`);
  console.error('Please upgrade Node.js or use a compatible version of @fluxerjs/core');
  process.exit(1);
}

// Core imports
const fs = require('fs');
const path = require('path');
const { Client, Events } = require('@fluxerjs/core');

// Internal modules
const { init: initConfig, getConfig } = require('./config');
const { logger } = require('./logger');
const { startHealthServer, stopHealthServer } = require('./health');
const { initMetrics, recordAuthFailure, recordPermissionDenied, recordRateLimitHit, recordSecurityEvent, isEnabled: isMetricsEnabled } = require('./utils/metrics');

// Storage instances
const ReactionRolesStorage = require('./storage/reactionRoles').ReactionRolesStorage;
const CasesStorage = require('./storage/cases').CasesStorage;
const RemindersStorage = require('./storage/reminders').RemindersStorage;
const CustomCommandsStorage = require('./storage/customCommands').CustomCommandsStorage;

// Utility modules
const { serverGuard } = require('./middleware/serverGuard');
const cooldownManager = require('./utils/cooldown');
const { parseDuration, formatDuration, parseUserMention } = require('./utils/helpers');
const { sendAuditLog: sendAuditLogUtil } = require('./utils/auditLog');

// ==========================================
// INITIALIZATION
// ==========================================

// Initialize configuration (validates env vars, creates data dir)
let config;
try {
  config = initConfig();
} catch (error) {
  console.error('[FATAL] Configuration error:', error.message);
  process.exit(1);
}

// Initialize storage instances
const reactionRolesStorage = new ReactionRolesStorage();
const casesStorage = new CasesStorage();
const remindersStorage = new RemindersStorage();
const customCommandsStorage = new CustomCommandsStorage();

// Load persistent data
reactionRolesStorage.load();
casesStorage.load();
remindersStorage.load();
customCommandsStorage.load();

// Initialize metrics
initMetrics();

// Initialize reaction role cache
const reactionRoleModule = require('./commands/reactionrole');
reactionRoleModule.initCache(reactionRolesStorage);

// Cooldown map for slash commands (legacy)
global.cooldowns = new Map();

// ==========================================
// CLIENT SETUP
// ==========================================

const client = new Client({
  cache: {
    guilds: 100,
    channels: 2000,
    messages: 50,
    members: 5000,
    users: 10000,
  },
});

// Cooldown map for slash commands
client.cooldowns = new Map();

// ==========================================
// UTILS OBJECT (passed to event handlers)
// ==========================================

const utils = {
  logger,
  serverGuard,
  config,
  // Cooldown manager
  cooldown: cooldownManager,
  // Helpers
  parseDuration,
  formatDuration,
  parseUserMention,
  // Storage instances
  storage: {
    reactionRoles: reactionRolesStorage,
    cases: casesStorage,
    reminders: remindersStorage,
    customCommands: customCommandsStorage,
  },
  // Audit log helper
  sendAuditLog: sendAuditLogUtil,
  // Health server
  startMetricsServer: async (client, config) => {
    startHealthServer(client);
  },
  // Security metrics
  metrics: {
    recordAuthFailure,
    recordPermissionDenied,
    recordRateLimitHit,
    recordSecurityEvent,
    isEnabled: isMetricsEnabled,
  },
};

// ==========================================
// EVENT REGISTRATION
// ==========================================

/**
 * Registers all event handlers from src/events/
 * Each event file exports a function that registers its own handlers
 */
function registerEvents() {
  const eventsDir = path.join(__dirname, 'events');
  const eventFiles = fs.readdirSync(eventsDir).filter(f => f.endsWith('.js') && f !== 'index.js');

  for (const file of eventFiles) {
    try {
      const eventHandler = require(path.join(eventsDir, file));
      
      if (typeof eventHandler === 'function') {
        // Event handlers register themselves by calling client.on() internally
        eventHandler(client, utils.storage, utils);
        logger.debug(`Loaded event handler: ${file}`);
      } else {
        logger.warn(`Event handler ${file} does not export a function`);
      }
    } catch (error) {
      logger.error(`Failed to load event handler ${file}`, { error: error.message, stack: error.stack });
    }
  }

  logger.info(`Registered ${eventFiles.length} event handler(s)`);
}

registerEvents();

// ==========================================
// REMINDER TIMER RESTORATION
// ==========================================

// Restore reminder timers on startup
if (typeof remindersStorage.restoreTimers === 'function') {
  remindersStorage.restoreTimers(async (reminder) => {
    try {
      const channel = await client.channels.resolve(reminder.channelId);
      if (channel) {
        await channel.send({
          content: `<@${reminder.userId}>`,
          embeds: [{
            title: '⏰ Reminder',
            description: reminder.message,
            color: 0x00BFFF,
            timestamp: new Date().toISOString(),
          }],
        });
        logger.debug('Reminder sent on startup', { reminderId: reminder.id });
      }
    } catch (error) {
      logger.error('Failed to send reminder on startup', { error: error.message, reminderId: reminder.id });
    }
  });
}

// ==========================================
// GRACEFUL SHUTDOWN
// ==========================================

let isShuttingDown = false;

/**
 * Performs graceful shutdown
 * @param {string} signal - Signal name
 */
async function shutdown(signal) {
  if (isShuttingDown) return;
  isShuttingDown = true;

  logger.info(`${signal} received, shutting down gracefully...`);

  // Save persistent data
  logger.info('Saving reaction roles...');
  await reactionRolesStorage.save();

  logger.info('Saving cases...');
  await casesStorage.save();

  logger.info('Saving reminders...');
  await remindersStorage.save();

  logger.info('Saving custom commands...');
  await customCommandsStorage.save();

  // Clear reminder timers
  logger.info('Clearing reminder timers...');
  if (typeof remindersStorage.clearAllTimers === 'function') {
    remindersStorage.clearAllTimers();
  }

  // Stop health server
  logger.info('Stopping health server...');
  await stopHealthServer();

  // Destroy client (closes WebSocket)
  logger.info('Disconnecting from Fluxer...');
  try {
    await client.destroy();
  } catch (e) {
    logger.error('Error destroying client', { error: e.message });
  }

  logger.info('Shutdown complete');
  process.exit(0);
}

// Signal handlers
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

// Unhandled error handlers
process.on('unhandledRejection', (reason) => {
  logger.error('Unhandled Rejection', { reason: String(reason) });
});

process.on('uncaughtException', (error) => {
  logger.error('Uncaught Exception', { error: error.message, stack: error.stack });
  shutdown('uncaughtException');
});

// ==========================================
// STARTUP
// ==========================================

logger.info('Starting Impacta_Bot...');

// Login to Fluxer
client.login(config.FLUXER_BOT_TOKEN).catch((error) => {
  logger.error('Failed to login', { error: error.message, stack: error.stack });
  // Record auth failure
  if (error.code === 'INVALID_AUTH_TOKEN' || error.message?.includes('Invalid or expired authorization token')) {
    recordAuthFailure('invalid_token');
  } else {
    recordAuthFailure('login_error');
  }
  process.exit(1);
});