# syntax=docker/dockerfile:1
FROM node:26-slim AS base
ENV NEXT_TELEMETRY_DISABLED=1
# Node 25 and later do not ship corepack. Keep the version in step with "packageManager" in package.json.
RUN npm install --global pnpm@12.23.0
WORKDIR /app

FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

FROM base AS build
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN pnpm build && pnpm build:migrate

FROM node:26-slim AS runtime
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0
WORKDIR /app
RUN useradd --system --uid 1001 rinkside
COPY --from=build --chown=rinkside /app/.next/standalone ./
COPY --from=build --chown=rinkside /app/.next/static ./.next/static
COPY --from=build --chown=rinkside /app/public ./public
COPY --from=build --chown=rinkside /app/.next/migrate.cjs ./migrate.cjs
COPY --from=build --chown=rinkside /app/drizzle ./drizzle
COPY --chown=rinkside docker/entrypoint.sh ./entrypoint.sh
# The folder of the uploads: the volume of compose.yaml starts with its owner
RUN mkdir -p /app/media && chown rinkside /app/media
USER rinkside
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s \
  CMD node -e "fetch('http://127.0.0.1:3000/api/v1/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["./entrypoint.sh"]
