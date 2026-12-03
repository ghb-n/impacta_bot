/**
 * Standardized Embed Builders
 */

const { EmbedBuilder } = require('@fluxerjs/builders');

/**
 * Creates a success embed
 */
function success(title, description) {
  return new EmbedBuilder()
    .setTitle(`✅ ${title}`)
    .setDescription(description)
    .setColor('#00FF00')
    .setTimestamp();
}

/**
 * Creates an error embed
 */
function error(title, description) {
  return new EmbedBuilder()
    .setTitle(`❌ ${title}`)
    .setDescription(description)
    .setColor('#FF0000')
    .setTimestamp();
}

/**
 * Creates a warning embed
 */
function warn(title, description) {
  return new EmbedBuilder()
    .setTitle(`⚠️ ${title}`)
    .setDescription(description)
    .setColor('#FFA500')
    .setTimestamp();
}

/**
 * Creates an info embed
 */
function info(title, description) {
  return new EmbedBuilder()
    .setTitle(`ℹ️ ${title}`)
    .setDescription(description)
    .setColor('#00BFFF')
    .setTimestamp();
}

/**
 * Creates a moderation embed
 */
function mod(title, description, moderator, target, reason) {
  return new EmbedBuilder()
    .setTitle(`🛡️ ${title}`)
    .setDescription(description)
    .setColor('#E74C3C')
    .addFields(
      { name: 'Moderador', value: `<@${moderator.id}> (${moderator.tag})`, inline: true },
      { name: 'Alvo', value: `<@${target.id}> (${target.tag})`, inline: true },
      { name: 'Motivo', value: reason || 'Não informado', inline: false }
    )
    .setTimestamp()
    .setFooter({ text: `ID: ${target.id}` });
}

module.exports = {
  Embeds: {
    success,
    error,
    warn,
    info,
    mod
  }
};