# Production-ready web container. Two-stage: build the Vite bundle, then
# serve the static dist via nginx. The previous version started `vite dev`
# which is not production-safe (no compression, HMR, source-maps served).
#
# The API container also serves packages/web/dist when NODE_ENV=production,
# so an operator can either run this container OR disable it and let the API
# serve the SPA directly. Both paths produce the same built artifact.

# ── Stage 1: build ────────────────────────────────────────────────
FROM node:24-alpine AS builder
WORKDIR /app

# Subpath deployment is now a runtime concern — the bundle bakes in the
# sentinel `/__VIBE_BASE_PATH__/` and the web container's startup hook
# substitutes it from the VITE_BASE_PATH env var. See
# packages/web/vite.config.ts and docker-entrypoint.d/40-base-path.sh.
# (Removed: ARG/ENV VITE_BASE_URL — no longer needed at build time.)

# ADR 0XZ — two-line split-row entry forms with per-line tag picker.
# Baked in at build time; flip the compose build arg and rebuild `web`.
ARG VITE_ENTRY_FORMS_V2=true
ENV VITE_ENTRY_FORMS_V2=$VITE_ENTRY_FORMS_V2

# packages/shared is the engine's (kisaes-gl-engine submodule at engine/);
# it extends ../../tsconfig.base.json = engine/tsconfig.base.json.
COPY package.json package-lock.json* tsconfig.base.json ./
COPY engine/tsconfig.base.json ./engine/
COPY engine/packages/shared/package.json ./engine/packages/shared/
COPY packages/web/package.json ./packages/web/

RUN npm install --workspace=@kis-books/shared --workspace=@kis-books/web

COPY engine/packages/shared/ ./engine/packages/shared/
COPY packages/web/ ./packages/web/

RUN npm run build --workspace=@kis-books/shared
# CSP inline-script hash guard: the document CSP (packages/web/nginx/
# security-headers.conf) pins the static inline scripts in index.html by
# sha256. If a script is edited without updating the hash list in that conf,
# the build fails here so the CSP can never silently drift out of sync.
RUN node -e "const fs=require('fs'),c=require('crypto');const h=fs.readFileSync('packages/web/index.html','utf8');const got=[...h.matchAll(/<script>([\\s\\S]*?)<\\/script>/g)].map(x=>'sha256-'+c.createHash('sha256').update(x[1]).digest('base64'));const conf=fs.readFileSync('packages/web/nginx/security-headers.conf','utf8');const want=[...conf.matchAll(/'(sha256-[A-Za-z0-9+/=]+)'/g)].map(x=>x[1]);if(!got.length||JSON.stringify(got)!==JSON.stringify(want)){console.error('CSP inline-script hash drift.\\n got:',got,'\\nwant:',want,'\\nUpdate the sha256 list in packages/web/nginx/security-headers.conf.');process.exit(1)}console.log('[csp] inline-script hashes verified:',got.length)"
RUN npm run build --workspace=@kis-books/web

# ── Stage 2: serve ────────────────────────────────────────────────
FROM nginx:1.27-alpine

# OCI image labels — see docker/api/Dockerfile for rationale.
LABEL org.opencontainers.image.source="https://github.com/KisaesDevLab/Vibe-MyBooks" \
      org.opencontainers.image.url="https://github.com/KisaesDevLab/Vibe-MyBooks" \
      org.opencontainers.image.title="Vibe MyBooks Web" \
      org.opencontainers.image.description="Vibe MyBooks SPA served via nginx (built Vite bundle)" \
      org.opencontainers.image.vendor="Kisaes LLC" \
      org.opencontainers.image.licenses="PolyForm-Small-Business-1.0.0"

# Browser security headers (HSTS / XFO / nosniff / Referrer / Permissions /
# document CSP in Report-Only) for the SPA documents + assets served by nginx.
# Kept in a real file — see the comment at the top of it for why this must
# not be a shell-quoted `RUN printf`.
COPY packages/web/nginx/security-headers.conf /etc/nginx/security-headers.conf

# SPA fallback: unknown paths fall through to index.html so client-side
# routing works on refresh. /api, /oauth (except the consent page), /mcp
# and the OAuth discovery documents under /.well-known are proxied to the
# API service (docker-compose service name: `api`).
RUN printf 'server {\n  listen 5173;\n  server_name _;\n  root /usr/share/nginx/html;\n  index index.html;\n  gzip on;\n  # Precompressed .gz files (45-precompress.sh) are served as they are;\n  # anything else is compressed on the fly at level 5.\n  gzip_static on;\n  gzip_vary on;\n  gzip_comp_level 5;\n  gzip_min_length 1024;\n  gzip_types text/css application/javascript text/javascript application/json application/manifest+json image/svg+xml;\n  # The portal service worker must be revalidated, not cached for a year\n  # like any other .js: a stale worker keeps serving a stale portal to a\n  # returning client, which is invisible until they hard-refresh. Regex\n  # locations match in order, so this has to precede the asset block.\n  location ~* /(portal-sw[^/]*\\.js|portal-manifest\\.json)$ {\n    add_header Cache-Control "no-cache";\n    include /etc/nginx/security-headers.conf;\n    try_files $uri =404;\n  }\n  # Long-cache hashed assets, no-cache the HTML entry point so deploys take effect.\n  location ~* \\.(js|css|woff2?|ttf|eot|svg|png|jpg|jpeg|gif|webp|ico|wasm)$ {\n    expires 1y;\n    add_header Cache-Control "public, immutable";\n    include /etc/nginx/security-headers.conf;\n    try_files $uri =404;\n  }\n  # ES-module assets (pdf.js worker is shipped as .mjs). nginx 1.27 mime.types\n  # has no mjs entry, so without this it is served as application/octet-stream\n  # and, with nosniff, refused by new Worker(url, {type: module}).\n  location ~* \\.mjs$ {\n    default_type application/javascript;\n    types { application/javascript mjs; }\n    expires 1y;\n    add_header Cache-Control "public, immutable";\n    include /etc/nginx/security-headers.conf;\n    try_files $uri =404;\n  }\n  location / {\n    add_header Cache-Control "no-store";\n    include /etc/nginx/security-headers.conf;\n    try_files $uri /index.html;\n  }\n  # Restore/import endpoints carry whole backup bundles, not form uploads: an\n  # attachments-included .vmx is routinely hundreds of MB and may reach GBs.\n  # The API is built for that (disk-backed multer, streamed .vmx reader, 12g /\n  # 1g / 500m per-route caps), so nginx must not be the bottleneck — a 50m cap\n  # here 413s a disaster-recovery restore before it ever reaches the app. Let\n  # the app enforce its own per-route limits. Regex locations win over the\n  # /api/ prefix below, so only these paths are exempt.\n  location ~ ^/api/(setup/restore|v1/backup/restore|v1/tenant-export/import) {\n    proxy_pass http://api:3001;\n    proxy_set_header Host $host;\n    proxy_set_header X-Real-IP $remote_addr;\n    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;\n    proxy_set_header X-Forwarded-Proto $scheme;\n    client_max_body_size 12g;\n    # Stream the body straight to the API instead of spooling the whole\n    # bundle into nginx temp files first.\n    proxy_request_buffering off;\n    # A multi-GB restore is not a 60s request.\n    proxy_read_timeout 3600s;\n    proxy_send_timeout 3600s;\n  }\n  # Backups built and downloaded in one request: the API writes the whole\n  # backup before it answers, and a download can be GBs. Under the /api/\n  # block below, nginx gives up after 60 s and the page shows only a\n  # generic failure. (The DR bundle page now builds in the background and\n  # polls; this covers the tenant backup, downloads, and older clients.)\n  location ~ ^/api/v1/backup/(system|create|download/|remote/download/) {\n    proxy_pass http://api:3001;\n    proxy_set_header Host $host;\n    proxy_set_header X-Real-IP $remote_addr;\n    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;\n    proxy_set_header X-Forwarded-Proto $scheme;\n    client_max_body_size 1m;\n    # Hand a large download to the browser as it is read, not via nginx temp files.\n    proxy_buffering off;\n    proxy_read_timeout 3600s;\n    proxy_send_timeout 3600s;\n  }\n  # Delete client completely: a large client takes longer than the 60 s below,\n  # and a cut-off answer would read as a failure after the client is gone.\n  location ~ ^/api/v1/admin/tenants/[^/]+$ {\n    proxy_pass http://api:3001;\n    proxy_set_header Host $host;\n    proxy_set_header X-Real-IP $remote_addr;\n    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;\n    proxy_set_header X-Forwarded-Proto $scheme;\n    client_max_body_size 1m;\n    proxy_read_timeout 600s;\n  }\n  location /api/ {\n    proxy_pass http://api:3001;\n    proxy_set_header Host $host;\n    proxy_set_header X-Real-IP $remote_addr;\n    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;\n    proxy_set_header X-Forwarded-Proto $scheme;\n    client_max_body_size 50m;\n  }\n  # Peer screen share WebSocket gateway. nginx drops the Upgrade/Connection\n  # hop-by-hop headers unless forwarded explicitly; a share session is\n  # long-lived, so the read timeout must exceed the 60-minute session TTL.\n  location /ws/ {\n    proxy_pass http://api:3001;\n    proxy_http_version 1.1;\n    proxy_set_header Upgrade $http_upgrade;\n    proxy_set_header Connection "upgrade";\n    proxy_set_header Host $host;\n    proxy_set_header X-Real-IP $remote_addr;\n    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;\n    proxy_set_header X-Forwarded-Proto $scheme;\n    proxy_read_timeout 3900s;\n    proxy_send_timeout 3900s;\n  }\n  # The OAuth consent screen is a page of the app; every other /oauth/\n  # path is the API (authorize, token, register, revoke, apps).\n  location = /oauth/consent {\n    add_header Cache-Control "no-store";\n    include /etc/nginx/security-headers.conf;\n    try_files /index.html =404;\n  }\n  location /oauth/ {\n    proxy_pass http://api:3001;\n    proxy_set_header Host $host;\n    proxy_set_header X-Real-IP $remote_addr;\n    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;\n    proxy_set_header X-Forwarded-Proto $scheme;\n  }\n  # MCP endpoint (AI assistants) and the discovery documents an MCP client\n  # reads before signing in. Without these the SPA fallback answers them.\n  location = /mcp {\n    proxy_pass http://api:3001;\n    proxy_set_header Host $host;\n    proxy_set_header X-Real-IP $remote_addr;\n    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;\n    proxy_set_header X-Forwarded-Proto $scheme;\n    client_max_body_size 1m;\n    # A report over a long period can take a while to build.\n    proxy_read_timeout 300s;\n  }\n  location /.well-known/oauth- {\n    proxy_pass http://api:3001;\n    proxy_set_header Host $host;\n    proxy_set_header X-Real-IP $remote_addr;\n    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;\n    proxy_set_header X-Forwarded-Proto $scheme;\n  }\n  location = /.well-known/openid-configuration {\n    proxy_pass http://api:3001;\n    proxy_set_header Host $host;\n    proxy_set_header X-Real-IP $remote_addr;\n    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;\n    proxy_set_header X-Forwarded-Proto $scheme;\n  }\n}\n' > /etc/nginx/conf.d/default.conf

COPY --from=builder /app/packages/web/dist /usr/share/nginx/html

# Runtime base-path substitution — runs before nginx (the upstream
# /docker-entrypoint.sh executes everything in /docker-entrypoint.d/ in
# numerical order). VITE_BASE_PATH defaults to '/' if unset.
COPY packages/web/docker-entrypoint.d/40-base-path.sh /docker-entrypoint.d/40-base-path.sh
# Then precompress the rewritten assets for gzip_static.
COPY packages/web/docker-entrypoint.d/45-precompress.sh /docker-entrypoint.d/45-precompress.sh
RUN sed -i 's/\r$//' /docker-entrypoint.d/40-base-path.sh /docker-entrypoint.d/45-precompress.sh \
  && chmod +x /docker-entrypoint.d/40-base-path.sh /docker-entrypoint.d/45-precompress.sh

EXPOSE 5173

CMD ["nginx", "-g", "daemon off;"]
