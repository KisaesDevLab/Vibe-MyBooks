#!/bin/bash
# Copyright 2026 Kisaes LLC
# Licensed under the PolyForm Small Business License 1.0.0.
# Free for small businesses; see LICENSE for terms.
# Vibe MyBooks Database Backup Script
# Usage: ./scripts/backup.sh
# Can be called from within Docker container or host

set -euo pipefail

BACKUP_DIR="${BACKUP_DIR:-/data/backups}"
DATABASE_URL="${DATABASE_URL:-postgresql://kisbooks:kisbooks@db:5432/kisbooks}"
BACKUP_ENCRYPTION_KEY="${BACKUP_ENCRYPTION_KEY:-}"
RETENTION_DAYS="${RETENTION_DAYS:-30}"

TIMESTAMP=$(date -u +"%Y-%m-%dT%H%M%SZ")
# Custom format (-Fc), compressed: a fraction of the plain SQL size, and
# pg_restore can restore single tables. Restore with:
#   pg_restore --no-owner --no-privileges -d "$DATABASE_URL" <file>.dump
FILENAME="kis-books-backup-${TIMESTAMP}.dump"
ENCRYPTED_FILENAME="${FILENAME}.gpg"

mkdir -p "${BACKUP_DIR}"

echo "=== Vibe MyBooks Backup ==="
echo "Timestamp: ${TIMESTAMP}"
echo "Backup dir: ${BACKUP_DIR}"

# Dump database
echo "Running pg_dump..."
pg_dump "${DATABASE_URL}" --no-owner --no-privileges -Fc -Z6 -f "${BACKUP_DIR}/${FILENAME}"
echo "Dump complete: $(du -h "${BACKUP_DIR}/${FILENAME}" | cut -f1)"

# Encrypt if key is provided
if [ -n "${BACKUP_ENCRYPTION_KEY}" ]; then
  echo "Encrypting backup..."
  # Passphrase via fd 3 (not argv): argv is world-readable in `ps` for the
  # duration of the encryption.
  gpg --batch --yes --symmetric --cipher-algo AES256 \
    --pinentry-mode loopback --passphrase-fd 3 \
    --output "${BACKUP_DIR}/${ENCRYPTED_FILENAME}" \
    "${BACKUP_DIR}/${FILENAME}" 3< <(printf '%s' "${BACKUP_ENCRYPTION_KEY}")
  rm "${BACKUP_DIR}/${FILENAME}"
  echo "Encrypted: ${ENCRYPTED_FILENAME}"
else
  echo "WARNING: No BACKUP_ENCRYPTION_KEY set. Backup is NOT encrypted."
  ENCRYPTED_FILENAME="${FILENAME}"
fi

# Retention cleanup
echo "Cleaning up backups older than ${RETENTION_DAYS} days..."
# Only this script's own files, only at the top level: the app writes its
# tenant backups (kis-books-backup-*.vmb/.vmx) into subfolders of the same
# directory with their own retention, which this must not touch.
find "${BACKUP_DIR}" -maxdepth 1 -type f \( -name "kis-books-backup-*.sql" -o -name "kis-books-backup-*.sql.gpg" \
  -o -name "kis-books-backup-*.dump" -o -name "kis-books-backup-*.dump.gpg" \) \
  -mtime +"${RETENTION_DAYS}" -delete 2>/dev/null || true
REMAINING=$(find "${BACKUP_DIR}" -maxdepth 1 -type f \( -name "kis-books-backup-*.sql*" -o -name "kis-books-backup-*.dump*" \) | wc -l)
echo "Backups retained: ${REMAINING}"

echo "=== Backup Complete ==="
echo "File: ${BACKUP_DIR}/${ENCRYPTED_FILENAME}"
