<!-- Author: RAUSHAN KUMAR CHAUDHARY -->
# @servix/worker

Background jobs (docs/BACKEND-ARCHITECTURE.md §10).

| Queue | Job | What |
|---|---|---|
| `email` | `email.send` | The mail server entered under Settings › Email & Notifications; written to the log when unset |
| `records` | `records.prune` | Once a day: records older than their limit are removed (`RETENTION_DAYS` in `packages/database/src/retention.ts`) |

```
pnpm --filter @servix/worker build && pnpm --filter @servix/worker start
```
