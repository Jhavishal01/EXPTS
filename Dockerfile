FROM node:20-alpine AS base

WORKDIR /app

# Install dependencies first for better layer caching
COPY package*.json ./
COPY backend/src/utils/copyVendors.js ./backend/src/utils/copyVendors.js
RUN npm ci --omit=dev

# Copy application source
COPY . .

# Run as non-root user
RUN chown -R node:node /app
USER node

ENV NODE_ENV=production
ENV PORT=8080
ENV COOKIE_SECURE=true

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 8080) + '/api/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "server.js"]
