/**
 * Reaction Role Commands Module
 * Commands: reactionrole (creates panel with button + reaction)
 * Button handler for verify
 * Uses centralized ReactionRolesStorage from src/storage/reactionRoles.js
 */

const { EmbedBuilder, Events, PermissionFlags } = require('@fluxerjs/util');
const { Embeds } = require('../utils/embeds');
const { 
  createActionRow, 
  createVerifyButton, 
  parseCustomId, 
  buildCustomId,
  ComponentType,
  ButtonStyle 
} = require('./components');

// Local cache for active session (synced with centralized storage)
const reactionRolesCache = new Map();

/**
 * Sync cache with centralized storage
 */
function syncCache(storage) {
  if (storage && typeof storage.getAll === 'function') {
    reactionRolesCache.clear();
    const all = storage.getAll();
    for (const [messageId, config] of all.entries()) {
      reactionRolesCache.set(messageId, config);
    }
  }
}

/**
 * Get reaction role config from cache or storage
 */
async function getReactionRole(messageId, storage) {
  // Check cache first
  if (reactionRolesCache.has(messageId)) {
    return reactionRolesCache.get(messageId);
  }
  // Fallback to storage
  if (storage && typeof storage.getReactionRole === 'function') {
    const config = await storage.getReactionRole(messageId);
    if (config) reactionRolesCache.set(messageId, config);
    return config;
  }
  return null;
}

/**
 * Reaction role command - Creates verification panel with both reaction and button
 */
async function reactionrole(message, args, client, storage, utils) {
  try {
    // Check mod permission
    if (!utils.hasModPermission(message)) {
      return message.reply('❌ Você não tem permissão para usar este comando.');
    }

    const VERIFIED_ROLE_ID = utils.config.VERIFIED_ROLE_ID;
    if (!VERIFIED_ROLE_ID) return message.reply('❌ VERIFIED_ROLE_ID não configurado.');

    const guild = await message.resolveGuild();
    if (!guild) return;

    const role = guild.roles.get(VERIFIED_ROLE_ID);
    if (!role) return message.reply('❌ Role não encontrada no cache.');

    // Create embed
    const embed = new EmbedBuilder()
      .setTitle('✅ Verificação')
      .setDescription(`Clique no botão abaixo ou reaja com ✅ para receber o cargo **${role.name}**.`)
      .setColor('#00FF00')
      .setTimestamp()
      .setFooter({ text: 'Impacta_Bot • Reaction Role' });

    // Create button
    const customId = buildCustomId('verify', { roleId: VERIFIED_ROLE_ID });
    const verifyButton = createVerifyButton(customId);
    const actionRow = createActionRow([verifyButton]);

    try {
      // Send message with both embed and button
      const botMessage = await message.channel.send({ 
        embeds: [embed], 
        components: [actionRow] 
      });

      // Also add reaction for backward compatibility
      await botMessage.react('✅');

      // Store in centralized storage
      if (storage && typeof storage.setReactionRole === 'function') {
        await storage.setReactionRole(botMessage.id, { 
          roleId: VERIFIED_ROLE_ID, 
          emoji: '✅',
          type: 'both',
          customId
        });
        // Update local cache
        reactionRolesCache.set(botMessage.id, { 
          roleId: VERIFIED_ROLE_ID, 
          emoji: '✅',
          type: 'both',
          customId
        });
      }

      utils.logger.info('Painel reaction role criado', { messageId: botMessage.id, role: role.name });
      await message.reply(Embeds.success('Painel Criado', 'Painel de verificação criado com botão e reação!'));
    } catch (error) {
      utils.logger.error('Falha ao criar reaction role', { error: error.message });
      await message.reply('❌ Falha ao criar painel.');
    }
  } catch (error) {
    utils.logger.error('Error in reactionrole command', { error: error.message });
  }
}

/**
 * Handle reaction add for reaction roles
 */
async function handleReactionAdd(payload, client, storage, utils) {
  try {
    const reaction = payload.reaction || payload;
    const user = payload.user || reaction.user;
    const messageId = payload.messageId || reaction.messageId || reaction.message?.id;
    const guildId = payload.guildId || reaction.guildId;

    if (!user || user.bot || !messageId || !guildId) return;

    // Get config from centralized storage
    const config = await getReactionRole(messageId, storage);
    if (!config) return;

    const emojiName = reaction.emoji?.name || reaction.emoji;
    if (emojiName !== config.emoji) return;

    const guild = await client.guilds.resolve(guildId);
    if (!guild) return;

    const member = await guild.members.fetch(user.id).catch(() => null);
    if (!member) return;

    await member.roles.add(config.roleId);
    utils.logger.info('Role adicionada via reaction', { user: user.tag, roleId: config.roleId, guildId });
  } catch (error) {
    utils.logger.error('Falha ao adicionar role via reaction', { error: error.message, userId: user?.id });
  }
}

/**
 * Handle reaction remove for reaction roles
 */
async function handleReactionRemove(payload, client, storage, utils) {
  try {
    const reaction = payload.reaction || payload;
    const userId = payload.userId || reaction.userId || reaction.user?.id;
    const messageId = payload.messageId || reaction.messageId || reaction.message?.id;
    const guildId = payload.guildId || reaction.guildId;

    if (!userId || !messageId || !guildId) return;

    // Get config from centralized storage
    const config = await getReactionRole(messageId, storage);
    if (!config) return;

    const emojiName = reaction.emoji?.name || reaction.emoji;
    if (emojiName !== config.emoji) return;

    const guild = await client.guilds.resolve(guildId);
    if (!guild) return;

    const member = await guild.members.fetch(userId).catch(() => null);
    if (!member) return;

    await member.roles.remove(config.roleId);
    utils.logger.info('Role removida via reaction', { userId, roleId: config.roleId, guildId });
  } catch (error) {
    utils.logger.error('Falha ao remover role via reaction', { error: error.message, userId });
  }
}

/**
 * Handle button interaction for reaction roles (verify button)
 */
async function handleButtonInteraction(interaction, client, utils) {
  try {
    const customId = interaction.data?.custom_id;
    if (!customId || !customId.startsWith('verify:')) return false;

    const parsed = parseCustomId(customId);
    const roleId = parsed.roleId;
    
    if (!roleId) return false;

    const guild = interaction.guild ? client.guilds.cache.get(interaction.guild_id) : null;
    if (!guild) return false;

    const member = guild.members.get(interaction.member?.user?.id || interaction.user?.id) 
      ?? await guild.members.fetch(interaction.member?.user?.id || interaction.user?.id).catch(() => null);
    
    if (!member) return false;

    // Check if member already has the role
    if (member.roles.cache.has(roleId)) {
      await interaction.respond({
        type: 4, // ChannelMessageWithSource
        data: {
          content: '✅ Você já possui este cargo!',
          flags: 64 // Ephemeral
        }
      });
      return true;
    }

    // Add role
    await member.roles.add(roleId);
    
    await interaction.respond({
      type: 4,
      data: {
        content: '✅ Verificação concluída! Você recebeu o cargo.',
        flags: 64 // Ephemeral
      }
    });

    utils.logger.info('Role adicionada via button', { user: interaction.user?.username, roleId, guildId: guild.id });
    return true;
  } catch (error) {
    utils.logger.error('Falha ao processar button interaction', { error: error.message });
    return false;
  }
}

/**
 * Handle any interaction (for slash.js registration)
 */
async function handleInteraction(interaction, client, utils) {
  if (interaction.type === 3) { // MessageComponent (button)
    return handleButtonInteraction(interaction, client, utils);
  }
  return false;
}

// Initialize cache from centralized storage when available
function initCache(storage) {
  syncCache(storage);
}

module.exports = {
  reactionrole,
  handleReactionAdd,
  handleReactionRemove,
  handleButtonInteraction,
  handleInteraction,
  initCache,
};