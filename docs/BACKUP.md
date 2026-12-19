# Vibe MyBooks — Backup & Restore

## Rebuilding everything on a new server

You need three things that are **not** on the old server. Print them once under
**Admin → Installation Security → Print recovery sheet** and keep the sheet
outside the office:

1. the **backup passphrase**,
2. the **recovery key** (`RKVMB-…`),
3. the **off-site storage**: endpoint, bucket, key ID and application key.

Then, on the new server:

1. Install the same version of Vibe MyBooks or a newer one, and open its address.
2. In the setup wizard choose **Restore from backup → From Backblaze B2**.
3. Enter the bucket details and list the backups.
4. Pick the newest one marked **Full system**. *Database only* has no documents;
   *One company* has neither the other companies nor the users. A backup with a
   missing file is listed but cannot be chosen.
5. Enter the passphrase and the recovery key and start. Leave the page open; a
   large backup can take hours.
6. Read the report. Anything that did not come back is named there.
7. Put back the `.env` settings it lists, save the **new** recovery key, and
   sign in with your usual password.

| What | Comes back |
|---|---|
| All companies, users, passwords, books, settings | yes, read back and compared with the backup |
| Receipts, statements, logos, signatures, issued reports | yes, from a **Full system** backup |
| Stored bank, e-mail, SMS, AI and storage credentials, authenticator sign-in | yes, with the recovery key |
| Settings typed into `.env` | shown in the report, for you to put back |
| Database password, server encryption keys | the new server keeps its own |
| Signed-in sessions, one-time codes | no; everyone signs in again |

Work done after the last full backup is not in it. Choose the schedule with that in mind.

## Knowing that it works

**Admin → Installation Security → Could you rebuild this server today?** lists
what is missing: no off-site storage, backups that are too old or cannot run, a
recovery key nobody has checked, documents still waiting for their storage. The
admin start page shows the same problems until they are solved.

**Practice restore**, in the same place, downloads the newest full backup from
the off-site storage, restores it into a temporary database, reads every record
and document back, tries the recovery key, and removes the database again. The
live books are not touched. Run it after setting up the storage and every few
months. It needs free disk space for a second copy of the database and the
backup, and a database user that may create databases (the standard install's can).

## How backups are kept safe

- Each file is sent off-site with its checksum, looked up there afterwards, and
  only then recorded. A failed upload is tried again at once, and then every hour.
- The newest complete full backup is never deleted, on this server or
  off-site, whatever the retention settings say. This includes the last
  backup of a company you have deleted; remove it by hand if it must go.
- A backup that had to leave out a document, or did not reach the off-site
  storage, is shown as **partial** in the backup history, with the reason.
- Documents are limited only by the free disk space (1 GB is kept free).
  `BACKUP_MAX_ATTACHMENT_BYTES` sets a lower limit.

## Backup Formats

Vibe MyBooks supports two backup formats:

| Format | Extension | Encryption | Portability |
|--------|-----------|------------|-------------|
| **System package** | `.vmx` | AES-256-GCM per entry, key from user passphrase (PBKDF2) | Restorable on any Vibe MyBooks instance; includes attachment files |
| **Portable (DB-only)** | `.vmb` | AES-256-GCM with user passphrase (PBKDF2) | Restorable on any Vibe MyBooks instance; database rows only |
| **Legacy** | `.kbk` | AES-256-GCM with server `BACKUP_ENCRYPTION_KEY` | Requires the same server encryption key |

The disaster-recovery bundle (**Admin → Installation Security → Build DR bundle**) is a `.vmx` system package: all tenants, users, configuration, attachment files, and the installation recovery files.

The bundle builds in the background: building every company and attachment takes minutes, longer than a proxy holds one request open (nginx 60 s by default, Cloudflare 100 s). The page shows the build in progress, then a download button for each file; a large bundle comes as several `.partNNofMM.vmx` files and a restore needs all of them. You can leave the page while it builds, and one bundle builds at a time. API: `POST /api/v1/backup/system/bundle-jobs` starts it, `GET /api/v1/backup/system/bundle-jobs/:jobId` reports it (the job is its `dr_bundle` row in the backup run log), and each file downloads from `GET /api/v1/backup/system/parts/:fileName`. The web image's nginx also gives the backup build and download routes a one-hour timeout.

### What a system bundle contains (format `kis-books-system-v2`)

The system bundle is **complete by construction**: every table in the database
is exported unless it appears on a short, explicit exclusion list, and a unit
test (`backup-table-plan.test.ts`) fails the build if a new table is neither
exported nor consciously excluded.

- **Per-tenant data** — every table with a `tenant_id` column, per tenant.
- **Global data** (`global_tables` section) — every other table whole:
  Plaid configuration and item access tokens, SMS/2FA provider settings, AI
  provider configuration, SMTP settings, firm integrations, OAuth grants,
  passkeys, budget lines/periods, reconciliation lines, payroll import rows,
  report pack items, global bank rules (`tenant_id IS NULL`), and so on.
- **Credentials are included verbatim.** Encrypted credential columns
  (`*_encrypted`) travel as stored; they decrypt on the restored server as
  long as it has the original `PLAID_ENCRYPTION_KEY` (recovered via
  `/data/.env.recovery` + your recovery key). The bundle itself is
  passphrase-encrypted (PBKDF2 + AES-256-GCM), so possession of the file
  alone reveals nothing. The post-restore checklist tries every stored
  credential and warns if the encryption key doesn't match.
- **Files beyond receipts** — the bundle packages every upload category:
  receipt/document attachments, bank-statement extraction sources, portal
  receipt and Q&A uploads, payroll import files, generated and issued report
  PDFs, and every other file in the upload folder (logos, for example).
- **Settings from `.env`**: the optional ones (e-mail, Plaid, tunnel, limits…),
  to be shown after a restore. Server encryption keys are only in the recovery
  file, which needs the recovery key.
- **Excluded (deliberately):** short-TTL security tokens only — active login
  sessions, one-time OTP codes, magic links, portal session tokens, password
  reset tokens, OAuth authorization codes. Users simply sign in again after a
  restore. Each exclusion is documented in
  `engine/packages/api/src/services/backup-table-plan.ts`.

**Compatibility:** v1 bundles (`kis-books-system-v1`, pre-v2 releases) still
restore; current code additionally applies their `system_config` section
(SMTP settings), which older restore code ignored. v1 bundles simply never
captured Plaid/SMS credentials, budget lines, or non-attachment files — take
a fresh bundle after upgrading. Old releases restoring a v2 bundle recover
tenants/users/tenant data/attachments but skip the new `global_tables` and
extra file categories.

**Known limitation:** single-tenant backups (Settings → Backup) capture the
tenant's own tables; child tables without a `tenant_id` column (e.g. budget
lines) and system-level settings are only in the **system** bundle — use the
DR bundle for full disaster recovery.

### Multi-part bundles

A DR bundle larger than the per-part budget (`BACKUP_PART_MAX_MB`, default **90 MB**) downloads as **several `.vmx` part files**:

```
kis-books-backup-<timestamp>.part01of03.vmx
kis-books-backup-<timestamp>.part02of03.vmx
kis-books-backup-<timestamp>.part03of03.vmx
```

The default budget keeps every part under common proxy upload limits (e.g. Cloudflare's 100 MB request cap), so a restore works through your public hostname from anywhere.

- **Keep every part together — all parts are required to restore.** The restore refuses to run with any part missing and says exactly which ones it lacks.
- Every part is individually encrypted and carries an authenticated inventory; a corrupted, tampered, or mismatched part is detected and named during upload.
- All parts share one passphrase (the one you set when creating the bundle).

## Creating Backups

### From the UI (Portable)
1. Go to **Settings > Backup & Restore**
2. Click **Create Encrypted Backup**
3. Enter a passphrase (minimum 12 characters) — a strength meter guides you
4. The `.vmb` file downloads automatically

**Important:** If you forget the passphrase, the backup cannot be recovered. Store it securely.

### From CLI (Legacy)
```bash
# On the HOST (needs bash, pg_dump and gpg — the api image ships none of them);
# run from the deployment directory that holds .env:
bash scripts/backup.sh
```

This creates a compressed PostgreSQL custom-format dump
(`kis-books-backup-<timestamp>.dump`), encrypted with gpg to `.dump.gpg` when
`BACKUP_ENCRYPTION_KEY` is set in your `.env`. Restore it with
`pg_restore --no-owner --no-privileges -d "$DATABASE_URL" <file>.dump` (decrypt
with `gpg --decrypt` first). Old dumps in the backup folder itself are deleted
after `RETENTION_DAYS` (30); the app's own backups in its subfolders are left
alone. The script is bash-only (it hands gpg the passphrase over a private
file descriptor rather than the command line), so `sh scripts/backup.sh` will
not work.

### Automated Schedule
Set the backup schedule in **Settings > Backup** (None / Daily / Weekly / Monthly). Scheduled backups are encrypted with the backup passphrase set there; without one they do not run, and the backup history says so.

## Cloud / Remote Backups

Vibe MyBooks can automatically push backups to cloud storage with Grandfather-Father-Son (GFS) retention:

**Supported providers:** S3 (AWS, MinIO, R2), Backblaze B2, Dropbox, Google Drive, OneDrive

Backblaze B2 uses its S3-compatible API: enter the bucket's S3 endpoint (e.g. `https://s3.us-west-004.backblazeb2.com`), the application key's keyID, and the applicationKey itself in **Admin > System Settings > Remote Backup Storage**.

Configure under **Settings > File Storage** or via the admin panel. Remote backups run on a schedule alongside local backups and are retained according to GFS policy (daily, weekly, monthly tiers).

## Restoring

A backup is restored into a **new, empty** installation by the setup wizard.
The live books are never overwritten.

**Settings → Backup & Restore → Check a Backup File** only *checks* a file: it
decrypts and reads all of it with the passphrase you enter, and changes nothing.

For `.kbk` files the server's `BACKUP_ENCRYPTION_KEY` must be the one the backup
was made with. `.vmx` and `.vmb` files need only the passphrase.

### Restoring on a Fresh Server (Disaster Recovery)

On a brand-new install, open the first-run wizard (`/first-run-setup`) and choose **Restore from backup**:

For a backup in Backblaze B2, see the top of this page. To upload the files instead:

1. Select **all** of the bundle's files at once (one `.vmx`/`.vmb`, or every `.partNNofMM.vmx` file)
2. Enter the backup passphrase
3. Click **Upload & Validate** — each part is verified as it uploads
4. Click **Restore Now** once every part is staged
5. **Save the new recovery key** shown on the completion screen

### Cross-Host Restore
Passphrase-encrypted backups (`.vmx`/`.vmb`) can be restored on a different server. When a cross-host restore is detected:
- A new installation sentinel and recovery key are generated
- The response includes the new recovery key — **save it immediately**
- Audit log records the host change

## Backup History
The **Settings > Backup & Restore** page shows all previous backups with:
- Filename, size, and creation date
- Format (Portable or Legacy)
- Download and delete buttons

## Retention
- Default: keep last 30 daily backups (local)
- The newest complete backup is always kept, however old it is
- Remote/cloud backups follow GFS retention policy
- Configurable via environment variables and admin settings
- Old backups are automatically cleaned up

## Disaster Recovery

### Full recovery on a new server

See [the top of this page](#rebuilding-everything-on-a-new-server). Do not create an admin account first: once setup is
finished, the wizard no longer offers a restore.

### Environment Recovery (Lost .env)
If your `.env` file is lost but your data volume (`./data`) survives:
1. The boot process detects missing environment variables
2. A diagnostic page offers recovery-key input
3. Enter your 25-character recovery key (`RKVMB-XXXXX-...`)
4. The system decrypts the stored secrets and writes a fresh `.env`
5. Restart the container

See [SENTINEL.md](SENTINEL.md) for details on the installation integrity system.

### CLI Recovery
```bash
# Headless env recovery
docker compose exec api npx tsx scripts/recover-env.ts
```

Before trying to log in after a restore onto a **new server**, enter your
original recovery key in the wizard's restore-result card (or pass it with
the restore). It re-encrypts every restored credential — including users'
authenticator (TOTP) secrets, without which every 2FA user is locked out at
the code step. A backup that contains **no user accounts** leaves setup open
and the wizard asks you to create an admin account that adopts the restored
companies.

```

# Full installation integrity check
docker compose exec api npx tsx scripts/verify-installation.ts
```

## Servers first set up with v0.9.218 to v0.9.246

On these versions, setup wrote a wrong key into the recovery file. The recovery
key looks valid, but after a loss it could not bring back stored bank, e-mail,
SMS, AI and storage credentials or authenticator sign-in. Books and documents
are not affected. To correct it:

1. Admin → Installation Security → type your recovery key and test it. The page
   says so when it corrects the file; your recovery key stays the same. (On the
   old versions themselves: create a new recovery key there and save it.)
2. Make a new full backup. Older backups still contain the wrong file.
3. Keep a copy of the server's `.env` file somewhere safe until then: its
   `PLAID_ENCRYPTION_KEY` opens the credentials in the older backups.
