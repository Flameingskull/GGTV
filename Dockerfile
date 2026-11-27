# GGTV: one container beside Jellyfin (#11). Port 8410, the /data volume and the image name
# ghcr.io/flameingskull/ggtv are identifiers existing installs depend on: never change them (standing rule 1).
# No media mount, GPU or ffmpeg: Jellyfin delivers all media.

FROM node:22.23.5-bookworm-slim AS build
WORKDIR /app
# better-sqlite3 normally downloads a prebuilt binary; these tools let it compile when none matches.
RUN apt-get update \
  && apt-get install -y --no-install-recommends python3 make g++ \
  && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
COPY server/package.json server/
COPY web/package.json web/
RUN npm ci
COPY tsconfig.base.json ./
COPY server/ server/
COPY web/ web/
RUN npm run build && npm prune --omit=dev

FROM node:22.23.5-bookworm-slim
ARG VERSION=0.0.0-dev
LABEL org.opencontainers.image.title="GGTV" \
  org.opencontainers.image.description="Continuation channels for Jellyfin" \
  org.opencontainers.image.source="https://github.com/Flameingskull/GGTV" \
  org.opencontainers.image.version="$VERSION"
ENV NODE_ENV=production \
  GGTV_VERSION=$VERSION
WORKDIR /app
COPY --from=build /app/package.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/server ./server
COPY --from=build /app/web/package.json ./web/
COPY --from=build /app/web/dist ./web/dist
COPY docker-entrypoint.sh /usr/local/bin/ggtv-entrypoint.sh
RUN mkdir -p /data && chown node:node /data
VOLUME /data
EXPOSE 8410
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:8410/healthz').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
# Starts as root only to hand /data to the unprivileged node user (uid 1000), then runs GGTV as that user.
ENTRYPOINT ["sh", "/usr/local/bin/ggtv-entrypoint.sh"]
CMD ["node", "server/dist/index.js"]
