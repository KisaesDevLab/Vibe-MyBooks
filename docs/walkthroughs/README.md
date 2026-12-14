# Walkthrough recorder

Records a narrated video (MP4) and a step-by-step PDF guide for each area of the
app, by driving the real UI with Playwright against a local stack, and checks
the ledger after each area. The finished videos and PDFs are published on the
website; they, the database snapshot and the sign-in are never committed.

## What is here

| File | What it does |
|---|---|
| `record.mjs` | Records one area: narration, video, screenshots, PDF, ledger check. |
| `areas/NN-<slug>.mjs` | One area each: title, intro, and steps (`say`, optional `run`). |
| `files/` | Made-up input files the areas import (bank statement, payroll register). |
| `login.mjs` | Signs the demo owner in and saves the browser state (`auth-state.json`). |
| `restore.sh` | Puts the database back to `snapshot-firm.dump`; run before each area. |
| `ledger-check.sql` | Invariants checked after each area (every entry balances, balances match lines). |
| `stack.yml`, `stack.env.example` | The local stack: web on 127.0.0.1:5199, API on 127.0.0.1:3913. |
| `tts_edge.py`, `tts.ps1` | Narration: Edge neural voice (online), or a built-in Windows voice (offline). |
| `apiget.mjs`, `apipost.mjs` | Call the API as the signed-in user, for checking results by hand. |

## Set up once

1. **Tools, outside the repo's package files.** In this folder run
   `npm init -y && npm i playwright ffmpeg-static && npx playwright install chromium`
   (`package.json` and `node_modules` here are ignored). For the Edge voice:
   `pip install edge-tts`. It sends the narration text to Microsoft's online
   speech service; `--voice "Microsoft Zira Desktop"` stays offline (Windows only).
2. **Images.** Build the API and web images from the checkout you want to record and tag
   them `walk-api:latest` and `walk-web:latest`
   (`docker build -t walk-api:latest -f docker/api/Dockerfile .`,
   `docker build -t walk-web:latest -f packages/web/Dockerfile .`).
3. **Stack.** `cp stack.env.example stack.env`, fill in the secrets, then
   `docker compose -f stack.yml up -d`.
4. **Demo company and snapshot (not scripted here).** The areas expect the
   demo company built by the engine's demo-data seeder ("Demo Bookkeeping Co"),
   a second client, both in one firm, Global rules (`RULES_TIERED_V1`) and the
   Trial Balance, Tax Estimator, Financial Statements and Uncategorized Review
   features turned on, and a demo owner who can sign in. Building that is
   outside this folder. Once it is in place, save it as `snapshot-firm.dump`:
   `docker compose -f stack.yml exec -T db pg_dump -U kisbooks -d kisbooks -Fc > snapshot-firm.dump`.

## Which build the areas expect

The scripts follow the app as it is after these open PRs. Until they are
released, record those areas from a build that includes them:

| Area | Needs |
|---|---|
| 06 Banking | The money-out choice on Import File: web #270, engine #151. |
| 11 Firm | Promote to Global with matching and standard tags: engine #146 and #150, web #272 to #281. |
| 08 Practice | The 1099 W-9 check by the year's floor: engine #142 (`restore.sh` removes the old default until then). |

## Record an area

```sh
export WALK_EMAIL=...        # the demo owner's sign-in
export WALK_PASSWORD=...
export WALK_TENANT=...       # the demo company's tenant id
bash restore.sh
node record.mjs areas/06-banking.mjs            # video + PDF
node record.mjs areas/06-banking.mjs --only-pdf # PDF only
```

Output goes to `out/` (or `$WALK_DELIVER`): `videos/NN-slug.mp4`, `pdf/NN-slug.pdf`,
and `out/<slug>/` with the narration, screenshots and raw video. Each run
replaces that area's earlier output. Always restore first: an area changes the
books, and a second run on top of the first records different screens.

## Findings

`record.mjs` prints what went wrong while recording: page errors, console errors,
API responses of 400 and above that the area did not list in `expectedHttp`, a
step that failed, and any ledger check that is not 0. An area with no findings
recorded cleanly.

## Writing an area

```js
export const area = {
  order: '06', slug: 'banking', title: 'Banking', menu: 'Banking',
  intro: 'What the menu is for, in two or three sentences.',
  expectedHttp: [],            // regexes for refusals the area causes on purpose
  steps: [
    { title: 'Open the Bank Feed', say: 'Narration for this step.', run: async (page, c) => { /* ... */ } },
  ],
};
```

Each step runs its action, takes a screenshot, and holds until its narration
ends, so sound follows the picture even when an action is slow. Use made-up
names and amounts only.
