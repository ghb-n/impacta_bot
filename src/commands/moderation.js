/**
 * Moderation Commands Module
 * Commands: kick, ban, unban, timeout, untimeout, purge, slowmode, perms
 */

const { EmbedBuilder, PermissionFlags } = require('@fluxerjs/util');
const { formatDuration } = require('../utils/formatters');
const { Embeds } = require('../utils/embeds');

/**
 * Kick command - Kick a user from the server
 */
async function kick(message, args, client, storage, utils) {
  try {
    if (!utils.hasModPermission(message)) {
      return message.reply('❌ Você não tem permissão para usar este comando.');
    }

    const userId = utils.parseUserMention(args[0]);
    if (!userId) return message.reply('⚠️ Uso: `!kick @user [motivo]`');

    const guild = await message.resolveGuild();
    if (!guild) return;

    const reason = args.slice(1).join(' ') || 'Não informado';
    
    try {
      const target = guild.members.get(userId) ?? await guild.fetchMember(userId).catch(() => null);
      if (!target) return message.reply('❌ Usuário não encontrado no servidor.');
      if (!target.kickable) return message.reply('❌ Não posso expulsar este usuário (hierarquia/permissões).');

      await target.kick(reason);
      await message.reply(Embeds.success('Usuário Expulso', `<@${userId}> foi expulso.`));
      await utils.sendAuditLog(client, Embeds.mod('Kick', `<@${userId}> expulso`, message.author, target.user, reason));
    } catch (e) {
      utils.logger.error('Erro no kick', { error: e.message });
      await message.reply('❌ Falha ao expulsar.');
    }
  } catch (error) {
    utils.logger.error('Error in kick command', { error: error.message });
  }
}

/**
 * Ban command - Ban a user from the server
 */
async function ban(message, args, client, storage, utils) {
  try {
    if (!utils.hasModPermission(message)) {
      return message.reply('❌ Você não tem permissão para usar este comando.');
    }

    const userId = utils.parseUserMention(args[0]);
    if (!userId) return message.reply('⚠️ Uso: `!ban @user [motivo]`');

    const guild = await message.resolveGuild();
    if (!guild) return;

    const reason = args.slice(1).join(' ') || 'Não informado';
    
    try {
      const target = guild.members.get(userId) ?? await guild.fetchMember(userId).catch(() => null);
      if (target && !target.bannable) return message.reply('❌ Não posso banir este usuário (hierarquia/permissões).');

      await guild.ban(userId, { reason, deleteMessageDays: 1 });
      await message.reply(Embeds.success('Usuário Banido', `<@${userId}> foi banido.`));
      
      const targetUser = target?.user ?? { id: userId, tag: 'Desconhecido' };
      await utils.sendAuditLog(client, Embeds.mod('Ban', `<@${userId}> banido`, message.author, targetUser, reason));
    } catch (e) {
      utils.logger.error('Erro no ban', { error: e.message });
      await message.reply('❌ Falha ao banir.');
    }
  } catch (error) {
    utils.logger.error('Error in ban command', { error: error.message });
  }
}

/**
 * Unban command - Unban a user from the server
 */
async function unban(message, args, client, storage, utils) {
  try {
    if (!utils.hasModPermission(message)) {
      return message.reply('❌ Você não tem permissão para usar este comando.');
    }

    const userId = utils.parseUserMention(args[0]);
    if (!userId) return message.reply('⚠️ Uso: `!unban @user [motivo]`');

    const guild = await message.resolveGuild();
    if (!guild) return;

    const reason = args.slice(1).join(' ') || 'Não informado';
    
    try {
      await guild.unban(userId, reason);
      await message.reply(Embeds.success('Usuário Desbanido', `<@${userId}> foi desbanido.`));
      await utils.sendAuditLog(client, Embeds.mod('Unban', `<@${userId}> desbanido`, message.author, { id: userId, tag: 'Desconhecido' }, reason));
    } catch (e) {
      utils.logger.error('Erro no unban', { error: e.message });
      await message.reply('❌ Falha ao desbanir.');
    }
  } catch (error) {
    utils.logger.error('Error in unban command', { error: error.message });
  }
}

/**
 * Timeout command - Timeout a user
 */
async function timeout(message, args, client, storage, utils) {
  try {
    if (!utils.hasModPermission(message)) {
      return message.reply('❌ Você não tem permissão para usar este comando.');
    }

    const userId = utils.parseUserMention(args[0]);
    const seconds = parseInt(args[1], 10);
    
    if (!userId || !seconds || seconds < 1 || seconds > 2419200) {
      return message.reply('⚠️ Uso: `!timeout @user <segundos> [motivo]` (máx 28 dias)');
    }

    const guild = await message.resolveGuild();
    if (!guild) return;

    const reason = args.slice(2).join(' ') || 'Não informado';
    
    try {
      const target = guild.members.get(userId) ?? await guild.fetchMember(userId).catch(() => null);
      if (!target) return message.reply('❌ Usuário não encontrado.');
      if (!target.moderatable) return message.reply('❌ Não posso dar timeout (hierarquia/permissões).');

      await target.timeout(seconds * 1000, reason);
      await message.reply(Embeds.success('Timeout Aplicado', `<@${userId}> em timeout por ${formatDuration(seconds * 1000)}.`));
      await utils.sendAuditLog(client, Embeds.mod('Timeout', `<@${userId}> timeout ${formatDuration(seconds * 1000)}`, message.author, target.user, reason));
    } catch (e) {
      utils.logger.error('Erro no timeout', { error: e.message });
      await message.reply('❌ Falha ao aplicar timeout.');
    }
  } catch (error) {
    utils.logger.error('Error in timeout command', { error: error.message });
  }
}

/**
 * Untimeout command - Remove timeout from a user
 */
async function untimeout(message, args, client, storage, utils) {
  try {
    if (!utils.hasModPermission(message)) {
      return message.reply('❌ Você não tem permissão para usar este comando.');
    }

    const userId = utils.parseUserMention(args[0]);
    if (!userId) return message.reply('⚠️ Uso: `!untimeout @user [motivo]`');

    const guild = await message.resolveGuild();
    if (!guild) return;

    const reason = args.slice(1).join(' ') || 'Não informado';
    
    try {
      const target = guild.members.get(userId) ?? await guild.fetchMember(userId).catch(() => null);
      if (!target) return message.reply('❌ Usuário não encontrado.');

      await target.timeout(null, reason);
      await message.reply(Embeds.success('Timeout Removido', `<@${userId}> teve o timeout removido.`));
      await utils.sendAuditLog(client, Embeds.mod('Untimeout', `<@${userId}> timeout removido`, message.author, target.user, reason));
    } catch (e) {
      utils.logger.error('Erro no untimeout', { error: e.message });
      await message.reply('❌ Falha ao remover timeout.');
    }
  } catch (error) {
    utils.logger.error('Error in untimeout command', { error: error.message });
  }
}

/**
 * Purge command - Bulk delete messages
 */
async function purge(message, args, client, storage, utils) {
  try {
    if (!utils.hasModPermission(message)) {
      return message.reply('❌ Você não tem permissão para usar este comando.');
    }

    const count = parseInt(args[0], 10);
    if (!count || count < 1 || count > 100) return message.reply('⚠️ Uso: `!purge <1-100>`');

    try {
      const deleted = await message.channel.bulkDelete(count);
      const reply = await message.reply(Embeds.success('Limpeza Concluída', `${deleted.size} mensagens apagadas.`));
      setTimeout(() => reply.delete().catch(() => {}), 5000);
      await utils.sendAuditLog(client, Embeds.info('Purge', `${deleted.size} mensagens apagadas em <#${message.channel.id}> por ${message.author.tag}`));
    } catch (e) {
      utils.logger.error('Erro no purge', { error: e.message });
      await message.reply('❌ Falha ao apagar mensagens (precisam ter < 14 dias).');
    }
  } catch (error) {
    utils.logger.error('Error in purge command', { error: error.message });
  }
}

/**
 * Slowmode command - Set channel slowmode
 */
async function slowmode(message, args, client, storage, utils) {
  try {
    if (!utils.hasModPermission(message)) {
      return message.reply('❌ Você não tem permissão para usar este comando.');
    }

    const seconds = parseInt(args[0], 10);
    if (isNaN(seconds) || seconds < 0 || seconds > 21600) return message.reply('⚠️ Uso: `!slowmode <0-21600>` (0 = desliga)');

    try {
      await message.channel.edit({ rateLimitPerUser: seconds });
      await message.reply(Embeds.success('Slowmode', seconds > 0 ? `Modo lento: ${formatDuration(seconds * 1000)}` : 'Modo lento desativado.'));
    } catch (e) {
      utils.logger.error('Erro no slowmode', { error: e.message });
      await message.reply('❌ Falha ao alterar slowmode.');
    }
  } catch (error) {
    utils.logger.error('Error in slowmode command', { error: error.message });
  }
}

/**
 * Perms command - Check user permissions
 */
async function perms(message, args, client, storage, utils) {
  try {
    const guild = await message.resolveGuild();
    if (!guild) return;

    const userId = utils.parseUserMention(args[0]) ?? message.author.id;
    const target = guild.members.get(userId) ?? await guild.fetchMember(userId).catch(() => null);
    
    if (!target) return message.reply('❌ Usuário não encontrado no servidor.');

    const perms = target.permissions;
    const permList = Object.keys(PermissionFlags).filter(p => perms.has(PermissionFlags[p]));

    const embed = new EmbedBuilder()
      .setTitle(`🔐 Permissões de ${target.user.username}`)
      .setColor('#5865F2')
      .addFields(
        { name: 'Administrador', value: perms.has(PermissionFlags.Administrator) ? '✅ Sim' : '❌ Não', inline: true },
        { name: 'Total de permissões', value: `${permList.length}`, inline: true }
      )
      .setTimestamp();

    if (permList.length > 0) {
      embed.addFields({ name: 'Permissões', value: `\`${permList.join('`, `')}\``, inline: false });
    }

    await message.reply({ embeds: [embed] });
  } catch (error) {
    utils.logger.error('Error in perms command', { error: error.message });
  }
}

module.exports = {
  kick,
  ban,
  unban,
  timeout,
  untimeout,
  purge,
  slowmode,
  perms,
};