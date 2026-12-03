<div align="center">
    <img src="assets/avatar.png" style="width:240px; border-radius: 50%;"/>
    <h1>Impacta Bot</h1>
    <p><strong>Um bot completo, robusto e open-source para Fluxer, construído com @fluxerjs/core</strong></p>

  [![License](https://img.shields.io/badge/license-MIT-blue?style=flat-square&labelColor=555555)](LICENSE)
  [![Node.js](https://img.shields.io/badge/Node.js-24+-green?style=flat-square&labelColor=555555&logo=node.js)](https://nodejs.org/)
  [![Fluxer.js](https://img.shields.io/badge/@fluxerjs/core-3.4.0-5865F2?style=flat-square&labelColor=555555)](https://fluxer.js.org/)
  [![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen?style=flat-square&labelColor=555555)](https://github.com/grigoriy/impacta_bot/pulls)

</div>

---

## ✨ Funcionalidades

### 🎮 **Comandos Gerais**
| Comando | Descrição |
|---------|-----------|
| `!ping` | Verifica latência (WebSocket + Round-trip) |
| `!hello [nome]` | Saudação personalizada |
| `!help` | Menu de ajuda dinâmico (mostra comandos conforme permissão) |
| `!avatar [@user]` | Mostra avatar em alta resolução |
| `!userinfo [@user]` | Informações detalhadas do usuário |
| `!serverinfo` | Estatísticas completas do servidor |
| `!roleinfo @role` | Detalhes do cargo (permissões, membros, posição) |

### 🛡️ **Moderação** (Requer permissão: Kick/Ban/Moderate/Administrator)
| Comando | Descrição |
|---------|-----------|
| `!kick @user [motivo]` | Expulsa usuário do servidor |
| `!ban @user [motivo]` | Bane usuário (apaga 1 dia de msgs) |
| `!unban @user [motivo]` | Remove banimento |
| `!timeout @user <seg> [motivo]` | Aplica timeout (máx 28 dias) |
| `!untimeout @user [motivo]` | Remove timeout |
| `!purge <1-100>` | Apaga mensagens em massa (< 14 dias) |
| `!slowmode <0-21600>` | Define modo lento no canal |
| `!perms @user` | Lista permissões do usuário |

### 🎭 **Reaction Roles**
| Comando | Descrição |
|---------|-----------|
| `!reactionrole` | Cria painel com ✅ para dar `VERIFIED_ROLE_ID` |
| **Auto** | Remove role ao remover reação |
| **Persistência** | Salva em `reactionroles.json` (sobrevive a reinícios) |

### 👑 **Owner Only** (`OWNER_ID`)
| Comando | Descrição |
|---------|-----------|
| `!warn Título | Msg` | Envia embed laranja de aviso |
| `!eval <código>` | Executa JavaScript arbitrário |
| `!reload` | Recarrega reaction roles do JSON |
| `!stats` | Estatísticas detalhadas (cache, memória, uptime) |
| `!setbio <texto>` | Atualiza bio do bot |
| `!announce #canal | Título | Msg` | Anúncio embed em qualquer canal |

### 🎉 **Eventos Automáticos**
- **Boas-vindas**: Embed azul no `WELCOME_CHANNEL_ID` mencionando novo membro
- **Auto-role**: Dá `AUTO_ROLE_ID` automaticamente ao entrar
- **Logs de Auditoria**: Canal `LOG_CHANNEL_ID` registra:
  - Mensagens apagadas/editadas
  - Entrada/saída de membros
  - Mudanças de nickname
  - Cargos adicionados/removidos
  - Ações de moderação (kick, ban, timeout, purge)

### 🔧 **Infraestrutura**
- **Health Check HTTP** (`:3000/health`) - Para uptime monitors (UptimeRobot, Better Uptime, etc)
- **Stats endpoint** (`:3000/stats`) - Cache, cooldowns, reaction roles
- **Graceful Shutdown** - Salva JSON ao receber SIGINT/SIGTERM
- **Logger Dual** - Console + arquivo `bot.log` com níveis (debug/info/warn/error)
- **Cooldown Global** - Anti-spam configurável (`COMMAND_COOLDOWN_MS`)
- **Validação de Servidor** - `SERVER_ID` restringe bot a um único servidor
- **Cache Otimizado** - Limites configurados (guilds: 100, messages: 50/canal, members: 5000/guild)

---

## 🚀 Início Rápido

### Pré-requisitos
- **Node.js 24+** (LTS recomendado)
- **Fluxer Bot Token** - [Crie seu bot](https://fluxer.app/developers)
- **Servidor Fluxer** - Onde o bot irá operar

### Instalação

```bash
# 1. Clone o repositório
git clone https://github.com/seu-usuario/impacta_bot.git
cd impacta_bot

# 2. Instale dependências
npm install
# ou: pnpm install

# 3. Configure variáveis de ambiente
cp .env.example .env
# Edite .env com seus valores

# 4. Inicie o bot
node main.js
```

### Desenvolvimento (com auto-reload)
```bash
npm install -g nodemon
nodemon main.js
```

---

## ⚙️ Configuração (`.env`)

```env
# === OBRIGATÓRIO ===
FLUXER_BOT_TOKEN=seu_token_do_bot_aqui

# === RECOMENDADO ===
OWNER_ID=123456789012345678              # Seu User ID (para !warn, !eval, etc)
SERVER_ID=123456789012345678             # Guild ID do seu servidor (restringe bot)
VERIFIED_ROLE_ID=123456789012345678      # Role dada via reaction role (✅)
WELCOME_CHANNEL_ID=123456789012345678    # Canal de boas-vindas
LOG_CHANNEL_ID=123456789012345678        # Canal de logs de auditoria
AUTO_ROLE_ID=123456789012345678          # Role automática ao entrar (opcional)

# === OPCIONAL ===
HEALTH_PORT=3000                         # Porta do health check HTTP
COMMAND_COOLDOWN_MS=3000                 # Cooldown global entre comandos (ms)
LOG_LEVEL=info                           # debug, info, warn, error
```

> **Como obter IDs**: Ative *Modo Desenvolvedor* no Fluxer (Configurações → Avançado → Modo Desenvolvedor), depois clique com botão direito em servidor/canal/role/usuário → **Copiar ID**.

---

## 📁 Estrutura do Projeto

```
impacta_bot/
├── main.js              # 🎯 Arquivo único com TODA a lógica
├── reactionroles.json   # 💾 Persistência de reaction roles (auto-criado)
├── bot.log              # 📝 Logs de arquivo (auto-criado)
├── assets/
│   └── avatar.png       # 🎨 Avatar do bot (usado no README)
├── .env                 # 🔐 Suas variáveis (NÃO commit!)
├── .env.example         # 📋 Template de configuração
├── package.json
├── LICENSE
└── README.md
```

> **Por que arquivo único?** Simplicidade para deploy em VPS, containers, ou execução direta. Fácil de auditar, copiar, modificar.

---

## 🏗️ Arquitetura & Decisões Técnicas

### **Biblioteca: @fluxerjs/core v3.4+**
- **Sem intents** - Fluxer não usa gateway intents estilo Discord
- **Cache inteligente** - `client.cache` com `LimitedCollection` (FIFO eviction)
- **Estruturas hidratadas** - Eventos entregam `Message`, `GuildMember`, `Guild` etc., não DTOs crus
- **Builders auto-serializam** - `EmbedBuilder`, `AttachmentBuilder` vão direto no `send()`

### **Padrões Utilizados**
| Padrão | Onde |
|--------|------|
| **Command Map** | `parsePrefixCommand` + switch/if por comando |
| **Cooldown Map** | `Map<"userId:cmd", timestamp>` com limpeza periódica |
| **Persistência JSON** | `reactionRoles` Map ↔ `reactionroles.json` (array de objetos simples) |
| **Logger Wrapper** | `logger.debug/info/warn/error` → console + arquivo |
| **Embed Factory** | `Embeds.success/error/warn/info/mod()` padronizados |
| **Permission Helper** | `hasPermission(perms, ...flags)` + owner override |

### **Eventos Gateway (Fluxer v3)**
```javascript
// Payload único (camelCase DTO) - NÃO argumentos separados
client.on(Events.MessageReactionAdd, async (payload) => {
  const { reaction, user, messageId, guildId } = payload;
  // reaction.emoji.name, user.id, etc.
});
```

### **Moderação - Métodos Principais**
```javascript
await guild.ban(userId, { reason, deleteMessageDays: 1 });
await guild.kick(userId, { reason });
await guild.unban(userId, reason);
await member.timeout(ms, reason);      // ms = segundos * 1000
await member.timeout(null, reason);    // remove timeout
await channel.bulkDelete(count);       // 1-100, msgs < 14 dias
await channel.edit({ rateLimitPerUser: seconds });
```

---

## 📊 Health Check & Monitoramento

### **GET `/health`**
```json
{
  "status": "ok",
  "uptime": 3600.5,
  "memory": { "heapUsed": 45000000, "heapTotal": 60000000, ... },
  "guilds": 1,
  "targetGuild": { "id": "...", "name": "Meu Servidor", "members": 150 },
  "wsPing": 42,
  "timestamp": "2026-12-03T10:30:00.000Z"
}
```

### **GET `/stats`**
```json
{
  "cache": { "guilds": 1, "channels": 45, "messages": 1200, "members": 150, ... },
  "cooldowns": 12,
  "reactionRoles": 3
}
```

**Integração UptimeRobot:**
- Tipo: **HTTP(s)**
- URL: `http://seu-ip:3000/health`
- Intervalo: 5 min
- Esperado: `status: "ok"`

---

## 🐳 Deploy com Docker

### **Dockerfile**
```dockerfile
FROM node:24-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --only=production
COPY . .
USER node
CMD ["node", "main.js"]
```

### **docker-compose.yml**
```yaml
version: '3.8'
services:
  impacta-bot:
    build: .
    restart: unless-stopped
    env_file: .env
    ports:
      - "3000:3000"
    volumes:
      - ./reactionroles.json:/app/reactionroles.json
      - ./bot.log:/app/bot.log
    logging:
      driver: "json-file"
      options:
        max-size: "10m"
        max-file: "3"
```

```bash
docker compose up -d
docker compose logs -f
```

---

## 🔒 Segurança & Boas Práticas

- **NUNCA** commite `.env` (adicione ao `.gitignore`)
- **Owner ID** restringe comandos perigosos (`!eval`, `!warn`, `!announce`)
- **Server ID** impede bot de responder em servidores alheios
- **Cooldown** previne abuso de API e spam
- **Hierarquia de cargos** - `member.kickable`, `member.bannable`, `member.moderatable` validam antes de agir
- **Graceful shutdown** - Salva estado antes de morrer
- **Try/catch em tudo** - Bot não cai por erro em um comando

---

## 🧪 Testes & Qualidade

```bash
# Lint (se configurar ESLint)
npm run lint

# Verificar sintaxe
node --check main.js

# Dry-run (carrega, não loga)
DRY_RUN=1 node main.js
```

---

## 📝 Changelog

### **v2.0.0** (2026-12-03)
- ✅ Rewrite completo em arquivo único `main.js`
- ✅ Sistema de reaction roles persistente (JSON)
- ✅ Moderação completa (kick, ban, timeout, purge, slowmode)
- ✅ Logs de auditoria (delete, edit, join, leave, nick, roles)
- ✅ Health check HTTP + stats endpoint
- ✅ Logger dual (console + arquivo) com níveis
- ✅ Cooldown global anti-spam
- ✅ Validação de servidor único (`SERVER_ID`)
- ✅ Auto-role ao entrar
- ✅ Bio dinâmica no ready
- ✅ Graceful shutdown (SIGINT/SIGTERM)
- ✅ Cache otimizado com limites
- ✅ Comandos owner (`eval`, `reload`, `stats`, `setbio`, `announce`)
- ✅ Comandos de info (`userinfo`, `serverinfo`, `roleinfo`, `avatar`)
- ✅ Help dinâmico por permissão

### **v1.0.0** (Inicial)
- Estrutura básica com `!ping`, `!hello`, `!warn`, `!reactionrole`
- Boas-vindas simples
- Reaction role básico (sem persistência)

---

## 🤝 Contribuindo

1. Fork o projeto
2. Crie branch: `git checkout -b feature/minha-feature`
3. Commit: `git commit -m 'feat: adiciona minha feature'`
4. Push: `git push origin feature/minha-feature`
5. Abra **Pull Request**

### **Padrões de Commit** (Conventional Commits)
```
feat:     nova funcionalidade
fix:      correção de bug
docs:     documentação
refactor: refatoração sem mudança de comportamento
perf:     melhoria de performance
test:     testes
chore:    manutenção (deps, config, etc)
```

---

## 📄 Licença

**MIT License** - Veja [LICENSE](LICENSE) para detalhes.

> Livre para uso pessoal, comercial, modificação e distribuição. Mantenha o aviso de copyright.

---

## 🙏 Agradecimentos

- **[Fluxer.js](https://fluxer.js.org/)** - SDK excelente, documentação impecável, comunidade acolhedora
- **[Node.js](https://nodejs.org/)** - Runtime robusto
- **Comunidade Fluxer** - Pelo suporte no servidor oficial

---

## 📞 Suporte & Links

| Link | Descrição |
|------|-----------|
| [Fluxer.js Docs](https://fluxer.js.org/) | Documentação oficial da biblioteca |
| [Fluxer API](https://docs.fluxer.app/) | Referência REST API |
| [Fluxer Community](https://fluxer.gg/PobipZtv) | Servidor oficial (suporte, dúvidas) |
| [GitHub @fluxerjs/core](https://github.com/fluxerjs/core) | Repo da biblioteca (issues, PRs) |
| [Exemplos Oficiais](https://fluxer.js.org/examples/) | Bots de referência (moderação, reaction roles, cache, etc) |

---

<div align="center">
  <sub>Feito com ❤️ para a comunidade Fluxer | <a href="https://github.com/seu-usuario/impacta_bot">GitHub</a></sub>
</div>