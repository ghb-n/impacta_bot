/**
 * @file MessageUpdate Event Handler
 * Logs edited messages (before/after) to audit channel, ignores bots/partials
 */

const { Events, EmbedBuilder } = require('@fluxerjs/core');

/**
 * @param {import('@fluxerjs/core').Client} client - Fluxer client instance
 * @param {Object} storage - Storage instance for persistence
 * @param {Object} utils - Utility functions (logger, serverGuard, config)
 */
module.exports = (client, storage, utils) => {
  const { logger, serverGuard, config } = utils;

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
      if (channel && channel.isTextBased()) {
        await channel.send({ embeds: [embed] });
      }
    } catch (e) {
      logger.error('Failed to send audit log', { error: e.message });
    }
  }

  client.on(Events.MessageUpdate, async (oldMessage, newMessage) => {
    try {
      // Ignore partials, bots, DMs, and unchanged content
      if (oldMessage.partial || newMessage.partial) return;
      if (newMessage.author?.bot) return;
      if (!newMessage.guildId) return;
      if (!serverGuard(newMessage.guildId)) return;
      if (oldMessage.content === newMessage.content) return;

      const embed = new EmbedBuilder()
        .setTitle('✏️ Message Edited')
        .setDescription(`**Author:** <@${newMessage.author.id}> (${newMessage.author.tag})\n**Channel:** <#${newMessage.channelId}> [Jump to Message](https://fluxer.app/channels/${newMessage.guildId}/${newMessage.channelId}/${newMessage.id})`)
        .setColor('#FFA500')
        .setTimestamp()
        .setFooter({ text: `Message ID: ${newMessage.id}` });

      // Add before/after content
      embed.addFields(
        { name: 'Before', value: oldMessage.content.slice(0, 1024) || '*empty*' },
        { name: 'After', value: newMessage.content.slice(0, 1024) || '*empty*' }
      );

      // Log attachment changes
      const oldAttachments = oldMessage.attachments.size;
      const newAttachments = newMessage.attachments.size;
      if (oldAttachments !== newAttachments) {
        embed.addFields({ name: 'Attachments', value: `${oldAttachments} → ${newAttachments}`, inline: true });
      }

      // Log embed changes
      const oldEmbeds = oldMessage.embeds.length;
      const newEmbeds = newMessage.embeds.length;
      if (oldEmbeds !== newEmbeds) {
        embed.addFields({ name: 'Embeds', value: `${oldEmbeds} → ${newEmbeds}`, inline: true });
      }

      await sendAuditLog(client, embed);
      logger.debug('Message edit logged', { messageId: newMessage.id, authorId: newMessage.author.id, channelId: newMessage.channelId });
    } catch (error) {
      logger.error('Error in messageUpdate handler', { error: error.message, stack: error.stack });
    }
  });
};