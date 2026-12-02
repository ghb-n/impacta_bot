require('dotenv').config();
const { Client, parsePrefixCommand, EmbedBuilder } = require("@fluxerjs/core");

const PREFIX = "!";
const OWNER_ID = process.env.OWNER_ID;
const client = new Client();

client.on("ready", () => {
  console.log(`Logged in as ${client.user.username}`);
});

client.on("messageCreate", async (message) => {
  if (message.author.bot) return;

  const verifiedRoleId = process.env.VERIFIED_ROLE_ID;
  if (!verifiedRoleId) {
    return message.reply('Error: VERIFIED_ROLE_ID is not set in the .env file');
  }

  try {
    const guild = await client.guilds.resolve(message.guildId);

    const role = await guild.fetchRole(roleId);

    const embed = new EmbedBuilder()
      .setTitle('Hello!')
      .setDescription('This is a Fluxer embed.')
      .setColor(0x5865f2)
      .addFields(
        { name: 'Field 1', value: 'Value 1', inline: true }
      )
      .setFooter({ text: 'Powered by Fluxer.js' })
      .setTimestamp();

    await message.reply({ embeds: embed });
  } catch (error) {
    console.error('Failed to set up reaction role:', error);
    await message.reply("Failed to find the role. Check if the ID is correct.");
  }

  const parsed = parsePrefixCommand(message.content, PREFIX);
  if (!parsed) return;

  const { command, args } = parsed;

  if (command === 'ping') {
    await message.reply('Pong!');
  }
  if (command === 'hello') {
    const name = args[0] ?? 'there';
    await message.reply(`Hello, ${name}!`);
  }

  if (command === 'warn') {
    if (message.author.id !== OWNER_ID) {
      return message.reply("You don't have permission to use this command.");
    }

    const fullText = args.join(' ');
    const parts = fullText.split('|');

    if (parts.length < 2) {
      return message.reply("Usage: `!warn Warn Title | Message with details`");
    }

    const title = parts[0].trim();
    const description = parts[1].trim();

    const embed = new EmbedBuilder()
      .setTitle(`📢 ${title}`)
      .setDescription(description)
      .setColor('#FFA500')
      .setTimestamp()
      .setFooter({ text: `Warn was set by ${message.author.username}`});
  }
});

client.login(process.env.FLUXER_BOT_TOKEN);
