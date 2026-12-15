<!-- Author: RAUSHAN KUMAR CHAUDHARY -->
# Code conventions

Goal: every feature and every action lives in its own small file, so it is easy
to find, debug and change. When in doubt, add a new file rather than growing one.

## API — `apps/api/src/modules/<domain>/`

```
<domain>.module.ts          registers the controller + every query/command
<domain>.controller.ts      HTTP only: route, @ApiOperation summary, @RequirePermission, zod(...) validation → one call
queries/<name>.query.ts     ONE read per file:  class XQuery { run(...) }
commands/<name>.command.ts  ONE write per file: class XCommand { execute(...) } — emits domain events
shared/                     mappers (row → DTO), guards (requireX, assertRefs), small helpers
handlers/                   domain-event handlers (e.g. activity/audit writers)
```

Rules
- Controllers contain no Prisma and no business rules.
- The API docs (`/api/docs`) are built from the code: each route has `@ApiOperation({ summary })`, each controller
  `@ApiTags('<section>')` with a section listed in `core/http/openapi-document.ts`, a value with a pattern
  `.meta({ example })` (one it accepts), every `@Body()`, `@Query()` and `@Param()` a `zod(...)` schema; the test `api-docs.e2e.ts` refuses a
  route without them. Responses come from each handler's return type (or, for one that passes the host agent's
  answer on, that agent route's): give it a type, never `unknown`, and after changing a handler or a response type
  run `pnpm --filter @servix/api docs:responses` and commit `apps/api/openapi/responses.json` (`typecheck` fails
  when it is out of date). A handler that writes the response itself (`@Res()`) says what with `@ApiResponse`.
- Use the tenant-scoped client (`TENANT_DB`) in queries/commands. The unscoped
  `PrismaService` is only for code that runs without an organization
  (onboarding, auth, workers, monitors).
- A change on the server goes through `HostActions.run` (`core/host-agent/host-actions.ts`), never straight to the
  agent's client: that is what writes the audit record — also when the change fails.
- Writes use scalar foreign keys (`organizationId`), not `connect`.
- A command emits its domain event **after** the write succeeds.
- Errors: `notFound()`, `conflict(code, msg)`, `badRequest(code, msg, errors)`.
- Request/response shapes come from `@servix/validation` / `@servix/types`.
- Every new endpoint gets an integration test in `apps/api/test/`.

Example: `modules/server-docker/commands/create-network.command.ts` creates a Docker network and nothing else.

## Web — `apps/web/src/`

```
app/                                   routes only (thin): fetch initial data, render a feature view
features/<domain>/
  <domain>-view.tsx                    the page composition
  components/<component>.tsx           ONE component per file
  api/queries.ts                       read hooks for the domain
  api/actions/use-<action>.ts          ONE mutation hook per action (use-create-network.ts, …)
  api/invalidate.ts                    what to refresh after a change in this domain
  <domain>-*.ts                        small shared constants/types (status colors, action types)
components/shell|form|page/            app-wide building blocks (one component per file)
lib/                                   api client, query keys (query-keys.ts), formatters
```

Rules
- Server Components fetch with `serverApi()`; client components use the hooks.
- **No empty-then-pop-in on refresh**: every data page prefetches its queries on the
  server (`ServerQueries` in `lib/server-query.ts`) and wraps the view in
  `<HydrationBoundary>`, so the first paint is complete. Keys must match the hooks.
- Query keys only from `lib/query-keys.ts`.
- Sizes in `rem` (docs/adr/0002); colors from the design tokens.
- There are no mockups: a new screen follows the look of the existing ones. Check it beside them with
  `scripts/screenshot.mjs`.

## Shared packages — `packages/`

`types` (response shapes) · `validation` (Zod input contracts) · `events` (domain
events, job contracts) · `permissions` (RBAC) · `database` (Prisma) · `ui` (design system).

## Languages — `apps/web/src/lib/i18n`, `apps/web/src/locales`, `./lang-sync.sh`

**The English text is the key.**

- Every text a person reads goes through `t()`: `t('Save')`, `t('{count} containers', { count })`.
  `import { t } from '@/lib/i18n'` — an ordinary function, not a hook; it works in a component, a helper,
  a click handler and a Server Component. In a file that already has something called `t`, import it as `tr`.
- A text defined outside a component (a list of column heads) is marked with `tk('Name')` where it is defined
  and shown with `t(x)`. In an object, a getter does both: `{ get label() { return t('Name'); } }`.
- Never compare against or send a translated text: values, keys and API fields stay as they are.
- After adding or changing text run `./lang-sync.sh` (Google Translate; `GOOGLE_TRANSLATE_API_KEY` in `.env`)
  and commit `apps/web/src/locales/*.json`. Do not add keys to those files by hand.
- The language is the profile's Language (Profile › Preferences), kept in the cookie `lang`; the root layout
  loads its dictionary, so a page arrives in it. Languages: `lib/i18n/languages.ts`.
- Not translated yet: page titles in the browser tab (`metadata`), messages that come from the API, dates.
