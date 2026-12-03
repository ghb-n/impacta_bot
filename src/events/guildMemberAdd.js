/**
 * @file GuildMemberAdd Event Handler
 * Welcome + auto-role: sends welcome embed to WELCOME_CHANNEL_ID,
 * adds AUTO_ROLE_ID if configured, logs
 */

const { Events, EmbedBuilder } = require('@fluxerjs/core');

/**
 * @param {import('@fluxerjs/core').Client} client - Fluxer client instance
 * @param {Object} storage - Storage instance for persistence
 * @param {Object} utils - Utility functions (logger, serverGuard, config)
 */
module.exports = (client, storage, utils) => {
  const { logger, serverGuard, config } = utils;

  client.on(Events.GuildMemberAdd, async (member) => {
    try {
      // Validate server (single-server mode)
      if (!serverGuard(member.guild.id)) return;

      // Auto-role
      if (config.AUTO_ROLE_ID) {
        try {
          const role = member.guild.roles.cache.get(config.AUTO_ROLE_ID);
          if (role) {
            // Check bot permissions
            const botMember = member.guild.members.me;
            if (botMember && botMember.permissions.has('ManageRoles') && role.position < botMember.roles.highest.position) {
              await member.roles.add(config.AUTO_ROLE_ID);
              logger.info('Auto-role applied', { userId: member.id, userTag: member.user.tag, roleId: config.AUTO_ROLE_ID, roleName: role.name });
            } else {
              logger.warn('Cannot apply auto-role: missing permissions or role hierarchy issue', { roleId: config.AUTO_ROLE_ID });
            }
          } else {
            logger.warn('Auto-role not found in guild', { roleId: config.AUTO_ROLE_ID });
          }
        } catch (error) {
          logger.error('Failed to apply auto-role', { error: error.message, userId: member.id, roleId: config.AUTO_ROLE_ID });
        }
      }

      // Welcome message
      if (config.WELCOME_CHANNEL_ID) {
        try {
          const channel = await client.channels.resolve(config.WELCOME_CHANNEL_ID);
          if (!channel) {
            logger.warn('Welcome channel not found', { channelId: config.WELCOME_CHANNEL_ID });
            return;
          }

          if (!channel.isTextBased()) {
            logger.warn('Welcome channel is not text-based', { channelId: config.WELCOME_CHANNEL_ID });
            return;
          }

          // Check bot permissions in channel
          const permissions = channel.permissionsFor(client.user);
          if (!permissions.has('SendMessages') || !permissions.has('EmbedLinks')) {
            logger.warn('Bot lacks permissions to send welcome message', { channelId: config.WELCOME_CHANNEL_ID });
            return;
          }

          const embed = new EmbedBuilder()
            .setTitle('👋 Welcome!')
            .setDescription(`Hello <@${member.id}>! Welcome to **${member.guild.name}**!\n\nEnjoy your stay and don't forget to read the rules.`)
            .setColor('#00BFFF')
            .setThumbnail(member.user.displayAvatarURL({ dynamic: true }))
            .setTimestamp()
            .setFooter({ text: `Member #${member.guild.memberCount}`, iconURL: member.guild.iconURL() });

          await channel.send({ content: `<@${member.id}>`, embeds: [embed] });
          logger.info('Welcome message sent', { userId: member.id, userTag: member.user.tag, channelId: config.WELCOME_CHANNEL_ID });
        } catch (error) {
          logger.error('Failed to send welcome message', { error: error.message, userId: member.id });
        }
      }
    } catch (error) {
      logger.error('Error in guildMemberAdd handler', { error: error.message, stack: error.stack });
    }
  });
};