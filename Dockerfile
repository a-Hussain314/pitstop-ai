# Image for the PHONE AGENT only (src/agent/phone-agent.mts), deployed to LiveKit Cloud
# with `lk agent create` / `lk agent deploy`. The Next.js app is NOT in here: it runs on Vercel.
# LiveKit Cloud needs a glibc-based image (Debian/Ubuntu); Alpine (musl) is not supported.
FROM node:22-slim

WORKDIR /app

# HTTPS to LiveKit, Gemini and our Vercel API needs the CA certificates
RUN apt-get update \
  && apt-get install -y --no-install-recommends ca-certificates \
  && rm -rf /var/lib/apt/lists/*

# Dependencies first (cached layer). Full install: the agent runs TypeScript directly with tsx,
# which is a devDependency. The lockfile has LiveKit's native binaries for linux-x64 too.
COPY package.json package-lock.json ./
RUN npm ci --include=dev

# The whole src folder (simplest: the agent imports shared code from src/server/ai). Website and
# database code come along but never run here: the agent imports none of it and has no DATABASE_URL.
COPY tsconfig.json ./
COPY src ./src

# Model files some LiveKit plugins need at runtime, downloaded once at build time
RUN npx livekit-agents download-files

# Run as the unprivileged "node" user from the base image
USER node

# Secrets (GOOGLE_API_KEY, AGENT_SECRET, PITSTOP_API_URL) are injected by LiveKit Cloud as env vars
CMD ["npx", "tsx", "src/agent/phone-agent.mts", "start"]
