# ==============================================================================
# Dockerfile ligero para desplegar @condo/api en Hugging Face Spaces (puerto 7860)
# ==============================================================================
FROM node:22-alpine AS base
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
RUN corepack enable && corepack prepare pnpm@9.0.0 --activate
WORKDIR /app

FROM base AS build
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml turbo.json ./
COPY apps/api/package.json apps/api/package.json
COPY packages/config/package.json packages/config/package.json
COPY packages/shared/package.json packages/shared/package.json
RUN pnpm install --filter @condo/api... --frozen-lockfile || pnpm install --filter @condo/api...

COPY packages/config packages/config
COPY packages/shared packages/shared
COPY apps/api apps/api
RUN pnpm --filter @condo/api... build

FROM base AS runtime
ENV NODE_ENV=production
ENV PORT=7860
USER node
COPY --from=build --chown=node:node /app /app
WORKDIR /app/apps/api
EXPOSE 7860
CMD ["node", "dist/index.js"]
