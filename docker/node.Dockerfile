# ==============================================================================
# Multi-stage Dockerfile para el monorepo CondominioSystems (api, worker, web)
# ==============================================================================
FROM node:22-alpine AS base
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
RUN corepack enable && corepack prepare pnpm@9.0.0 --activate
WORKDIR /app

FROM base AS deps
COPY package.json pnpm-workspace.yaml turbo.json ./
COPY apps/api/package.json apps/api/package.json
COPY apps/worker/package.json apps/worker/package.json
COPY apps/web/package.json apps/web/package.json
COPY packages/config/package.json packages/config/package.json
COPY packages/shared/package.json packages/shared/package.json
COPY packages/api-client/package.json packages/api-client/package.json
RUN pnpm install --frozen-lockfile || pnpm install

FROM deps AS build
COPY . .
RUN pnpm build

FROM base AS api
ENV NODE_ENV=production
USER node
COPY --from=build --chown=node:node /app /app
WORKDIR /app/apps/api
EXPOSE 3030
CMD ["node", "dist/index.js"]

FROM base AS worker
ENV NODE_ENV=production
USER node
COPY --from=build --chown=node:node /app /app
WORKDIR /app/apps/worker
CMD ["node", "dist/index.js"]

FROM base AS web
ENV NODE_ENV=production
USER node
COPY --from=build --chown=node:node /app/apps/web/.output /app/.output
EXPOSE 3000
CMD ["node", "/app/.output/server/index.mjs"]
