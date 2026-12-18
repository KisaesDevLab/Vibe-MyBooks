#!/bin/sh
# Copyright 2026 Kisaes LLC
# Licensed under the PolyForm Small Business License 1.0.0.
# Free for small businesses; see LICENSE for terms.
#
# Vibe MyBooks web container: precompress the SPA's text assets so nginx
# serves them with gzip_static (compressed once, at -9) instead of
# compressing every response on the fly. Runs after 40-base-path.sh, which
# rewrites the files in place; compressing in the image build would ship
# .gz copies that still carry the placeholder. A .gz is written only when
# it is smaller, and rewritten on every start so it always matches.

set -eu

root=/usr/share/nginx/html
find "$root" -type f \
  \( -name '*.js' -o -name '*.mjs' -o -name '*.css' -o -name '*.html' -o -name '*.json' -o -name '*.svg' -o -name '*.map' \) \
  -size +1k | while IFS= read -r f; do
  gzip -9 -c "$f" > "$f.gz.tmp"
  if [ "$(wc -c < "$f.gz.tmp")" -lt "$(wc -c < "$f")" ]; then
    mv "$f.gz.tmp" "$f.gz"
    # Same modification time as the original: gzip_static and the browser
    # cache see one version of the file.
    touch -r "$f" "$f.gz"
  else
    rm -f "$f.gz.tmp" "$f.gz"
  fi
done
echo "[web-entrypoint] precompressed text assets under $root"
