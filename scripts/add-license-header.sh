#!/bin/bash
# Copyright 2026 Kisaes LLC
# Licensed under the VibeMyFirm Community License 1.0.
# See LICENSE.md for terms.
#
# scripts/add-license-header.sh
# Adds the VibeMyFirm Community License header to source files that are
# missing it, and rewrites the old PolyForm Small Business header in place.

HEADER_PATTERN="Licensed under the VibeMyFirm Community License"
# Files written before the licence change (v0.9.241 and earlier) carry the
# PolyForm Small Business header. Those are rewritten in place, not given a
# second header, so a branch cut before the change converts cleanly.
OLD_HEADER_PATTERN="Licensed under the PolyForm Small Business License"
HEADER_SLASH='// Copyright 2026 Kisaes LLC
// Licensed under the VibeMyFirm Community License 1.0.
// See LICENSE.md for terms.
'
HEADER_DASH='-- Copyright 2026 Kisaes LLC
-- Licensed under the VibeMyFirm Community License 1.0.
-- See LICENSE.md for terms.
'
HEADER_HASH='# Copyright 2026 Kisaes LLC
# Licensed under the VibeMyFirm Community License 1.0.
# See LICENSE.md for terms.
'
# ext:comment-style pairs
declare -A EXT_STYLE=(
  [ts]="slash" [tsx]="slash" [js]="slash" [jsx]="slash" [mjs]="slash" [cjs]="slash"
  [sql]="dash"
  [sh]="hash" [py]="hash"
)
EXCLUDE_DIRS=("node_modules" ".git" "dist" "build" ".next" "coverage" ".vite")
ADDED=0

EXCLUDE_ARGS=""
for dir in "${EXCLUDE_DIRS[@]}"; do
  EXCLUDE_ARGS="$EXCLUDE_ARGS -not -path '*/$dir/*'"
done

pick_header() {
  case "$1" in
    slash) printf '%s' "$HEADER_SLASH" ;;
    dash)  printf '%s' "$HEADER_DASH" ;;
    hash)  printf '%s' "$HEADER_HASH" ;;
  esac
}

# Roots to scan. `packages` is the bulk; `scripts` and `e2e` are also
# part of the source tree per CLAUDE.md rule #27 — the earlier script
# only covered packages/, leaving 19 files uncovered for months.
SCAN_ROOTS=(packages scripts e2e)

for ext in "${!EXT_STYLE[@]}"; do
  style="${EXT_STYLE[$ext]}"
  HEADER=$(pick_header "$style")
  for root in "${SCAN_ROOTS[@]}"; do
    [[ -d "$root" ]] || continue
    while IFS= read -r file; do
      if head -6 "$file" | grep -q "$OLD_HEADER_PATTERN"; then
        perl -i -pe 'if ($. <= 6) { s/Licensed under the PolyForm Small Business License 1\.0\.0\./Licensed under the VibeMyFirm Community License 1.0./; s/Free for small businesses; see LICENSE for terms\./See LICENSE.md for terms./ } close ARGV if eof' "$file"
        echo "Rewrote header: $file"
        ADDED=$((ADDED + 1))
      elif ! head -5 "$file" | grep -q "$HEADER_PATTERN"; then
        if [[ "$style" == "hash" ]] && head -1 "$file" | grep -q "^#!"; then
          # Preserve shebang; insert header after line 1
          shebang=$(head -1 "$file")
          rest=$(tail -n +2 "$file")
          { echo "$shebang"; echo "$HEADER"; echo "$rest"; } > "$file.tmp" && mv "$file.tmp" "$file"
        else
          { echo "$HEADER"; cat "$file"; } > "$file.tmp" && mv "$file.tmp" "$file"
        fi
        echo "Added header: $file"
        ADDED=$((ADDED + 1))
      fi
    done < <(eval "find $root -name '*.$ext' $EXCLUDE_ARGS -type f")
  done
done

if [ $ADDED -eq 0 ]; then
  echo "All source files already have license headers."
else
  echo ""
  echo "Added or rewrote headers in $ADDED file(s)."
fi
