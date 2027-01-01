# To use this Dockerfile, you have to set output: 'standalone' in your next.config.mjs file.
# From https://github.com/vercel/next.js/blob/canary/examples/with-docker/Dockerfile
FROM node:24.24-alpine AS base

# libc6-compat for native libs. sharp needs no system libvips: it ships its own in the
# prebuilt @img/sharp-libvips-linuxmusl-x64 package.
RUN apk add --no-cache libc6-compat

# Install dependencies only when needed
FROM base AS deps
WORKDIR /app

ENV BUILD_TARGET=production
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
COPY patches ./patches

RUN corepack enable pnpm && pnpm install --frozen-lockfile


# DB-IP's IP to Country Lite, which names the country of a login in the audit log. CC BY 4.0, a new
# file every month: each build takes the current one, or last month's early on the first. A build
# without it still succeeds, and logins are then from an unknown place. GEOIP_FETCH_ID differs per
# CI run, so the layer cache never keeps an old file or a failed download beyond one build.
FROM base AS geoip
ARG GEOIP_FETCH_ID=local
RUN echo "GeoIP fetch ${GEOIP_FETCH_ID}" && apk add --no-cache curl && mkdir /geoip && \
  for month in "$(date -u +%Y-%m)" "$(date -u -d "@$(($(date -u +%s) - 15 * 86400))" +%Y-%m)"; do \
  curl -fsSL --max-time 120 "https://download.db-ip.com/free/dbip-country-lite-${month}.mmdb.gz" \
  | gunzip > /geoip/dbip-country-lite.mmdb && break; \
  done; \
  [ -s /geoip/dbip-country-lite.mmdb ] || rm -f /geoip/dbip-country-lite.mmdb


# Rebuild the source code only when needed. Building on top of deps rather than copying its
# node_modules over saves a copy of the whole tree, which is several hundred thousand files.
FROM deps AS builder

ARG NEXT_PUBLIC_APP_HOST_URL=https://conveniat27.ch
ARG NEXT_PUBLIC_POSTHOG_KEY
ARG NEXT_PUBLIC_POSTHOG_HOST=https://eu.i.posthog.com

# set vapid public key, this must be available at build time
ARG NEXT_PUBLIC_VAPID_PUBLIC_KEY
ENV NEXT_PUBLIC_VAPID_PUBLIC_KEY=${NEXT_PUBLIC_VAPID_PUBLIC_KEY}
ENV NEXT_PUBLIC_POSTHOG_HOST=${NEXT_PUBLIC_POSTHOG_HOST}
ENV NEXT_PUBLIC_POSTHOG_KEY=${NEXT_PUBLIC_POSTHOG_KEY}
ARG POSTHOG_API_KEY
ARG POSTHOG_PROJECT_ID

# Locales this deployment serves, as a comma separated list (e.g. `de,fr`). Empty means all
# locales, which is what conveniat27 ships; konekta builds pass `de,fr` to drop English.
# This must be available at build time: it is inlined into the client bundle.
ARG NEXT_PUBLIC_ENABLED_LOCALES
ENV NEXT_PUBLIC_ENABLED_LOCALES=${NEXT_PUBLIC_ENABLED_LOCALES}

# Base URL of the Cevi.DB web UI, used to link a bill-participant row back to its
# participation. Like every NEXT_PUBLIC_ value it is inlined into the client bundle at
# build time, so setting it only in the deployment environment has no effect: the admin
# reads it from the bundle, where it would be `undefined`.
ARG NEXT_PUBLIC_HITOBITO_API_URL=https://db.cevi.ch
ENV NEXT_PUBLIC_HITOBITO_API_URL=${NEXT_PUBLIC_HITOBITO_API_URL}

# The app in the stores, offered to a browser on the app pages. Inlined at build time like the
# rest. konekta's own Dockerfile sets neither, so it offers no app.
ARG NEXT_PUBLIC_APP_STORE_URL=https://apps.apple.com/ch/app/conveniat-27/id6817359538
ENV NEXT_PUBLIC_APP_STORE_URL=${NEXT_PUBLIC_APP_STORE_URL}
ARG NEXT_PUBLIC_PLAY_STORE_URL=https://play.google.com/store/apps/details?id=ch.cevi.conveniat27.conveniat27app
ENV NEXT_PUBLIC_PLAY_STORE_URL=${NEXT_PUBLIC_PLAY_STORE_URL}

# The number of the Einsatzzentrale for a phone that never loaded the alert settings of the CMS.
# Inlined at build time, also into the service worker. Unset means such a phone shows 112.
ARG NEXT_PUBLIC_EMERGENCY_PHONE_NUMBER
ENV NEXT_PUBLIC_EMERGENCY_PHONE_NUMBER=${NEXT_PUBLIC_EMERGENCY_PHONE_NUMBER}

# The website's menu, `top-nav` or `side-nav`. Prerendered into every page's shell, so it is a
# build value. Unset means `top-nav`; konekta passes `side-nav`.
ARG NEXT_PUBLIC_NAVIGATION_MODE
ENV NEXT_PUBLIC_NAVIGATION_MODE=${NEXT_PUBLIC_NAVIGATION_MODE}

COPY . .

# Copy the dev icons for the dev build
# if NEXT_PUBLIC_APP_HOST_URL is not set to conveniat27.ch
RUN \
  if [ "${NEXT_PUBLIC_APP_HOST_URL}" != "https://conveniat27.ch" ]; then \
  cp /app/public/dev-icons/* /app/public/; \
  fi

# Build identity for src/build.ts. The workflows pass these; a local build falls back to .git.
ARG BUILD_GIT_HASH
ARG BUILD_GIT_REF
RUN sh create_build_info.sh

# generate prisma client
RUN pnpm exec prisma generate --no-hints

RUN pnpm run build

# Ensure fallback cache directory exists so copy commands don't fail if empty
RUN mkdir -p .next/cache/fs-fallback

# Production image, copy all the files and run next
FROM base AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV HOSTNAME="0.0.0.0"
ENV PORT=3000
ENV NEXT_TELEMETRY_DISABLED=1
ENV TZ="Europe/Zurich"
# The app registers its own SIGTERM handler (src/lib/server-shutdown.ts), which stops
# the listener, drains the chat SSE streams over a window, flushes the telemetry and
# exits. This keeps Next.js from registering its own handler, which would exit the
# process as soon as server.close() completes - before the drain and the flush ran.
# A deployment that does not set it loses both. See #2794 and #2218.
ENV NEXT_MANUAL_SIG_HANDLE=true

# curl for the healthcheck, poppler-utils for pdftocairo in the PDF thumbnail task
RUN apk add --no-cache curl poppler-utils

# The .next directory must be writable for the prerender cache
RUN addgroup --system --gid 1001 nodejs && \
  adduser --system --uid 1001 nextjs && \
  mkdir .next && \
  chown nextjs:nodejs .next

# Automatically leverage output traces to reduce image size
# https://nextjs.org/docs/advanced-features/output-file-tracing
COPY --from=builder --chown=nextjs:nodejs /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static

# copy the fallback cache containing pre-build / static assets
COPY --from=builder --chown=nextjs:nodejs /app/.next/cache/fs-fallback ./.next/cache/fs-fallback

COPY --from=geoip --chown=nextjs:nodejs /geoip ./geoip
COPY --chown=nextjs:nodejs docker/entrypoint.sh ./entrypoint.sh

USER nextjs

EXPOSE 3000

# server.js is created by next build from the standalone output
# https://nextjs.org/docs/pages/api-reference/next-config-js/output
# The entrypoint copies this build's static assets into the mounted cumulative directory first.
CMD ["./entrypoint.sh"]
