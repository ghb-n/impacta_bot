/**
 * @file Error Event Handler
 * Handles Fluxer client errors and shard events
 * NOTE: Process-level handlers (unhandledRejection, uncaughtException, SIGINT, SIGTERM)
 * are registered in src/index.js to avoid duplicate handlers
 */

const { Events } = require('@fluxerjs/core');

/**
 * @param {import('@fluxerjs/core').Client} client - Fluxer client instance
 * @param {Object} storage - Storage instance for persistence
 * @param {Object} utils - Utility functions (logger, serverGuard, config)
 */
module.exports = (client, storage, utils) => {
  const { logger, config } = utils;

  // Client errors (Fluxer internal errors)
  client.on(Events.Error, (error) => {
    logger.error('Fluxer client error', {
      error: error.message,
      stack: error.stack,
      name: error.name,
      code: error.code
    });
  });

  // Debug events (optional - can be noisy)
  client.on(Events.Debug, (message) => {
    // Only log debug in development mode
    if (config.DEVELOPMENT) {
      logger.debug(message);
    }
  });

  // Shard events for clustering
  client.on(Events.ShardError, (error, shardId) => {
    logger.error(`Shard ${shardId} error`, {
      error: error.message,
      stack: error.stack
    });
  });

  client.on(Events.ShardDisconnect, (event, shardId) => {
    logger.warn(`Shard ${shardId} disconnected`, {
      code: event.code,
      reason: event.reason
    });
  });

  client.on(Events.ShardReconnecting, (shardId) => {
    logger.info(`Shard ${shardId} reconnecting...`);
  });

  client.on(Events.ShardReady, (shardId) => {
    logger.info(`Shard ${shardId} ready`);
  });
};