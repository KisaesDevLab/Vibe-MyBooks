// Copyright 2026 Kisaes LLC
// Licensed under the PolyForm Small Business License 1.0.0.
// Free for small businesses; see LICENSE for terms.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const st = JSON.parse(fs.readFileSync(path.join(HERE, 'auth-state.json'), 'utf8'));
const tok = st.origins.flatMap((o) => o.localStorage).find((x) => x.name === 'accessToken').value;
const [route, body] = process.argv.slice(2);
const r = await fetch(`http://127.0.0.1:3913/api/v1${route}`, { method: 'POST', headers: { authorization: `Bearer ${tok}`, 'content-type': 'application/json' }, body: body ?? '{}' });
process.stdout.write(JSON.stringify(await r.json(), null, 1));
