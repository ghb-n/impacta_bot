/**
 * Owner Only Commands Module
 * Commands: warn, eval, reload, stats, setbio, announce
 */

const { EmbedBuilder, PermissionFlags } = require('@fluxerjs/util');
const { Embeds } = require('../utils/embeds');
const { formatDuration } = require('../utils/formatters');
const reactionRoleModule = require('./reactionrole');

/**
 * Warn command - Send a warning announcement (Owner only)
 */
async function warn(message, args, client, storage, utils) {
  try {
    const OWNER_ID = process.env.OWNER_ID;
    if (message.author.id !== OWNER_ID) {
      return message.reply('❌ Você não tem permissão para usar este comando.');
    }

    const fullText = args.join(' ');
    const parts = fullText.split('|');
    if (parts.length < 2) {
      return message.reply('⚠️ Uso: `!warn Título | Mensagem com detalhes`');
    }

    const title = parts[0].trim();
    const description = parts[1].trim();
    
    if (!title || !description) {
      return message.reply('⚠️ Título e mensagem não podem ser vazios.');
    }

    const embed = new EmbedBuilder()
      .setTitle(`📢 ${title}`)
      .setDescription(description)
      .setColor('#FFA500')
      .setTimestamp()
      .setFooter({ text: `Aviso por ${message.author.username}`, iconURL: message.author.displayAvatarURL() });

    try {
      await message.channel.send({ embeds: [embed] });
      utils.logger.info('Warn enviado', { author: message.author.tag, title });
    } catch (error) {
      utils.logger.error('Falha ao enviar warn', { error: error.message });
      await message.reply('❌ Falha ao enviar o aviso.');
    }
  } catch (error) {
    utils.logger.error('Error in warn command', { error: error.message });
  }
}

/**
 * Eval command - Execute JavaScript code (Owner only)
 */
async function evalCmd(message, args, client, storage, utils) {
  try {
    const OWNER_ID = process.env.OWNER_ID;
    if (message.author.id !== OWNER_ID) {
      return message.reply('❌ Você não tem permissão para usar este comando.');
    }

    return message.reply('❌ O comando `eval` foi desativado por motivos de segurança. Use um ambiente de desenvolvimento adequado para execução de código.');
  } catch (error) {
    utils.logger.error('Error in eval command', { error: error.message });
  }
}

/**
 * Reload command - Reload reaction roles from JSON (Owner only)
 */
async function reload(message, args, client, storage, utils) {
  try {
    const OWNER_ID = process.env.OWNER_ID;
    if (message.author.id !== OWNER_ID) {
      return message.reply('❌ Você não tem permissão para usar este comando.');
    }

    reactionRoleModule.reactionRoles.clear();
    reactionRoleModule.loadReactionRoles();
    
    await message.reply(Embeds.success('Recarregado', `${reactionRoleModule.reactionRoles.size} reaction roles recarregadas do JSON.`));
  } catch (error) {
    utils.logger.error('Error in reload command', { error: error.message });
  }
}

/**
 * Stats command - Show bot statistics (Owner only)
 */
async function stats(message, args, client, storage, utils) {
  try {
    const OWNER_ID = process.env.OWNER_ID;
    if (message.author.id !== OWNER_ID) {
      return message.reply('❌ Você não tem permissão para usar este comando.');
    }

    const cacheStats = client.cache.stats();
    
    const embed = new EmbedBuilder()
      .setTitle('📊 Estatísticas do Bot')
      .setColor('#5865F2')
      .addFields(
        { name: 'Uptime', value: formatDuration(process.uptime() * 1000), inline: true },
        { name: 'Memória', value: `${(process.memoryUsage().heapUsed / 1024 / 1024).toFixed(2)} MB`, inline: true },
        { name: 'Servidores', value: `${client.guilds.cache.size}`, inline: true },
        { name: 'Usuários em cache', value: `${client.users.cache.size}`, inline: true },
        { name: 'Canais em cache', value: `${client.channels.cache.size}`, inline: true },
        { name: 'Reaction Roles', value: `${reactionRoleModule.reactionRoles.size}`, inline: true },
        { name: 'Cache Guilds', value: `${cacheStats.guilds}`, inline: true },
        { name: 'Cache Members', value: `${cacheStats.members}`, inline: true },
        { name: 'Cache Messages', value: `${cacheStats.messages}`, inline: true },
        { name: 'WS Ping', value: `${client.ws?.ping ?? -1}ms`, inline: true },
      )
      .setTimestamp();

    await message.reply({ embeds: [embed] });
  } catch (error) {
    utils.logger.error('Error in stats command', { error: error.message });
  }
}

/**
 * Setbio command - Update bot bio (Owner only)
 */
async function setbio(message, args, client, storage, utils) {
  try {
    const OWNER_ID = process.env.OWNER_ID;
    if (message.author.id !== OWNER_ID) {
      return message.reply('❌ Você não tem permissão para usar este comando.');
    }

    const text = args.join(' ');
    if (!text) return message.reply('⚠️ Uso: `!setbio <texto>`');

    try {
      if (typeof client.user.setBio === 'function') {
        await client.user.setBio(text);
        await message.reply(Embeds.success('Bio Atualizada', `"${text}"`));
      } else {
        await message.reply('❌ setBio não suportado.');
      }
    } catch (e) {
      utils.logger.error('Erro no setbio', { error: e.message });
      await message.reply('❌ Falha ao atualizar bio.');
    }
  } catch (error) {
    utils.logger.error('Error in setbio command', { error: error.message });
  }
}

/**
 * Announce command - Send announcement to channel (Owner only)
 */
async function announce(message, args, client, storage, utils) {
  try {
    const OWNER_ID = process.env.OWNER_ID;
    if (message.author.id !== OWNER_ID) {
      return message.reply('❌ Você não tem permissão para usar este comando.');
    }

    const fullText = args.join(' ');
    const parts = fullText.split('|');
    if (parts.length < 3) return message.reply('⚠️ Uso: `!announce #canal | Título | Mensagem`');

    const channelMention = parts[0].trim().match(/^<#(\d+)>$/);
    if (!channelMention) return message.reply('❌ Canal inválido. Use menção #canal.');
    
    const channelId = channelMention[1];
    const title = parts[1].trim();
    const description = parts[2].trim();

    try {
      const channel = await client.channels.resolve(channelId);
      if (!channel) return message.reply('❌ Canal não encontrado.');

      const embed = new EmbedBuilder()
        .setTitle(`📢 ${title}`)
        .setDescription(description)
        .setColor('#5865F2')
        .setTimestamp()
        .setFooter({ text: `Anúncio por ${message.author.username}`, iconURL: message.author.displayAvatarURL() });

      await channel.send({ embeds: [embed] });
      await message.reply(Embeds.success('Anúncio Enviado', `Enviado para <#${channelId}>`));
    } catch (e) {
      utils.logger.error('Erro no announce', { error: e.message });
      await message.reply('❌ Falha ao enviar anúncio.');
    }
  } catch (error) {
    utils.logger.error('Error in announce command', { error: error.message });
  }
}

module.exports = {
  warn,
  eval: evalCmd,
  reload,
  stats,
  setbio,
  announce,
};