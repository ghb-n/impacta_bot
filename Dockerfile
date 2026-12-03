# ==========================================
# Multi-stage Dockerfile for Impacta_Bot
# ==========================================

# Stage 1: Builder - Install dependencies
FROM node:24-alpine AS builder

WORKDIR /app

# Copy package files first for better layer caching
COPY package*.json ./

# Install production dependencies (use install instead of ci if no lockfile in context)
RUN npm install --omit=dev --legacy-peer-deps

# Copy source code
COPY src/ ./src/
COPY *.json ./

# ==========================================
# Stage 2: Runtime - Production image
# ==========================================
FROM node:24-alpine AS runtime

# Install dumb-init for proper signal handling (from Alpine package)
RUN apk add --no-cache dumb-init

WORKDIR /app

# Create non-root user (node:node already exists in node:alpine)
# Ensure proper ownership of app directory
RUN chown -R node:node /app

# Copy built dependencies and source from builder
COPY --from=builder --chown=node:node /app/node_modules ./node_modules
COPY --from=builder --chown=node:node /app/src ./src
COPY --from=builder --chown=node:node /app/package*.json ./

# Switch to non-root user
USER node:node

# Set production environment
ENV NODE_ENV=production

# Expose health check port
EXPOSE 3000

# Health check - HTTP GET /health
HEALTHCHECK --interval=30s --timeout=10s --start-period=15s --retries=3 \
  CMD ["node", "-e", "require('http').get('http://localhost:3000/health', r => process.exit(r.statusCode===200?0:1)).on('error',()=>process.exit(1))"]

# Use dumb-init to handle signals properly and reap zombie processes
ENTRYPOINT ["dumb-init", "--"]

# Start the application
CMD ["node", "src/index.js"]