/**
 * Component Builders for Fluxer v3
 * Fluxer uses raw API payloads for message components (buttons, action rows)
 */

// Component Types (matching Discord API)
export const ComponentType = {
  ActionRow: 1,
  Button: 2,
  StringSelect: 3,
  TextInput: 4,
  UserSelect: 5,
  RoleSelect: 6,
  MentionableSelect: 7,
  ChannelSelect: 8,
};

// Button Styles (matching Discord API)
export const ButtonStyle = {
  Primary: 1,
  Secondary: 2,
  Success: 3,
  Danger: 4,
  Link: 5,
};

/**
 * Creates a Button component payload
 * @param {Object} options - Button options
 * @param {string} options.customId - Custom ID for the button (max 100 chars)
 * @param {string} options.label - Button label (max 80 chars)
 * @param {number} options.style - Button style (from ButtonStyle)
 * @param {string} [options.emoji] - Emoji name or ID
 * @param {boolean} [options.disabled=false] - Whether button is disabled
 * @param {string} [options.url] - URL for Link style buttons
 * @returns {Object} Button component payload
 */
export function createButton({ customId, label, style, emoji, disabled = false, url }) {
  const button = {
    type: ComponentType.Button,
    custom_id: customId,
    label: label.slice(0, 80),
    style,
    disabled,
  };

  if (emoji) {
    if (emoji.includes(':')) {
      // Custom emoji format: <:name:id> or <a:name:id>
      const match = emoji.match(/<a?:(\w+):(\d+)>/);
      if (match) {
        button.emoji = { name: match[1], id: match[2], animated: emoji.startsWith('<a:') };
      }
    } else {
      // Unicode emoji
      button.emoji = { name: emoji };
    }
  }

  if (style === ButtonStyle.Link && url) {
    button.url = url;
    delete button.custom_id; // Link buttons don't have custom_id
  }

  return button;
}

/**
 * Creates an ActionRow component payload
 * @param {Array<Object>} components - Array of component payloads (buttons, selects)
 * @returns {Object} ActionRow component payload
 */
export function createActionRow(components) {
  return {
    type: ComponentType.ActionRow,
    components: components.slice(0, 5), // Max 5 components per row
  };
}

/**
 * Creates a button for verification reaction role
 * @param {string} customId - Custom ID for the button
 * @returns {Object} Button component payload
 */
export function createVerifyButton(customId = 'verify_button') {
  return createButton({
    customId,
    label: 'Verificar',
    style: ButtonStyle.Success,
    emoji: '✅',
  });
}

/**
 * Creates a button for poll voting
 * @param {string} customId - Custom ID for the button
 * @param {string} label - Button label
 * @param {number} style - Button style
 * @param {string} emoji - Emoji for the button
 * @returns {Object} Button component payload
 */
export function createPollButton(customId, label, style = ButtonStyle.Secondary, emoji) {
  return createButton({
    customId,
    label: label.slice(0, 80),
    style,
    emoji,
  });
}

/**
 * Creates a button for giveaway entry
 * @param {string} customId - Custom ID for the button
 * @returns {Object} Button component payload
 */
export function createGiveawayButton(customId = 'giveaway_enter') {
  return createButton({
    customId,
    label: 'Participar',
    style: ButtonStyle.Success,
    emoji: '🎉',
  });
}

/**
 * Creates a button for ticket creation
 * @param {string} customId - Custom ID for the button
 * @returns {Object} Button component payload
 */
export function createTicketButton(customId = 'ticket_create') {
  return createButton({
    customId,
    label: 'Criar Ticket',
    style: ButtonStyle.Primary,
    emoji: '🎫',
  });
}

/**
 * Creates a button for closing a ticket
 * @param {string} customId - Custom ID for the button
 * @returns {Object} Button component payload
 */
export function createCloseTicketButton(customId = 'ticket_close') {
  return createButton({
    customId,
    label: 'Fechar Ticket',
    style: ButtonStyle.Danger,
    emoji: '🔒',
  });
}

/**
 * Helper to create multiple action rows from buttons (max 5 per row)
 * @param {Array<Object>} buttons - Array of button payloads
 * @returns {Array<Object>} Array of action row payloads
 */
export function createActionRowsFromButtons(buttons) {
  const rows = [];
  for (let i = 0; i < buttons.length; i += 5) {
    rows.push(createActionRow(buttons.slice(i, i + 5)));
  }
  return rows;
}

/**
 * Parse custom ID to extract data
 * Format: "prefix:key1:value1:key2:value2"
 * @param {string} customId - Custom ID string
 * @returns {Object} Parsed data
 */
export function parseCustomId(customId) {
  const parts = customId.split(':');
  const prefix = parts[0];
  const data = { prefix };
  
  for (let i = 1; i < parts.length; i += 2) {
    if (parts[i + 1] !== undefined) {
      data[parts[i]] = parts[i + 1];
    }
  }
  
  return data;
}

/**
 * Build custom ID from prefix and data object
 * @param {string} prefix - Prefix for the custom ID
 * @param {Object} data - Key-value pairs to encode
 * @returns {string} Custom ID string
 */
export function buildCustomId(prefix, data) {
  const parts = [prefix];
  for (const [key, value] of Object.entries(data)) {
    parts.push(key, String(value));
  }
  return parts.join(':');
}