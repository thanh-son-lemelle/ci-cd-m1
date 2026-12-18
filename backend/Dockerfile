FROM node:26.15.0-bookworm-slim@sha256:4a5807762790d6e489c993634938788d597859e636be4c5219f4f3690119ba2f AS base

WORKDIR /app
RUN chown node:node /app
USER node

EXPOSE 3000
HEALTHCHECK --interval=10s --timeout=5s --start-period=60s --retries=5 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 3000) + '/api/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

FROM base AS development
COPY --chown=node:node package.json package-lock.json ./
RUN npm ci

COPY --chown=node:node . .
CMD ["npm", "run", "start:dev"]

FROM development AS build
RUN npm run build \
  && npm prune --omit=dev --omit=optional \
  && find dist -type f ! -name '*.js' -delete \
  && rm dist/database/seed.js dist/database/development-seed.js

FROM base AS production
ENV NODE_ENV=production
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY --from=build /app/docs/openapi.yaml ./docs/
CMD ["node", "dist/main.js"]
