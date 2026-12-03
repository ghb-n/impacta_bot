/**
 * @file Format utilities
 * Formatting helpers for durations, numbers, etc.
 */

/**
 * Formats duration in milliseconds to human-readable string
 * @param {number} ms - Duration in milliseconds
 * @returns {string} Formatted duration
 */
function formatDuration(ms) {
  if (ms < 1000) return `${ms}ms`;
  const s = Math.floor(ms / 1000);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ${s % 60}s`;
  const h = Math.floor(m / 60);
  return `${h}h ${m % 60}m`;
}

/**
 * Formats a number with commas
 * @param {number} num - Number to format
 * @returns {string} Formatted number
 */
function formatNumber(num) {
  return num.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

/**
 * Truncates a string to max length with ellipsis
 * @param {string} str - String to truncate
 * @param {number} maxLength - Maximum length
 * @returns {string} Truncated string
 */
function truncate(str, maxLength = 100) {
  if (str.length <= maxLength) return str;
  return str.slice(0, maxLength - 3) + '...';
}

/**
 * Formats a timestamp to Discord relative time
 * @param {number} timestamp - Unix timestamp in milliseconds
 * @returns {string} Discord relative time format
 */
function formatRelativeTime(timestamp) {
  return `<t:${Math.floor(timestamp / 1000)}:R>`;
}

/**
 * Formats a timestamp to Discord absolute time
 * @param {number} timestamp - Unix timestamp in milliseconds
 * @param {string} style - Time style (t, T, d, D, f, F, R)
 * @returns {string} Discord formatted time
 */
function formatDiscordTime(timestamp, style = 'f') {
  return `<t:${Math.floor(timestamp / 1000)}:${style}>`;
}

module.exports = {
  formatDuration,
  formatNumber,
  truncate,
  formatRelativeTime,
  formatDiscordTime,
};