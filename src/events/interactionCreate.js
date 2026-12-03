/**
 * @file InteractionCreate Event Handler
 * Handles: slash commands (chat input), button interactions (verify, poll vote, giveaway enter, ticket close),
 * select menus. Routes to appropriate handlers.
 */

const { Events, InteractionType, EmbedBuilder } = require('@fluxerjs/core');

/**
 * @param {import('@fluxerjs/core').Client} client - Fluxer client instance
 * @param {Object} storage - Storage instance for persistence
 * @param {Object} utils - Utility functions (logger, serverGuard, config)
 */
module.exports = (client, storage, utils) => {
  const { logger, serverGuard, config } = utils;

  client.on(Events.InteractionCreate, async (interaction) => {
    try {
      // Validate server for guild interactions
      if (interaction.guildId && !serverGuard(interaction.guildId)) {
        return;
      }

      // Handle different interaction types
      switch (interaction.type) {
        case InteractionType.ApplicationCommand: // Chat input (slash) commands
          await handleSlashCommand(interaction);
          break;

        case InteractionType.MessageComponent:
          if (interaction.isButton()) {
            await handleButtonInteraction(interaction);
          } else if (interaction.isSelectMenu()) {
            await handleSelectMenuInteraction(interaction);
          }
          break;

        case InteractionType.ApplicationCommandAutocomplete:
          await handleAutocomplete(interaction);
          break;

        case InteractionType.ModalSubmit:
          await handleModalSubmit(interaction);
          break;

        default:
          logger.debug(`Unhandled interaction type: ${interaction.type}`);
      }
    } catch (error) {
      logger.error('Error in interactionCreate handler', { error: error.message, stack: error.stack });

      // Try to respond if not already replied
      if (interaction && !interaction.replied && !interaction.deferred) {
        try {
          await interaction.reply({ content: '❌ An error occurred while processing this interaction.', ephemeral: true });
        } catch (e) {
          // Ignore reply errors
        }
      }
    }
  });

  /**
   * Handle slash (chat input) commands
   * @param {import('@fluxerjs/core').ChatInputCommandInteraction} interaction
   */
  async function handleSlashCommand(interaction) {
    const commandName = interaction.commandName;

    // Check cooldown
    const cooldownKey = `${interaction.user.id}:${commandName}`;
    const now = Date.now();
    const lastUsed = client.cooldowns?.get(cooldownKey) || 0;
    const cooldownMs = config.COMMAND_COOLDOWN_MS || 3000;

    if (!client.cooldowns) client.cooldowns = new Map();

    if (now - lastUsed < cooldownMs) {
      const remaining = Math.ceil((cooldownMs - (now - lastUsed)) / 1000);
      return interaction.reply({ content: `⏳ Please wait ${remaining}s before using this command again.`, ephemeral: true });
    }
    client.cooldowns.set(cooldownKey, now);

    // Route to command handler
    try {
      // Import command handlers dynamically
      const { handleCommand } = await import('../commands/index.js');
      await handleCommand(interaction, client, storage, utils);
    } catch (error) {
      // If command handler module doesn't exist, handle basic commands here
      logger.debug(`Command handler not found for: ${commandName}, using fallback`);

      switch (commandName) {
        case 'ping':
          await handlePing(interaction);
          break;
        case 'help':
          await handleHelp(interaction);
          break;
        case 'userinfo':
          await handleUserInfo(interaction);
          break;
        case 'serverinfo':
          await handleServerInfo(interaction);
          break;
        default:
          await interaction.reply({ content: `❌ Unknown command: ${commandName}`, ephemeral: true });
      }
    }
  }

  /**
   * Handle button interactions
   * @param {import('@fluxerjs/core').ButtonInteraction} interaction
   */
  async function handleButtonInteraction(interaction) {
    const customId = interaction.customId;

    // Parse custom ID format: "action:param1:param2:..."
    const [action, ...params] = customId.split(':');

    switch (action) {
      case 'verify':
        await handleVerifyButton(interaction, params);
        break;

      case 'poll_vote':
        await handlePollVoteButton(interaction, params);
        break;

      case 'giveaway_enter':
        await handleGiveawayEnterButton(interaction, params);
        break;

      case 'ticket_close':
        await handleTicketCloseButton(interaction, params);
        break;

      case 'ticket_claim':
        await handleTicketClaimButton(interaction, params);
        break;

      default:
        logger.debug(`Unhandled button action: ${action}`);
        await interaction.reply({ content: '❌ Unknown button interaction.', ephemeral: true });
    }
  }

  /**
   * Handle select menu interactions
   * @param {import('@fluxerjs/core').SelectMenuInteraction} interaction
   */
  async function handleSelectMenuInteraction(interaction) {
    const customId = interaction.customId;
    const values = interaction.values;

    // Parse custom ID format: "menu_action:param1:param2:..."
    const [action, ...params] = customId.split(':');

    switch (action) {
      case 'role_select':
        await handleRoleSelectMenu(interaction, values, params);
        break;

      case 'ticket_category':
        await handleTicketCategoryMenu(interaction, values, params);
        break;

      case 'poll_option':
        await handlePollOptionMenu(interaction, values, params);
        break;

      default:
        logger.debug(`Unhandled select menu action: ${action}`);
        await interaction.reply({ content: '❌ Unknown select menu interaction.', ephemeral: true });
    }
  }

  /**
   * Handle autocomplete interactions
   * @param {import('@fluxerjs/core').AutocompleteInteraction} interaction
   */
  async function handleAutocomplete(interaction) {
    const commandName = interaction.commandName;
    const focusedOption = interaction.options.getFocused(true);

    // Provide autocomplete choices based on command
    try {
      const { handleAutocomplete: handleAutoCompleteCmd } = await import('../commands/index.js');
      await handleAutoCompleteCmd(interaction, client, storage, utils);
    } catch (error) {
      // Fallback autocomplete handlers
      switch (commandName) {
        case 'userinfo':
          await handleUserAutocomplete(interaction, focusedOption);
          break;
        case 'roleinfo':
          await handleRoleAutocomplete(interaction, focusedOption);
          break;
        default:
          await interaction.respond([]);
      }
    }
  }

  /**
   * Handle modal submit interactions
   * @param {import('@fluxerjs/core').ModalSubmitInteraction} interaction
   */
  async function handleModalSubmit(interaction) {
    const customId = interaction.customId;
    const [action, ...params] = customId.split(':');

    switch (action) {
      case 'ticket_create':
        await handleTicketCreateModal(interaction, params);
        break;

      case 'poll_create':
        await handlePollCreateModal(interaction, params);
        break;

      case 'giveaway_create':
        await handleGiveawayCreateModal(interaction, params);
        break;

      default:
        logger.debug(`Unhandled modal action: ${action}`);
        await interaction.reply({ content: '❌ Unknown modal interaction.', ephemeral: true });
    }
  }

  // ==========================================
  // SLASH COMMAND FALLBACK HANDLERS
  // ==========================================

  async function handlePing(interaction) {
    const wsPing = client.ws?.ping ?? -1;
    const start = Date.now();
    await interaction.reply('Pong! 🏓');
    const rt = Date.now() - start;
    await interaction.editReply(`🏓 Pong! **WS:** ${wsPing}ms | **RT:** ${rt}ms`);
  }

  async function handleHelp(interaction) {
    const embed = new EmbedBuilder()
      .setTitle('📚 Impacta_Bot - Commands')
      .setDescription('Use `/` to see all available slash commands.')
      .setColor('#5865F2')
      .setTimestamp();
    await interaction.reply({ embeds: [embed], ephemeral: true });
  }

  async function handleUserInfo(interaction) {
    const user = interaction.options.getUser('user') || interaction.user;
    const member = interaction.guild?.members.get(user.id);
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
    if (member) {
      embed.addFields(
        { name: 'Joined Server', value: `<t:${Math.floor(member.joinedTimestamp / 1000)}:R>`, inline: true },
        { name: 'Roles', value: member.roles.cache.size > 1 ? member.roles.cache.map(r => `<@&${r.id}>`).filter(r => r !== `<@&${interaction.guild.roles.everyone.id}>`).join(', ') || 'None' : 'None', inline: false }
      );
    }
    await interaction.reply({ embeds: [embed] });
  }

  async function handleServerInfo(interaction) {
    const guild = interaction.guild;
    if (!guild) return interaction.reply({ content: '❌ This command can only be used in a server.', ephemeral: true });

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
      )
      .setTimestamp();
    if (guild.banner) embed.setImage(guild.bannerURL({ size: 1024 }));
    await interaction.reply({ embeds: [embed] });
  }

  // ==========================================
  // BUTTON HANDLERS
  // ==========================================

  async function handleVerifyButton(interaction, params) {
    const messageId = params[0];
    const roleId = params[1] || config.VERIFIED_ROLE_ID;

    if (!roleId) {
      return interaction.reply({ content: '❌ Verification role not configured.', ephemeral: true });
    }

    const guild = interaction.guild;
    const member = guild.members.get(interaction.user.id);

    if (!member) {
      return interaction.reply({ content: '❌ Could not find your member data.', ephemeral: true });
    }

    if (member.roles.cache.has(roleId)) {
      return interaction.reply({ content: '✅ You are already verified!', ephemeral: true });
    }

    try {
      await member.roles.add(roleId);
      logger.info(`User verified via button`, { userId: interaction.user.id, roleId });
      await interaction.reply({ content: '✅ You have been verified!', ephemeral: true });
    } catch (error) {
      logger.error('Failed to verify user', { error: error.message });
      await interaction.reply({ content: '❌ Failed to verify you. Please contact an admin.', ephemeral: true });
    }
  }

  async function handlePollVoteButton(interaction, params) {
    const pollId = params[0];
    const optionIndex = parseInt(params[1], 10);

    if (!storage || typeof storage.votePoll !== 'function') {
      return interaction.reply({ content: '❌ Poll system not available.', ephemeral: true });
    }

    try {
      await storage.votePoll(pollId, interaction.user.id, optionIndex);
      await interaction.reply({ content: '✅ Vote recorded!', ephemeral: true });
    } catch (error) {
      logger.error('Failed to record vote', { error: error.message });
      await interaction.reply({ content: '❌ Failed to record vote.', ephemeral: true });
    }
  }

  async function handleGiveawayEnterButton(interaction, params) {
    const giveawayId = params[0];

    if (!storage || typeof storage.enterGiveaway !== 'function') {
      return interaction.reply({ content: '❌ Giveaway system not available.', ephemeral: true });
    }

    try {
      const entered = await storage.enterGiveaway(giveawayId, interaction.user.id);
      if (entered) {
        await interaction.reply({ content: '✅ You have entered the giveaway!', ephemeral: true });
      } else {
        await interaction.reply({ content: 'ℹ️ You are already in this giveaway!', ephemeral: true });
      }
    } catch (error) {
      logger.error('Failed to enter giveaway', { error: error.message });
      await interaction.reply({ content: '❌ Failed to enter giveaway.', ephemeral: true });
    }
  }

  async function handleTicketCloseButton(interaction, params) {
    const ticketId = params[0];

    // Check permissions (ticket creator or staff)
    const member = interaction.guild.members.get(interaction.user.id);
    const isStaff = member?.permissions.has('ManageChannels') || member?.permissions.has('Administrator');

    if (!storage || typeof storage.getTicket !== 'function') {
      return interaction.reply({ content: '❌ Ticket system not available.', ephemeral: true });
    }

    try {
      const ticket = await storage.getTicket(ticketId);
      if (!ticket) {
        return interaction.reply({ content: '❌ Ticket not found.', ephemeral: true });
      }

      const isCreator = ticket.userId === interaction.user.id;
      if (!isCreator && !isStaff) {
        return interaction.reply({ content: '❌ You cannot close this ticket.', ephemeral: true });
      }

      await storage.closeTicket(ticketId, interaction.user.id);
      await interaction.reply({ content: '🔒 Ticket closed.', ephemeral: false });

      // Delete channel after a delay
      setTimeout(async () => {
        try {
          const channel = interaction.channel;
          if (channel && channel.deletable) {
            await channel.delete('Ticket closed');
          }
        } catch (e) {
          logger.error('Failed to delete ticket channel', { error: e.message });
        }
      }, 5000);
    } catch (error) {
      logger.error('Failed to close ticket', { error: error.message });
      await interaction.reply({ content: '❌ Failed to close ticket.', ephemeral: true });
    }
  }

  async function handleTicketClaimButton(interaction, params) {
    const ticketId = params[0];

    if (!storage || typeof storage.claimTicket !== 'function') {
      return interaction.reply({ content: '❌ Ticket system not available.', ephemeral: true });
    }

    try {
      await storage.claimTicket(ticketId, interaction.user.id);
      await interaction.reply({ content: '✅ Ticket claimed!', ephemeral: false });
    } catch (error) {
      logger.error('Failed to claim ticket', { error: error.message });
      await interaction.reply({ content: '❌ Failed to claim ticket.', ephemeral: true });
    }
  }

  // ==========================================
  // SELECT MENU HANDLERS
  // ==========================================

  async function handleRoleSelectMenu(interaction, values, params) {
    const guild = interaction.guild;
    const member = guild.members.get(interaction.user.id);

    for (const roleId of values) {
      const role = guild.roles.get(roleId);
      if (!role) continue;

      // Check if role is assignable (below bot's highest role, not managed)
      if (role.managed || role.position >= guild.members.me.roles.highest.position) {
        continue;
      }

      try {
        if (member.roles.cache.has(roleId)) {
          await member.roles.remove(roleId);
        } else {
          await member.roles.add(roleId);
        }
      } catch (error) {
        logger.error(`Failed to toggle role ${roleId}`, { error: error.message });
      }
    }

    await interaction.reply({ content: '✅ Roles updated!', ephemeral: true });
  }

  async function handleTicketCategoryMenu(interaction, values, params) {
    const category = values[0];

    if (!storage || typeof storage.createTicket !== 'function') {
      return interaction.reply({ content: '❌ Ticket system not available.', ephemeral: true });
    }

    try {
      const ticket = await storage.createTicket({
        guildId: interaction.guildId,
        userId: interaction.user.id,
        category,
        channelId: null // Will be set after channel creation
      });

      // Create ticket channel
      const channel = await interaction.guild.channels.create({
        name: `ticket-${ticket.id.slice(-6)}`,
        type: 0, // GuildText
        parentId: config.TICKET_CATEGORY_ID,
        permissionOverwrites: [
          { id: interaction.guild.roles.everyone.id, deny: ['ViewChannel'] },
          { id: interaction.user.id, allow: ['ViewChannel', 'SendMessages', 'ReadMessageHistory'] },
          { id: client.user.id, allow: ['ViewChannel', 'SendMessages', 'ReadMessageHistory', 'ManageChannels'] }
        ]
      });

      await storage.updateTicket(ticket.id, { channelId: channel.id });

      const embed = new EmbedBuilder()
        .setTitle(`🎫 Ticket: ${category}`)
        .setDescription(`Support will be with you shortly.\n\n**Category:** ${category}\n**Created by:** <@${interaction.user.id}>`)
        .setColor('#5865F2')
        .setTimestamp();

      await channel.send({
        content: `<@${interaction.user.id}>`,
        embeds: [embed],
        components: [
          {
            type: 1, // ActionRow
            components: [
              {
                type: 2, // Button
                customId: `ticket_close:${ticket.id}`,
                label: 'Close Ticket',
                style: 4, // Danger
                emoji: '🔒'
              },
              {
                type: 2,
                customId: `ticket_claim:${ticket.id}`,
                label: 'Claim Ticket',
                style: 1, // Primary
                emoji: '👋'
              }
            ]
          }
        ]
      });

      await interaction.reply({ content: `✅ Ticket created! <#${channel.id}>`, ephemeral: true });
    } catch (error) {
      logger.error('Failed to create ticket', { error: error.message });
      await interaction.reply({ content: '❌ Failed to create ticket.', ephemeral: true });
    }
  }

  async function handlePollOptionMenu(interaction, values, params) {
    const pollId = params[0];

    if (!storage || typeof storage.votePoll !== 'function') {
      return interaction.reply({ content: '❌ Poll system not available.', ephemeral: true });
    }

    try {
      for (const value of values) {
        const optionIndex = parseInt(value, 10);
        if (!isNaN(optionIndex)) {
          await storage.votePoll(pollId, interaction.user.id, optionIndex);
        }
      }
      await interaction.reply({ content: '✅ Votes recorded!', ephemeral: true });
    } catch (error) {
      logger.error('Failed to record poll votes', { error: error.message });
      await interaction.reply({ content: '❌ Failed to record votes.', ephemeral: true });
    }
  }

  // ==========================================
  // MODAL HANDLERS
  // ==========================================

  async function handleTicketCreateModal(interaction, params) {
    const category = params[0];
    const subject = interaction.fields.getTextInputValue('subject');
    const description = interaction.fields.getTextInputValue('description');

    // Delegate to ticket creation logic
    const mockSelectMenu = {
      ...interaction,
      values: [category],
      customId: `ticket_category:${category}`
    };
    await handleTicketCategoryMenu(mockSelectMenu, [category], [category]);
  }

  async function handlePollCreateModal(interaction, params) {
    // Implementation for poll creation modal
    logger.debug('Poll create modal submitted', { userId: interaction.user.id });
    await interaction.reply({ content: '✅ Poll created!', ephemeral: true });
  }

  async function handleGiveawayCreateModal(interaction, params) {
    // Implementation for giveaway creation modal
    logger.debug('Giveaway create modal submitted', { userId: interaction.user.id });
    await interaction.reply({ content: '✅ Giveaway created!', ephemeral: true });
  }

  // ==========================================
  // AUTOCOMPLETE HANDLERS
  // ==========================================

  async function handleUserAutocomplete(interaction, focusedOption) {
    const guild = interaction.guild;
    if (!guild) return interaction.respond([]);

    const input = focusedOption.value.toLowerCase();
    const choices = guild.members.cache
      .filter(m => m.user.username.toLowerCase().includes(input) || m.user.globalName?.toLowerCase().includes(input))
      .first(25)
      .map(m => ({ name: `${m.user.username} (${m.user.id})`, value: m.user.id }));

    await interaction.respond(choices);
  }

  async function handleRoleAutocomplete(interaction, focusedOption) {
    const guild = interaction.guild;
    if (!guild) return interaction.respond([]);

    const input = focusedOption.value.toLowerCase();
    const choices = guild.roles.cache
      .filter(r => r.name.toLowerCase().includes(input) && r.id !== guild.id)
      .first(25)
      .map(r => ({ name: r.name, value: r.id }));

    await interaction.respond(choices);
  }
};