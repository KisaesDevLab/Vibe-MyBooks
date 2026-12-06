// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const s = JSON.parse(fs.readFileSync(path.join(HERE, 'auth-state.json'), 'utf8'));
const ls = s.origins.find((o) => o.origin.includes('5199')).localStorage;
const tok = ls.find((x) => x.name === 'accessToken').value;
const co = ls.find((x) => x.name === 'activeCompanyId')?.value;
const r = await fetch('http://127.0.0.1:3913/api/v1' + process.argv[2], { headers: { authorization: `Bearer ${tok}`, ...(co ? { 'x-company-id': co } : {}) } });
const j = await r.json();
console.log(JSON.stringify(j, null, 1).slice(0, Number(process.argv[3] ?? 4000)));
