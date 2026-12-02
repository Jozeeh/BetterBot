# Imagen de producción del monorepo BetterBot.
# Compila el cliente de Prisma para los tres motores y arranca la aplicación web.

FROM node:22-alpine AS base
RUN apk add --no-cache libc6-compat openssl
RUN corepack enable && corepack prepare pnpm@12.25.1 --activate
WORKDIR /app

FROM base AS dependencies
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json turbo.json ./
COPY apps/web/package.json apps/web/package.json
COPY apps/bot/package.json apps/bot/package.json
COPY apps/worker/package.json apps/worker/package.json
COPY packages/core/package.json packages/core/package.json
COPY packages/db/package.json packages/db/package.json
COPY packages/discord/package.json packages/discord/package.json
COPY packages/i18n/package.json packages/i18n/package.json
COPY packages/tagscript/package.json packages/tagscript/package.json
COPY packages/ui/package.json packages/ui/package.json
RUN pnpm install --frozen-lockfile

FROM dependencies AS build
COPY . .
RUN pnpm --filter @betterbot/db generate
ENV DATABASE_URL=postgresql://placeholder:placeholder@localhost:5432/placeholder
ENV DATABASE_PROVIDER=postgresql
RUN pnpm --filter @betterbot/web build

FROM base AS runtime
ENV NODE_ENV=production
ENV PORT=3000
ENV NEXT_TELEMETRY_DISABLED=1

RUN addgroup --system --gid 1001 nodejs \
  && adduser --system --uid 1001 --ingroup nodejs nextjs

COPY --from=build --chown=nextjs:nodejs /app ./

# Directorios persistentes: datos, almacenamiento y el archivo de entorno que
# escribe el instalador. El proceso corre sin privilegios, así que la raíz de la
# aplicación debe pertenecerle: el contenido ya viene con ese propietario.
RUN mkdir -p /app/data /app/storage \
  && chown nextjs:nodejs /app /app/data /app/storage

USER nextjs
EXPOSE 3000

WORKDIR /app/apps/web
CMD ["node", "scripts/start.mjs"]
