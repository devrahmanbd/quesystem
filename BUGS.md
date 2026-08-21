# Deployment Blockers — 2026-08-21 16:36 +06

## Bug 1: Rolldown circular import in SSR chunks (server crash)

**Severity:** Critical — site returns 500 on every request  
**Reproduction:** `docker compose build --no-cache && docker compose up -d`  
**Root cause:** Rolldown 1.0.3 (bundled with Vite 8.2.2) splits the Nitro SSR build into two chunks with a circular ESM dependency.

### PoC — the circular chain

`ssr.mjs` dynamically imports the helper chunk:
```js
// .output/server/_ssr/ssr.mjs:56
serverEntryPromise = import("./server-XXXXX.mjs").then((n) => n.t).then((m) => m.default ?? m);
```

The helper chunk (`server-XXXXX.mjs`) imports `server_exports` from the main chunk:
```js
// helper chunk line 1
import { v as server_exports } from "./server-XXXXX2.mjs";
```

The main chunk (`server-XXXXX2.mjs`) imports `__exportAll` back from the helper:
```js
// main chunk line 8
import { n as __exportAll } from "./server-XXXXX.mjs";
```

Main chunk uses `__exportAll` at module top level:
```js
// main chunk line 3012
var server_exports = __exportAll({ createServerEntry: ... });
```

### Why it crashes

ESM circular import resolution:
1. `ssr.mjs` → imports helper → triggers main
2. Main imports `__exportAll` from helper → helper not yet evaluated
3. Node returns partial helper module (`__exportAll` is `undefined`)
4. Main line 3012 calls `undefined({...})` → `TypeError: __exportAll is not a function`

### Error output
```
TypeError: __exportAll is not a function
    at file:///app/.output/server/_ssr/server-XXXXX2.mjs:3012:38
```

### Note
Previous build (Aug 20) worked because Docker cache reused the old image (hash `server-CR9IrLuw.mjs`). Fresh `--no-cache` builds hit this every time.

---

## Bug 2: Bun 1.1 cannot build the project

**Severity:** High — upstream Dockerfile is broken  
**Reproduction:** `docker compose build --no-cache` (uses upstream `oven/bun:1.1-alpine`)

### Error 1 — Lockfile version
```
bun.lock:2:22
error: Unknown lockfile version
InvalidLockfileVersion: failed to parse lockfile: 'bun.lock'
```
The `bun.lock` file uses a format Bun 1.1 doesn't understand.

### Error 2 — Missing Node.js API
```
SyntaxError: Export named 'parseEnv' not found in module 'util'.
```
`bun run build:node` fails because Bun's `util` module doesn't implement `parseEnv`.

### Workaround applied locally
Switched Dockerfile to `node:22-alpine` + `npm install --legacy-peer-deps` + `npm run build:node`. This works but isn't committed upstream.

---

## Environment
- **Node:** v22.23.2 (Alpine)
- **Vite:** 8.2.2 (resolved from `^8.2.1` by npm)
- **Rolldown:** 1.0.3 (bundled with Vite) / 1.1.2 (Nitro standalone)
- **Nitro:** 3.0.260603-beta
- **TanStack Start:** 1.168.26
- **React:** 19.2.8
