/**
 * @file Debug event handler
 * Handles debug messages (only logs if debug level enabled)
 */
const { Events } = require('@fluxerjs/core');
const { logger } = require('../logger');

module.exports = {
  name: Events.Debug,
  execute(msg, client, storage, utils) {
    // Only log debug in development mode
    if (utils.config.DEVELOPMENT) {
      logger.debug(msg);
    }
  },
};