# A production-mode check on your own machine ONLY (Phase 48: clean install, build, NODE_ENV=production).
# Termtrail is served from the owner's Mac mini in Thailand and nowhere else (docs/DEPLOY.md): in
# production the server listens on 127.0.0.1 only and refuses any other HOST (server/src/transport.ts),
# so a container made from this file cannot be reached from outside it. fly.toml was removed 2026-12-03.
# ---------- build stage ----------
FROM node:22-bookworm-slim AS build
WORKDIR /app

# build tools for native modules (better-sqlite3)
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ \
    && rm -rf /var/lib/apt/lists/*

# install deps (uses the lockfile; caches unless manifests change)
COPY package.json package-lock.json ./
COPY client/package.json client/
COPY server/package.json server/
RUN npm ci

# build the client (server runs from TypeScript via tsx)
COPY . .
RUN npm run build --workspace @study-os/client

# ---------- runtime stage ----------
FROM node:22-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production
# copy the whole built workspace (native modules already compiled for this base)
COPY --from=build /app /app
EXPOSE 8080
CMD ["npm", "start"]
