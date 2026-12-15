<!-- Author: RAUSHAN KUMAR CHAUDHARY -->
# Server & Repository Needs for `@servix/mobile`

This file records items outside `apps/mobile` and `packages/api-client` that the server or root scripts should adopt when merging the `mobile` branch.

## 1. Done (2026-10-28) — `apps/api/openapi/openapi.json` — Prisma `JsonArray` `[Symbol.unscopables]` expansion

- **Where**: `apps/api/openapi/openapi.json` (around line 71815, inside recursive `JsonValue` / `JsonArray` definitions).
- **Issue**: TypeScript's `Array` interface includes `[Symbol.unscopables]`, which the OpenAPI generator serializes as an object property named `"__@unscopables@151"` containing `"toLocaleString": { "type": "boolean" }`. When `openapi-typescript` validates or transforms the schema through `@redocly/openapi-core`, Redocly checks `childTypes['toLocaleString']` on a plain object where `Object.prototype.toLocaleString` is a function rather than a NodeType definition, throwing `TypeError: Cannot read properties of undefined (reading 'nodeType')`.
- **Current workaround in `packages/api-client`**: `packages/api-client/scripts/generate.mjs` normalizes any object schema containing a `__@unscopables*` property into `{ type: 'array', items: {} }` before passing the spec to `openapi-typescript`.
- **Recommended server change**: In `apps/api`'s OpenAPI generation script, short-circuit Prisma's `JsonValue` / `JsonArray` type before walking `Array.prototype` properties so `openapi.json` emits `{ "type": "array", "items": {} }` directly.

## 2. Done (2026-10-28) — Exclude `apps/mobile` and `packages/api-client` from `scripts/build-release.sh`

- **Where**: `scripts/build-release.sh` (MOBILE-SYSTEM-DESIGN §6 & §16 Phase 1).
- **Change needed**: Add `--exclude='apps/mobile'` and `--exclude='packages/api-client'` when packing the server release archive so mobile-only code is not shipped to self-hosted Linux servers.

## 3. Done (2026-10-28) — Extend `scripts/lang-sync.sh` to scan `apps/mobile`

- **Where**: `scripts/lang-sync.sh` (MOBILE-SYSTEM-DESIGN §13).
- **Change needed**: Include `apps/mobile/src` and `apps/mobile/app` in the `t('...')` / `tk('...')` extraction glob so mobile-specific strings are added to `apps/web/src/locales/*.json` (or `packages/locales` once extracted).

## 4. CI OpenAPI compatibility check (`oasdiff`) — the `api-client` check is done (2026-10-28); `oasdiff` is open

- **Where**: `.github/workflows/` (MOBILE-SYSTEM-DESIGN §12 & §16 Phase 1).
- **Change needed**: Run `oasdiff breaking` against the last released `apps/api/openapi/openapi.json` and run `pnpm --filter @servix/api-client generate && git diff --exit-code packages/api-client/src/schema.d.ts` in CI.
