/**
 * @file MessageReactionRemove Event Handler
 * Reaction role remove: mirrors add but removes role
 */

const { Events } = require('@fluxerjs/core');

/**
 * @param {import('@fluxerjs/core').Client} client - Fluxer client instance
 * @param {Object} storage - Storage instance for persistence
 * @param {Object} utils - Utility functions (logger, serverGuard, config)
 */
module.exports = (client, storage, utils) => {
  const { logger, serverGuard, config } = utils;

  client.on(Events.MessageReactionRemove, async (payload) => {
    try {
      // Fluxer v3 payload destructuring (single object payload)
      // Note: For reaction remove, the payload may have userId instead of user object
      const { reaction, userId, messageId, guildId } = payload;

      // Validate required fields
      if (!reaction || !userId || !messageId || !guildId) {
        logger.debug('Missing required fields in reaction remove payload', { reaction: !!reaction, userId, messageId, guildId });
        return;
      }

      // Validate server (single-server mode)
      if (!serverGuard(guildId)) return;

      // Get reaction role configuration from storage
      let reactionConfig = null;

      if (storage && typeof storage.getReactionRole === 'function') {
        reactionConfig = await storage.getReactionRole(messageId);
      } else if (client.reactionRoles && client.reactionRoles.has(messageId)) {
        // Fallback to in-memory map
        reactionConfig = client.reactionRoles.get(messageId);
      }

      if (!reactionConfig) {
        // No reaction role configured for this message
        return;
      }

      // Verify emoji matches (support both unicode and custom emojis)
      const reactionEmoji = reaction.emoji;
      const configuredEmoji = reactionConfig.emoji;

      let emojiMatches = false;

      if (reactionEmoji.id) {
        // Custom emoji - compare by ID
        emojiMatches = reactionEmoji.id === configuredEmoji;
      } else if (reactionEmoji.name) {
        // Unicode emoji - compare by name
        emojiMatches = reactionEmoji.name === configuredEmoji;
      }

      if (!emojiMatches) {
        logger.debug('Emoji does not match reaction role config', {
          reactionEmoji: reactionEmoji.name || reactionEmoji.id,
          configuredEmoji
        });
        return;
      }

      // Get guild and member
      const guild = client.guilds.cache.get(guildId);
      if (!guild) {
        logger.warn('Guild not found in cache for reaction role remove', { guildId });
        return;
      }

      const member = guild.members.cache.get(userId);
      if (!member) {
        // Try to fetch member if not in cache
        try {
          const fetched = await guild.members.fetch(userId);
          if (!fetched) {
            logger.warn('Member not found in guild for reaction role remove', { userId, guildId });
            return;
          }
          await handleRoleRemove(fetched, reactionConfig, userId, guildId);
        } catch (fetchError) {
          logger.error('Failed to fetch member for reaction role remove', { error: fetchError.message, userId, guildId });
        }
        return;
      }

      await handleRoleRemove(member, reactionConfig, userId, guildId);
    } catch (error) {
      logger.error('Error in messageReactionRemove handler', { error: error.message, stack: error.stack });
    }
  });

  /**
   * Remove role from member for reaction role
   * @param {import('@fluxerjs/core').GuildMember} member - Guild member
   * @param {Object} reactionConfig - Reaction role configuration
   * @param {string} userId - User ID who removed reaction
   * @param {string} guildId - Guild ID
   */
  async function handleRoleRemove(member, reactionConfig, userId, guildId) {
    const { roleId } = reactionConfig;

    // Check if role exists
    const role = member.guild.roles.cache.get(roleId);
    if (!role) {
      logger.warn('Reaction role not found in guild for removal', { roleId, guildId });
      return;
    }

    // Check if member has the role
    if (!member.roles.cache.has(roleId)) {
      logger.debug('Member does not have reaction role to remove', { userId, roleId });
      return;
    }

    // Check bot permissions
    const botMember = member.guild.members.me;
    if (!botMember) {
      logger.error('Bot member not found in guild for role removal', { guildId });
      return;
    }

    if (!botMember.permissions.has('ManageRoles')) {
      logger.error('Bot lacks ManageRoles permission for role removal', { guildId });
      return;
    }

    // Check role hierarchy
    if (role.position >= botMember.roles.highest.position) {
      logger.error('Cannot remove role: role is higher than or equal to bot\'s highest role', { roleId, botHighestRole: botMember.roles.highest.id });
      return;
    }

    try {
      await member.roles.remove(roleId);
      logger.info('Role removed via reaction', { userId, roleId, roleName: role.name, guildId });
    } catch (error) {
      logger.error('Failed to remove role via reaction', { error: error.message, userId, roleId, guildId });
    }
  }
};