/**
 * @file MessageReactionAdd Event Handler
 * Reaction role add: validates payload (reaction, user, messageId, guildId),
 * checks server, checks reactionRoles storage, verifies emoji (✅), adds role, logs
 */

const { Events } = require('@fluxerjs/core');

/**
 * @param {import('@fluxerjs/core').Client} client - Fluxer client instance
 * @param {Object} storage - Storage instance for persistence
 * @param {Object} utils - Utility functions (logger, serverGuard, config)
 */
module.exports = (client, storage, utils) => {
  const { logger, serverGuard, config } = utils;

  client.on(Events.MessageReactionAdd, async (payload) => {
    try {
      // Fluxer v3 payload destructuring (single object payload)
      const { reaction, user, messageId, guildId } = payload;

      // Validate required fields
      if (!reaction || !user || !messageId || !guildId) {
        logger.debug('Missing required fields in reaction add payload', { reaction: !!reaction, user: !!user, messageId, guildId });
        return;
      }

      // Ignore bot reactions
      if (user.bot) return;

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
        logger.warn('Guild not found in cache for reaction role', { guildId });
        return;
      }

      const member = guild.members.cache.get(user.id);
      if (!member) {
        // Try to fetch member if not in cache
        try {
          const fetched = await guild.members.fetch(user.id);
          if (!fetched) {
            logger.warn('Member not found in guild for reaction role', { userId: user.id, guildId });
            return;
          }
          await handleRoleAdd(fetched, reactionConfig, user, guildId);
        } catch (fetchError) {
          logger.error('Failed to fetch member for reaction role', { error: fetchError.message, userId: user.id, guildId });
        }
        return;
      }

      await handleRoleAdd(member, reactionConfig, user, guildId);
    } catch (error) {
      logger.error('Error in messageReactionAdd handler', { error: error.message, stack: error.stack });
    }
  });

  /**
   * Add role to member for reaction role
   * @param {import('@fluxerjs/core').GuildMember} member - Guild member
   * @param {Object} reactionConfig - Reaction role configuration
   * @param {import('@fluxerjs/core').User} user - User who reacted
   * @param {string} guildId - Guild ID
   */
  async function handleRoleAdd(member, reactionConfig, user, guildId) {
    const { roleId } = reactionConfig;

    // Check if role exists
    const role = member.guild.roles.cache.get(roleId);
    if (!role) {
      logger.warn('Reaction role not found in guild', { roleId, guildId });
      return;
    }

    // Check if member already has the role
    if (member.roles.cache.has(roleId)) {
      logger.debug('Member already has reaction role', { userId: user.id, roleId });
      return;
    }

    // Check bot permissions
    const botMember = member.guild.members.me;
    if (!botMember) {
      logger.error('Bot member not found in guild', { guildId });
      return;
    }

    if (!botMember.permissions.has('ManageRoles')) {
      logger.error('Bot lacks ManageRoles permission', { guildId });
      return;
    }

    // Check role hierarchy
    if (role.position >= botMember.roles.highest.position) {
      logger.error('Cannot assign role: role is higher than or equal to bot\'s highest role', { roleId, botHighestRole: botMember.roles.highest.id });
      return;
    }

    try {
      await member.roles.add(roleId);
      logger.info('Role added via reaction', { userId: user.id, userTag: user.tag, roleId, roleName: role.name, guildId });
    } catch (error) {
      logger.error('Failed to add role via reaction', { error: error.message, userId: user.id, roleId, guildId });
    }
  }
};