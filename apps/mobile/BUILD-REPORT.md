<!-- Author: RAUSHAN KUMAR CHAUDHARY -->
# `@servix/mobile` Build Report

## 1. Summary of What Was Built

### Phase 2 — Project & Typed API Client
- **`packages/api-client` (`@servix/api-client`)**:
  - Generates `src/schema.d.ts` (37,247 lines) from `apps/api/openapi/openapi.json` using `openapi-typescript` 7.13.0 via `pnpm --filter @servix/api-client generate`.
  - Exports the generated `paths`, `components`, `operations`, and `webhooks` types.
- **`apps/mobile` (`@servix/mobile`)**:
  - Expo SDK 58 (`~58.0.19`), React Native `0.88.0`, React `19.3.0`, TypeScript `6.0.3`, Expo Router `~58.0.26`.
  - Configured `metro.config.js` for pnpm monorepo resolution (`watchFolders`, `nodeModulesPaths`) so `@servix/types`, `@servix/validation`, `@servix/permissions`, and `@servix/api-client` resolve directly without hoisting.
  - Configured `app.config.ts` with name `Servix`, scheme `servix`, bundle/package ID `app.techshan.servix`, iOS `NSAppTransportSecurity` (`NSAllowsArbitraryLoads`, `NSAllowsLocalNetworking`), `NSLocalNetworkUsageDescription`, `NSFaceIDUsageDescription`, `ITSAppUsesNonExemptEncryption: false`, and Android `usesCleartextTraffic: true` via `expo-build-properties`.
  - Configured `eas.json` with `development`, `preview`, and `production` profiles.
  - Configured React Native `StyleSheet` theming via `src/lib/theme.ts` with the dark theme colour tokens copied from `packages/ui/src/styles.css` and Space Grotesk fonts.
  - Configured `jest-expo` + `@testing-library/react-native` for unit and component testing.

### Phase 3 — Foundations
- **Multi-server & Secure Storage (`src/lib/servers.ts`)**:
  - Stores server metadata (`id`, `name`, `address`, `version`, `sso`, `allowPublicHttp`) in `react-native-mmkv` and bearer tokens in `expo-secure-store` (`AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY`).
- **Address Validation & Security Classification (`src/lib/address.ts`)**:
  - Normalizes server addresses (`:3210` default for bare IP/localhost/tailnet hosts, `https://` for bare domains) and classifies addresses into `https`, `http-private` (RFC 1918, `100.64.0.0/10` Tailscale, loopback, `.local`, `.lan`, `.home.arpa`, `.ts.net`), and `http-public` (confirmation sheet before connecting).
- **API Client & Auth (`src/lib/api.ts`, `src/lib/auth.ts`, `src/lib/step-up.ts`, `src/lib/socket-ticket.ts`)**:
  - Probes `GET /api/v1/panel` before sign-in (tested against live `http://127.0.0.1:3310/api/v1/panel`).
  - Sends `Origin: servix://app` and `credentials: 'omit'` on every `/api/auth/*` request (`POST /api/auth/sign-in/email`, `POST /api/auth/two-factor/verify-totp`, `POST /api/auth/two-factor/verify-backup-code`, and `POST /api/auth/sign-out`).
  - Returns `"Invalid email or password."` only on `401` during email sign-in, `"Too many attempts. Try again in a minute."` on `429`, and the server's own `message`/`detail` or `"Sign-in failed ({status})"` on other error statuses.
  - Verifies two-factor codes with the `Set-Cookie` header from step 1 forwarded manually in `Cookie`.
  - Renews stored bearer tokens whenever a response includes `set-auth-token`.
  - Generates `Idempotency-Key` UUIDv4 headers on `POST` requests using `expo-crypto`'s `randomUUID()`, maps `application/problem+json` responses to `ApiError`, ends the server session only on `401` with `code: 'UNAUTHENTICATED'` or no problem `code` (so `401 WRONG_PASSWORD` from `POST /api/v1/me/step-up` does not sign the user out), and prompts for password confirmation on `403 STEP_UP_REQUIRED` via `withStepUp()` + `StepUpSheet`.
- **14 Building Blocks + Shell Components (`src/components/`)**:
  - `Button`, `IconButton`, `Card`, `ListRow`, `Section`, `StatusPill`, `EmptyState`, `ErrorState`, `Sheet`, `ConfirmSheet`, `TextField`, `Switch`, `Badge`, `Skeleton`, `Logo`, `OfflineBanner`, `StepUpSheet`, and `AppLockOverlay`.
- **Internationalisation (`src/lib/i18n/`)**:
  - Reads the 11 locale dictionaries from `apps/web/src/locales/*.json`, supports `{name}` interpolation in `t()` and `tk()`, detects device language before sign-in, syncs from `/api/v1/me` after sign-in, and enables RTL layout for Arabic (`ar`).
- **App Lock & Encrypted Cache (`src/lib/app-lock.ts`, `src/lib/query-cache.ts`)**:
  - Locks after 5 minutes in the background using `expo-local-authentication` and covers the screen in the app switcher when inactive/backgrounded.
  - Persists TanStack Query cache in an encrypted MMKV store whose key lives in `SecureStore`, pauses polling in the background (`focusManager`), and shows `OfflineBanner` when offline (`onlineManager` + NetInfo).

### Phase 4 — Release 1.0 Screens
1. **Home (`src/features/server/`)**: Host summary, CPU/Memory/Disk/Network gauges (`GaugeRingSvg`, `SparklineSvg`), live `TimeSeriesSvg` trends (`1h`, `6h`, `1d`, `7d`), health checks, storage drives, and recent activity.
2. **Docker › Containers (`src/features/server-docker/`)**: Summary KPIs, container search & state filters, Start/Stop/Restart/Pause/Remove actions, image update checks, live CPU/Memory sparklines, networks/mounts, and container logs with copy support.
3. **Server Settings › Services (`src/features/services/`)**: Init system status, key service health chips, service search/filter, Start/Stop/Restart controls, start-at-boot switch, and detail + log sheet.
4. **AI Chat (`src/features/chat/`)**: Conversation picker, new conversation creation, prompt suggestions, assistant markdown rendering (`react-native-marked`), guarded command step cards (`ChatStepCard`) with `Run it` / `Do not run` approval buttons, and reply stop button.
5. **Notifications (`src/features/notifications/`)**: Unread count badge, optimistic `Mark all read` and single-tap read marking.
6. **Systems (`src/features/systems/`)**: Platform health/services/alerts/uptime KPIs, Servix service cards with `Health Check` and `Restart`, health check result sheet, and recent system events.
7. **Profile (`src/features/profile/`)**: Name editor, 11-language selector, `Sessions` link opening the web panel, account removal note (`Settings › Members`), and server sign-out.
8. **App Settings (`src/features/settings/`)**: Biometric & passcode lock toggle and timeout selector (`Immediately`, `1 minute`, `5 minutes`, `15 minutes`), saved servers management, and version info.
9. **More Menu (`src/features/more/`)**: Role- and area-filtered navigation to Docker, Services, Systems, Profile, App settings, Switch server, and web panel links for 1.1+ pages.

## 2. Installed Package Versions

| Package | Version |
|---|---|
| `expo` | `~58.0.19` |
| `react-native` | `0.88.0` |
| `react` | `19.3.0` |
| `typescript` | `6.0.3` |
| `expo-router` | `~58.0.26` |
| `openapi-typescript` | `7.13.0` |
| `openapi-fetch` | `0.17.0` |
| `@tanstack/react-query` | `5.103.2` |
| `@tanstack/query-async-storage-persister` | `5.105.0` |
| `@tanstack/react-query-persist-client` | `5.105.0` |
| `react-native-mmkv` | `4.3.2` |
| `expo-secure-store` | `~58.0.2` |
| `expo-local-authentication` | `~58.0.2` |
| `expo-crypto` | `~58.0.7` |
| `lucide-react-native` | `1.61.0` |
| `react-native-svg` | `15.16.0` |
| `react-native-marked` | `8.3.2` |
| `@shopify/flash-list` | `2.3.2` |
| `@gorhom/bottom-sheet` | `5.2.14` |
| `react-native-reanimated` | `4.7.1` |
| `react-native-gesture-handler` | `~3.3.0` |
| `jest-expo` | `~58.0.12` |
| `@react-native/jest-preset` | `0.88.0` |
| `@testing-library/react-native` | `14.1.0` |

## 3. Commands

```bash
# Regenerate OpenAPI types
pnpm --filter @servix/api-client generate

# Typecheck
pnpm --filter @servix/mobile typecheck

# Run unit and component tests
pnpm --filter @servix/mobile test

# Start Metro dev server
pnpm --filter @servix/mobile start

# Smoke bundle export (iOS & Android)
(cd apps/mobile && npx expo export --platform ios --platform android)
```

## 4. Verification & Test Output

- **Typecheck**: `pnpm --filter @servix/mobile typecheck` — passed with 0 errors.
- **Lint**: `npx oxlint apps/mobile packages/api-client` — 0 warnings, 0 errors across 119 files (`pnpm lint` also exits 0).
- **Tests**: `pnpm --filter @servix/mobile test` — **7 test suites passed, 40 tests passed** (`address.test.ts`, `server-features.test.ts`, `i18n.test.ts`, `api-auth.test.ts` including live `http://127.0.0.1:3310/api/v1/panel` probe, `building-blocks.test.tsx`, `auth-screens.test.tsx`, `phase4-screens.test.tsx`).
- **Smoke Build**: `npx expo export --platform ios --platform android` bundled for Android and iOS with 0 errors.

## 5. Round 1 Review Fixes (`FIXES-1.md`)

1. **Selective 401 session termination**: Updated `createServerOpenApiClient` and `serverApi` in `src/lib/api.ts` so only a `401` with `code: 'UNAUTHENTICATED'` or no problem `code` deletes the stored token and notifies unauthenticated listeners; a `401` with `code: 'WRONG_PASSWORD'` (such as a mistyped password in `POST /api/v1/me/step-up`) keeps the session active. Added unit tests covering both `serverApi` and `createServerOpenApiClient`.
2. **`Origin: servix://app` on all `/api/auth/*` calls**: Updated `signInWithEmail` (`/api/auth/sign-in/email`) and `signOutServer` (`/api/auth/sign-out`) in `src/lib/auth.ts` to send `origin: APP_ORIGIN` (`servix://app`) alongside `verifyTwoFactor`, keeping `credentials: 'omit'`, and updated `src/lib/api-auth.test.ts`.
3. **Cryptographic UUIDv4 idempotency keys**: Replaced `Math.random()` in `makeIdempotencyKey()` (`src/lib/api.ts`) and `randomKeyHex()` (`src/lib/query-cache.ts`) with `expo-crypto`'s `randomUUID()`.
4. **Sign-in error differentiation**: Updated `signInWithEmail` in `src/lib/auth.ts` to return `t('Invalid email or password.')` only for `401`, `t('Too many attempts. Try again in a minute.')` for `429`, and the server's `body.message`/`body.detail` or `t('Sign-in failed ({status})', { status })` for other status codes.
5. **Workspace `minimumReleaseAge` compliance**: Removed the three entries added to `minimumReleaseAgeExclude` in `pnpm-workspace.yaml` and pinned `lucide-react-native` to `1.61.0` and `@react-native/jest-preset` to `0.88.0` (with `@react-native/js-polyfills` resolving to `0.88.0`) so `pnpm install` passes the supply-chain policy check cleanly.
6. **Removed unused Uniwind setup**: Removed `uniwind` and `tailwindcss` dependencies, `withUniwindConfig` from `metro.config.js`, `global.css`, `uniwind-types.d.ts`, `src/test/style-mock.js`, and updated `docs/MOBILE-SYSTEM-DESIGN.md` §5.3 to document React Native `StyleSheet` + `src/lib/theme.ts`.
7. **Plan document accuracy (`docs/MOBILE-SYSTEM-DESIGN.md`)**: Restored the `Decided` column in §17 to empty and unticked items in §16 that have not been run yet (device EAS builds, CI checks, and `packages/locales` / `lang-sync.sh` extraction).

## 5. Remaining for Phase 5 (Beta & Store Release)

- Run `eas build --profile development` and `eas build --profile preview` once the TECHSHAN Apple Developer, Google Play Console, and Expo accounts are provisioned.
- Execute Maestro end-to-end flows on physical iOS and Android devices over LAN HTTP, Tailscale VPN, and HTTPS, plus RTL layout verification in Arabic.
- Apply the server/CI items listed in `apps/mobile/SERVER-NEEDS.md` on `dev`/`main`.
