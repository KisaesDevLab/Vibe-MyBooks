# Stages:
#   base     OS packages, runtime user, entrypoint. No app code.
#   source   base + dependencies + TypeScript source. This is what
#            docker-compose.dev.yml targets (it mounts source over it and
#            runs tsc/tsx watch).
#   compile  source, with every .ts turned into minified .js in place
#            (docker/api/compile-runtime.mjs).
#   runtime  base + the compiled /app. The published image. It holds no
#            TypeScript source, tests, fixtures or source maps; the source
#            only ever existed in the discarded stages above, so it is not
#            in any layer of this one either.
FROM node:24-alpine AS base

# OCI image labels. metadata-action injects matching labels at build time
# in CI (which override these), but keeping them in the Dockerfile means
# `docker build .` locally — and any consumer that bypasses metadata-action
# — still gets meaningful values. `org.opencontainers.image.version` is
# injected by metadata-action only and is intentionally absent here.
LABEL org.opencontainers.image.source="https://github.com/KisaesDevLab/Vibe-MyBooks" \
      org.opencontainers.image.url="https://github.com/KisaesDevLab/Vibe-MyBooks" \
      org.opencontainers.image.title="Vibe MyBooks API" \
      org.opencontainers.image.description="Vibe MyBooks REST API and BullMQ worker (same image, different CMD)" \
      org.opencontainers.image.vendor="Kisaes LLC" \
      org.opencontainers.image.licenses="PolyForm-Small-Business-1.0.0"

WORKDIR /app

# This Dockerfile builds a single image used by both the `api` and `worker`
# services. The image therefore needs the shared, api, AND worker workspaces
# installed. Each service overrides the CMD in docker-compose.yml to pick
# which entry point to run.

# Chromium for Puppeteer (PDF generation: invoices, checks, reports).
# Puppeteer's bundled Chromium is built for glibc and won't run on alpine
# (musl libc). Install Chromium from apk and tell Puppeteer to use it
# instead of downloading its own. The font packages are required for
# Chromium to render text — without them PDFs render as empty boxes.
#
# poppler-utils provides `pdftoppm`, used by the document-extraction
# worker (services/extraction/pdf-render.service.ts) to rasterize PDF
# pages to PNGs for the local Qwen vision model. Both the `api` and
# `worker` services build from this image, so it ships in both even
# though only the worker's doc-render processor invokes it.
RUN apk add --no-cache \
    chromium \
    nss \
    freetype \
    freetype-dev \
    harfbuzz \
    ca-certificates \
    ttf-freefont \
    font-noto-emoji \
    poppler-utils \
    su-exec
ENV PUPPETEER_SKIP_DOWNLOAD=true \
    PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium-browser

# Create the non-root runtime user. The same UID/GID 1001 as the
# production image (root Dockerfile) so a host bind-mount of ./data works
# for both.
RUN addgroup -g 1001 -S app && adduser -S -u 1001 -G app app \
  && mkdir -p /data/uploads /data/backups /data/config /data/generated \
  && chown -R app:app /app /data

# Install the shared entrypoint that normalizes the bind-mounted /data
# volume to UID 1001 before dropping privileges. Same script the prod
# Dockerfile uses, so dev + prod behave identically on first boot.
COPY scripts/docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh
RUN sed -i 's/\r$//' /usr/local/bin/docker-entrypoint.sh \
  && chmod 0755 /usr/local/bin/docker-entrypoint.sh

EXPOSE 3001

# Entry runs as root to chown /data, then su-exec's down to `app`.
# Do NOT add `USER app` — the entrypoint handles privilege drop.
ENTRYPOINT ["/usr/local/bin/docker-entrypoint.sh"]

# ── source: dependencies + TypeScript (dev target) ────────────────
FROM base AS source

# Copy root workspace files. The engine (packages api + shared) is the
# kisaes-gl-engine git submodule at engine/; build from a checkout made
# with `--recurse-submodules`. The engine packages extend
# ../../tsconfig.base.json, i.e. the engine's own engine/tsconfig.base.json.
COPY package.json package-lock.json* tsconfig.base.json .npmrc ./
COPY engine/tsconfig.base.json ./engine/
COPY engine/packages/shared/package.json ./engine/packages/shared/
COPY engine/packages/api/package.json ./engine/packages/api/
COPY packages/worker/package.json ./packages/worker/
COPY packages/sso/package.json ./packages/sso/

# Install dependencies for the four workspaces. PUPPETEER_SKIP_DOWNLOAD
# (set above) prevents npm install from pulling the broken-on-alpine
# bundled Chromium.
#
# packages/sso needs @kisaesdevlab/vibe-auth from GitHub Packages, which
# wants a token even for reads (.npmrc maps the scope). The token arrives
# as a BuildKit secret and goes into a throwaway user npmrc that never
# lands in a layer:
#   docker build --secret id=NODE_AUTH_TOKEN,env=NODE_AUTH_TOKEN ...
RUN --mount=type=secret,id=NODE_AUTH_TOKEN,required=true \
    printf '//npm.pkg.github.com/:_authToken=%s\n' "$(cat /run/secrets/NODE_AUTH_TOKEN)" > /root/.npmrc \
 && npm install \
    --workspace=@kis-books/shared \
    --workspace=@kis-books/api \
    --workspace=@kis-books/worker \
    --workspace=@kis-books/sso \
 && rm -f /root/.npmrc

# Copy source
COPY engine/packages/shared/ ./engine/packages/shared/
COPY engine/packages/api/ ./engine/packages/api/
COPY packages/worker/ ./packages/worker/
COPY packages/sso/ ./packages/sso/

# Compatibility paths: /app/packages/{api,shared} -> the engine. Published
# commands (appliance manifest and compose files: `npx tsx
# packages/api/src/migrate.ts`; operator runbooks) and consoles that pair a
# newer manifest with an older image keep working unchanged. Node resolves
# the real path, so import.meta.url and node_modules lookup are as before.
RUN mkdir -p packages \
  && ln -s ../engine/packages/api packages/api \
  && ln -s ../engine/packages/shared packages/shared

# Operator CLI scripts (reset-sentinel, recover-env, verify-installation,
# disable-2fa, reset-admin-password, …). They import from
# ../engine/packages/api/src/*, which this image ships, so
# `docker compose exec api npx tsx scripts/<name>.ts` works as documented.
# Without this COPY every recovery runbook command failed with "Cannot find
# module" on the published image.
COPY scripts/ ./scripts/

# Build shared package
RUN npm run build --workspace=@kis-books/shared \
  && chown -R app:app /app

# The dev target runs the TypeScript under tsx.
CMD ["npx", "tsx", "packages/sso/src/server.ts"]

# ── compile: .ts -> minified .js in place ─────────────────────────
FROM source AS compile
# Run from /app so the script's `esbuild` import resolves against
# /app/node_modules (esbuild comes in with tsx).
COPY docker/api/compile-runtime.mjs ./compile-runtime.mjs
RUN node compile-runtime.mjs /app && rm compile-runtime.mjs

# ── runtime: the published image ──────────────────────────────────
FROM base AS runtime
COPY --from=compile --chown=app:app /app /app

# What this image was built from, readable without the registry: the release
# version and the engine (engine/ submodule) commit. Set by the publish
# workflow; a local `docker build .` shows dev / unknown. Declared last so
# they never invalidate the layers above.
ARG VERSION=dev
ARG ENGINE_COMMIT=unknown
ENV VIBE_MYBOOKS_BUILD_VERSION=$VERSION
ENV VIBE_MYBOOKS_ENGINE_COMMIT=$ENGINE_COMMIT
LABEL com.kisaes.vibe-mybooks.engine-revision=$ENGINE_COMMIT

# packages/sso registers single sign-on (Vibe Auth) when the Appliance
# configured it, then starts the engine (bootstrap) unchanged. Still under
# tsx, so module loading (JSON and CommonJS imports) behaves as from
# source; server.ts is a stub that forwards to the compiled
# server.compiled.js. The same stubs keep `npx tsx packages/api/src/migrate.ts`,
# `npx tsx packages/worker/src/index.ts` and `npx tsx scripts/<name>.ts`
# working for the appliance, the compose files and the runbooks.
CMD ["npx", "tsx", "packages/sso/src/server.ts"]
