// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

// Records one walkthrough area: narrated video (MP4) + step screenshots + a PDF guide.
//   node record.mjs <area-module.mjs> [--only-pdf] [--voice "Microsoft Zira Desktop"]
//
// An area module exports:
//   export const area = { slug, title, intro, steps: [{ title, say, run?: async (page, ctx) => {}, shot?: true }] };
// Every step: the action runs, a screenshot is taken, and the step is held until its
// narration has finished. Narration clips are placed on the audio track at the moment
// each step started, so sound follows the picture even when an action is slow.

import { chromium } from 'playwright';
import ffmpegPath from 'ffmpeg-static';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const BASE = process.env.WALK_BASE ?? 'http://127.0.0.1:5199';
const STATE = path.join(HERE, 'auth-state.json');
const W = 1440, H = 900;
const args = process.argv.slice(2);
const modPath = path.resolve(args[0]);
const onlyPdf = args.includes('--only-pdf');
const voiceIdx = args.indexOf('--voice');
// Default: the Edge neural voice of the earlier product videos (online). --voice "Microsoft Zira Desktop" uses the offline Windows voice.
const voice = voiceIdx >= 0 ? args[voiceIdx + 1] : 'en-US-AndrewMultilingualNeural';
const { area } = await import(pathToFileURL(modPath).href);

const OUT = path.join(HERE, 'out', area.slug);
// Finished videos and PDFs (published on the website, never committed).
const DELIVER = process.env.WALK_DELIVER ?? path.join(HERE, 'out');
const AUDIO = path.join(OUT, 'audio');
const SHOTS = path.join(OUT, 'shots');
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(AUDIO, { recursive: true });
fs.mkdirSync(SHOTS, { recursive: true });

// ── narration ─────────────────────────────────────────────────────────
const lines = [{ id: 'intro', text: `${area.title}. ${area.intro}` },
  ...area.steps.map((s, i) => ({ id: `s${String(i + 1).padStart(2, '0')}`, text: s.say }))];
fs.writeFileSync(path.join(OUT, 'lines.json'), JSON.stringify(lines, null, 2));
if (voice.startsWith('Microsoft ')) {
  execFileSync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(HERE, 'tts.ps1'),
    '-In', path.join(OUT, 'lines.json'), '-OutDir', AUDIO, '-Voice', voice], { stdio: 'inherit' });
} else {
  execFileSync('python', [path.join(HERE, 'tts_edge.py'), path.join(OUT, 'lines.json'), AUDIO, voice, ffmpegPath], { stdio: 'inherit' });
}

function wavSeconds(file) {
  const b = fs.readFileSync(file);
  let off = 12, byteRate = 0;
  while (off + 8 <= b.length) {
    const id = b.toString('ascii', off, off + 4);
    const size = b.readUInt32LE(off + 4);
    if (id === 'fmt ') byteRate = b.readUInt32LE(off + 16);
    if (id === 'data') return size / byteRate;
    off += 8 + size + (size % 2);
  }
  throw new Error(`no data chunk in ${file}`);
}
const dur = Object.fromEntries(lines.map((l) => [l.id, wavSeconds(path.join(AUDIO, `${l.id}.wav`))]));

// ── recording ─────────────────────────────────────────────────────────
// Fresh sign-in each run: a restored database brings back an old session.
const DEMO_TENANT = process.env.WALK_TENANT;
if (!DEMO_TENANT) throw new Error("Set WALK_TENANT to the demo company's tenant id.");
execFileSync('node', [path.join(HERE, 'login.mjs'), DEMO_TENANT], { stdio: 'inherit' });
const browser = await chromium.launch();
const context = await browser.newContext({
  viewport: { width: W, height: H },
  deviceScaleFactor: 1,
  storageState: fs.existsSync(STATE) ? STATE : undefined,
  ...(onlyPdf ? {} : { recordVideo: { dir: path.join(OUT, 'raw'), size: { width: W, height: H } } }),
});
// A visible pointer, so viewers can follow clicks (headless video has none).
await context.addInitScript(() => {
  window.addEventListener('DOMContentLoaded', () => {
    const d = document.createElement('div');
    d.style.cssText = 'position:fixed;left:-40px;top:-40px;width:22px;height:22px;margin:-11px 0 0 -11px;border-radius:50%;'
      + 'background:rgba(37,99,235,.35);border:2px solid rgba(37,99,235,.9);pointer-events:none;z-index:2147483647;transition:transform .15s';
    document.body.appendChild(d);
    addEventListener('mousemove', (e) => { d.style.left = e.clientX + 'px'; d.style.top = e.clientY + 'px'; }, true);
    addEventListener('mousedown', () => { d.style.transform = 'scale(.7)'; }, true);
    addEventListener('mouseup', () => { d.style.transform = ''; }, true);
  });
});
const page = await context.newPage();
const t0 = Date.now();
const placed = [];
const findings = [];
const ctx = {
  base: BASE,
  note: (text) => findings.push(text),
  go: (p) => page.goto(`${BASE}${p}`, { waitUntil: 'networkidle' }),
  // Move to the target, pause so the viewer sees where, then click.
  click: async (loc) => { await loc.scrollIntoViewIfNeeded(); await loc.hover(); await page.waitForTimeout(350); await loc.click(); },
  // Type at a readable pace.
  type: async (loc, text) => { await loc.scrollIntoViewIfNeeded(); await loc.hover(); await loc.click(); await loc.pressSequentially(text, { delay: 55 }); },
  // Searchable pickers: type, wait for the list, take the highlighted match.
  pick: async (loc, text) => { await ctx.type(loc, text); await page.waitForTimeout(600); await loc.press('Enter'); },
  // Read the API as the signed-in user (for step checks).
  api: (p) => page.evaluate(async (u) => {
    const r = await fetch(`/api/v1${u}`, { headers: { authorization: `Bearer ${localStorage.getItem('accessToken')}` } });
    return { status: r.status, body: await r.json().catch(() => null) };
  }, p),
  expect: (ok, what) => { if (!ok) throw new Error(`check failed: ${what}`); },
  side: (name) => page.locator('aside').getByRole('link', { name, exact: true }),
  settle: async () => { await page.waitForLoadState('networkidle').catch(() => {}); await page.waitForTimeout(400); },
};
page.on('pageerror', (e) => findings.push(`page error: ${e.message}`));
// Server errors and refused requests (4xx) both go to the findings; the area can list expected ones.
// By design: the app probes these at start-up and treats 404 as "not offered" (see findings.md).
const ALWAYS = ['^HTTP 404 GET /api/diagnostic/', '^HTTP 404 GET /api/v1/share/capabilities'];
const expected = [...ALWAYS, ...(area.expectedHttp ?? [])].map((x) => new RegExp(x));
page.on('response', (r) => {
  const u = r.url();
  if (r.status() < 400 || !u.includes('/api/')) return;
  const line = `HTTP ${r.status()} ${r.request().method()} ${u.replace(BASE, '')}`;
  if (!expected.some((re) => re.test(line))) findings.push(line);
});
page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) findings.push(`console: ${m.text().slice(0, 200)}`); });

async function hold(id, startedAt) {
  const left = dur[id] + 0.6 - (Date.now() - startedAt) / 1000;
  if (left > 0) await page.waitForTimeout(left * 1000);
}

await ctx.go(area.start ?? '/');
await ctx.settle();
// Open the area's menu group if it is collapsed (only Transactions starts open).
if (area.menu) {
  const g = page.locator('aside').getByRole('button', { name: area.menu, exact: true });
  if (await g.count() && (await g.first().getAttribute('aria-expanded')) === 'false') { await g.first().click(); await page.waitForTimeout(300); }
}
let start = Date.now();
placed.push({ id: 'intro', at: (start - t0) / 1000 });
await page.screenshot({ path: path.join(SHOTS, 'intro.png') });
await hold('intro', start);

for (const [i, step] of area.steps.entries()) {
  const id = `s${String(i + 1).padStart(2, '0')}`;
  start = Date.now();
  placed.push({ id, at: (start - t0) / 1000 });
  try {
    if (step.run) await step.run(page, ctx);
    await ctx.settle();
    if (/\/login(\b|$)/.test(page.url())) throw new Error('signed out (landed on /login)');
    if (step.check) await step.check(page, ctx);
  } catch (e) {
    findings.push(`step ${id} "${step.title}" failed: ${e.message.split('\n')[0]}`);
  }
  if (step.shot !== false) await page.screenshot({ path: path.join(SHOTS, `${id}.png`) });
  await hold(id, start);
}
const total = (Date.now() - t0) / 1000;
const video = page.video();
await context.close();
await browser.close();

// ── audio + video ─────────────────────────────────────────────────────
if (!onlyPdf) {
  const raw = await video.path();
  const inputs = ['-y', '-i', raw];
  const filters = [];
  placed.forEach((p, k) => {
    inputs.push('-i', path.join(AUDIO, `${p.id}.wav`));
    const ms = Math.round(p.at * 1000);
    filters.push(`[${k + 1}:a]adelay=${ms}|${ms}[a${k}]`);
  });
  const mix = `${filters.join(';')};${placed.map((_, k) => `[a${k}]`).join('')}amix=inputs=${placed.length}:normalize=0[aout]`;
  fs.mkdirSync(path.join(DELIVER, 'videos'), { recursive: true });
  const mp4 = path.join(DELIVER, 'videos', `${area.order}-${area.slug}.mp4`);
  const r = spawnSync(ffmpegPath, [...inputs, '-filter_complex', mix, '-map', '0:v', '-map', '[aout]',
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '16', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', mp4],
    { encoding: 'utf8' });
  if (r.status !== 0) { console.error(r.stderr.slice(-2000)); process.exit(1); }
  const probe = spawnSync(ffmpegPath, ['-i', mp4], { encoding: 'utf8' }).stderr;
  const m = /Duration: (\d+):(\d+):([\d.]+)/.exec(probe);
  const videoSecs = m ? (+m[1]) * 3600 + (+m[2]) * 60 + (+m[3]) : NaN;
  console.log(`video ${mp4}\n  wall-clock ${total.toFixed(1)}s, file ${videoSecs.toFixed(1)}s, drift ${(videoSecs - total).toFixed(1)}s`);
}

// ── PDF ───────────────────────────────────────────────────────────────
const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const img = (f) => `data:image/png;base64,${fs.readFileSync(path.join(SHOTS, f)).toString('base64')}`;
const html = `<!doctype html><html><head><meta charset="utf-8"><style>
  @page { size: Letter; margin: 0.6in; }
  body { font-family: 'Segoe UI', Arial, sans-serif; color: #1f2937; font-size: 11pt; line-height: 1.45; }
  h1 { font-size: 22pt; margin: 0 0 4pt; } .sub { color: #6b7280; margin: 0 0 14pt; }
  h2 { font-size: 13pt; margin: 18pt 0 4pt; color: #111827; } p { margin: 0 0 8pt; }
  .step { page-break-inside: avoid; } img { width: 100%; border: 1px solid #d1d5db; border-radius: 4px; }
  .n { display: inline-block; min-width: 18pt; color: #2563eb; font-weight: 600; }
  .foot { color: #6b7280; font-size: 9pt; margin-top: 18pt; }
</style></head><body>
  <h1>${esc(area.title)}</h1><p class="sub">Vibe MyBooks walkthrough · ${esc(area.menu ?? area.title)} menu</p>
  <p>${esc(area.intro)}</p>
  <div class="step"><img src="${img('intro.png')}"></div>
  ${area.steps.map((s, i) => {
    const id = `s${String(i + 1).padStart(2, '0')}`;
    const shot = fs.existsSync(path.join(SHOTS, `${id}.png`)) && s.shot !== false ? `<img src="${img(`${id}.png`)}">` : '';
    return `<div class="step"><h2><span class="n">${i + 1}.</span>${esc(s.title)}</h2><p>${esc(s.doc ?? s.say)}</p>${shot}</div>`;
  }).join('\n')}
  <p class="foot">Screens show a fictional demo company. Figures and names are made up.</p>
</body></html>`;
fs.writeFileSync(path.join(OUT, 'guide.html'), html);
const pb = await chromium.launch();
const pp = await pb.newPage();
await pp.setContent(html, { waitUntil: 'load' });
fs.mkdirSync(path.join(DELIVER, 'pdf'), { recursive: true });
const pdf = path.join(DELIVER, 'pdf', `${area.order}-${area.slug}.pdf`);
await pp.pdf({ path: pdf, format: 'Letter', printBackground: true, margin: { top: '0.6in', bottom: '0.6in', left: '0.6in', right: '0.6in' } });
await pb.close();
console.log(`pdf ${pdf}`);
// Accounting checks on the data the area just posted.
const sql = fs.readFileSync(path.join(HERE, 'ledger-check.sql'));
const chk = spawnSync('docker', ['compose', '-f', path.join(HERE, 'stack.yml'), 'exec', '-T', 'db', 'psql', '-U', 'kisbooks', '-d', 'kisbooks', '-At', '-F', ': '], { input: sql, encoding: 'utf8' });
for (const l of chk.stdout.trim().split('\n')) { const [k, n] = l.split(': '); if (n !== '0') findings.push(`ledger check: ${k} = ${n}`); }
if (chk.status !== 0) findings.push(`ledger check failed to run: ${chk.stderr.slice(0, 200)}`);
fs.writeFileSync(path.join(OUT, 'findings.txt'), findings.join('\n') + '\n');
console.log(findings.length ? `findings (${findings.length}):\n  ${findings.join('\n  ')}` : 'no findings');
