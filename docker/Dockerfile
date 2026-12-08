FROM oven/bun:1.4.5 AS bun
FROM node:24-bookworm-slim

RUN apt-get update \
    && apt-get install -y --no-install-recommends openssl \
    && rm -rf /var/lib/apt/lists/*

COPY --from=bun /usr/local/bin/bun /usr/local/bin/bun
WORKDIR /app
COPY package.json bun.lock ./
COPY prisma.config.ts ./
COPY prisma ./prisma
RUN bun install --frozen-lockfile
COPY . .
ARG RELEASE_SHA
RUN if [ -n "$RELEASE_SHA" ]; then \
      printf '{"commit":"%s"}\n' "$RELEASE_SHA" > public/release.json; \
    fi
RUN bun run build

ENV NODE_ENV=production
RUN mkdir -p /app/uploads && chown node:node /app/uploads
USER node
EXPOSE 3000
CMD ["node", "node_modules/next/dist/bin/next", "start", "--hostname", "0.0.0.0"]
