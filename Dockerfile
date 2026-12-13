# Self-hosted BotCrashTest website. See SELF_HOSTING.md.
FROM node:22-alpine AS build
WORKDIR /app
RUN corepack enable
COPY . .
RUN pnpm install --frozen-lockfile --ignore-scripts --filter @botcrashtest/web... --filter botcrashtest-monorepo
# Only a yes/no flag goes into the image at build time; real secrets are runtime environment variables.
ARG SIGN_IN_ENABLED=""
ARG NEXT_PUBLIC_CONTACT_URL=""
ENV SIGN_IN_ENABLED=$SIGN_IN_ENABLED NEXT_PUBLIC_CONTACT_URL=$NEXT_PUBLIC_CONTACT_URL
RUN pnpm --filter @botcrashtest/scanner run build \
 && BUILD_STANDALONE=1 NEXT_TELEMETRY_DISABLED=1 pnpm --filter @botcrashtest/web run build

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
COPY --from=build --chown=node:node /app/apps/web/.next/standalone ./
COPY --from=build --chown=node:node /app/apps/web/.next/static ./apps/web/.next/static
COPY --from=build --chown=node:node /app/apps/web/public ./apps/web/public
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s CMD wget -qO- http://127.0.0.1:3000/ >/dev/null || exit 1
CMD ["node", "apps/web/server.js"]
