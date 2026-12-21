# syntax=docker/dockerfile:1

# The video bridge, packaged with an ffmpeg that can publish WHIP.
#
# Built and started with the video gateway, from the repository root:
#   docker compose --profile video up -d --build
#
# ffmpeg comes from linuxserver/ffmpeg rather than a distribution package or a
# Windows build: WHIP needs ffmpeg built against OpenSSL for its DTLS handshake
# (Windows builds use SChannel, which MediaMTX's handshake fails against), and
# 9.0 is the first release whose video-only WHIP offer MediaMTX accepts.

ARG NODE_IMAGE=node:22-bookworm-slim
ARG FFMPEG_IMAGE=linuxserver/ffmpeg:9.0.2

FROM ${NODE_IMAGE} AS build
WORKDIR /repo
COPY tsconfig.base.json ./
COPY apps/video-bridge/package.json apps/video-bridge/
WORKDIR /repo/apps/video-bridge
RUN npm install --no-audit --no-fund
COPY apps/video-bridge/tsconfig.json apps/video-bridge/tsconfig.build.json ./
COPY apps/video-bridge/src ./src
RUN npx tsc -p tsconfig.build.json && npm prune --omit=dev

FROM ${NODE_IMAGE} AS node

FROM ${FFMPEG_IMAGE}
# Node from the official image; the ffmpeg image's Ubuntu has a newer glibc.
COPY --from=node /usr/local/bin/node /usr/local/bin/node
WORKDIR /app
COPY --from=build /repo/apps/video-bridge/package.json ./
COPY --from=build /repo/apps/video-bridge/node_modules ./node_modules
COPY --from=build /repo/apps/video-bridge/dist ./dist
ENV NODE_ENV=production \
    VIDEO_BRIDGE_FFMPEG=/usr/local/bin/ffmpeg
# Encoding needs no privileges.
USER 65534:65534
EXPOSE 8890
ENTRYPOINT ["node", "dist/main.js"]
