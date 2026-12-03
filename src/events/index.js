/**
 * @file Events Index
 * Exports all event handlers for easy registration
 */

const fs = require('fs');
const path = require('path');

/**
 * Loads all event handlers from the events directory
 * @param {import('@fluxerjs/core').Client} client - Fluxer client instance
 * @param {Object} storage - Storage instance
 * @param {Object} utils - Utility functions
 */
async function loadEvents(client, storage, utils) {
  const eventsDir = __dirname;
  const eventFiles = fs.readdirSync(eventsDir).filter(file => file.endsWith('.js') && file !== 'index.js' && file !== 'debug.js');

  for (const file of eventFiles) {
    const eventPath = path.join(eventsDir, file);
    try {
      const handler = require(eventPath);
      if (typeof handler === 'function') {
        await handler(client, storage, utils);
        utils.logger.info(`Loaded event handler: ${file}`);
      } else {
        utils.logger.warn(`Event handler ${file} does not export a function`);
      }
    } catch (error) {
      utils.logger.error(`Failed to load event handler ${file}`, { error: error.message, stack: error.stack });
    }
  }

  utils.logger.info(`Loaded ${eventFiles.length} event handlers`);
}

module.exports = { loadEvents };