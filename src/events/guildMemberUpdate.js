/**
 * @file GuildMemberUpdate Event Handler
 * Logs nickname changes and role changes to audit channel
 */

const { Events, EmbedBuilder } = require('@fluxerjs/core');

/**
 * @param {import('@fluxerjs/core').Client} client - Fluxer client instance
 * @param {Object} storage - Storage instance for persistence
 * @param {Object} utils - Utility functions (logger, serverGuard, config)
 */
module.exports = (client, storage, utils) => {
  const { logger, serverGuard, config } = utils;

  /**
   * Send log to audit channel
   * @param {import('@fluxerjs/core').Client} client - Client instance
   * @param {import('@fluxerjs/core').EmbedBuilder} embed - Embed to send
   * @returns {Promise<void>}
   */
  async function sendAuditLog(client, embed) {
    if (!config.LOG_CHANNEL_ID) return;
    try {
      const channel = await client.channels.resolve(config.LOG_CHANNEL_ID);
      if (channel && channel.isTextBased()) {
        await channel.send({ embeds: [embed] });
      }
    } catch (e) {
      logger.error('Failed to send audit log', { error: e.message });
    }
  }

  client.on(Events.GuildMemberUpdate, async (oldMember, newMember) => {
    try {
      // Validate server and log channel
      if (!serverGuard(newMember.guild.id) || !config.LOG_CHANNEL_ID) return;

      // Nickname change
      if (oldMember.nickname !== newMember.nickname) {
        try {
          const embed = new EmbedBuilder()
            .setTitle('📝 Nickname Changed')
            .setDescription(`**User:** <@${newMember.id}> (${newMember.user.tag})`)
            .setColor('#FFA500')
            .addFields(
              { name: 'Before', value: oldMember.nickname || '*default*', inline: true },
              { name: 'After', value: newMember.nickname || '*default*', inline: true }
            )
            .setTimestamp()
            .setFooter({ text: `User ID: ${newMember.id}` });

          await sendAuditLog(client, embed);
          logger.debug('Nickname change logged', { userId: newMember.id, oldNick: oldMember.nickname, newNick: newMember.nickname });
        } catch (e) {
          logger.error('Failed to log nickname change', { error: e.message });
        }
      }

      // Role changes
      const addedRoles = newMember.roles.cache.filter(r => !oldMember.roles.cache.has(r.id));
      const removedRoles = oldMember.roles.cache.filter(r => !newMember.roles.cache.has(r.id));

      if (addedRoles.size > 0 || removedRoles.size > 0) {
        try {
          const embed = new EmbedBuilder()
            .setTitle('🎭 Roles Updated')
            .setDescription(`**User:** <@${newMember.id}> (${newMember.user.tag})`)
            .setColor('#5865F2')
            .setTimestamp()
            .setFooter({ text: `User ID: ${newMember.id}` });

          if (addedRoles.size > 0) {
            embed.addFields({
              name: `➕ Added (${addedRoles.size})`,
              value: addedRoles.map(r => `<@&${r.id}>`).join(', '),
              inline: false
            });
          }

          if (removedRoles.size > 0) {
            embed.addFields({
              name: `➖ Removed (${removedRoles.size})`,
              value: removedRoles.map(r => `<@&${r.id}>`).join(', '),
              inline: false
            });
          }

          await sendAuditLog(client, embed);
          logger.debug('Role changes logged', {
            userId: newMember.id,
            added: addedRoles.map(r => r.id),
            removed: removedRoles.map(r => r.id)
          });
        } catch (e) {
          logger.error('Failed to log role changes', { error: e.message });
        }
      }

      // Timeout/communication disabled change
      if (oldMember.communicationDisabledUntil?.getTime() !== newMember.communicationDisabledUntil?.getTime()) {
        try {
          const isTimedOut = newMember.communicationDisabledUntil && newMember.communicationDisabledUntil > new Date();
          const embed = new EmbedBuilder()
            .setTitle(isTimedOut ? '⏱️ Timeout Applied' : '⏱️ Timeout Removed')
            .setDescription(`**User:** <@${newMember.id}> (${newMember.user.tag})`)
            .setColor(isTimedOut ? '#E74C3C' : '#00FF00')
            .setTimestamp()
            .setFooter({ text: `User ID: ${newMember.id}` });

          if (isTimedOut) {
            embed.addFields({
              name: 'Expires',
              value: `<t:${Math.floor(newMember.communicationDisabledUntil.getTime() / 1000)}:R>`,
              inline: true
            });
          }

          await sendAuditLog(client, embed);
          logger.debug('Timeout change logged', { userId: newMember.id, timedOut: isTimedOut });
        } catch (e) {
          logger.error('Failed to log timeout change', { error: e.message });
        }
      }
    } catch (error) {
      logger.error('Error in guildMemberUpdate handler', { error: error.message, stack: error.stack });
    }
  });
};