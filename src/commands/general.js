/**
 * General Commands Module
 * Commands: ping, hello, help, avatar, userinfo, serverinfo, roleinfo
 */

const { EmbedBuilder } = require('@fluxerjs/builders');
const { PermissionFlags } = require('@fluxerjs/util');
const { formatDuration } = require('../utils/formatters');

/**
 * Ping command - Check bot latency
 */
async function ping(message, args, client, storage, utils) {
  try {
    const wsPing = client.ws?.ping ?? -1;
    const start = Date.now();
    const reply = await message.reply('Pong! 🏓');
    const rt = Date.now() - start;
    await reply.edit(`🏓 Pong! **WS:** ${wsPing}ms | **RT:** ${rt}ms`);
    utils.logger.debug('!ping executed', { user: message.author.tag, wsPing, rt });
  } catch (error) {
    utils.logger.error('Error in ping command', { error: error.message });
  }
}

/**
 * Hello command - Simple greeting
 */
async function hello(message, args, client, storage, utils) {
  try {
    const name = args[0] ?? 'there';
    await message.reply(`Hello, ${name}! 👋`);
    utils.logger.debug('!hello executed', { user: message.author.tag });
  } catch (error) {
    utils.logger.error('Error in hello command', { error: error.message });
  }
}

/**
 * Help command - Show available commands
 */
async function help(message, args, client, storage, utils) {
  try {
    const guild = await message.resolveGuild();
    if (!guild) return;

    const perms = await utils.getMemberPermissions(message);
    const isOwner = message.author.id === utils.config.OWNER_ID;
    const isMod = utils.hasPermission(perms, PermissionFlags.KickMembers, PermissionFlags.BanMembers, PermissionFlags.ModerateMembers, PermissionFlags.Administrator);

    const PREFIX = '!';
    const embed = new EmbedBuilder()
      .setTitle('📚 Impacta_Bot - Comandos')
      .setDescription(`Prefixo: \`${PREFIX}\`\nServidor: ${guild.name}`)
      .setColor('#5865F2')
      .setTimestamp()
      .setFooter({ text: `Solicitado por ${message.author.tag}`, iconURL: message.author.displayAvatarURL() });

    // General commands
    embed.addFields({
      name: '👥 Gerais',
      value: '`!ping` - Verifica latência\n`!hello [nome]` - Saudação\n`!help` - Esta mensagem',
      inline: false
    });

    // Moderation commands (if mod or owner)
    if (isMod || isOwner) {
      embed.addFields({
        name: '🛡️ Moderação',
        value: '`!kick @user [motivo]` - Expulsa\n`!ban @user [motivo]` - Bane\n`!unban @user [motivo]` - Desbane\n`!timeout @user <seg> [motivo]` - Timeout\n`!untimeout @user [motivo]` - Remove timeout\n`!purge <quantidade>` - Apaga mensagens (1-100)\n`!slowmode <seg>` - Modo lento\n`!perms @user` - Ver permissões',
        inline: false
      });
    }

    // Utility commands
    embed.addFields({
      name: '🔧 Utilidades',
      value: '`!avatar [@user]` - Avatar do usuário\n`!userinfo [@user]` - Info do usuário\n`!serverinfo` - Info do servidor\n`!roleinfo @role` - Info do cargo',
      inline: false
    });

    // Owner only commands
    if (isOwner) {
      embed.addFields({
        name: '👑 Owner Only',
        value: '`!warn Título | Msg` - Aviso\n`!eval <código>` - Executa JS\n`!reload` - Recarrega reaction roles\n`!stats` - Estatísticas do bot\n`!setbio <texto>` - Atualiza bio\n`!announce #canal | Título | Msg` - Anúncio',
        inline: false
      });
    }

    await message.reply({ embeds: [embed] });
  } catch (error) {
    utils.logger.error('Error in help command', { error: error.message });
  }
}

/**
 * Avatar command - Show user avatar
 */
async function avatar(message, args, client, storage, utils) {
  try {
    const userId = utils.parseUserMention(args[0]) ?? message.author.id;
    const user = await client.users.fetch(userId).catch(() => null);
    
    if (!user) {
      return message.reply('❌ Usuário não encontrado.');
    }

    const embed = new EmbedBuilder()
      .setTitle(`🖼️ Avatar de ${user.username}`)
      .setImage(user.displayAvatarURL({ dynamic: true, size: 1024 }))
      .setColor('#5865F2')
      .setURL(user.displayAvatarURL({ dynamic: true, size: 1024 }))
      .setTimestamp();

    await message.reply({ embeds: [embed] });
  } catch (error) {
    utils.logger.error('Error in avatar command', { error: error.message });
  }
}

/**
 * Userinfo command - Show user information
 */
async function userinfo(message, args, client, storage, utils) {
  try {
    const guild = await message.resolveGuild();
    if (!guild) return;

    const userId = utils.parseUserMention(args[0]) ?? message.author.id;
    const target = guild.members.get(userId) ?? await guild.fetchMember(userId).catch(() => null);
    const user = target?.user ?? (await client.users.fetch(userId).catch(() => null));

    if (!user) {
      return message.reply('❌ Usuário não encontrado.');
    }

    const embed = new EmbedBuilder()
      .setTitle(`👤 ${user.username}`)
      .setThumbnail(user.displayAvatarURL({ dynamic: true, size: 256 }))
      .setColor('#5865F2')
      .addFields(
        { name: 'ID', value: user.id, inline: true },
        { name: 'Bot', value: user.bot ? 'Sim' : 'Não', inline: true },
        { name: 'Conta criada', value: `<t:${Math.floor(user.createdTimestamp / 1000)}:R>`, inline: true }
      )
      .setTimestamp();

    if (target) {
      embed.addFields(
        { name: 'Entrou no servidor', value: `<t:${Math.floor(target.joinedTimestamp / 1000)}:R>`, inline: true },
        { 
          name: 'Cargos', 
          value: target.roles.cache.size > 1 
            ? target.roles.cache.map(r => `<@&${r.id}>`).filter(r => r !== `<@&${guild.roles.everyone.id}>`).join(', ') || 'Nenhum' 
            : 'Nenhum', 
          inline: false 
        }
      );
    }

    await message.reply({ embeds: [embed] });
  } catch (error) {
    utils.logger.error('Error in userinfo command', { error: error.message });
  }
}

/**
 * Serverinfo command - Show server information
 */
async function serverinfo(message, args, client, storage, utils) {
  try {
    const guild = await message.resolveGuild();
    if (!guild) return;

    const embed = new EmbedBuilder()
      .setTitle(`📊 ${guild.name}`)
      .setThumbnail(guild.iconURL({ dynamic: true, size: 256 }) ?? '')
      .setColor('#5865F2')
      .addFields(
        { name: 'ID', value: guild.id, inline: true },
        { name: 'Dono', value: `<@${guild.ownerId}>`, inline: true },
        { name: 'Criado em', value: `<t:${Math.floor(guild.createdTimestamp / 1000)}:R>`, inline: true },
        { name: 'Membros', value: `${guild.memberCount}`, inline: true },
        { name: 'Canais', value: `${guild.channels.cache.size}`, inline: true },
        { name: 'Cargos', value: `${guild.roles.cache.size}`, inline: true },
        { name: 'Emojis', value: `${guild.emojis.cache.size}`, inline: true },
        { name: 'Boosts', value: `${guild.premiumSubscriptionCount || 0} (Nível ${guild.premiumTier})`, inline: true }
      )
      .setTimestamp();

    if (guild.banner) {
      embed.setImage(guild.bannerURL({ size: 1024 }));
    }

    await message.reply({ embeds: [embed] });
  } catch (error) {
    utils.logger.error('Error in serverinfo command', { error: error.message });
  }
}

/**
 * Roleinfo command - Show role information
 */
async function roleinfo(message, args, client, storage, utils) {
  try {
    const guild = await message.resolveGuild();
    if (!guild) return;

    // Parse role mention or ID
    let roleId = args[0];
    if (roleId?.startsWith('<@&') && roleId.endsWith('>')) {
      roleId = roleId.slice(3, -1);
    }

    const role = guild.roles.get(roleId);
    if (!role) {
      return message.reply('❌ Cargo não encontrado.');
    }

    const perms = Object.keys(PermissionFlags).filter(p => role.permissions.has(PermissionFlags[p]));

    const embed = new EmbedBuilder()
      .setTitle(`🎭 ${role.name}`)
      .setColor(role.hexColor || '#5865F2')
      .addFields(
        { name: 'ID', value: role.id, inline: true },
        { name: 'Cor', value: role.hexColor, inline: true },
        { name: 'Posição', value: `${role.position}`, inline: true },
        { name: 'Menção', value: role.mentionable ? 'Sim' : 'Não', inline: true },
        { name: 'Gerenciado por integração', value: role.managed ? 'Sim' : 'Não', inline: true },
        { name: 'Membros', value: `${role.members.size}`, inline: true },
        { name: 'Permissões', value: perms.length ? `\`${perms.join('`, `')}\`` : 'Nenhuma', inline: false }
      )
      .setTimestamp();

    await message.reply({ embeds: [embed] });
  } catch (error) {
    utils.logger.error('Error in roleinfo command', { error: error.message });
  }
}

module.exports = {
  ping,
  hello,
  help,
  avatar,
  userinfo,
  serverinfo,
  roleinfo,
};