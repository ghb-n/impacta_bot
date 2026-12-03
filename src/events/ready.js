/**
 * @file Ready Event Handler
 * Handles client ready event: logs guilds, validates SERVER_ID, updates bio with server count,
 * registers slash commands globally, starts reminder recovery, starts metrics server
 */

const { Events } = require('@fluxerjs/core');

/**
 * @param {import('@fluxerjs/core').Client} client - Fluxer client instance
 * @param {Object} storage - Storage instance for persistence
 * @param {Object} utils - Utility functions (logger, serverGuard, config)
 */
module.exports = async (client, storage, utils) => {
  const { logger, serverGuard, config } = utils;

  client.on(Events.Ready, async () => {
    try {
      logger.info(`Logged in as ${client.user.username} (${client.user.id})`);
      logger.info(`Connected to ${client.guilds.cache.size} server(s)`);

      // Log all guilds
      client.guilds.cache.forEach((guild) => {
        const isTarget = guild.id === config.SERVER_ID;
        logger.debug(`Server: ${guild.name} (${guild.id})${isTarget ? ' ⭐ TARGET SERVER' : ''}`);
      });

      // Validate SERVER_ID if configured
      if (config.SERVER_ID) {
        const targetGuild = client.guilds.cache.get(config.SERVER_ID);
        if (targetGuild) {
          logger.info(`✅ Connected to target server: ${targetGuild.name} (${targetGuild.memberCount} members)`);
        } else {
          logger.warn(`⚠️ NOT connected to target server (${config.SERVER_ID})! Check if bot was added.`);
        }
      }

      // Update bio with server count
      try {
        const serverCount = client.guilds.cache.size;
        const newBio = `Hello, I'm Impacta_Bot and I'm in ${serverCount} server${serverCount !== 1 ? 's' : ''}!`;
        if (typeof client.user.setBio === 'function') {
          await client.user.setBio(newBio);
          logger.debug(`Bio updated: "${newBio}"`);
        } else {
          logger.debug('client.user.setBio not available, skipping');
        }
      } catch (error) {
        logger.error('Failed to update bio', { error: error.message });
      }

      // Register slash commands globally
      try {
        // Slash commands would be registered here
        // Example: await client.application.commands.set(commands);
        logger.debug('Slash commands registration placeholder - implement with your command definitions');
      } catch (error) {
        logger.error('Failed to register slash commands', { error: error.message });
      }

      // Start reminder recovery
      try {
        if (storage && typeof storage.recoverReminders === 'function') {
          await storage.recoverReminders(client);
          logger.info('Reminder recovery completed');
        } else {
          logger.debug('Reminder recovery not implemented in storage');
        }
      } catch (error) {
        logger.error('Failed to start reminder recovery', { error: error.message });
      }

      // Start metrics server (health check)
      try {
        if (utils.startMetricsServer) {
          await utils.startMetricsServer(client, config);
          logger.info(`Metrics server started on port ${config.HEALTH_PORT}`);
        } else {
          logger.debug('Metrics server not implemented in utils');
        }
      } catch (error) {
        logger.error('Failed to start metrics server', { error: error.message });
      }

      logger.info('Bot ready and all systems initialized');
    } catch (error) {
      logger.error('Error in ready handler', { error: error.message, stack: error.stack });
    }
  });
};