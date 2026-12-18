#!/usr/bin/env bash
# Copyright 2026 Kisaes LLC
# Licensed under the PolyForm Small Business License 1.0.0.
# Free for small businesses; see LICENSE for terms.

# Puts the walkthrough database back to snapshot-firm.dump (run before each area).
set -euo pipefail
cd "$(dirname "$0")"
docker compose -f stack.yml stop api worker >/dev/null
docker compose -f stack.yml exec -T db psql -U kisbooks -d postgres -qc "drop database kisbooks with (force)" -c "create database kisbooks owner kisbooks"
docker compose -f stack.yml exec -T db pg_restore -U kisbooks -d kisbooks --no-owner < snapshot-firm.dump
# Until engine #142 (migration 0301) is in the pin: the 1099 W-9 check uses the year's
# threshold, so the old fixed 600 default is removed here. Harmless once 0301 has run.
docker compose -f stack.yml exec -T db psql -U kisbooks -d kisbooks -qc "update check_registry set default_params = default_params - 'thresholdAmount' where check_key = 'vendor_1099_threshold_no_w9' and default_params ->> 'thresholdAmount' = '600'"
docker compose -f stack.yml start api worker >/dev/null
for i in $(seq 1 60); do
  curl -s http://127.0.0.1:3913/health | grep -q '"status":"ok"' && {
    # Tax codes are global reference data a system administrator imports once (Trial Balance).
    MSYS_NO_PATHCONV=1 docker exec walkthrough-api-1 sh -c 'cd /app/engine && npm run seed:tax-codes -w @kis-books/api -- 2025' >/dev/null 2>&1 || echo "tax code seed failed" >&2
    docker compose -f stack.yml restart web >/dev/null; echo restored; exit 0; }
  sleep 2
done
echo "api not healthy" >&2; exit 1
