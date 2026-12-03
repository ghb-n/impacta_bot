/**
 * Slash Command Handlers Module
 * Registers and handles slash commands for all command modules
 */

const { Events, Routes, PermissionFlags } = require('@fluxerjs/util');
const { EmbedBuilder } = require('@fluxerjs/builders');

// Application Command Types (Discord/Fluxer API compatible)
const ApplicationCommandType = {
  ChatInput: 1,
  User: 2,
  Message: 3,
  PrimaryEntryPoint: 4,
};

// Application Command Option Types (Discord/Fluxer API compatible)
const ApplicationCommandOptionType = {
  SubCommand: 1,
  SubCommandGroup: 2,
  String: 3,
  Integer: 4,
  Boolean: 5,
  User: 6,
  Channel: 7,
  Role: 8,
  Mentionable: 9,
  Number: 10,
  Attachment: 11,
};

// Import all command modules
const general = require('./general');
const moderation = require('./moderation');
const reactionrole = require('./reactionrole');
const owner = require('./owner');
const utility = require('./utility');

/**
 * Slash command definitions
 * Each command defines its name, description, options, and handler
 */
const slashCommands = [
  // General commands
  {
    name: 'ping',
    description: 'Verifica a latência do bot',
    type: ApplicationCommandType.ChatInput,
    handler: general.ping
  },
  {
    name: 'hello',
    description: 'Saudação simples',
    type: ApplicationCommandType.ChatInput,
    options: [
      {
        name: 'nome',
        description: 'Nome para saudar',
        type: ApplicationCommandOptionType.String,
        required: false
      }
    ],
    handler: general.hello
  },
  {
    name: 'help',
    description: 'Mostra a lista de comandos disponíveis',
    type: ApplicationCommandType.ChatInput,
    handler: general.help
  },
  {
    name: 'avatar',
    description: 'Mostra o avatar de um usuário',
    type: ApplicationCommandType.ChatInput,
    options: [
      {
        name: 'usuario',
        description: 'Usuário para ver o avatar',
        type: ApplicationCommandOptionType.User,
        required: false
      }
    ],
    handler: general.avatar
  },
  {
    name: 'userinfo',
    description: 'Mostra informações de um usuário',
    type: ApplicationCommandType.ChatInput,
    options: [
      {
        name: 'usuario',
        description: 'Usuário para ver informações',
        type: ApplicationCommandOptionType.User,
        required: false
      }
    ],
    handler: general.userinfo
  },
  {
    name: 'serverinfo',
    description: 'Mostra informações do servidor',
    type: ApplicationCommandType.ChatInput,
    handler: general.serverinfo
  },
  {
    name: 'roleinfo',
    description: 'Mostra informações de um cargo',
    type: ApplicationCommandType.ChatInput,
    options: [
      {
        name: 'cargo',
        description: 'Cargo para ver informações',
        type: ApplicationCommandOptionType.Role,
        required: true
      }
    ],
    handler: general.roleinfo
  },

  // Moderation commands
  {
    name: 'kick',
    description: 'Expulsa um usuário do servidor',
    type: ApplicationCommandType.ChatInput,
    default_member_permissions: PermissionFlags.KickMembers.toString(),
    options: [
      {
        name: 'usuario',
        description: 'Usuário para expulsar',
        type: ApplicationCommandOptionType.User,
        required: true
      },
      {
        name: 'motivo',
        description: 'Motivo da expulsão',
        type: ApplicationCommandOptionType.String,
        required: false
      }
    ],
    handler: moderation.kick
  },
  {
    name: 'ban',
    description: 'Bane um usuário do servidor',
    type: ApplicationCommandType.ChatInput,
    default_member_permissions: PermissionFlags.BanMembers.toString(),
    options: [
      {
        name: 'usuario',
        description: 'Usuário para banir',
        type: ApplicationCommandOptionType.User,
        required: true
      },
      {
        name: 'motivo',
        description: 'Motivo do banimento',
        type: ApplicationCommandOptionType.String,
        required: false
      }
    ],
    handler: moderation.ban
  },
  {
    name: 'unban',
    description: 'Desbane um usuário do servidor',
    type: ApplicationCommandType.ChatInput,
    default_member_permissions: PermissionFlags.BanMembers.toString(),
    options: [
      {
        name: 'usuario',
        description: 'ID do usuário para desbanir',
        type: ApplicationCommandOptionType.String,
        required: true
      },
      {
        name: 'motivo',
        description: 'Motivo do desbanimento',
        type: ApplicationCommandOptionType.String,
        required: false
      }
    ],
    handler: moderation.unban
  },
  {
    name: 'timeout',
    description: 'Aplica timeout em um usuário',
    type: ApplicationCommandType.ChatInput,
    default_member_permissions: PermissionFlags.ModerateMembers.toString(),
    options: [
      {
        name: 'usuario',
        description: 'Usuário para dar timeout',
        type: ApplicationCommandOptionType.User,
        required: true
      },
      {
        name: 'segundos',
        description: 'Duração do timeout em segundos (máx 2419200 = 28 dias)',
        type: ApplicationCommandOptionType.Integer,
        required: true,
        min_value: 1,
        max_value: 2419200
      },
      {
        name: 'motivo',
        description: 'Motivo do timeout',
        type: ApplicationCommandOptionType.String,
        required: false
      }
    ],
    handler: moderation.timeout
  },
  {
    name: 'untimeout',
    description: 'Remove timeout de um usuário',
    type: ApplicationCommandType.ChatInput,
    default_member_permissions: PermissionFlags.ModerateMembers.toString(),
    options: [
      {
        name: 'usuario',
        description: 'Usuário para remover timeout',
        type: ApplicationCommandOptionType.User,
        required: true
      },
      {
        name: 'motivo',
        description: 'Motivo da remoção',
        type: ApplicationCommandOptionType.String,
        required: false
      }
    ],
    handler: moderation.untimeout
  },
  {
    name: 'purge',
    description: 'Apaga mensagens em massa',
    type: ApplicationCommandType.ChatInput,
    default_member_permissions: PermissionFlags.ManageMessages.toString(),
    options: [
      {
        name: 'quantidade',
        description: 'Quantidade de mensagens para apagar (1-100)',
        type: ApplicationCommandOptionType.Integer,
        required: true,
        min_value: 1,
        max_value: 100
      }
    ],
    handler: moderation.purge
  },
  {
    name: 'slowmode',
    description: 'Define modo lento no canal',
    type: ApplicationCommandType.ChatInput,
    default_member_permissions: PermissionFlags.ManageChannels.toString(),
    options: [
      {
        name: 'segundos',
        description: 'Segundos de slowmode (0-21600, 0 = desliga)',
        type: ApplicationCommandOptionType.Integer,
        required: true,
        min_value: 0,
        max_value: 21600
      }
    ],
    handler: moderation.slowmode
  },
  {
    name: 'perms',
    description: 'Verifica permissões de um usuário',
    type: ApplicationCommandType.ChatInput,
    options: [
      {
        name: 'usuario',
        description: 'Usuário para verificar permissões',
        type: ApplicationCommandOptionType.User,
        required: false
      }
    ],
    handler: moderation.perms
  },

  // Reaction Role commands
  {
    name: 'reactionrole',
    description: 'Cria painel de verificação com botão e reação',
    type: ApplicationCommandType.ChatInput,
    default_member_permissions: PermissionFlags.ManageRoles.toString(),
    handler: reactionrole.reactionrole
  },

  // Owner commands
  {
    name: 'warn',
    description: 'Envia um aviso (apenas owner)',
    type: ApplicationCommandType.ChatInput,
    options: [
      {
        name: 'titulo',
        description: 'Título do aviso',
        type: ApplicationCommandOptionType.String,
        required: true
      },
      {
        name: 'mensagem',
        description: 'Mensagem do aviso',
        type: ApplicationCommandOptionType.String,
        required: true
      }
    ],
    handler: owner.warn
  },
  {
    name: 'eval',
    description: 'Executa código JavaScript (apenas owner)',
    type: ApplicationCommandType.ChatInput,
    options: [
      {
        name: 'codigo',
        description: 'Código JavaScript para executar',
        type: ApplicationCommandOptionType.String,
        required: true
      }
    ],
    handler: owner.eval
  },
  {
    name: 'reload',
    description: 'Recarrega reaction roles do JSON (apenas owner)',
    type: ApplicationCommandType.ChatInput,
    handler: owner.reload
  },
  {
    name: 'stats',
    description: 'Mostra estatísticas do bot (apenas owner)',
    type: ApplicationCommandType.ChatInput,
    handler: owner.stats
  },
  {
    name: 'setbio',
    description: 'Atualiza a bio do bot (apenas owner)',
    type: ApplicationCommandType.ChatInput,
    options: [
      {
        name: 'texto',
        description: 'Nova bio',
        type: ApplicationCommandOptionType.String,
        required: true
      }
    ],
    handler: owner.setbio
  },
  {
    name: 'announce',
    description: 'Envia anúncio para um canal (apenas owner)',
    type: ApplicationCommandType.ChatInput,
    options: [
      {
        name: 'canal',
        description: 'Canal para enviar o anúncio',
        type: ApplicationCommandOptionType.Channel,
        required: true,
        channel_types: [0] // GuildText
      },
      {
        name: 'titulo',
        description: 'Título do anúncio',
        type: ApplicationCommandOptionType.String,
        required: true
      },
      {
        name: 'mensagem',
        description: 'Mensagem do anúncio',
        type: ApplicationCommandOptionType.String,
        required: true
      }
    ],
    handler: owner.announce
  },

  // Utility commands
  {
    name: 'remind',
    description: 'Define um lembrete',
    type: ApplicationCommandType.ChatInput,
    options: [
      {
        name: 'tempo',
        description: 'Tempo até o lembrete (ex: 1h30m, 30m, 1h, 45s)',
        type: ApplicationCommandOptionType.String,
        required: true
      },
      {
        name: 'mensagem',
        description: 'Mensagem do lembrete',
        type: ApplicationCommandOptionType.String,
        required: true
      }
    ],
    handler: utility.remind
  },
  {
    name: 'poll',
    description: 'Cria uma enquete com botões',
    type: ApplicationCommandType.ChatInput,
    options: [
      {
        name: 'pergunta',
        description: 'Pergunta da enquete',
        type: ApplicationCommandOptionType.String,
        required: true
      },
      {
        name: 'opcao1',
        description: 'Primeira opção',
        type: ApplicationCommandOptionType.String,
        required: true
      },
      {
        name: 'opcao2',
        description: 'Segunda opção',
        type: ApplicationCommandOptionType.String,
        required: true
      },
      {
        name: 'opcao3',
        description: 'Terceira opção',
        type: ApplicationCommandOptionType.String,
        required: false
      },
      {
        name: 'opcao4',
        description: 'Quarta opção',
        type: ApplicationCommandOptionType.String,
        required: false
      },
      {
        name: 'opcao5',
        description: 'Quinta opção',
        type: ApplicationCommandOptionType.String,
        required: false
      }
    ],
    handler: utility.poll
  },
  {
    name: 'afk',
    description: 'Define status AFK',
    type: ApplicationCommandType.ChatInput,
    options: [
      {
        name: 'motivo',
        description: 'Motivo do AFK',
        type: ApplicationCommandOptionType.String,
        required: false
      }
    ],
    handler: utility.afk
  },
  {
    name: 'giveaway',
    description: 'Cria um sorteio',
    type: ApplicationCommandType.ChatInput,
    default_member_permissions: PermissionFlags.ManageMessages.toString(),
    options: [
      {
        name: 'duracao',
        description: 'Duração do sorteio (ex: 1h, 30m, 1d)',
        type: ApplicationCommandOptionType.String,
        required: true
      },
      {
        name: 'vencedores',
        description: 'Número de vencedores (1-10)',
        type: ApplicationCommandOptionType.Integer,
        required: true,
        min_value: 1,
        max_value: 10
      },
      {
        name: 'premio',
        description: 'Prêmio do sorteio',
        type: ApplicationCommandOptionType.String,
        required: true
      }
    ],
    handler: utility.giveaway
  },
  {
    name: 'ticket',
    description: 'Cria painel de tickets',
    type: ApplicationCommandType.ChatInput,
    default_member_permissions: PermissionFlags.ManageChannels.toString(),
    handler: utility.ticket
  },
  {
    name: 'customcmd',
    description: 'Gerencia comandos personalizados',
    type: ApplicationCommandType.ChatInput,
    default_member_permissions: PermissionFlags.ManageMessages.toString(),
    options: [
      {
        name: 'acao',
        description: 'Ação a realizar',
        type: ApplicationCommandOptionType.String,
        required: true,
        choices: [
          { name: 'add', value: 'add' },
          { name: 'delete', value: 'delete' },
          { name: 'list', value: 'list' }
        ]
      },
      {
        name: 'nome',
        description: 'Nome do comando',
        type: ApplicationCommandOptionType.String,
        required: false
      },
      {
        name: 'resposta',
        description: 'Resposta do comando (para add)',
        type: ApplicationCommandOptionType.String,
        required: false
      }
    ],
    handler: utility.customcmd
  }
];

/**
 * Convert slash command definitions to API format
 */
function toAPICommands() {
  return slashCommands.map(cmd => ({
    name: cmd.name,
    description: cmd.description,
    type: cmd.type,
    default_member_permissions: cmd.default_member_permissions,
    options: cmd.options || []
  }));
}

/**
 * Register slash commands with Fluxer API
 */
async function registerSlashCommands(client, utils) {
  const APP_ID = utils.config.APPLICATION_ID || client.user?.id;
  
  if (!APP_ID) {
    utils.logger.warn('Não foi possível registrar slash commands: APP_ID não definido');
    return;
  }

  // Use client's built-in REST client
  const rest = client.rest;
  const commands = toAPICommands();

  try {
    // Register globally (or use guild-specific for faster updates during development)
    const GUILD_ID = utils.config.SERVER_ID;
    
    if (GUILD_ID) {
      await rest.put(Routes.applicationGuildCommands(APP_ID, GUILD_ID), { body: commands });
      utils.logger.info(`${commands.length} slash commands registradas no servidor ${GUILD_ID}`);
    } else {
      await rest.put(Routes.applicationCommands(APP_ID), { body: commands });
      utils.logger.info(`${commands.length} slash commands registradas globalmente`);
    }
  } catch (error) {
    utils.logger.error('Erro ao registrar slash commands', { error: error.message });
  }
}

/**
 * Handle slash command interaction
 */
async function handleSlashCommand(interaction, client, utils) {
  if (interaction.type !== 2) return false; // Not ApplicationCommand

  const commandName = interaction.data?.name;
  const command = slashCommands.find(c => c.name === commandName);
  
  if (!command) {
    utils.logger.warn('Slash command não encontrado', { commandName });
    return false;
  }

  // Check owner-only commands
  const OWNER_ID = utils.config.OWNER_ID;
  const ownerOnlyCommands = ['warn', 'eval', 'reload', 'stats', 'setbio', 'announce'];
  if (ownerOnlyCommands.includes(commandName) && interaction.member?.user?.id !== OWNER_ID) {
    await interaction.respond({
      type: 4,
      data: { content: '❌ Este comando é apenas para o owner.', flags: 64 }
    });
    return true;
  }

  // Check mod permissions for moderation commands
  const modCommands = ['kick', 'ban', 'unban', 'timeout', 'untimeout', 'purge', 'slowmode', 'giveaway', 'ticket', 'customcmd', 'reactionrole'];
  if (modCommands.includes(commandName)) {
    const member = interaction.member;
    if (member) {
      const perms = BigInt(member.permissions || '0');
      const hasAdmin = (perms & PermissionFlags.Administrator) !== 0n;
      const hasModPerm = modCommands.some(cmd => {
        const permMap = {
          kick: PermissionFlags.KickMembers,
          ban: PermissionFlags.BanMembers,
          unban: PermissionFlags.BanMembers,
          timeout: PermissionFlags.ModerateMembers,
          untimeout: PermissionFlags.ModerateMembers,
          purge: PermissionFlags.ManageMessages,
          slowmode: PermissionFlags.ManageChannels,
          giveaway: PermissionFlags.ManageMessages,
          ticket: PermissionFlags.ManageChannels,
          customcmd: PermissionFlags.ManageMessages,
          reactionrole: PermissionFlags.ManageRoles
        };
        return (perms & permMap[cmd]) !== 0n;
      });
      
      if (!hasAdmin && !hasModPerm) {
        await interaction.respond({
          type: 4,
          data: { content: '❌ Você não tem permissão para usar este comando.', flags: 64 }
        });
        return true;
      }
    }
  }

  try {
    // Create a mock message object for compatibility with prefix command handlers
    const mockMessage = createMockMessage(interaction, client);
    
    // Parse options to args array
    const args = parseInteractionOptions(interaction.data?.options);
    
    // Call the handler
    await command.handler(mockMessage, args, client, null, utils);
    
    // If the handler didn't respond, send a default response
    if (!mockMessage._responded) {
      await interaction.respond({
        type: 4,
        data: { content: '✅ Comando executado!', flags: 64 }
      });
    }
    
    return true;
  } catch (error) {
    utils.logger.error('Erro ao executar slash command', { 
      command: commandName, 
      error: error.message,
      stack: error.stack
    });
    
    try {
      await interaction.respond({
        type: 4,
        data: { content: '❌ Erro ao executar comando.', flags: 64 }
      });
    } catch (e) {
      // Ignore response errors
    }
    return true;
  }
}

/**
 * Create a mock message object from interaction for compatibility
 */
function createMockMessage(interaction, client) {
  const user = interaction.member?.user || interaction.user;
  const guild = client.guilds.cache.get(interaction.guild_id);
  const channel = guild?.channels.cache.get(interaction.channel_id);
  
  let responded = false;
  
  return {
    author: {
      id: user.id,
      username: user.username,
      discriminator: user.discriminator,
      global_name: user.global_name,
      avatar: user.avatar,
      bot: user.bot || false,
      tag: `${user.username}#${user.discriminator}`,
      displayAvatarURL: (options) => `https://fluxerusercontent.com/avatars/${user.id}/${user.avatar}?size=${options?.size || 128}`
    },
    guildId: interaction.guild_id,
    channelId: interaction.channel_id,
    content: `/${interaction.data.name}`,
    guild,
    channel,
    member: interaction.member,
    
    async reply(content) {
      if (responded) return { edit: async () => {} };
      
      if (typeof content === 'string') {
        await interaction.respond({ type: 4, data: { content } });
      } else {
        await interaction.respond({ type: 4, data: content });
      }
      responded = true;
      return { 
        edit: async (newContent) => {
          await interaction.respond({ type: 7, data: typeof newContent === 'string' ? { content: newContent } : newContent });
        },
        delete: async () => {}
      };
    },
    
    async resolveGuild() {
      return guild;
    },
    
    _responded: false,
    get respondedFlag() { return responded; },
    set respondedFlag(v) { responded = v; }
  };
}

/**
 * Parse interaction options to args array
 */
function parseInteractionOptions(options) {
  if (!options) return [];
  
  const args = [];
  for (const opt of options) {
    if (opt.type === ApplicationCommandOptionType.SubCommand || 
        opt.type === ApplicationCommandOptionType.SubCommandGroup) {
      // Recursively parse subcommands
      args.push(opt.name);
      if (opt.options) {
        args.push(...parseInteractionOptions(opt.options));
      }
    } else {
      // Regular option - add value
      args.push(opt.value);
    }
  }
  return args;
}

/**
 * Handle all interactions (slash commands, buttons, selects)
 */
async function handleInteraction(interaction, client, utils) {
  // Handle slash commands
  if (interaction.type === 2) { // ApplicationCommand
    return handleSlashCommand(interaction, client, utils);
  }
  
  // Handle message components (buttons, selects)
  if (interaction.type === 3) { // MessageComponent
    // Try reaction role button
    if (await reactionrole.handleInteraction(interaction, client, utils)) return true;
    
    // Try utility buttons (poll, giveaway, ticket)
    if (await utility.handlePollInteraction(interaction, client, utils)) return true;
    if (await utility.handleGiveawayInteraction(interaction, client, utils)) return true;
    if (await utility.handleTicketInteraction(interaction, client, utils)) return true;
    
    return false;
  }
  
  // Handle autocomplete
  if (interaction.type === 4) { // ApplicationCommandAutocomplete
    return handleAutocomplete(interaction, client, utils);
  }
  
  return false;
}

/**
 * Handle autocomplete for slash command options
 */
async function handleAutocomplete(interaction, client, utils) {
  const commandName = interaction.data?.name;
  const focusedOption = interaction.data?.options?.find(o => o.focused);
  
  if (!focusedOption) return false;
  
  let choices = [];
  
  // Autocomplete for userinfo/user options
  if (focusedOption.name === 'usuario' || focusedOption.name === 'user') {
    const guild = client.guilds.cache.get(interaction.guild_id);
    if (guild) {
      const query = (focusedOption.value || '').toLowerCase();
      choices = guild.members.cache
        .filter(m => m.user.username.toLowerCase().includes(query) || m.user.id.includes(query))
        .slice(0, 25)
        .map(m => ({ name: `${m.user.username} (${m.user.id})`, value: m.user.id }));
    }
  }
  
  // Autocomplete for role options
  if (focusedOption.name === 'cargo' || focusedOption.name === 'role') {
    const guild = client.guilds.cache.get(interaction.guild_id);
    if (guild) {
      const query = (focusedOption.value || '').toLowerCase();
      choices = guild.roles.cache
        .filter(r => r.name.toLowerCase().includes(query) || r.id.includes(query))
        .slice(0, 25)
        .map(r => ({ name: `${r.name} (${r.id})`, value: r.id }));
    }
  }
  
  // Autocomplete for channel options
  if (focusedOption.name === 'canal' || focusedOption.name === 'channel') {
    const guild = client.guilds.cache.get(interaction.guild_id);
    if (guild) {
      const query = (focusedOption.value || '').toLowerCase();
      choices = guild.channels.cache
        .filter(c => c.type === 0 && c.name.toLowerCase().includes(query))
        .slice(0, 25)
        .map(c => ({ name: `#${c.name} (${c.id})`, value: c.id }));
    }
  }
  
  await interaction.respond({
    type: 4, // AutocompleteResult
    data: { choices }
  });
  
  return true;
}

module.exports = {
  slashCommands,
  registerSlashCommands,
  handleSlashCommand,
  handleInteraction,
  handleAutocomplete,
  toAPICommands
};