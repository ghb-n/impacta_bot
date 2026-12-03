/**
 * Utility Commands Module
 * Commands: remind, poll, afk, giveaway, ticket, customcmd
 * Uses centralized storage classes from src/storage/
 */

const { EmbedBuilder, Events, PermissionFlags } = require('@fluxerjs/util');
const { Embeds } = require('../utils/embeds');
const { 
  createActionRow, 
  createPollButton, 
  createGiveawayButton, 
  createTicketButton, 
  createCloseTicketButton,
  buildCustomId,
  parseCustomId,
  ButtonStyle 
} = require('./components');

// Storage will be injected via utils.storage
// In-memory caches for active operations (not persisted here)
const activePolls = new Map();      // pollId -> poll data
const activeTickets = new Map();    // threadId -> ticket data

// ==========================================
// HELPER FUNCTIONS
// ==========================================

/**
 * Parse duration string (e.g., "1h30m", "30m", "1h", "45s")
 * @returns milliseconds or null if invalid
 */
function parseDuration(str) {
  if (!str || typeof str !== 'string') return null;
  const regex = /(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?/;
  const match = str.match(regex);
  if (!match) return null;
  
  const hours = parseInt(match[1] || 0, 10);
  const minutes = parseInt(match[2] || 0, 10);
  const seconds = parseInt(match[3] || 0, 10);
  
  if (hours === 0 && minutes === 0 && seconds === 0) return null;
  return (hours * 3600 + minutes * 60 + seconds) * 1000;
}

/**
 * Format milliseconds to human readable
 */
function formatMs(ms) {
  if (ms < 1000) return `${ms}ms`;
  const s = Math.floor(ms / 1000);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ${s % 60}s`;
  const h = Math.floor(m / 60);
  return `${h}h ${m % 60}m`;
}

/**
 * Check and process due reminders using centralized storage
 */
async function checkReminders(client, storage) {
  if (!storage || typeof storage.getPending !== 'function') return;
  
  const now = Date.now();
  const pending = storage.getPending();
  
  for (const reminder of pending) {
    if (reminder.triggerAt <= now && !reminder.completed) {
      await sendReminder(client, reminder);
      reminder.completed = true;
      if (typeof storage.save === 'function') {
        await storage.save();
      }
    }
  }
}

/**
 * Send a reminder notification
 */
async function sendReminder(client, reminder) {
  try {
    const channel = await client.channels.resolve(reminder.channelId);
    if (channel) {
      await channel.send({
        content: `<@${reminder.userId}>`,
        embeds: [{
          title: '⏰ Reminder',
          description: reminder.message,
          color: 0x00BFFF,
          timestamp: new Date().toISOString(),
        }],
      });
    }
  } catch (e) {
    // Log error but don't throw
  }
}

/**
 * Check and end expired giveaways
 */
async function checkGiveaways(client, storage) {
  if (!storage || typeof storage.getPending !== 'function') return;
  // Giveaways are handled via their own storage
}

/**
 * Parse duration string (e.g., "1h30m", "30m", "1h", "45s")
 * @returns milliseconds
 */
function parseDuration(str) {
  const regex = /(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?/;
  const match = str.match(regex);
  if (!match) return null;
  
  const hours = parseInt(match[1] || 0, 10);
  const minutes = parseInt(match[2] || 0, 10);
  const seconds = parseInt(match[3] || 0, 10);
  
  if (hours === 0 && minutes === 0 && seconds === 0) return null;
  
  return (hours * 3600 + minutes * 60 + seconds) * 1000;
}

/**
 * Format milliseconds to human readable
 */
function formatMs(ms) {
  if (ms < 1000) return `${ms}ms`;
  const s = Math.floor(ms / 1000);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ${s % 60}s`;
  const h = Math.floor(m / 60);
  return `${h}h ${m % 60}m`;
}

/**
 * Check and process due reminders
 */
function checkReminders(client) {
  const now = Date.now();
  for (const [id, reminder] of reminders.entries()) {
    if (reminder.triggerAt <= now && !reminder.sent) {
      sendReminder(client, reminder);
      reminder.sent = true;
      saveReminders();
    }
  }
  // Clean up old sent reminders (older than 24h)
  const dayAgo = now - 86400000;
  for (const [id, reminder] of reminders.entries()) {
    if (reminder.sent && reminder.triggerAt < dayAgo) {
      reminders.delete(id);
    }
  }
  saveReminders();
}

/**
 * Send reminder to user
 */
async function sendReminder(client, reminder) {
  try {
    const user = await client.users.fetch(reminder.userId).catch(() => null);
    if (!user) return;

    const embed = new EmbedBuilder()
      .setTitle('⏰ Lembrete')
      .setDescription(reminder.message)
      .setColor('#FFA500')
      .setTimestamp();

    await user.send({ embeds: [embed] }).catch(() => {
      // If DM fails, try to send in a mutual guild
      client.guilds.cache.forEach(async guild => {
        const member = guild.members.get(reminder.userId);
        if (member) {
          const channel = guild.channels.cache.find(c => c.type === 0 && c.permissionsFor(client.user.id)?.has(PermissionFlags.SendMessages));
          if (channel) {
            channel.send({ content: `<@${reminder.userId}>`, embeds: [embed] }).catch(() => {});
          }
        }
      });
    });
  } catch (e) {
    const { logger } = require('../logger');
    logger.error('Error sending reminder', { error: e.message });
  }
}

/**
 * Remind command - Set a reminder
 */
async function remind(message, args, client, storage, utils) {
  try {
    if (args.length < 2) {
      return message.reply('⚠️ Uso: `!remind <tempo> <mensagem>`\nEx: `!remind 1h30m Tomar água`');
    }

    const durationStr = args[0];
    const ms = parseDuration(durationStr);
    
    if (!ms || ms < 1000 || ms > 7776000000) { // Max 90 days
      return message.reply('⚠️ Tempo inválido. Use formato como: `1h30m`, `30m`, `1h`, `45s` (máx 90 dias)');
    }

    const reminderMessage = args.slice(1).join(' ');
    const triggerAt = Date.now() + ms;

    // Use centralized reminders storage
    if (!storage || typeof storage.add !== 'function') {
      return message.reply('❌ Sistema de lembretes indisponível.');
    }

    await storage.add({
      userId: message.author.id,
      guildId: message.guildId,
      channelId: message.channel.id,
      message: reminderMessage,
      triggerAt,
    });

    const embed = Embeds.success('Lembrete Definido', 
      `Vou te lembrar em **${formatMs(ms)}**: ${reminderMessage}`);
    await message.reply({ embeds: [embed] });
  } catch (error) {
    utils.logger.error('Error in remind command', { error: error.message });
  }
}

/**
 * Poll command - Create a poll with buttons
 */
async function poll(message, args, client, storage, utils) {
  try {
    if (args.length < 3) {
      return message.reply('⚠️ Uso: `!poll "Pergunta" "Opção 1" "Opção 2" ["Opção 3" ...]` (máx 5 opções)');
    }

    // Parse quoted arguments
    const fullText = args.join(' ');
    const quotedParts = fullText.match(/"([^"]*)"/g);
    
    if (!quotedParts || quotedParts.length < 3) {
      return message.reply('⚠️ Use aspas para a pergunta e cada opção. Ex: `!poll "Qual cor?" "Vermelho" "Azul" "Verde"`');
    }

    const question = quotedParts[0].slice(1, -1);
    const options = quotedParts.slice(1, 6).map(o => o.slice(1, -1)); // Max 5 options

    if (options.length < 2) {
      return message.reply('⚠️ Mínimo 2 opções necessárias.');
    }

    const pollId = `poll_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    
    // Create buttons for each option
    const buttons = options.map((option, index) => 
      createPollButton(
        buildCustomId('poll', { id: pollId, option: index }),
        option,
        ButtonStyle.Secondary,
        ['1️⃣', '2️⃣', '3️⃣', '4️⃣', '5️⃣'][index]
      )
    );

    const rows = [];
    for (let i = 0; i < buttons.length; i += 5) {
      rows.push(createActionRow(buttons.slice(i, i + 5)));
    }

    // Initialize vote tracking
    const voteData = {
      id: pollId,
      question,
      options,
      votes: {}, // userId -> optionIndex
      messageId: null,
      channelId: message.channel.id,
      creatorId: message.author.id,
      createdAt: Date.now()
    };

    const embed = new EmbedBuilder()
      .setTitle(`📊 ${question}`)
      .setDescription(options.map((opt, i) => `${['1️⃣','2️⃣','3️⃣','4️⃣','5️⃣'][i]} ${opt}`).join('\n'))
      .setColor('#5865F2')
      .setFooter({ text: `Enquete por ${message.author.tag}`, iconURL: message.author.displayAvatarURL() })
      .setTimestamp();

    const sent = await message.channel.send({ embeds: [embed], components: rows });
    voteData.messageId = sent.id;
    
    // Store in memory (could persist to storage if needed)
    giveaways.set(pollId, voteData); // Reusing giveaways map for polls too
    
    await message.delete().catch(() => {});
  } catch (error) {
    utils.logger.error('Error in poll command', { error: error.message });
  }
}

/**
 * Handle poll button interaction
 */
async function handlePollInteraction(interaction, client, utils) {
  const customId = interaction.data?.custom_id;
  if (!customId || !customId.startsWith('poll:')) return false;

  const parsed = parseCustomId(customId);
  const pollId = parsed.id;
  const optionIndex = parseInt(parsed.option, 10);

  const poll = giveaways.get(pollId);
  if (!poll || poll.question === undefined) return false; // Not a poll

  const userId = interaction.member?.user?.id || interaction.user?.id;
  if (!userId) return false;

  // Record vote
  poll.votes[userId] = optionIndex;

  // Update embed with vote counts
  const voteCounts = {};
  Object.values(poll.votes).forEach(v => voteCounts[v] = (voteCounts[v] || 0) + 1);

  const embed = new EmbedBuilder()
    .setTitle(`📊 ${poll.question}`)
    .setDescription(poll.options.map((opt, i) => 
      `${['1️⃣','2️⃣','3️⃣','4️⃣','5️⃣'][i]} ${opt} — **${voteCounts[i] || 0}** voto(s)`
    ).join('\n'))
    .setColor('#5865F2')
    .setFooter({ text: `Enquete por <@${poll.creatorId}>`, iconURL: interaction.guild?.iconURL() })
    .setTimestamp();

  await interaction.respond({
    type: 7, // UpdateMessage
    data: { embeds: [embed.toJSON()], components: interaction.message.components }
  });

  return true;
}

/**
 * AFK command - Set AFK status
 */
async function afk(message, args, client, storage, utils) {
  try {
    const reason = args.join(' ') || 'AFK';
    const guild = await message.resolveGuild();
    if (!guild) return;

    const member = guild.members.get(message.author.id);
    if (!member) return;

    // Store original nickname
    const originalNick = member.nickname || member.user.username;
    
    // Set AFK nickname
    const afkNick = `[AFK] ${originalNick}`.slice(0, 32);
    try {
      await member.edit({ nick: afkNick });
    } catch (e) {
      // Ignore nickname permission errors
    }

    afkUsers.set(message.author.id, {
      userId: message.author.id,
      guildId: guild.id,
      reason,
      originalNick,
      setAt: Date.now()
    });
    saveAfk();

    await message.reply(Embeds.success('AFK Ativado', `Você está AFK: ${reason}`));
  } catch (error) {
    utils.logger.error('Error in afk command', { error: error.message });
  }
}

/**
 * Handle AFK removal on message
 */
async function handleAfkMessage(message, client, utils) {
  if (message.author.bot) return;
  
  const afkData = afkUsers.get(message.author.id);
  if (!afkData) return;

  // Remove AFK
  afkUsers.delete(message.author.id);
  saveAfk();

  // Restore nickname
  const guild = await message.resolveGuild();
  if (guild && guild.id === afkData.guildId) {
    const member = guild.members.get(message.author.id);
    if (member && member.nickname?.startsWith('[AFK] ')) {
      try {
        await member.edit({ nick: afkData.originalNick || null });
      } catch (e) {
        // Ignore
      }
    }
  }

  const embed = Embeds.info('AFK Removido', `Bem-vindo de volta! Você ficou AFK por ${formatMs(Date.now() - afkData.setAt)}.`);
  const reply = await message.reply({ embeds: [embed] });
  setTimeout(() => reply.delete().catch(() => {}), 10000);
}

/**
 * Giveaway command - Create a giveaway
 */
async function giveaway(message, args, client, storage, utils) {
  try {
    if (!utils.hasModPermission(message)) {
      return message.reply('❌ Você não tem permissão para usar este comando.');
    }

    if (args.length < 3) {
      return message.reply('⚠️ Uso: `!gcreate <duração> <vencedores> <prêmio>`\nEx: `!gcreate 1h 1 "Nitro Classic"`');
    }

    const durationStr = args[0];
    const ms = parseDuration(durationStr);
    if (!ms || ms < 10000 || ms > 604800000) { // Min 10s, max 7 days
      return message.reply('⚠️ Duração inválida. Use formato como: `1h`, `30m`, `1d` (10s - 7 dias)');
    }

    const winners = parseInt(args[1], 10);
    if (!winners || winners < 1 || winners > 10) {
      return message.reply('⚠️ Número de vencedores inválido (1-10).');
    }

    const prize = args.slice(2).join(' ');
    if (!prize) return message.reply('⚠️ Prêmio não pode ser vazio.');

    const giveawayId = `giveaway_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    const endAt = Date.now() + ms;
    const customId = buildCustomId('giveaway', { id: giveawayId });
    const joinButton = createGiveawayButton(customId);
    const actionRow = createActionRow([joinButton]);

    const embed = new EmbedBuilder()
      .setTitle('🎉 SORTEIO!')
      .setDescription(`**Prêmio:** ${prize}\n**Vencedores:** ${winners}\n**Termina:** <t:${Math.floor(endAt / 1000)}:R> (<t:${Math.floor(endAt / 1000)}:f>)\n\nClique no botão abaixo para participar!`)
      .setColor('#FF69B4')
      .setFooter({ text: `Sorteio por ${message.author.tag}`, iconURL: message.author.displayAvatarURL() })
      .setTimestamp();

    const sent = await message.channel.send({ embeds: [embed], components: [actionRow] });

    const giveawayData = {
      id: giveawayId,
      messageId: sent.id,
      channelId: message.channel.id,
      guildId: message.guildId,
      prize,
      winners,
      endAt,
      participants: [],
      ended: false,
      hostId: message.author.id
    };

    giveaways.set(giveawayId, giveawayData);
    saveGiveaways();

    await message.reply(Embeds.success('Sorteio Criado', `Sorteio iniciado! Termina <t:${Math.floor(endAt / 1000)}:R>.`));
  } catch (error) {
    utils.logger.error('Error in giveaway command', { error: error.message });
  }
}

/**
 * Handle giveaway button interaction
 */
async function handleGiveawayInteraction(interaction, client, utils) {
  const customId = interaction.data?.custom_id;
  if (!customId || !customId.startsWith('giveaway:')) return false;

  const parsed = parseCustomId(customId);
  const giveawayId = parsed.id;
  const giveaway = giveaways.get(giveawayId);

  if (!giveaway || giveaway.ended) return false;
  if (Date.now() > giveaway.endAt) return false;

  const userId = interaction.member?.user?.id || interaction.user?.id;
  if (!userId) return false;

  if (giveaway.participants.includes(userId)) {
    await interaction.respond({
      type: 4,
      data: { content: '❌ Você já está participando!', flags: 64 }
    });
    return true;
  }

  giveaway.participants.push(userId);
  saveGiveaways();

  await interaction.respond({
    type: 4,
    data: { content: '✅ Você está participando do sorteio! Boa sorte!', flags: 64 }
  });

  return true;
}

/**
 * Check and end giveaways
 */
async function checkGiveaways(client) {
  const now = Date.now();
  for (const [id, giveaway] of giveaways.entries()) {
    if (giveaway.ended || now < giveaway.endAt) continue;

    giveaway.ended = true;
    saveGiveaways();

    try {
      const channel = await client.channels.resolve(giveaway.channelId);
      if (!channel) continue;

      const message = await channel.messages.fetch(giveaway.messageId).catch(() => null);
      if (!message) continue;

      // Pick winners
      const shuffled = giveaway.participants.sort(() => 0.5 - Math.random());
      const winners = shuffled.slice(0, giveaway.winners);

      let description = `**Prêmio:** ${giveaway.prize}\n**Terminou:** <t:${Math.floor(giveaway.endAt / 1000)}:R>\n\n`;
      
      if (winners.length > 0) {
        description += `🎉 **Vencedor(es):** ${winners.map(w => `<@${w}>`).join(', ')}`;
      } else {
        description += '😔 Nenhum participante.';
      }

      const embed = new EmbedBuilder()
        .setTitle('🎉 SORTEIO ENCERRADO!')
        .setDescription(description)
        .setColor('#999999')
        .setFooter({ text: `Sorteio por <@${giveaway.hostId}>` })
        .setTimestamp();

      // Disable button
      const disabledButton = { ...message.components[0]?.components[0], disabled: true };
      const disabledRow = createActionRow([disabledButton]);

      await message.edit({ embeds: [embed], components: [disabledRow] });

      // Notify winners
      if (winners.length > 0) {
        await channel.send({
          content: winners.map(w => `<@${w}>`).join(' '),
          embeds: [new EmbedBuilder()
            .setTitle('🎉 Parabéns!')
            .setDescription(`Você ganhou **${giveaway.prize}**!`)
            .setColor('#FF69B4')
            .setTimestamp()
          ]
        });
      }
    } catch (e) {
      utils.logger.error('Error ending giveaway', { error: e.message, giveawayId: id });
    }
  }
}

/**
 * Ticket command - Create ticket panel
 */
async function ticket(message, args, client, storage, utils) {
  try {
    if (!utils.hasModPermission(message)) {
      return message.reply('❌ Você não tem permissão para usar este comando.');
    }

    const customId = buildCustomId('ticket', { action: 'create' });
    const createButton = createTicketButton(customId);
    const actionRow = createActionRow([createButton]);

    const embed = new EmbedBuilder()
      .setTitle('🎫 Sistema de Tickets')
      .setDescription('Clique no botão abaixo para criar um ticket privado.\nApenas você e a equipe poderão ver o ticket.')
      .setColor('#5865F2')
      .setFooter({ text: 'Impacta_Bot • Tickets' })
      .setTimestamp();

    await message.channel.send({ embeds: [embed], components: [actionRow] });
    await message.reply(Embeds.success('Painel Criado', 'Painel de tickets enviado!'));
  } catch (error) {
    utils.logger.error('Error in ticket command', { error: error.message });
  }
}

/**
 * Handle ticket button interactions
 */
async function handleTicketInteraction(interaction, client, utils) {
  const customId = interaction.data?.custom_id;
  if (!customId || !customId.startsWith('ticket:')) return false;

  const parsed = parseCustomId(customId);
  const action = parsed.action;
  const userId = interaction.member?.user?.id || interaction.user?.id;
  const guildId = interaction.guild_id;

  if (!userId || !guildId) return false;

  const guild = client.guilds.cache.get(guildId);
  if (!guild) return false;

  if (action === 'create') {
    return handleCreateTicket(interaction, guild, userId, client, utils);
  } else if (action === 'close') {
    return handleCloseTicket(interaction, guild, userId, client, utils);
  }

  return false;
}

/**
 * Create a new ticket thread
 */
async function handleCreateTicket(interaction, guild, userId, client, utils) {
  try {
    // Check if user already has an open ticket
    for (const [, ticket] of tickets.entries()) {
      if (ticket.userId === userId && !ticket.closed) {
        await interaction.respond({
          type: 4,
          data: { content: '❌ Você já tem um ticket aberto!', flags: 64 }
        });
        return true;
      }
    }

    // Create private thread
    const channel = await client.channels.resolve(interaction.channel_id);
    if (!channel || !channel.startThread) {
      await interaction.respond({
        type: 4,
        data: { content: '❌ Não é possível criar ticket aqui.', flags: 64 }
      });
      return true;
    }

    const thread = await channel.startThread({
      name: `ticket-${userId.slice(-4)}`,
      type: 11, // Private thread
      invitable: false,
      rateLimitPerUser: 5
    });

    // Add user to thread
    await thread.members.add(userId);

    // Add moderators (those with ManageMessages permission)
    const modRole = guild.roles.cache.find(r => r.permissions.has(PermissionFlags.ManageMessages));
    if (modRole) {
      for (const [, member] of modRole.members) {
        await thread.members.add(member.id).catch(() => {});
      }
    }

    // Store ticket info
    const ticketId = `ticket_${thread.id}`;
    tickets.set(ticketId, {
      threadId: thread.id,
      channelId: channel.id,
      guildId: guild.id,
      userId,
      createdAt: Date.now(),
      closed: false
    });
    saveTickets();

    // Send welcome message in thread with close button
    const closeCustomId = buildCustomId('ticket', { action: 'close', threadId: thread.id });
    const closeButton = createCloseTicketButton(closeCustomId);
    const closeRow = createActionRow([closeButton]);

    const embed = new EmbedBuilder()
      .setTitle('🎫 Ticket Criado')
      .setDescription(`Olá <@${userId}>! A equipe irá te atender em breve.\nUse o botão abaixo para fechar o ticket.`)
      .setColor('#00FF00')
      .setTimestamp();

    await thread.send({ embeds: [embed], components: [closeRow] });

    await interaction.respond({
      type: 4,
      data: { content: `✅ Ticket criado: <#${thread.id}>`, flags: 64 }
    });

    return true;
  } catch (e) {
    utils.logger.error('Error creating ticket', { error: e.message });
    await interaction.respond({
      type: 4,
      data: { content: '❌ Erro ao criar ticket.', flags: 64 }
    });
    return true;
  }
}

/**
 * Close a ticket thread
 */
async function handleCloseTicket(interaction, guild, userId, client, utils) {
  try {
    const parsed = parseCustomId(interaction.data.custom_id);
    const threadId = parsed.threadId;
    
    const thread = await client.channels.resolve(threadId);
    if (!thread || !thread.isThread) {
      await interaction.respond({
        type: 4,
        data: { content: '❌ Ticket não encontrado.', flags: 64 }
      });
      return true;
    }

    // Check permissions - only ticket creator or mods can close
    const ticket = tickets.get(`ticket_${threadId}`);
    const isCreator = ticket && ticket.userId === userId;
    const member = guild.members.get(userId);
    const isMod = member?.permissions?.has(PermissionFlags.ManageMessages) ?? false;

    if (!isCreator && !isMod) {
      await interaction.respond({
        type: 4,
        data: { content: '❌ Você não pode fechar este ticket.', flags: 64 }
      });
      return true;
    }

    // Archive thread
    await thread.edit({ archived: true, locked: true });

    // Update ticket record
    if (ticket) {
      ticket.closed = true;
      ticket.closedAt = Date.now();
      ticket.closedBy = userId;
      saveTickets();
    }

    // Update message to show closed
    const embed = new EmbedBuilder()
      .setTitle('🔒 Ticket Fechado')
      .setDescription(`Este ticket foi fechado por <@${userId}>.`)
      .setColor('#999999')
      .setTimestamp();

    await interaction.respond({
      type: 7, // UpdateMessage
      data: { embeds: [embed.toJSON()], components: [] }
    });

    return true;
  } catch (e) {
    utils.logger.error('Error closing ticket', { error: e.message });
    return true;
  }
}

/**
 * Custom Command - Add custom command
 */
async function customcmd(message, args, client, storage, utils) {
  try {
    if (!utils.hasModPermission(message)) {
      return message.reply('❌ Você não tem permissão para usar este comando.');
    }

    const subcommand = args[0]?.toLowerCase();
    
    if (subcommand === 'add') {
      if (args.length < 3) {
        return message.reply('⚠️ Uso: `!cc add <nome> <resposta>`');
      }
      const name = args[1].toLowerCase();
      const response = args.slice(2).join(' ');
      
      // Validate name: alphanumeric + underscore/hyphen, max 32 chars
      if (!/^[a-z0-9_-]{1,32}$/.test(name)) {
        return message.reply('❌ Nome inválido. Use apenas letras, números, _ e - (máx 32 chars).');
      }
      
      // Validate response length
      if (response.length > 2000) {
        return message.reply('❌ Resposta muito longa (máx 2000 caracteres).');
      }

      // Reserved names
      const reserved = ['help', 'ping', 'eval', 'reload', 'stats', 'setbio', 'announce',
        'kick', 'ban', 'unban', 'timeout', 'untimeout', 'purge', 'slowmode',
        'warn', 'reactionrole', 'userinfo', 'serverinfo', 'roleinfo', 'avatar',
        'customcmd', 'cc', 'remind', 'reminder', 'poll', 'giveaway', 'ticket'];
      if (reserved.includes(name)) {
        return message.reply('❌ Este nome é reservado.');
      }

      if (customCommands.has(name)) {
        return message.reply('❌ Comando já existe.');
      }

      customCommands.set(name, {
        name,
        response,
        createdBy: message.author.id,
        createdAt: Date.now()
      });
      saveCustomCommands();

      await message.reply(Embeds.success('Comando Criado', `Comando personalizado \`${name}\` criado!`));
    } 
    else if (subcommand === 'delete' || subcommand === 'del' || subcommand === 'remove') {
      if (args.length < 2) {
        return message.reply('⚠️ Uso: `!cc delete <nome>`');
      }
      const name = args[1].toLowerCase();
      
      if (!customCommands.has(name)) {
        return message.reply('❌ Comando não encontrado.');
      }

      customCommands.delete(name);
      saveCustomCommands();

      await message.reply(Embeds.success('Comando Removido', `Comando personalizado \`${name}\` removido.`));
    }
    else if (subcommand === 'list') {
      const cmds = Array.from(customCommands.values());
      if (cmds.length === 0) {
        return message.reply('📝 Nenhum comando personalizado cadastrado.');
      }

      const embed = new EmbedBuilder()
        .setTitle('📝 Comandos Personalizados')
        .setColor('#5865F2')
        .setDescription(cmds.map(c => `\`${c.name}\` - ${c.response.slice(0, 100)}`).join('\n'))
        .setTimestamp();

      await message.reply({ embeds: [embed] });
    }
    else {
      await message.reply('⚠️ Uso: `!cc add|delete|list <nome> [resposta]`');
    }
  } catch (error) {
    utils.logger.error('Error in customcmd command', { error: error.message });
  }
}

/**
 * Handle custom command execution
 */
async function handleCustomCommand(message, client, utils) {
  const content = message.content.slice(1).toLowerCase(); // Remove prefix
  const cmdName = content.split(' ')[0];
  
  const cmd = customCommands.get(cmdName);
  if (!cmd) return false;

  // Replace placeholders
  let response = cmd.response
    .replace(/{user}/g, `<@${message.author.id}>`)
    .replace(/{username}/g, message.author.username)
    .replace(/{server}/g, message.guild?.name || 'Servidor');

  await message.reply(response);
  return true;
}

/**
 * Initialize all utility systems
 */
async function initializeUtility(client, utils) {
  loadAllData();
  
  // Start reminder checker
  setInterval(() => checkReminders(client), 5000);
  
  // Start giveaway checker
  setInterval(() => checkGiveaways(client), 10000);
  
  utils.logger.info('Utility systems initialized');
}

module.exports = {
  remind,
  poll,
  afk,
  giveaway,
  ticket,
  customcmd,
  handlePollInteraction,
  handleAfkMessage,
  handleGiveawayInteraction,
  handleTicketInteraction,
  handleCustomCommand,
  initializeUtility,
  // Export storage for external access
  reminders,
  afkUsers,
  giveaways,
  tickets,
  customCommands,
};