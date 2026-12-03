/**
 * @file Permission helpers for Impacta_Bot
 * Utilities for checking user permissions and roles
 */

const { PermissionFlags } = require('@fluxerjs/core');
const { config, get } = require('../config');

/**
 * Checks if a permission object has any of the specified flags
 * @param {Object|null} perms - Permission object (from member.permissions)
 * @param {...string|number} flags - Permission flags to check (PermissionFlags.*)
 * @returns {boolean} True if user has any of the specified permissions
 */
function hasPermission(perms, ...flags) {
  if (!perms) return false;

  // Handle both bitwise permissions and array-like permissions
  if (typeof perms.has === 'function') {
    return flags.some(flag => perms.has(flag));
  }

  // Fallback for array-like permissions
  if (Array.isArray(perms)) {
    return flags.some(flag => perms.includes(flag));
  }

  // Fallback for bitwise number
  if (typeof perms === 'number') {
    return flags.some(flag => (perms & flag) === flag);
  }

  return false;
}

/**
 * Checks if user has ALL of the specified permissions
 * @param {Object|null} perms - Permission object
 * @param {...string|number} flags - Permission flags to check
 * @returns {boolean} True if user has all specified permissions
 */
function hasAllPermissions(perms, ...flags) {
  if (!perms) return false;

  if (typeof perms.has === 'function') {
    return flags.every(flag => perms.has(flag));
  }

  if (Array.isArray(perms)) {
    return flags.every(flag => perms.includes(flag));
  }

  if (typeof perms === 'number') {
    return flags.every(flag => (perms & flag) === flag);
  }

  return false;
}

/**
 * Gets member permissions from a message
 * @param {Object} message - Message object
 * @returns {Promise<Object|null>} Permissions object or null
 */
async function getMemberPermissions(message) {
  try {
    const guild = await message.resolveGuild();
    if (!guild) return null;

    const member = guild.members.get(message.author.id)
      ?? await guild.fetchMember(message.author.id).catch(() => null);

    return member?.permissions ?? null;
  } catch (e) {
    return null;
  }
}

/**
 * Gets member permissions from a member object
 * @param {Object} member - Guild member object
 * @returns {Object|null} Permissions object or null
 */
function getPermissionsFromMember(member) {
  return member?.permissions ?? null;
}

/**
 * Checks if user is a moderator or owner
 * Moderator = has any of: KickMembers, BanMembers, ModerateMembers, Administrator
 * @param {Object|null} perms - Permission object
 * @param {string} [userId] - User ID (for owner check)
 * @returns {boolean}
 */
function isModOrOwner(perms, userId = null) {
  const ownerId = get('OWNER_ID');
  if (userId && ownerId && userId === ownerId) return true;

  return hasPermission(
    perms,
    PermissionFlags.KickMembers,
    PermissionFlags.BanMembers,
    PermissionFlags.ModerateMembers,
    PermissionFlags.Administrator
  );
}

/**
 * Checks if user is the bot owner
 * @param {string} userId - User ID to check
 * @returns {boolean}
 */
function isOwner(userId) {
  const ownerId = get('OWNER_ID');
  return ownerId && userId === ownerId;
}

/**
 * Checks if user has a specific role
 * @param {Object} member - Guild member object
 * @param {string|string[]} roleIds - Role ID or array of role IDs
 * @returns {boolean}
 */
function hasRole(member, roleIds) {
  if (!member?.roles?.cache) return false;
  const ids = Array.isArray(roleIds) ? roleIds : [roleIds];
  return ids.some(id => member.roles.cache.has(id));
}

/**
 * Checks if user's highest role is above another member's highest role
 * @param {Object} member - Acting member
 * @param {Object} target - Target member
 * @returns {boolean}
 */
function canActOn(member, target) {
  if (!member || !target) return false;
  if (!member.roles?.cache || !target.roles?.cache) return false;

  const memberHighest = member.roles.cache.reduce((max, r) => r.position > max.position ? r : max, { position: -1 });
  const targetHighest = target.roles.cache.reduce((max, r) => r.position > max.position ? r : max, { position: -1 });

  return memberHighest.position > targetHighest.position;
}

/**
 * Checks if bot can act on a target member
 * @param {Object} guild - Guild object
 * @param {Object} target - Target member
 * @returns {boolean}
 */
function botCanActOn(guild, target) {
  if (!guild?.me || !target) return false;
  return canActOn(guild.me, target);
}

/**
 * Gets missing permissions for a member to perform an action
 * @param {Object|null} perms - Permission object
 * @param {...string|number} requiredFlags - Required permission flags
 * @returns {string[]} Array of missing permission names
 */
function getMissingPermissions(perms, ...requiredFlags) {
  if (!perms) return requiredFlags.map(String);

  const missing = [];
  for (const flag of requiredFlags) {
    if (!hasPermission(perms, flag)) {
      // Convert flag to readable name
      const flagName = Object.keys(PermissionFlags).find(k => PermissionFlags[k] === flag) || String(flag);
      missing.push(flagName);
    }
  }
  return missing;
}

/**
 * Checks if a member can moderate another member
 * @param {Object} moderator - Moderator member object
 * @param {Object} target - Target member object
 * @param {Object} guild - Guild object
 * @returns {Object} { can: boolean, reason?: string }
 */
function canModerate(moderator, target, guild) {
  // Can't moderate yourself
  if (moderator.id === target.id) {
    return { can: false, reason: 'Não pode moderar a si mesmo' };
  }

  // Can't moderate the guild owner
  if (target.id === guild.ownerId) {
    return { can: false, reason: 'Não pode moderar o dono do servidor' };
  }

  // Check hierarchy
  if (!canActOn(moderator, target)) {
    return { can: false, reason: 'Hierarquia de cargos insuficiente' };
  }

  // Check bot hierarchy
  if (!botCanActOn(guild, target)) {
    return { can: false, reason: 'Bot não tem hierarquia suficiente' };
  }

  return { can: true };
}

/**
 * Permission flag names for display
 * @readonly
 * @enum {string}
 */
const PERMISSION_NAMES = {
  [PermissionFlags.CreateInstantInvite]: 'Criar Convite',
  [PermissionFlags.KickMembers]: 'Expulsar Membros',
  [PermissionFlags.BanMembers]: 'Banir Membros',
  [PermissionFlags.Administrator]: 'Administrador',
  [PermissionFlags.ManageChannels]: 'Gerenciar Canais',
  [PermissionFlags.ManageGuild]: 'Gerenciar Servidor',
  [PermissionFlags.AddReactions]: 'Adicionar Reações',
  [PermissionFlags.ViewAuditLog]: 'Ver Log de Auditoria',
  [PermissionFlags.PrioritySpeaker]: 'Voz Prioritária',
  [PermissionFlags.Stream]: 'Transmitir',
  [PermissionFlags.ViewChannel]: 'Ver Canal',
  [PermissionFlags.SendMessages]: 'Enviar Mensagens',
  [PermissionFlags.SendTTSMessages]: 'Enviar TTS',
  [PermissionFlags.ManageMessages]: 'Gerenciar Mensagens',
  [PermissionFlags.EmbedLinks]: 'Inserir Links',
  [PermissionFlags.AttachFiles]: 'Anexar Arquivos',
  [PermissionFlags.ReadMessageHistory]: 'Ler Histórico',
  [PermissionFlags.MentionEveryone]: 'Mencionar Everyone',
  [PermissionFlags.UseExternalEmojis]: 'Usar Emojis Externos',
  [PermissionFlags.ViewGuildInsights]: 'Ver Insights',
  [PermissionFlags.Connect]: 'Conectar',
  [PermissionFlags.Speak]: 'Falar',
  [PermissionFlags.MuteMembers]: 'Mutar Membros',
  [PermissionFlags.DeafenMembers]: 'Surdar Membros',
  [PermissionFlags.MoveMembers]: 'Mover Membros',
  [PermissionFlags.UseVAD]: 'Atividade de Voz',
  [PermissionFlags.ChangeNickname]: 'Alterar Apelido',
  [PermissionFlags.ManageNicknames]: 'Gerenciar Apelidos',
  [PermissionFlags.ManageRoles]: 'Gerenciar Cargos',
  [PermissionFlags.ManageWebhooks]: 'Gerenciar Webhooks',
  [PermissionFlags.ManageEmojisAndStickers]: 'Gerenciar Emojis/Stickers',
  [PermissionFlags.UseApplicationCommands]: 'Usar Comandos',
  [PermissionFlags.RequestToSpeak]: 'Pedir para Falar',
  [PermissionFlags.ManageEvents]: 'Gerenciar Eventos',
  [PermissionFlags.ManageThreads]: 'Gerenciar Tópicos',
  [PermissionFlags.CreatePublicThreads]: 'Criar Tópicos Públicos',
  [PermissionFlags.CreatePrivateThreads]: 'Criar Tópicos Privados',
  [PermissionFlags.UseExternalStickers]: 'Usar Stickers Externos',
  [PermissionFlags.SendMessagesInThreads]: 'Enviar Mensagens em Tópicos',
  [PermissionFlags.UseEmbeddedActivities]: 'Usar Atividades',
  [PermissionFlags.ModerateMembers]: 'Moderar Membros',
};

/**
 * Converts permission flags to human-readable names
 * @param {number|number[]} flags - Permission flags
 * @returns {string[]} Human-readable names
 */
function formatPermissions(flags) {
  const flagArray = Array.isArray(flags) ? flags : [flags];
  return flagArray.map(flag => PERMISSION_NAMES[flag] || `Desconhecido (${flag})`);
}

/**
 * Checks if member has a specific permission by name
 * @param {Object|null} perms - Permission object
 * @param {string} permName - Permission name (e.g., 'KickMembers')
 * @returns {boolean}
 */
function hasPermissionByName(perms, permName) {
  const flag = PermissionFlags[permName];
  if (flag === undefined) return false;
  return hasPermission(perms, flag);
}

module.exports = {
  hasPermission,
  hasAllPermissions,
  getMemberPermissions,
  getPermissionsFromMember,
  isModOrOwner,
  isOwner,
  hasRole,
  canActOn,
  botCanActOn,
  getMissingPermissions,
  canModerate,
  formatPermissions,
  hasPermissionByName,
  PERMISSION_NAMES,
  PermissionFlags,
};