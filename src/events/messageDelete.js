/**
 * @file MessageDelete Event Handler
 * Logs deleted messages (content + attachments) to audit channel, ignores bots/partials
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

  client.on(Events.MessageDelete, async (message) => {
    try {
      // Ignore partials, bots, DMs, and messages without content/attachments
      if (message.partial) return;
      if (message.author?.bot) return;
      if (!message.guildId) return;
      if (!serverGuard(message.guildId)) return;
      if (!message.content && message.attachments.size === 0) return;

      const embed = new EmbedBuilder()
        .setTitle('🗑️ Message Deleted')
        .setDescription(`**Author:** <@${message.author.id}> (${message.author.tag})\n**Channel:** <#${message.channelId}>`)
        .setColor('#E74C3C')
        .setTimestamp()
        .setFooter({ text: `Message ID: ${message.id}` });

      // Add message content if present
      if (message.content) {
        embed.addFields({ name: 'Content', value: message.content.slice(0, 1024) });
      }

      // Add attachments if present
      if (message.attachments.size > 0) {
        const attachmentList = message.attachments.map(a => {
          const size = a.size ? ` (${(a.size / 1024).toFixed(1)} KB)` : '';
          return `[${a.filename}](${a.url})${size}`;
        }).join('\n');
        embed.addFields({ name: `Attachments (${message.attachments.size})`, value: attachmentList.slice(0, 1024) });
      }

      // Add embeds info if present
      if (message.embeds.length > 0) {
        embed.addFields({ name: 'Embeds', value: `${message.embeds.length} embed(s) removed`, inline: true });
      }

      await sendAuditLog(client, embed);
      logger.debug('Message delete logged', { messageId: message.id, authorId: message.author.id, channelId: message.channelId });
    } catch (error) {
      logger.error('Error in messageDelete handler', { error: error.message, stack: error.stack });
    }
  });
};