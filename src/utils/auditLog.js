/**
 * @file Audit log utility
 * Sends log embeds to the configured audit log channel
 */

const { getConfig } = require('../config');
const { logger } = require('../logger');

/**
 * Sends an embed to the audit log channel
 * @param {Client} client - Fluxer client
 * @param {EmbedBuilder} embed - Embed to send
 * @returns {Promise<void>}
 */
async function sendAuditLog(client, embed) {
  const config = getConfig();

  if (!config.LOG_CHANNEL_ID) return;

  try {
    const channel = await client.channels.resolve(config.LOG_CHANNEL_ID);
    if (channel) {
      await channel.send({ embeds: [embed] });
    }
  } catch (e) {
    logger.error('Failed to send audit log', { error: e.message });
  }
}

module.exports = { sendAuditLog };