/**
 * @file MessageCreate Event Handler
 * Prefix command parser: ignores bots, validates server, checks cooldown,
 * routes to command handlers (general, moderation, reactionrole, owner, utility)
 */

const { Events, parsePrefixCommand, parseUserMention, EmbedBuilder, PermissionFlags, ErrorCodes, FluxerError } = require('@fluxerjs/core');

/**
 * @param {import('@fluxerjs/core').Client} client - Fluxer client instance
 * @param {Object} storage - Storage instance for persistence
 * @param {Object} utils - Utility functions (logger, serverGuard, config)
 */
module.exports = (client, storage, utils) => {
  const { logger, serverGuard, config } = utils;

  // Simple in-memory cooldown map
  const cooldowns = new Map();

  /**
   * Check cooldown for user + command
   * @param {string} userId - User ID
   * @param {string} command - Command name
   * @returns {number} Remaining cooldown in seconds, 0 if ready
   */
  function checkCooldown(userId, command) {
    const key = `${userId}:${command}`;
    const now = Date.now();
    const lastUsed = cooldowns.get(key) || 0;
    const cooldownMs = config.COMMAND_COOLDOWN_MS || 3000;

    if (now - lastUsed < cooldownMs) {
      return Math.ceil((cooldownMs - (now - lastUsed)) / 1000);
    }
    cooldowns.set(key, now);

    // Periodic cleanup (every 100 entries)
    if (cooldowns.size > 500) {
      const cutoff = now - 60000;
      for (const [k, v] of cooldowns.entries()) {
        if (v < cutoff) cooldowns.delete(k);
      }
    }
    return 0;
  }

  /**
   * Get member permissions
   * @param {import('@fluxerjs/core').Message} message - Message instance
   * @returns {Promise<import('@fluxerjs/core').PermissionsBitField|null>}
   */
  async function getMemberPermissions(message) {
    const guild = await message.resolveGuild();
    if (!guild) return null;
    const member = guild.members.get(message.author.id) ?? await guild.fetchMember(message.author.id).catch(() => null);
    return member?.permissions ?? null;
  }

  /**
   * Check if user has any of the specified permissions
   * @param {import('@fluxerjs/core').PermissionsBitField|null} perms - Permissions bitfield
   * @param {...import('@fluxerjs/core').PermissionFlags} flags - Permission flags to check
   * @returns {boolean}
   */
  function hasPermission(perms, ...flags) {
    if (!perms) return false;
    return flags.some(flag => perms.has(flag));
  }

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
      if (channel) await channel.send({ embeds: [embed] });
    } catch (e) {
      logger.error('Failed to send audit log', { error: e.message });
    }
  }

  /**
   * Format duration in ms to readable string
   * @param {number} ms - Milliseconds
   * @returns {string}
   */
  function formatDuration(ms) {
    if (ms < 1000) return `${ms}ms`;
    const s = Math.floor(ms / 1000);
    if (s < 60) return `${s}s`;
    const m = Math.floor(s / 60);
    if (m < 60) return `${m}m ${s % 60}s`;
    const h = Math.floor(m / 60);
    return `${h}h ${m % 60}m`;
  }

  // Standardized embed builders
  const Embeds = {
    success: (title, desc) => new EmbedBuilder().setTitle(`✅ ${title}`).setDescription(desc).setColor('#00FF00').setTimestamp(),
    error: (title, desc) => new EmbedBuilder().setTitle(`❌ ${title}`).setDescription(desc).setColor('#FF0000').setTimestamp(),
    warn: (title, desc) => new EmbedBuilder().setTitle(`⚠️ ${title}`).setDescription(desc).setColor('#FFA500').setTimestamp(),
    info: (title, desc) => new EmbedBuilder().setTitle(`ℹ️ ${title}`).setDescription(desc).setColor('#00BFFF').setTimestamp(),
    mod: (title, desc, moderator, target, reason) => new EmbedBuilder()
      .setTitle(`🛡️ ${title}`)
      .setDescription(desc)
      .setColor('#E74C3C')
      .addFields(
        { name: 'Moderator', value: `<@${moderator.id}> (${moderator.tag})`, inline: true },
        { name: 'Target', value: `<@${target.id}> (${target.tag})`, inline: true },
        { name: 'Reason', value: reason || 'Not specified', inline: false }
      )
      .setTimestamp()
      .setFooter({ text: `ID: ${target.id}` }),
  };

  client.on(Events.MessageCreate, async (message) => {
    try {
      // Ignore bots
      if (message.author?.bot) return;

      // Validate server (single-server mode)
      if (!serverGuard(message.guildId)) return;

      // Global cooldown
      const cooldown = checkCooldown(message.author.id, 'global');
      if (cooldown > 0) return; // Silent to avoid spam

      // Parse prefix command
      const parsed = parsePrefixCommand(message.content, config.PREFIX || '!');
      if (!parsed) return;

      const { command, args } = parsed;
      const guild = await message.resolveGuild();
      if (!guild) return;

      // ==========================================
      // GENERAL COMMANDS
      // ==========================================

      // !ping
      if (command === 'ping') {
        const wsPing = client.ws?.ping ?? -1;
        const start = Date.now();
        const reply = await message.reply('Pong! 🏓');
        const rt = Date.now() - start;
        await reply.edit(`🏓 Pong! **WS:** ${wsPing}ms | **RT:** ${rt}ms`);
        logger.debug(`!ping by ${message.author.tag}`, { wsPing, rt });
        return;
      }

      // !hello
      if (command === 'hello') {
        const name = args[0] ?? 'there';
        await message.reply(`Hello, ${name}! 👋`);
        logger.debug(`!hello by ${message.author.tag}`);
        return;
      }

      // !help
      if (command === 'help') {
        const isOwner = message.author.id === config.OWNER_ID;
        const perms = await getMemberPermissions(message);
        const isMod = hasPermission(perms, PermissionFlags.KickMembers, PermissionFlags.BanMembers, PermissionFlags.ModerateMembers, PermissionFlags.Administrator);

        const embed = new EmbedBuilder()
          .setTitle('📚 Impacta_Bot - Commands')
          .setDescription(`Prefix: \`${config.PREFIX || '!'}\`\nServer: ${guild.name}`)
          .setColor('#5865F2')
          .setTimestamp()
          .setFooter({ text: `Requested by ${message.author.tag}`, iconURL: message.author.displayAvatarURL() });

        // General
        embed.addFields(
          { name: '👥 General', value: '`!ping` - Check latency\n`!hello [name]` - Greeting\n`!help` - This message', inline: false }
        );

        // Moderation (if has permission)
        if (isMod || isOwner) {
          embed.addFields(
            { name: '🛡️ Moderation', value: '`!kick @user [reason]` - Kick\n`!ban @user [reason]` - Ban\n`!unban @user [reason]` - Unban\n`!timeout @user <seconds> [reason]` - Timeout\n`!untimeout @user [reason]` - Remove timeout\n`!purge <amount>` - Delete messages (1-100)\n`!slowmode <seconds>` - Slowmode\n`!perms @user` - Check permissions', inline: false }
          );
        }

        // Utilities
        embed.addFields(
          { name: '🔧 Utilities', value: '`!reactionrole` - Create verification panel\n`!roleinfo @role` - Role info\n`!userinfo [@user]` - User info\n`!serverinfo` - Server info\n`!avatar [@user]` - User avatar', inline: false }
        );

        // Owner
        if (isOwner) {
          embed.addFields(
            { name: '👑 Owner Only', value: '`!eval <code>` - Execute JS\n`!reload` - Reload reaction roles\n`!stats` - Bot statistics\n`!setbio <text>` - Update bio\n`!announce #channel | Title | Message` - Announcement', inline: false }
          );
        }

        await message.reply({ embeds: [embed] });
        return;
      }

      // ==========================================
      // MODERATION COMMANDS (require permissions)
      // ==========================================

      const perms = await getMemberPermissions(message);
      const isModOrOwner = hasPermission(perms, PermissionFlags.KickMembers, PermissionFlags.BanMembers, PermissionFlags.ModerateMembers, PermissionFlags.Administrator) || message.author.id === config.OWNER_ID;

      if (!isModOrOwner && ['kick', 'ban', 'unban', 'timeout', 'untimeout', 'purge', 'slowmode', 'warn'].includes(command)) {
        return message.reply('❌ You do not have permission to use moderation commands.');
      }

      // !warn (Owner only)
      if (command === 'warn') {
        if (message.author.id !== config.OWNER_ID) {
          return message.reply('❌ You do not have permission to use this command.');
        }
        const fullText = args.join(' ');
        const parts = fullText.split('|');
        if (parts.length < 2) {
          return message.reply('⚠️ Usage: `!warn Title | Message with details`');
        }
        const title = parts[0].trim();
        const description = parts[1].trim();
        if (!title || !description) {
          return message.reply('⚠️ Title and message cannot be empty.');
        }
        const embed = new EmbedBuilder()
          .setTitle(`📢 ${title}`)
          .setDescription(description)
          .setColor('#FFA500')
          .setTimestamp()
          .setFooter({ text: `Warning by ${message.author.username}`, iconURL: message.author.displayAvatarURL() });
        try {
          await message.channel.send({ embeds: [embed] });
          logger.info(`Warning sent by ${message.author.tag}: "${title}"`);
        } catch (error) {
          logger.error('Failed to send warning', { error: error.message });
          await message.reply('❌ Failed to send warning.');
        }
        return;
      }

      // !kick @user [reason]
      if (command === 'kick') {
        const userId = parseUserMention(args[0]);
        if (!userId) return message.reply('⚠️ Usage: `!kick @user [reason]`');
        const reason = args.slice(1).join(' ') || 'Not specified';
        try {
          const target = guild.members.get(userId) ?? await guild.fetchMember(userId).catch(() => null);
          if (!target) return message.reply('❌ User not found in server.');
          if (!target.kickable) return message.reply('❌ Cannot kick this user (hierarchy/permissions).');
          await target.kick(reason);
          await message.reply(Embeds.success('User Kicked', `<@${userId}> has been kicked.`));
          await sendAuditLog(client, Embeds.mod('Kick', `<@${userId}> kicked`, message.author, target.user, reason));
        } catch (e) {
          logger.error('Error in kick', { error: e.message });
          await message.reply('❌ Failed to kick.');
        }
        return;
      }

      // !ban @user [reason]
      if (command === 'ban') {
        const userId = parseUserMention(args[0]);
        if (!userId) return message.reply('⚠️ Usage: `!ban @user [reason]`');
        const reason = args.slice(1).join(' ') || 'Not specified';
        try {
          const target = guild.members.get(userId) ?? await guild.fetchMember(userId).catch(() => null);
          if (target && !target.bannable) return message.reply('❌ Cannot ban this user (hierarchy/permissions).');
          await guild.ban(userId, { reason, deleteMessageDays: 1 });
          await message.reply(Embeds.success('User Banned', `<@${userId}> has been banned.`));
          const targetUser = target?.user ?? { id: userId, tag: 'Unknown' };
          await sendAuditLog(client, Embeds.mod('Ban', `<@${userId}> banned`, message.author, targetUser, reason));
        } catch (e) {
          logger.error('Error in ban', { error: e.message });
          await message.reply('❌ Failed to ban.');
        }
        return;
      }

      // !unban @user [reason]
      if (command === 'unban') {
        const userId = parseUserMention(args[0]);
        if (!userId) return message.reply('⚠️ Usage: `!unban @user [reason]`');
        const reason = args.slice(1).join(' ') || 'Not specified';
        try {
          await guild.unban(userId, reason);
          await message.reply(Embeds.success('User Unbanned', `<@${userId}> has been unbanned.`));
          await sendAuditLog(client, Embeds.mod('Unban', `<@${userId}> unbanned`, message.author, { id: userId, tag: 'Unknown' }, reason));
        } catch (e) {
          logger.error('Error in unban', { error: e.message });
          await message.reply('❌ Failed to unban.');
        }
        return;
      }

      // !timeout @user <seconds> [reason]
      if (command === 'timeout') {
        const userId = parseUserMention(args[0]);
        const seconds = parseInt(args[1], 10);
        if (!userId || !seconds || seconds < 1 || seconds > 2419200) {
          return message.reply('⚠️ Usage: `!timeout @user <seconds> [reason]` (max 28 days)');
        }
        const reason = args.slice(2).join(' ') || 'Not specified';
        try {
          const target = guild.members.get(userId) ?? await guild.fetchMember(userId).catch(() => null);
          if (!target) return message.reply('❌ User not found.');
          if (!target.moderatable) return message.reply('❌ Cannot timeout this user (hierarchy/permissions).');
          await target.timeout(seconds * 1000, reason);
          await message.reply(Embeds.success('Timeout Applied', `<@${userId}> timed out for ${formatDuration(seconds * 1000)}.`));
          await sendAuditLog(client, Embeds.mod('Timeout', `<@${userId}> timeout ${formatDuration(seconds * 1000)}`, message.author, target.user, reason));
        } catch (e) {
          logger.error('Error in timeout', { error: e.message });
          await message.reply('❌ Failed to apply timeout.');
        }
        return;
      }

      // !untimeout @user [reason]
      if (command === 'untimeout') {
        const userId = parseUserMention(args[0]);
        if (!userId) return message.reply('⚠️ Usage: `!untimeout @user [reason]`');
        const reason = args.slice(1).join(' ') || 'Not specified';
        try {
          const target = guild.members.get(userId) ?? await guild.fetchMember(userId).catch(() => null);
          if (!target) return message.reply('❌ User not found.');
          await target.timeout(null, reason);
          await message.reply(Embeds.success('Timeout Removed', `<@${userId}> timeout removed.`));
          await sendAuditLog(client, Embeds.mod('Untimeout', `<@${userId}> timeout removed`, message.author, target.user, reason));
        } catch (e) {
          logger.error('Error in untimeout', { error: e.message });
          await message.reply('❌ Failed to remove timeout.');
        }
        return;
      }

      // !purge <amount>
      if (command === 'purge') {
        const count = parseInt(args[0], 10);
        if (!count || count < 1 || count > 100) return message.reply('⚠️ Usage: `!purge <1-100>`');
        try {
          const deleted = await message.channel.bulkDelete(count);
          const reply = await message.reply(Embeds.success('Purge Complete', `${deleted.size} messages deleted.`));
          setTimeout(() => reply.delete().catch(() => {}), 5000);
          await sendAuditLog(client, Embeds.info('Purge', `${deleted.size} messages deleted in <#${message.channel.id}> by ${message.author.tag}`));
        } catch (e) {
          logger.error('Error in purge', { error: e.message });
          await message.reply('❌ Failed to delete messages (must be < 14 days old).');
        }
        return;
      }

      // !slowmode <seconds>
      if (command === 'slowmode') {
        const seconds = parseInt(args[0], 10);
        if (isNaN(seconds) || seconds < 0 || seconds > 21600) return message.reply('⚠️ Usage: `!slowmode <0-21600>` (0 = off)');
        try {
          await message.channel.edit({ rateLimitPerUser: seconds });
          await message.reply(Embeds.success('Slowmode', seconds > 0 ? `Slowmode: ${formatDuration(seconds * 1000)}` : 'Slowmode disabled.'));
        } catch (e) {
          logger.error('Error in slowmode', { error: e.message });
          await message.reply('❌ Failed to change slowmode.');
        }
        return;
      }

      // ==========================================
      // UTILITY COMMANDS
      // ==========================================

      // !userinfo [@user]
      if (command === 'userinfo' || command === 'whois') {
        const userId = parseUserMention(args[0]) ?? message.author.id;
        const target = guild.members.get(userId) ?? await guild.fetchMember(userId).catch(() => null);
        const user = target?.user ?? (await client.users.fetch(userId).catch(() => null));
        if (!user) return message.reply('❌ User not found.');
        const embed = new EmbedBuilder()
          .setTitle(`👤 ${user.username}`)
          .setThumbnail(user.displayAvatarURL({ dynamic: true, size: 256 }))
          .setColor('#5865F2')
          .addFields(
            { name: 'ID', value: user.id, inline: true },
            { name: 'Bot', value: user.bot ? 'Yes' : 'No', inline: true },
            { name: 'Account Created', value: `<t:${Math.floor(user.createdTimestamp / 1000)}:R>`, inline: true }
          )
          .setTimestamp();
        if (target) {
          embed.addFields(
            { name: 'Joined Server', value: `<t:${Math.floor(target.joinedTimestamp / 1000)}:R>`, inline: true },
            { name: 'Roles', value: target.roles.cache.size > 1 ? target.roles.cache.map(r => `<@&${r.id}>`).filter(r => r !== `<@&${guild.roles.everyone.id}>`).join(', ') || 'None' : 'None', inline: false }
          );
        }
        await message.reply({ embeds: [embed] });
        return;
      }

      // !serverinfo
      if (command === 'serverinfo' || command === 'guildinfo') {
        const embed = new EmbedBuilder()
          .setTitle(`📊 ${guild.name}`)
          .setThumbnail(guild.iconURL({ dynamic: true, size: 256 }) ?? '')
          .setColor('#5865F2')
          .addFields(
            { name: 'ID', value: guild.id, inline: true },
            { name: 'Owner', value: `<@${guild.ownerId}>`, inline: true },
            { name: 'Created', value: `<t:${Math.floor(guild.createdTimestamp / 1000)}:R>`, inline: true },
            { name: 'Members', value: `${guild.memberCount}`, inline: true },
            { name: 'Channels', value: `${guild.channels.cache.size}`, inline: true },
            { name: 'Roles', value: `${guild.roles.cache.size}`, inline: true },
            { name: 'Emojis', value: `${guild.emojis.cache.size}`, inline: true },
            { name: 'Boosts', value: `${guild.premiumSubscriptionCount || 0} (Level ${guild.premiumTier})`, inline: true }
          )
          .setTimestamp();
        if (guild.banner) embed.setImage(guild.bannerURL({ size: 1024 }));
        await message.reply({ embeds: [embed] });
        return;
      }

      // !roleinfo @role
      if (command === 'roleinfo') {
        const roleId = parseUserMention(args[0])?.replace(/^<@&/, '').replace('>', '') ?? args[0];
        const role = guild.roles.get(roleId);
        if (!role) return message.reply('❌ Role not found.');
        const perms = Object.keys(PermissionFlags).filter(p => role.permissions.has(PermissionFlags[p]));
        const embed = new EmbedBuilder()
          .setTitle(`🎭 ${role.name}`)
          .setColor(role.hexColor || '#5865F2')
          .addFields(
            { name: 'ID', value: role.id, inline: true },
            { name: 'Color', value: role.hexColor, inline: true },
            { name: 'Position', value: `${role.position}`, inline: true },
            { name: 'Mentionable', value: role.mentionable ? 'Yes' : 'No', inline: true },
            { name: 'Managed', value: role.managed ? 'Yes' : 'No', inline: true },
            { name: 'Members', value: `${role.members.size}`, inline: true },
            { name: 'Permissions', value: perms.length ? `\`${perms.join('`, `')}\`` : 'None', inline: false }
          )
          .setTimestamp();
        await message.reply({ embeds: [embed] });
        return;
      }

      // !avatar [@user]
      if (command === 'avatar' || command === 'av') {
        const userId = parseUserMention(args[0]) ?? message.author.id;
        const user = await client.users.fetch(userId).catch(() => null);
        if (!user) return message.reply('❌ User not found.');
        const embed = new EmbedBuilder()
          .setTitle(`🖼️ Avatar of ${user.username}`)
          .setImage(user.displayAvatarURL({ dynamic: true, size: 1024 }))
          .setColor('#5865F2')
          .setURL(user.displayAvatarURL({ dynamic: true, size: 1024 }))
          .setTimestamp();
        await message.reply({ embeds: [embed] });
        return;
      }

      // ==========================================
      // REACTION ROLE COMMAND
      // ==========================================

      // !reactionrole
      if (command === 'reactionrole') {
        if (!config.VERIFIED_ROLE_ID) return message.reply('❌ VERIFIED_ROLE_ID not configured.');
        const role = guild.roles.get(config.VERIFIED_ROLE_ID);
        if (!role) return message.reply('❌ Role not found in cache.');
        const embed = new EmbedBuilder()
          .setTitle('✅ Verification')
          .setDescription(`React with ✅ to receive the **${role.name}** role.`)
          .setColor('#00FF00')
          .setTimestamp()
          .setFooter({ text: 'Impacta_Bot • Reaction Role' });
        try {
          const botMessage = await message.channel.send({ embeds: [embed] });
          await botMessage.react('✅');
          // Store in storage if available
          if (storage && typeof storage.setReactionRole === 'function') {
            await storage.setReactionRole(botMessage.id, { roleId: config.VERIFIED_ROLE_ID, emoji: '✅' });
          }
          logger.info(`Reaction role panel created`, { messageId: botMessage.id, role: role.name });
        } catch (error) {
          logger.error('Failed to create reaction role', { error: error.message });
          await message.reply('❌ Failed to create panel.');
        }
        return;
      }

      // ==========================================
      // OWNER ONLY COMMANDS
      // ==========================================

      if (message.author.id === config.OWNER_ID) {
        // !eval <code> - DISABLED FOR SECURITY
        if (command === 'eval') {
          return message.reply('❌ The `eval` command has been disabled for security reasons.');
        }

        // !reload - reload reaction roles
        if (command === 'reload') {
          if (storage && typeof storage.loadReactionRoles === 'function') {
            await storage.loadReactionRoles();
            await message.reply(Embeds.success('Reloaded', 'Reaction roles reloaded from storage.'));
          } else {
            await message.reply(Embeds.warn('Reload', 'Storage reload not implemented.'));
          }
          return;
        }

        // !stats
        if (command === 'stats') {
          const cacheStats = client.cache.stats();
          const embed = new EmbedBuilder()
            .setTitle('📊 Bot Statistics')
            .setColor('#5865F2')
            .addFields(
              { name: 'Uptime', value: formatDuration(process.uptime() * 1000), inline: true },
              { name: 'Memory', value: `${(process.memoryUsage().heapUsed / 1024 / 1024).toFixed(2)} MB`, inline: true },
              { name: 'Servers', value: `${client.guilds.cache.size}`, inline: true },
              { name: 'Users Cached', value: `${client.users.cache.size}`, inline: true },
              { name: 'Channels Cached', value: `${client.channels.cache.size}`, inline: true },
              { name: 'Cache Guilds', value: `${cacheStats.guilds}`, inline: true },
              { name: 'Cache Members', value: `${cacheStats.members}`, inline: true },
              { name: 'Cache Messages', value: `${cacheStats.messages}`, inline: true },
              { name: 'WS Ping', value: `${client.ws?.ping ?? -1}ms`, inline: true },
            )
            .setTimestamp();
          await message.reply({ embeds: [embed] });
          return;
        }

        // !setbio <text>
        if (command === 'setbio') {
          const text = args.join(' ');
          if (!text) return message.reply('⚠️ Usage: `!setbio <text>`');
          try {
            if (typeof client.user.setBio === 'function') {
              await client.user.setBio(text);
              await message.reply(Embeds.success('Bio Updated', `"${text}"`));
            } else {
              await message.reply('❌ setBio not supported.');
            }
          } catch (e) {
            logger.error('Error in setbio', { error: e.message });
            await message.reply('❌ Failed to update bio.');
          }
          return;
        }

        // !announce #channel | Title | Message
        if (command === 'announce') {
          const fullText = args.join(' ');
          const parts = fullText.split('|');
          if (parts.length < 3) return message.reply('⚠️ Usage: `!announce #channel | Title | Message`');
          const channelMention = parts[0].trim().match(/^<#(\d+)>$/);
          if (!channelMention) return message.reply('❌ Invalid channel. Use #channel mention.');
          const channelId = channelMention[1];
          const title = parts[1].trim();
          const description = parts[2].trim();
          try {
            const channel = await client.channels.resolve(channelId);
            if (!channel) return message.reply('❌ Channel not found.');
            const embed = new EmbedBuilder()
              .setTitle(`📢 ${title}`)
              .setDescription(description)
              .setColor('#5865F2')
              .setTimestamp()
              .setFooter({ text: `Announcement by ${message.author.username}`, iconURL: message.author.displayAvatarURL() });
            await channel.send({ embeds: [embed] });
            await message.reply(Embeds.success('Announcement Sent', `Sent to <#${channelId}>`));
          } catch (e) {
            logger.error('Error in announce', { error: e.message });
            await message.reply('❌ Failed to send announcement.');
          }
          return;
        }
      }
    } catch (error) {
      logger.error('Error in messageCreate handler', { error: error.message, stack: error.stack });
    }
  });
};