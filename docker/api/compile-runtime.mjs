// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.
//
// Turns the API image's TypeScript tree into runtime-only JavaScript, in
// place, so the published image carries no readable source. Runs in the
// `compile` stage of docker/api/Dockerfile against /app.
//
// Each .ts file becomes a minified .js file at the same path. Nothing is
// bundled or moved, so the `.js` import specifiers the code already uses,
// the worker's and scripts' relative imports into engine/packages/api/src,
// and every import.meta.url-relative lookup (migrations, knowledge, fonts,
// tax-code seeds) resolve exactly as they did from source.
//
// The shared package is emitted into its dist/ (what its package.json
// exports point at) and its src/ is removed.
//
// Published commands name .ts entry points (`npx tsx
// packages/api/src/migrate.ts`, `npx tsx packages/worker/src/index.ts`,
// `npx tsx scripts/<name>.ts`). Each entry point is compiled to
// `<name>.compiled.js` instead, and a two-line stub at `<name>.ts` imports
// it. The different name matters: tsx maps an import of `./x.js` to a
// sibling `./x.ts` when one exists (tsx 4.21 does so even with a query
// string), which would make the stub import itself. The compiled entry
// sits in the same directory, so its import.meta.url lookups are
// unchanged. An entry point that another module imports is compiled
// normally and gets no stub, since its importers need the real module.
//
// Usage: node docker/api/compile-runtime.mjs [appRoot]

import { transform } from 'esbuild';
import { readdir, readFile, writeFile, rm, mkdir, stat } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(process.argv[2] ?? '/app');

/** Trees whose .ts files are compiled in place. */
const IN_PLACE = [
  'engine/packages/api/src',
  'packages/worker/src',
];
const SCRIPTS_DIR = 'scripts';
const SHARED_SRC = 'engine/packages/shared/src';
const SHARED_DIST = 'engine/packages/shared/dist';

/** What stays at each package root. tsconfig.json stays because tsx reads it. */
const PACKAGE_KEEP = {
  'engine/packages/api': ['src', 'assets', 'package.json', 'tsconfig.json', 'node_modules'],
  'engine/packages/shared': ['dist', 'package.json', 'tsconfig.json', 'node_modules'],
  'packages/worker': ['src', 'package.json', 'tsconfig.json', 'node_modules'],
};

/** Entry points that keep a .ts stub (globs are expanded below). */
const ENTRY_POINTS = [
  'engine/packages/api/src/bootstrap.ts',
  'engine/packages/api/src/index.ts',
  'engine/packages/api/src/migrate.ts',
  'engine/packages/api/src/db/seeds/coa.ts',
  'engine/packages/api/src/scripts/*.ts',
  'packages/worker/src/index.ts',
  'scripts/*.ts',
];

const TEST_FILE = /\.(test|spec)\.[cm]?tsx?$|[.-]test-(support|fixtures?|setup|env|global-setup)\.|^test-(setup|env|global-setup)\.ts$/;
const TEST_DIR = new Set(['__fixtures__', '__tests__', '__mocks__', 'fixtures', 'test', 'tests']);

const esbuildOptions = {
  loader: 'ts',
  format: 'esm',
  target: 'es2022',
  // Whitespace and syntax only. Renaming identifiers would also rename
  // esbuild's `__name` helper (keepNames), and desktop/egress-guard.ts
  // serializes guardCore with .toString() into a context that shims only
  // `__name`.
  minifyWhitespace: true,
  minifySyntax: true,
  minifyIdentifiers: false,
  // tsx (which runs the code) also keeps names.
  keepNames: true,
  sourcemap: false,
  legalComments: 'none',
  tsconfigRaw: { compilerOptions: { target: 'ES2022', useDefineForClassFields: true } },
};

async function walk(dir) {
  const out = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules') continue;
      out.push(...(await walk(full)));
    } else if (entry.isFile()) {
      out.push(full);
    }
  }
  return out;
}

function isTestPath(file) {
  const rel = path.relative(root, file).split(path.sep);
  if (rel.slice(0, -1).some((part) => TEST_DIR.has(part))) return true;
  return TEST_FILE.test(rel[rel.length - 1]);
}

const isTs = (f) => /\.[cm]?tsx?$/.test(f) && !f.endsWith('.d.ts');

async function compileFile(src, dest) {
  // Some operator scripts carry a `#!` line below the licence header, where
  // it is a syntax error. They are run with `npx tsx`, so drop it.
  const code = (await readFile(src, 'utf8')).replace(/^#!.*$/m, '');
  // Match how tsx ran the source: ESM inside a "type": "module" package,
  // CommonJS elsewhere (root scripts/).
  const format = (await isModuleScope(src)) ? 'esm' : 'cjs';
  const result = await transform(code, { ...esbuildOptions, format, sourcefile: path.basename(src) });
  await mkdir(path.dirname(dest), { recursive: true });
  await writeFile(dest, result.code);
}

const scopeCache = new Map();
/** True when the nearest package.json above `file` says "type": "module". */
async function isModuleScope(file) {
  let dir = path.dirname(file);
  while (true) {
    if (scopeCache.has(dir)) return scopeCache.get(dir);
    const pkg = path.join(dir, 'package.json');
    if (existsSync(pkg)) {
      const result = JSON.parse(await readFile(pkg, 'utf8')).type === 'module';
      scopeCache.set(dir, result);
      return result;
    }
    const parent = path.dirname(dir);
    if (parent === dir) return false;
    dir = parent;
  }
}

/** Relative import targets of a .ts file, as absolute .ts paths. */
function importsOf(file, code) {
  const out = [];
  for (const spec of relativeSpecifiers(code)) {
    out.push(path.resolve(path.dirname(file), spec).replace(/\.js$/, '.ts'));
  }
  return out;
}

/** Relative module specifiers in source or minified output. */
function relativeSpecifiers(code) {
  const re = /(?:\bfrom\s*|\bimport\s*\(\s*|\brequire\s*\(\s*|\bimport\s*)['"](\.{1,2}\/[^'"?]+)(?:\?[^'"]*)?['"]/g;
  return [...code.matchAll(re)].map((m) => m[1]);
}

/** Every relative import in the compiled tree must point at a file that is still there. */
async function verify(dirs) {
  const missing = [];
  for (const dir of dirs) {
    for (const f of await walk(path.join(root, dir))) {
      if (!f.endsWith('.js')) continue;
      for (const spec of relativeSpecifiers(await readFile(f, 'utf8'))) {
        const target = path.resolve(path.dirname(f), spec);
        if (!existsSync(target)) missing.push(`${path.relative(root, f)} -> ${spec}`);
      }
    }
  }
  if (missing.length) {
    throw new Error(`compiled tree has ${missing.length} broken relative imports:\n  ${missing.slice(0, 40).join('\n  ')}`);
  }
}

async function expandEntries() {
  const out = [];
  for (const pattern of ENTRY_POINTS) {
    if (!pattern.includes('*')) {
      const full = path.join(root, pattern);
      if (existsSync(full)) out.push(full);
      continue;
    }
    const dir = path.join(root, path.dirname(pattern));
    if (!existsSync(dir)) continue;
    for (const name of await readdir(dir)) {
      const full = path.join(dir, name);
      if (isTs(name) && !isTestPath(full) && (await stat(full)).isFile()) out.push(full);
    }
  }
  return out;
}

const stubFor = (name) =>
  `// Compiled image: forwards to ${name}.compiled.js so commands naming this .ts path keep working.\n` +
  // A static import, not top-level await: root scripts/ runs as CommonJS.
  `import './${name}.compiled.js';\n`;

async function main() {
  // 1. Gather every .ts file that will run, and who imports whom, before
  //    anything is rewritten.
  const scriptFiles = (await readdir(path.join(root, SCRIPTS_DIR)))
    .map((n) => path.join(root, SCRIPTS_DIR, n))
    .filter((f) => isTs(f));
  const inPlaceFiles = [];
  for (const dir of IN_PLACE) inPlaceFiles.push(...(await walk(path.join(root, dir))));
  const sharedFiles = await walk(path.join(root, SHARED_SRC));

  const imported = new Set();
  for (const f of [...inPlaceFiles, ...scriptFiles].filter(isTs)) {
    for (const t of importsOf(f, await readFile(f, 'utf8'))) imported.add(t);
  }

  const entries = [];
  for (const e of await expandEntries()) {
    if (imported.has(e)) {
      console.log(`[compile] no stub (imported by another module): ${path.relative(root, e)}`);
    } else {
      entries.push(e);
    }
  }

  const entrySet = new Set(entries);

  // 2. Compile in place; drop tests, declarations and docs.
  let compiled = 0;
  let removed = 0;
  for (const f of [...inPlaceFiles, ...scriptFiles]) {
    if (isTestPath(f) || f.endsWith('.d.ts') || f.endsWith('.map')) {
      await rm(f);
      removed++;
      continue;
    }
    if (isTs(f)) {
      const ext = entrySet.has(f) ? '.compiled.js' : '.js';
      await compileFile(f, f.replace(/\.[cm]?tsx?$/, ext));
      await rm(f);
      compiled++;
      continue;
    }
    // Markdown is read at runtime only from knowledge/ (chat assistant).
    if (f.endsWith('.md') && !f.split(path.sep).includes('knowledge')) {
      await rm(f);
      removed++;
    }
  }

  // scripts/ also holds CI tooling, audit output and SBOMs. Only the
  // operator CLIs (now .js) and shell helpers ship.
  for (const e of await readdir(path.join(root, SCRIPTS_DIR), { withFileTypes: true })) {
    const full = path.join(root, SCRIPTS_DIR, e.name);
    if (e.isDirectory() || !/\.(js|sh)$/.test(e.name)) {
      await rm(full, { recursive: true, force: true });
      removed++;
    }
  }

  // 3. Shared package: src/*.ts -> dist/*.js, then drop src/.
  await rm(path.join(root, SHARED_DIST), { recursive: true, force: true });
  for (const f of sharedFiles) {
    if (!isTs(f) || isTestPath(f)) continue;
    const rel = path.relative(path.join(root, SHARED_SRC), f);
    await compileFile(f, path.join(root, SHARED_DIST, rel.replace(/\.[cm]?tsx?$/, '.js')));
    compiled++;
  }
  await rm(path.join(root, SHARED_SRC), { recursive: true, force: true });

  // 4. Stubs for published .ts entry points.
  for (const e of entries) {
    const name = path.basename(e).replace(/\.[cm]?tsx?$/, '');
    await writeFile(e, stubFor(name));
  }

  // 5. Remove the leftovers: empty test dirs, and package-level dev files
  //    (vitest/drizzle configs, golden fixtures, the engine's own
  //    Dockerfile).
  for (const dir of IN_PLACE) await pruneEmpty(path.join(root, dir));
  for (const [pkg, keep] of Object.entries(PACKAGE_KEEP)) {
    for (const name of await readdir(path.join(root, pkg))) {
      if (!keep.includes(name)) {
        await rm(path.join(root, pkg, name), { recursive: true, force: true });
        removed++;
      }
    }
  }

  await verify([...IN_PLACE, SCRIPTS_DIR, SHARED_DIST]);

  console.log(`[compile] ${compiled} files compiled, ${removed} removed, ${entries.length} entry stubs`);
}

async function pruneEmpty(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  for (const e of entries) {
    if (e.isDirectory()) await pruneEmpty(path.join(dir, e.name));
  }
  if ((await readdir(dir)).length === 0) await rm(dir, { recursive: true });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
