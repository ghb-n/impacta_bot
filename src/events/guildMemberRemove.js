/**
 * @file GuildMemberRemove Event Handler
 * Logs member leave to audit channel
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

  client.on(Events.GuildMemberRemove, async (member) => {
    try {
      // Validate server and log channel
      if (!serverGuard(member.guild.id) || !config.LOG_CHANNEL_ID) return;

      const embed = new EmbedBuilder()
        .setTitle('👋 Member Left')
        .setDescription(`**${member.user.tag}** (\`${member.id}\`) left the server.`)
        .setColor('#E74C3C')
        .setThumbnail(member.user.displayAvatarURL({ dynamic: true }))
        .setTimestamp()
        .setFooter({ text: `Members: ${member.guild.memberCount}` });

      // Add join date if available
      if (member.joinedTimestamp) {
        embed.addFields({ name: 'Joined', value: `<t:${Math.floor(member.joinedTimestamp / 1000)}:R>`, inline: true });
      }

      // Add roles (excluding @everyone)
      if (member.roles.cache.size > 1) {
        const roles = member.roles.cache
          .filter(r => r.id !== member.guild.roles.everyone.id)
          .map(r => `<@&${r.id}>`)
          .join(', ');
        if (roles) {
          embed.addFields({ name: 'Roles', value: roles, inline: false });
        }
      }

      await sendAuditLog(client, embed);
      logger.info('Member leave logged', { userId: member.id, userTag: member.user.tag, guildId: member.guild.id });
    } catch (error) {
      logger.error('Error in guildMemberRemove handler', { error: error.message, stack: error.stack });
    }
  });
};