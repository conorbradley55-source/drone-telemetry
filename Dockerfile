# ── Build stage ──────────────────────────────────────────────────────────────
FROM node:20-alpine AS builder
WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY tsconfig.json tsconfig.build.json ./
COPY src ./src
RUN npm run build

# ── Production stage ──────────────────────────────────────────────────────────
FROM node:20-alpine AS production
WORKDIR /app

ENV NODE_ENV=production

COPY package*.json ./
RUN npm ci --omit=dev

COPY --from=builder /app/dist ./dist

# Directories for the file watcher (data/ is excluded from .dockerignore)
RUN mkdir -p data/inbox data/processed data/failed

EXPOSE 3000

# Run as non-root for least-privilege
USER node

CMD ["node", "dist/index.js"]
