# =========================================================
# Stage 1: Build & Compilation Stage
# =========================================================
FROM node:22-alpine AS builder

WORKDIR /app

# Copy dependency configurations
COPY package*.json ./

# Install all development and production dependencies
RUN npm ci --legacy-peer-deps

# Copy full application source
COPY . .

# Build the static distribution assets
RUN npm run build

# =========================================================
# Stage 2: Minimal Production Runtime Stage
# =========================================================
FROM node:22-alpine AS runner

WORKDIR /app

# Ensure we run in production mode (Cloud Run injects PORT=8080 dynamically)
ENV NODE_ENV=production
ENV PORT=8080

# Copy built distribution assets and bundled Express server (dist/server.cjs)
COPY --from=builder /app/dist ./dist

# Copy package definitions and Firebase runtime config
COPY --from=builder /app/firebase-applet-config.json ./
COPY package*.json ./

# Install only essential production dependencies
RUN npm ci --omit=dev --legacy-peer-deps && chown -R node:node /app

# Drop root privileges for runtime security
USER node

# Expose the default Cloud Run target port
EXPOSE 8080

# Execute the bundled Express server (serves /api/* and dist/ SPA fallback)
CMD ["node", "dist/server.cjs"]
