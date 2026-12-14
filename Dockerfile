# syntax=docker/dockerfile:1

# ---- build: needs dev dependencies, produces dist/ and nothing else
FROM node:24-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY tsconfig*.json vite.config.ts vite.admin.config.ts index.html admin.html ./
COPY src ./src
COPY shared ./shared
COPY api ./api
COPY server ./server
COPY public ./public
RUN npm run build

# ---- run: no npm, no node_modules, no source. The app has zero runtime dependencies.
FROM node:24-slim AS run
ENV NODE_ENV=production \
    PORT=8080 \
    HOST=0.0.0.0 \
    DATA_DIR=/data \
    CLIENT_DIR=/app/client \
    LANDING_DIR=/app/landing \
    ADMIN_DIR=/app/admin \
    OG_FONT_DIR=/app/og-font \
    MIGRATIONS_DIR=/app/migrations
WORKDIR /app
COPY --from=build /app/dist/server ./
COPY --from=build /app/dist/client ./client
# The admin's own build: served on admin.* to the owner alone (server/main.ts).
COPY --from=build /app/dist/admin ./admin
COPY migrations ./migrations
# The landing is static and served as is: nothing to build.
COPY landing ./landing
# Tektur as glyph atlases, for the link previews the server draws (server/og.ts).
COPY server/og-font ./og-font

# The database lives on a volume owned by the unprivileged user the image already ships.
RUN mkdir -p /data && chown -R node:node /data /app
USER node
VOLUME ["/data"]
EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

# PID 1 is node, so SIGTERM reaches the graceful shutdown in server/main.ts.
CMD ["node", "main.js"]
