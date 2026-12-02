require('dotenv').config();
const { Client, parsePrefixCommand } = require("@fluxerjs/core");

const PREFIX = "!";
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
});

client.login(process.env.FLUXER_BOT_TOKEN);
