<!-- Author: RAUSHAN KUMAR CHAUDHARY -->
# SERVIX by TECHSHAN — Mobile Apps: System Design and Plan

The plan for the Servix apps for iPhone and Android, from the first decision to the stores and after. What the
server already does for them, how an app finds and signs in to a server, what the apps are made with, how the code
is laid out, which screens come in which order, how they are tested, built and published.

Written: 2026-10-27. Read with [SYSTEM-DESIGN.md](SYSTEM-DESIGN.md) (what Servix is),
[BACKEND-ARCHITECTURE.md](BACKEND-ARCHITECTURE.md) (the API, §5 for how apps sign in) and
[CONVENTIONS.md](CONVENTIONS.md) (how code is laid out).

**The product is the reference here too.** The apps are another way to use the panel as it runs today: they show
what the panel has, with the same rules. Anything in this plan that the panel does not have yet (QR pairing, push
notifications, a relay) is marked **needs the owner's yes** and is not built before that.

---

## Contents

1. [What the apps are](#1-what-the-apps-are)
2. [How an app reaches a server](#2-how-an-app-reaches-a-server)
3. [Signing in](#3-signing-in)
4. [What the server already does for the apps](#4-what-the-server-already-does-for-the-apps)
5. [Tools and libraries](#5-tools-and-libraries)
6. [Repository layout](#6-repository-layout)
7. [Screens](#7-screens)
8. [Data, live updates and errors](#8-data-live-updates-and-errors)
9. [Terminals, consoles and the file editor](#9-terminals-consoles-and-the-file-editor)
10. [Push notifications](#10-push-notifications)
11. [Security](#11-security)
12. [Old servers, new apps](#12-old-servers-new-apps)
13. [Languages](#13-languages)
14. [Testing](#14-testing)
15. [Building, publishing and updating](#15-building-publishing-and-updating)
16. [The plan, phase by phase](#16-the-plan-phase-by-phase)
17. [Decisions for the owner](#17-decisions-for-the-owner)
18. [Risks](#18-risks)

---

## 1. What the apps are

One app, built once for iPhone and Android, that manages one or more Servix servers.

| | |
|---|---|
| **Is** | A client of a Servix panel. It talks only to the servers its user adds, over the same `/api/v1` the web panel uses. Every permission, password confirmation (step-up) and audit record is the server's, exactly as in the browser |
| **Is not** | A second product. No feature exists only in the app. No account is created in the app (the first account of a server is made in the browser, by `Create Account`). The app never signs in through techshan.app and sends nothing there |
| **Who uses it** | Everyone the server owner added. What each person sees follows their role and the parts of the server they were given (`GET /api/v1/me`), as in the web panel |
| **Look** | The web panel's: the same dark theme and colours (`packages/ui/src/styles.css`), the same names for things, the same icons (Lucide). The panel's phone layout is the closest model |

**Goals**

- One codebase in TypeScript and React, in this repository, sharing types, validation and permissions with the
  web panel and the API.
- Works with a server on the home network, on a domain with HTTPS, or through a VPN (Tailscale or WireGuard).
- Safe on a lost phone: the session is in the phone's keychain, the app can lock with Face ID or a fingerprint, and
  the session can be ended from the panel (Profile › Sessions).
- Works with servers a few versions older than the app (§12).

## 2. How an app reaches a server

```
                       ┌──────────────────────── the user's server ────────────────────────┐
Phone app ──HTTPS/HTTP──▶ web panel (port 3210, or 443 with `servix https`) ──/api/*──▶ API ──▶ host agent
          ──WebSocket───▶          (the same address)                       ──/api/v1/…/terminal etc.
                       └────────────────────────────────────────────────────────────────────┘
```

The app talks to **the panel's own address**, the one people open in a browser. Nothing new listens on the server:
the web panel already passes `/api/*` (WebSockets included) on to the API.

### 2.1 The first screen, and adding a server

**On first launch the app asks for one thing: the server's address** (as the Immich app does). One screen: the
Servix logo, a field "Server address" (placeholder `http://192.168.1.10:3210`), a **Continue** button, and a
"How do I find it?" link (the address the panel is opened at in a browser; `servix status` on the server shows it).
Continue checks the address; when it is a Servix panel, the **sign-in screen of that server** follows (its address
shown at the top, with "Change" to go back): email, password, then the two-factor code when it is on. After that
the app opens on that server. The list of servers exists for those who add a second one (More › Switch server ›
Add server); with one server it never stands in the way.

The steps behind Continue:

1. The user types the address the panel is opened at: `https://panel.example.com`, `http://192.168.1.10:3210`, or a
   Tailscale address such as `http://100.101.102.103:3210`. The app adds `http://` when no scheme is given and the
   address is private, `https://` otherwise.
2. The app asks `GET /api/v1/panel` (no sign-in). The answer says it is a Servix panel, its version, whether it has an
   account yet and which SSO providers it offers. A 404 or anything else: "This is not a Servix panel, or its Servix
   is older than this app. Update it with `servix update`."
3. `firstRun: true`: "Open this address in a browser and create the first account there."
4. Sign-in (§3).
5. The server is kept in the app's list under the name the user gives it (default: the address's host name).

The app keeps a **list of servers**; one is open at a time. Switching is two taps.

**QR pairing (needs the owner's yes).** A section in the panel (Profile) shows a QR code holding the panel's address.
The app scans it instead of the user typing the address. It carries no secret: the user still signs in. Server work:
one component in Profile; the app uses `expo-camera`.

### 2.2 Which addresses work from where

| Where the server is | From the same network | From anywhere else |
|---|---|---|
| Home or office, address like `192.168.x.x` | Works | Does not, unless one of the next rows |
| Same, with Tailscale or WireGuard on (Server Settings › Network) | Works | Works when the phone is on the same VPN |
| A domain with HTTPS (`servix https <domain>`) | Works | Works |
| Behind a router with no domain and no VPN | Works | Needs a relay (below) |

The app's **Add server** screen explains these choices in a few lines, and links the panel's own Network settings
(Tailscale, WireGuard) and `servix https`.

**Relay (needs the owner's yes; a later product, not in v1).** A TECHSHAN service that gives each server an
HTTPS address such as `https://<id>.<techshan domain>`, without a domain, a router change or a VPN. The server
keeps one outgoing connection to the relay; the relay passes the encrypted connection through without opening it
(TLS passthrough), so it never sees what passes. It is a service to run (bandwidth, uptime, security) and a
possible paid feature. Until then: domain + HTTPS, or a VPN.

### 2.3 HTTP and HTTPS

Phones refuse plain `http://` by default (iOS App Transport Security, Android's cleartext rule). Many panels are
opened over `http://` on a home network, so the app allows it, with care:

| Address | The app |
|---|---|
| `https://` with a valid certificate | Connects |
| `http://` to a private address (`10.*`, `172.16–31.*`, `192.168.*`, `100.64–127.*` Tailscale, `*.local`, IPv6 `fd…`/`fe80…`) | Connects, and shows a small "Not encrypted (home network)" mark |
| `http://` to a public address | Asks first: "Your password and everything you do here travel unencrypted. Use HTTPS (`servix https`)." The user may go on |
| `https://` with a self-signed certificate (`servix https <domain> --self-signed`) | Not in v1: the phone refuses it. Later: show the certificate's fingerprint once, the user accepts, the app pins it (needs a native module). Until then: Let's Encrypt (`servix https <domain>`) or a VPN |

Settings that make this possible:

- iOS (`app.config.ts` → `ios.infoPlist`): `NSAppTransportSecurity` with `NSAllowsArbitraryLoads: true` and
  `NSAllowsLocalNetworking: true`; `NSLocalNetworkUsageDescription`: "Servix connects to the servers you add on your
  network." Apple asks why arbitrary loads are on: the review notes say that the app connects to servers its users
  host themselves, at addresses only they know, often on a home network without HTTPS.
- Android: `usesCleartextTraffic` on (through `expo-build-properties`).

## 3. Signing in

The server side is done (commit `5d462a5`, see §4). The flow:

```
App                                              Server
 │ GET  /api/v1/panel                         ──▶ { product: "servix", version, firstRun, sso }
 │ POST /api/auth/sign-in/email {email,password} (no Origin header)
 │                                             ◀── 200 + header set-auth-token: <token>         (no two-factor)
 │                                             ◀── 200 { twoFactorRedirect: true } + cookie      (two-factor on)
 │ POST /api/auth/two-factor/verify-totp {code}            ← or verify-backup-code
 │      Cookie: <that cookie>   Origin: servix://app
 │                                             ◀── 200 + header set-auth-token: <token>
 │ every request: Authorization: Bearer <token>
 │ POST /api/auth/sign-out (Bearer)            ──▶ the session ends
```

- **The token** is kept in the phone's keychain (`expo-secure-store`), one per server, never anywhere else.
- **Any answer with a `set-auth-token` header** replaces the stored token (Better Auth renews a session once a day
  as it is used; a session lasts 30 days unused).
- **`Origin: servix://app`** is sent only on the two-factor step. It is `APP_ORIGIN` in `packages/auth`, and it
  fixes the app's URL scheme: the app's scheme **must be `servix`**.
- **The two-factor cookie** comes from the sign-in answer's `Set-Cookie`; the app reads it and sends it back once.
  The app does not keep a cookie jar: React Native's networking would otherwise keep cookies by itself, so requests
  are made with `credentials: 'omit'` and the cookie is sent by hand.
- **Passkeys** do not work in the app: a phone app can only use passkeys for domains written into the app when it
  is built, and every server has its own. Password + two-factor, then the app lock (§11).
- **SSO (Google, Microsoft, GitHub)**: not in v1. It needs the sign-in to come back into the app through a link
  (`servix://…`) and a small server change; each server's OAuth apps would need that address as a redirect.
  Shown in the app as "This server also offers SSO: sign in with a password here, or use the browser."
- **Signing out** in the app ends the session on the server and deletes the token. Removing a server from the list
  signs out first.

## 4. What the server already does for the apps

Done in commit `5d462a5` (2026-10-27) and released in **`v1.0.316`** (2026-10-28), the **oldest server the apps
support** (§12).

| What | Where |
|---|---|
| App sign-in with a token (Better Auth `bearer` plugin, signed tokens only); the token header is taken away from browsers | `packages/auth/src/index.ts` (`sessionTokenForApps`), `apps/api/src/main.ts` |
| `servix://app` trusted by Better Auth and by the API's OriginGuard | `packages/auth` (`APP_ORIGIN`), `apps/api/src/core/http/origin.guard.ts` |
| One-time WebSocket tickets: `POST /api/v1/me/socket-ticket`, then `?ticket=` on the terminal, container shell and VM console | `apps/api/src/core/auth/socket-auth.ts` |
| `GET /api/v1/panel` without signing in | `apps/api/src/modules/panel/` |
| The whole OpenAPI document as a file, checked by a test | `apps/api/openapi/openapi.json`, `pnpm --filter @servix/api docs:openapi` |
| Tests | `apps/api/test/phone-apps.e2e.ts` |

**Still to do on the server** (each in §16):

- Release it (`dev` → `main`).
- A check in CI that a change to `openapi.json` breaks nothing an app uses (§12).
- If the owner says yes: QR pairing (§2.1), push devices (§10), SSO for apps (§3).

## 5. Tools and libraries

**The rule for versions: the latest LTS where a tool has one, else the latest stable release** — never a beta,
release candidate or canary.

| Kind | Which |
|---|---|
| Node.js | The latest LTS: 24 "Krypton" on 2026-10-27 (`.nvmrc`). Node.js 26 becomes LTS at the end of October 2026; the app moves with the rest of the repository when `.nvmrc` does |
| Expo SDK and its `expo-*` modules | The latest stable SDK (Expo has no LTS); `npx expo install` picks the module versions that match it |
| React Native, React | The versions the Expo SDK names (React Native has no LTS) |
| Other libraries | The latest stable release that works with that SDK |
| JDK (only for building Android on our own machine) | The LTS that React Native's Android build asks for; EAS builds need none |
| Xcode (only with a Mac) | The latest stable, as App Store submissions require |

Versions below are those current on 2026-10-27. At the start of Phase 2, take what `npx create-expo-app@latest`
gives and the versions the Expo SDK of that day names; write the chosen ones here.

### 5.1 The base

| Tool | Version | Why |
|---|---|---|
| **Expo** (SDK) | 58 (`~58.0.19`) | React Native with the hard parts done: builds, native modules, updates, the router. The standard way to build React Native apps |
| **React Native** | 0.88.0 | iPhone and Android from one codebase |
| **React** | 19.3.0 | The same as the web panel's (`apps/web`) |
| **TypeScript** | 6.0.3 | The same as the rest of the repository |
| **Expo Router** | 58 (`~58.0.26`) | Screens as files, like the web panel's `app/` folder in Next.js; deep links for free |
| **EAS** (Expo Application Services), `eas-cli` | 26 | Builds the apps in the cloud (iOS without a Mac), sends them to the stores, ships JavaScript updates |
| **expo-dev-client** | 58 (`~58.0.15`) | A development build of our own app (Expo Go cannot load our native modules) |
| **Node.js** | 24 (`.nvmrc`) | As the rest of the repository |
| **pnpm** | 12 (the workspace's) | The app is one more workspace in `apps/` |

### 5.2 Talking to the server

| Library | Version | For |
|---|---|---|
| **openapi-typescript** | 7.13.0 | Types of every route, generated from `apps/api/openapi/openapi.json` |
| **openapi-fetch** | 0.17.0 | A small typed `fetch` over those types: `client.GET('/api/v1/server/docker/containers')` is checked by the compiler |
| **@tanstack/react-query** | 5.103.2 | Reading and caching, refetch, polling — the same library and habits as the web panel |
| **@tanstack/query-async-storage-persister** + **react-native-mmkv** 4 | 5.105.0 / 4.3.2 | Keeping the last answers on the phone so the app opens with data at once (§8) |
| **@servix/types**, **@servix/validation**, **@servix/permissions** | workspace | The same response types, Zod input rules and role map as the web panel and the API. They are plain TypeScript (no Node.js), so they run in the app |
| **zod** | 4.6.5 | Through `@servix/validation`, for forms (the web panel uses no form library either) |
| **@react-native-community/netinfo** | 12.0.1 | Knowing when the phone is offline |

### 5.3 Screens and look

| Library | Version | For |
|---|---|---|
| **React Native `StyleSheet`** (`src/lib/theme.ts`) | built-in | The web panel's colour tokens copied from `packages/ui/src/styles.css` into `apps/mobile/src/lib/theme.ts` |
| **lucide-react-native** | 1.61.0 | The web panel's icons (`lucide-react`) |
| **@shopify/flash-list** | 2.3.2 | Long lists (containers, processes, files, logs) without stutter |
| **react-native-gesture-handler** | ~3.3.0 | Swipes and long presses (a row's actions) |
| **react-native-reanimated** | 4.7.1 | Smooth animation; needed by the next two |
| **@gorhom/bottom-sheet** | 5.2.14 | Action sheets and the password (step-up) sheet |
| **react-native-keyboard-controller** | 1.22.7 | Inputs that stay above the keyboard (AI Chat's composer, forms) |
| **react-native-safe-area-context** | ~5.10.1 | Notches and home bars |
| **react-native-svg** | 15.16.0 | Charts and the logo |
| **expo-image** | ~58.0.17 | Avatars and pictures, cached |
| **react-native-marked** | 8.3.2 | Markdown in AI Chat's answers (the web panel uses `react-markdown`, which is for the browser) |
| **expo-haptics**, **expo-clipboard**, **expo-status-bar**, **expo-system-ui**, **expo-splash-screen**, **expo-font** | 58 | The small things a phone app is expected to do |

Charts (the dashboard's live charts and trends): drawn with `react-native-svg`. Kept simple and the same shapes as the
web panel's; a charting library only if that turns out hard.

### 5.4 Phone features

| Library | Version | For |
|---|---|---|
| **expo-secure-store** | 58 | Tokens in the Keychain (iOS) and Keystore (Android) |
| **expo-local-authentication** | 58 | The app lock: Face ID, Touch ID, fingerprint (§11) |
| **react-native-webview** | 14 | The terminal, the VM console and the file editor (§9) |
| **@xterm/xterm** 6, **@xterm/addon-fit** | as the web | The terminal, inside the WebView |
| **@novnc/novnc** | as the web | The VM console, inside the WebView |
| **CodeMirror 6** | as the web | The file editor, inside the WebView |
| **expo-file-system**, **expo-document-picker**, **expo-sharing** | 58 | Files: download, upload, share |
| **expo-localization** | 58 | The phone's language, as a first guess (§13) |
| **expo-linking**, **expo-web-browser** | 58 | Opening the panel in the browser where the app has no screen for something |
| **expo-camera** | 58 | Scanning the QR code — only with QR pairing (needs the owner's yes) |
| **expo-notifications** | 58 | Push notifications — only with push (needs the owner's yes) |
| **expo-updates** | 58 | JavaScript updates without a store release (§15) |
| **expo-build-properties** | 58 | Android cleartext, minimum versions |

### 5.5 Testing and quality

| Tool | For |
|---|---|
| **jest-expo** 58 + **@testing-library/react-native** 14 | Unit and component tests |
| **Maestro** (CLI from maestro.mobile.dev; not the npm package of that name) | End-to-end flows on a simulator or a phone, against the development stack: add server, sign in, two-factor, restart a container |
| **oxlint**, **prettier** | The repository's own linting and formatting, extended to `apps/mobile` |
| **oasdiff** | In CI: refuses an API change that would break an app (§12) |

### 5.6 Accounts and machines

| What | Cost (2026) | Notes |
|---|---|---|
| Apple Developer Program | USD 99 a year | Enrol as an organisation (TECHSHAN), which needs a D-U-N-S number: allow a few weeks |
| Google Play Console | USD 25 once | Enrol as an organisation. A new personal account must run a closed test with 12 testers for 14 days before it may publish |
| Expo account (EAS) | Free tier to start | The free tier has a monthly number of builds and slower queues; a paid plan when releases get frequent |
| A Mac | Optional | Not needed to build (EAS builds iOS in the cloud). Useful for the iOS simulator and Xcode's tools |
| An iPhone and an Android phone | — | Real devices for testing on a home network, Tailscale and HTTPS |
| Android Studio | Free | The Android emulator (runs on Linux, as the development server) |

## 6. Repository layout

```
apps/mobile/                      the app (@servix/mobile)
  app/                            screens, by Expo Router — thin: they read params and render a feature view
    _layout.tsx                   providers: query client, theme, i18n, app lock, step-up sheet
    index.tsx                     the list of servers
    add-server.tsx
    [server]/                     everything inside one server; [server] is the id of a saved server
      _layout.tsx                 that server's API client and session; sends a signed-out server to sign-in
      sign-in.tsx
      two-factor.tsx
      (tabs)/_layout.tsx          the tab bar: Home · AI Chat · Notifications · More
      (tabs)/index.tsx            the dashboard (My Server)
      (tabs)/chat/…
      (tabs)/notifications.tsx
      (tabs)/more.tsx             the rest of the menu, as the web panel's drawer on a phone
      docker/…  vms/…  files/…  storage/…  smb/…  settings/<page>/…  systems/…  profile/…
  src/
    features/<domain>/            as apps/web/src/features: <domain>-view.tsx, components/<one>.tsx,
                                  api/queries.ts, api/actions/use-<action>.ts, api/invalidate.ts
    components/                   app-wide building blocks, one per file (Button, Card, ListRow, StatusPill, Sheet, …)
    lib/
      api.ts                      openapi-fetch client for one server: base URL, Bearer token, problem+json → ApiError
      auth.ts                     sign-in, two-factor, sign-out, token renewal
      servers.ts                  the saved servers (MMKV) and their tokens (SecureStore)
      socket-ticket.ts            POST /me/socket-ticket, then the WebSocket URL
      step-up.ts                  withStepUp(), as apps/web/src/lib/step-up.ts
      query-keys.ts               query keys, each starting with the server's id
      server-features.ts          what each server version can do (§12)
      i18n/                       t() and tk(), the same words as the web panel (§13)
    web-screens/                  the HTML pages run in WebViews: terminal, vm-console, editor (§9)
  assets/                         icon, splash, fonts (the web panel's)
  app.config.ts                   name, scheme "servix", bundle ids, permissions texts, plugins
  eas.json                        build profiles: development, preview, production
  metro.config.js                 Metro in a pnpm workspace (watchFolders = the repository)
  maestro/                        end-to-end flows

packages/api-client/              (@servix/api-client) the types generated from apps/api/openapi/openapi.json
  src/schema.d.ts                 written by `pnpm --filter @servix/api-client generate`; checked in CI
```

Rules, as in [CONVENTIONS.md](CONVENTIONS.md) for the web panel:

- One component per file, one mutation hook per action, queries of a domain in `api/queries.ts`.
- Screens in `app/` stay thin; the work is in `src/features/`.
- Query keys only from `src/lib/query-keys.ts`, each beginning with the server's id, so two servers never share an
  answer.
- Sizes and colours from the theme tokens, never written by hand.
- Every text a person reads is `t('English text')` (§13).
- `apps/mobile` is linted, typechecked and unit-tested with the rest (`pnpm lint`, `pnpm typecheck`, `pnpm test`), and
  left out of `pnpm build` (EAS builds it) and out of the server release (`scripts/build-release.sh` packs the
  repository without `docs/`; `apps/mobile` and `packages/api-client` are to be left out the same way).

**pnpm and Metro.** Expo supports pnpm workspaces. If Metro cannot resolve something through pnpm's links, the fix
is in `metro.config.js` (`watchFolders`, `resolver.nodeModulesPaths`) — not `node-linker=hoisted`, which would
change how the whole repository installs. Check this first thing in Phase 2.

## 7. Screens

The app follows the web panel's menu (SYSTEM-DESIGN §2). A screen comes in three sizes:

- **Native**: built for the phone (most screens).
- **WebView**: a part that is a browser technology already (terminal, VM console, code editor), run in a WebView
  inside a native screen (§9).
- **Open in the panel**: a rare, heavy form not worth a phone screen yet; it opens the panel's page in the
  browser (`expo-web-browser`). Each one is listed, and moves to Native in a later release.

What a person may not open is not shown, from `GET /api/v1/me` as in the web panel; the server refuses it anyway.

### 7.1 Release 1.0 — "the server in your pocket"

| Screen | What | API |
|---|---|---|
| Server address (the first screen) | Address → check → sign in (§2.1), as the Immich app | `GET /api/v1/panel` |
| Servers | The saved servers when there is more than one: state (reachable, signed in, version), switch, add, remove | `GET /api/v1/panel` each |
| Sign in, Two-factor | §3, with backup codes | `/api/auth/*` |
| Home (My Server dashboard) | What the server is and how it is doing; live CPU, memory, network, disks; health; recent activity | `/api/v1/server/overview` and the dashboard's other `/api/v1/server/…` routes |
| Docker › Containers | List, state, start, stop, restart, pause; a container's logs and stats | `/api/v1/server/docker/containers…` |
| Settings › Services | List; start, stop, restart, enable at boot | `/api/v1/server/services…` |
| AI Chat | Conversations, new conversation, send, the steps it runs, approve or refuse a command, stop | `/api/v1/chats…` |
| Notifications | The bell: list, unread count, mark read; Telegram on/off stays in the panel | `/api/v1/me/notifications…` |
| Systems | Servix's own services, alerts, events, restart | `/api/v1/systems…` |
| Profile | Name, language, sign out; "Sessions" opens the panel | `/api/v1/me…` |
| Licence | When the server answers 402: the state and "Enter your key in the panel" (no buying in the app, §15.5) | `GET /api/v1/licence/lock` |
| App settings | App lock, the servers, about | — (on the phone) |

### 7.2 Release 1.1 — "fix it from anywhere"

| Screen | Size |
|---|---|
| Terminal (Server Settings › Terminal: tmux sessions, snippets) | WebView (§9) |
| Docker: shell in a container, images, volumes, networks, stacks (Compose: up, down, logs) | Native + WebView for the shell |
| Files: browse, download, upload, rename, delete, edit text | Native + WebView for the editor |
| Virtual Machines: list, start, stop, force off, snapshots, console | Native + WebView for the console |
| Logs (system, service, container, kernel) | Native |
| Processes (details, signals, priority) | Native |
| Monitoring & Alerts | Native |
| Packages & Updates; the panel's own update (Updates) | Native |

### 7.3 Release 1.2 and after — the rest of the menu

Storage, SMB Shares, Network, Remote Access, Users & Groups, Security, Certificates, Backup & Recovery, Scheduled
Jobs, DNS, Time, Boot & Kernel, Diagnostics, Advanced, Configuration Files, Server Tools; AI Agents and Skills;
the panel's Settings (members, email, address, API keys, audit log). Each page is Native or "Open in the panel" at
first, decided page by page by how often it is used on a phone.

### 7.4 Navigation

```
Servers ──▶ [one server]
              ├── Home            (tab)
              ├── AI Chat         (tab — only for those who may use it)
              ├── Notifications   (tab, with the unread count)
              └── More            (tab) ── Docker, VMs, Files, Storage, SMB, Server Settings ›…, Systems,
                                           AI Agents, Skills, Settings (panel), Profile, Switch server
```

Deep links (`servix://<server-id>/docker/containers/<id>`) open a screen directly; push notifications use them.

## 8. Data, live updates and errors

- **One API client per server** (`src/lib/api.ts`): the server's address, `Authorization: Bearer <token>`,
  `credentials: 'omit'`, JSON. Answers that are not 2xx become an `ApiError` with `status`, `code`, `detail` and the
  field errors — the same shape as `apps/web/src/lib/api.ts`.
- **TanStack Query** as in the web panel. The same polling intervals as the web panel's hooks (AI Chat: every
  second while a message is pending, every 15 seconds otherwise). Polling pauses when the app goes to the
  background (`focusManager` + `AppState`) and refetches when it comes back (`onlineManager` + NetInfo).
- **Kept on the phone**: the last answers, in MMKV, encrypted with a key kept in SecureStore, so the app opens with
  data at once and shows "Last updated 2 min ago" when offline. Nothing is changed while offline: a change needs
  the server.
- **Retries**: reads retry twice. A POST that is retried sends the same `Idempotency-Key` (the API keeps the answer
  for a day), so a flaky connection never runs an action twice.
- **Errors the app acts on** (the API's `code`):

| Code | The app |
|---|---|
| 401 `UNAUTHENTICATED` | The session ended: back to sign-in for that server, the other servers untouched |
| 402 `LICENCE_REQUIRED` | The Licence screen |
| 403 `STEP_UP_REQUIRED` | The password sheet, `POST /api/v1/me/step-up`, then the same call once more (`withStepUp`, as the web panel) |
| 403 `FORBIDDEN`, `AREA_NOT_ALLOWED` | "Your role does not allow this" (the API's text) |
| 403 `FORBIDDEN_ORIGIN` | A bug in the app (it sends no Origin, or `servix://app`): reported as such |
| 404 on `GET /api/v1/panel` | "Not a Servix panel, or one older than this app" (§12) |
| 429 `RATE_LIMITED` | Waits and tries again later; says so if it lasts |
| Network error, timeout | "Can't reach <server>" with what to check (same network? VPN on? address?) |

Messages from the API are in English (they are not translated yet, as in the web panel).

## 9. Terminals, consoles and the file editor

These three are browser technologies in the web panel (xterm.js, noVNC, CodeMirror). The app runs the same libraries
in a `react-native-webview`, from HTML pages **inside the app** (`src/web-screens/`, bundled at build time — never
loaded from the server or the internet).

```
Native screen ── POST /api/v1/me/socket-ticket ──▶ { ticket } (30 s, once)
     │
     └─ WebView (xterm.js) ── wss://<server>/api/v1/ai-agents/terminal?mode=tmux&session=<name>&ticket=<ticket> ──▶ API ──▶ host agent
```

- The native screen asks for a ticket and hands the WebView the full socket address; the WebView opens it. The token
  never enters the WebView.
- A dropped connection asks for a new ticket each time. The terminal of Server Settings › Terminal attaches to a tmux
  session (`mode=tmux&session=<name>`), so the work on the server goes on while the phone is away.
- Keyboard: a bar above the phone's keyboard with Esc, Tab, Ctrl, Alt, arrows, `|`, `~`, `/` — a terminal is not
  usable on a phone without it.
- The container shell needs the password confirmed first (step-up), as in the web panel.
- The editor saves through the same route as the web panel's editor (`/api/v1/server/files/…`), called by the
  native screen, not by the WebView.
- Messages between the native screen and the WebView (`postMessage`) are few and typed: resize, theme, font size,
  "closed", "save".

## 10. Push notifications

**Needs the owner's yes**, because it adds a service at TECHSHAN. Until then the bell (Notifications tab), Telegram
and email do the job.

**Why a relay.** A push reaches a phone only through Apple (APNs) or Google (FCM), with keys that belong to the
app's publisher. Those keys cannot be given to every server. So:

```
Server's API (NotificationService, beside Telegram and email)
   └─▶ techshan.app/api/push  { device token, notification id, server id }   ← TECHSHAN's relay
          └─▶ Expo Push Service ─▶ APNs / FCM ─▶ the phone
                                                   └─▶ the app opens, fetches the notification from its server
```

- **The relay sees no content**: only "a notification for this device from this server". The phone shows "New alert
  on <server name>" and fetches the text from the server itself. (Optionally later: the text encrypted with a key
  only the phone and the server share.)
- **Server work**: a `PushDevice` table (user, session, Expo push token, platform, app version);
  `POST/DELETE /api/v1/me/push-devices`; `NotificationService.notify` queues a push job for the worker as it does an
  email; an on/off preference beside Telegram's. A device is forgotten when its session ends.
- **Relay work** (techshan.app): one endpoint, authenticated by the server's licence/Server ID, rate-limited,
  holding the Expo access token.
- **App work**: `expo-notifications`; ask permission after the first sign-in, not at first launch; a tap opens the
  deep link of the notification.
- **Which notifications**: those the bell has today (alerts, security). AI Chat waiting for a command to be approved
  is a good candidate, but it is a new notification kind: owner's yes.

## 11. Security

The server enforces everything (roles, parts of the server, step-up, audit). The app adds what a phone needs.

| Risk | What the app does |
|---|---|
| A lost or stolen phone | Tokens only in the Keychain/Keystore (`expo-secure-store`, available after first unlock, this device only — not in backups). **App lock** with Face ID/fingerprint (`expo-local-authentication`), on by default when the phone has one, after 5 minutes in the background (adjustable). The owner ends the phone's session from the panel (Profile › Sessions) |
| Someone reading the screen in the app switcher | The app covers its screen when it goes to the background |
| Data kept on the phone | The cached answers (§8) are encrypted (MMKV with a key in SecureStore) and deleted when a server is removed or signed out |
| A password over plain HTTP | §2.3: allowed on private networks with a mark, asked about on public addresses |
| A fake server | The user typed or scanned the address; `GET /api/v1/panel` must answer as Servix. HTTPS proves the domain |
| The token reaching something else | Only `src/lib/api.ts` and `src/lib/auth.ts` read it. Never logged, never put in a URL, never given to a WebView (WebSockets use tickets) |
| A browser page taking the app's place | `servix://app` cannot be sent by a page, and the server takes a token only from the `Authorization` header |
| Tracking | None. No analytics, no advertising identifiers. Crash reports only if the owner says yes (§17), and then without personal data and opt-in |

App store privacy answers: "Data not collected" (Apple), nothing collected or shared (Google), as long as there are no
crash reports; the privacy policy at techshan.app says the app talks only to the servers its user adds.

## 12. Old servers, new apps

A phone updates its apps by itself; a server is updated when its owner runs `servix update` or presses Update. For
months, new apps will meet old servers, and old apps new servers.

1. **The oldest server** the apps support: `v1.0.316`, the first release with `GET /api/v1/panel`. Older
   ones answer 404 there: the app says "Update Servix on this server (`servix update`)".
2. **What a version can do**: `src/lib/server-features.ts` maps features to the first server version that has them.
   A screen for something the server is too old for is hidden or says "Needs Servix vX or newer". The version
   comes from `GET /api/v1/panel` (a `dev` version counts as the newest).
3. **The API only grows** within `/api/v1`: new routes and new fields are fine; renaming or removing a route or a
   field, or making an optional input required, is not. A change that must break goes to `/api/v2`, with `/api/v1`
   kept for as long as apps use it.
4. **CI keeps the promise**: `oasdiff breaking` compares `apps/api/openapi/openapi.json` with the one in the last
   release and fails the build on a breaking change, unless the commit says why (a route no app uses).
5. **The app tolerates more**: an unknown field is ignored; an unknown value of an enum is shown as it is, never a
   crash.
6. **The test matrix** (§14): the app against the server on `dev` and against the oldest supported server.

## 13. Languages

The web panel speaks 11 languages (`apps/web/src/lib/i18n/languages.ts`), with the English text as the key, through
`t()` and `./lang-sync.sh`. The app does the same and **shares the dictionary**:

1. Move the locale files to a package, `packages/locales` (`en.json`, `ja.json`, …), used by the web panel and the
   app. One text translated once serves both.
2. `t()` / `tk()` for the app in `apps/mobile/src/lib/i18n`, the same signatures as the web panel's (the web one is
   tied to Next.js's Server Components, so it is not shared as code).
3. `./lang-sync.sh` scans `apps/mobile` as well as `apps/web`.
4. The language is the profile's Language (Profile › Preferences), as in the web panel, read from `GET /api/v1/me`;
   before signing in, the phone's language (`expo-localization`) when it is one of the 11, else English.
5. Arabic is written right to left: `I18nManager` and layout checked in that language.

## 14. Testing

| Level | Tool | What |
|---|---|---|
| Unit | jest-expo | `lib/` (API client, token renewal, address rules of §2.3, server-features), hooks |
| Components | @testing-library/react-native | Each building block and each form (validation messages, disabled states) |
| End to end | Maestro, on the Android emulator (CI) and on phones | Add server, sign in, two-factor, a container restart, AI Chat approve, step-up, sign out — against the development stack (`pnpm dev:up`) with a test account |
| API contract | The API's integration tests | `apps/api/test/phone-apps.e2e.ts` already covers app sign-in, tickets and `/panel`; each server change for the apps gets its test there |
| By hand, each release | Real phones | A home network over HTTP, Tailscale, a domain with HTTPS; iPhone and Android; light and heavy servers; a slow network; Arabic |
| Compatibility | Maestro against two servers | The current `dev` and the oldest supported version (§12) |

CI (`.github/workflows/ci.yml`, the self-hosted runner): lint, typecheck and unit tests of `apps/mobile` with the
rest; the `api-client` types up to date; `oasdiff`. The Maestro flows run before each release (they need an
emulator, which the runner can host).

## 15. Building, publishing and updating

### 15.1 Names and identifiers (decide once: they cannot change after publishing)

| | Proposed |
|---|---|
| App name | **Servix** |
| URL scheme | **servix** (fixed: `APP_ORIGIN` is `servix://app`) |
| iOS bundle id / Android package | `app.techshan.servix` (TECHSHAN's domain, reversed) |
| Publisher | TECHSHAN (organisation accounts, §5.6) |
| Icon, splash | The web panel's logo and colours (`apps/web/src/app/icon.png`, `apple-icon.png`) |

### 15.2 Build profiles (`eas.json`)

| Profile | Who | Store |
|---|---|---|
| `development` | Developers: a development build with the dev client, connecting to the development stack | Installed directly |
| `preview` | Testers | TestFlight (iOS), internal testing track (Android) |
| `production` | Everyone | App Store, Google Play |

Version numbers: the app has its own (`1.0.0`, `1.1.0`, …), separate from the server's. EAS counts build numbers
itself (`autoIncrement`).

### 15.3 Releasing

1. `eas build --profile production --platform all` (from the developer's machine or a workflow on a tag
   `mobile-v*`).
2. `eas submit` to App Store Connect and Google Play.
3. Store pages: description, screenshots (taken by Maestro), privacy answers (§11), support URL and privacy policy
   on techshan.app.
4. **Apple's review needs a server it can sign in to**: a demo Servix server reachable over HTTPS, with a demo account
   whose role changes nothing important (viewer, or an operator with a few parts), reset every night; its address
   and account go in the review notes, with a sentence on self-hosting.
5. Encryption: the app uses only standard HTTPS → `ITSAppUsesNonExemptEncryption: false`.
6. Staged rollout on Google Play (10 % → 100 %), phased release on the App Store.
7. The same tag in git; release notes written by hand, no AI attribution (CLAUDE.md).

### 15.4 JavaScript updates (`expo-updates`, EAS Update)

A fix in JavaScript reaches phones without a store review, on the channel of its build (`preview`, `production`).
Rules: only fixes and small changes; anything with a new native module, a new permission or a new feature goes
through the stores. An update is published to `preview` first, then `production`.

### 15.5 Money

The app is free. The licence is bought on techshan.app, not in the app: a purchase inside an iPhone app must go
through Apple's in-app purchase. The Licence screen says what the server's licence is and "Enter your key in the
panel" — no buy button, no link to a purchase page in the iOS app.

Account deletion (an App Store rule for apps that create accounts) does not apply: the app creates none. Profile
says where an account is removed (the panel's Settings › Members, by an administrator).

## 16. The plan, phase by phase

Each phase ends with its "done when". Nothing in a later phase starts before the earlier phase is done, except where
said.

### Phase 0 — Decisions and accounts (owner) · 1–3 weeks, runs beside Phase 1–2

- [ ] Decide §17 (at least: name and bundle id, QR pairing, push, crash reports).
- [ ] D-U-N-S number for TECHSHAN; Apple Developer Program as an organisation.
- [ ] Google Play Console as an organisation.
- [ ] Expo account (organisation "techshan"); invite the developers.
- [ ] Privacy policy and support pages on techshan.app (the app's section).
- [ ] An iPhone and an Android phone for testing.

**Done when** the accounts exist and the decisions are written in §17.

### Phase 1 — The server · done, then release

- [x] App sign-in with a token, `servix://app`, socket tickets, `GET /api/v1/panel`, `openapi.json` (commit `5d462a5`).
- [x] Release it: `dev` → `main` (`build.sh`): `v1.0.316`, written in §12 as the oldest supported.
- [ ] `oasdiff breaking` in CI against the last release's `openapi.json` (§12).
- [x] Leave `apps/mobile` and `packages/api-client` out of the server's release bundle (`scripts/build-release.sh`)
  and out of a build from source on a server (`infrastructure/native/setup.sh`).
- [ ] With the owner's yes: QR pairing in Profile (§2.1) — with its test in `apps/api/test/` and its texts in `t()`.

**Done when** a released server answers `GET /api/v1/panel` and CI refuses a breaking API change.

### Phase 2 — The project · about 1 week

- [x] `npx create-expo-app@latest apps/mobile` (Expo Router, TypeScript); package name `@servix/mobile`.
- [x] Workspace wiring: `pnpm-workspace.yaml` already takes `apps/*`; `metro.config.js` for the monorepo; check
  that `@servix/types`, `@servix/validation`, `@servix/permissions` import and run.
- [x] `tsconfig.json` from `@servix/config`; `oxlint`, `prettier` and `turbo` tasks (lint, typecheck, test; no build).
- [x] `app.config.ts`: name, scheme `servix`, bundle ids, iOS ATS and local network texts, Android cleartext (§2.3).
- [x] `eas.json` with the three profiles.
- [ ] First `development` builds for an iPhone and an Android phone.
- [x] React Native `StyleSheet` (`src/lib/theme.ts`) with the colour tokens of `packages/ui/src/styles.css`, the web panel's fonts; dark theme.
- [x] `packages/api-client`: `openapi-typescript` → `src/schema.d.ts`; a `generate` script.
- [x] CI checks `packages/api-client/src/schema.d.ts` is current.
- [x] jest-expo and Testing Library set up with local unit tests.
- [x] One test running in CI (the app's unit tests run with the others).

**Done when** a development build opens on both phones, shows a screen in the panel's colours, and CI lints,
typechecks and tests the app.

### Phase 3 — Foundations · 2–3 weeks

- [x] `lib/servers.ts`: saved servers (MMKV), tokens (SecureStore).
- [x] `lib/api.ts`: openapi-fetch per server, `ApiError`, `Idempotency-Key`, renewing the token from `set-auth-token`.
- [x] The first screen (server address, as the Immich app), address rules (§2.3), `GET /api/v1/panel`, the
  messages of §2.1; the list of servers for a second one.
- [x] Sign in, two-factor (code and backup code), sign out, remove server.
- [x] The `[server]` layout: a signed-out server goes to sign-in; 401 handling.
- [x] `withStepUp` and the password sheet; 402 → Licence screen.
- [x] Building blocks: Button, IconButton, Card, ListRow, Section, StatusPill, EmptyState, ErrorState, Sheet,
  ConfirmSheet, TextField, Switch, Badge, Skeleton — each in its own file, each with a test.
- [x] Tabs and the More menu, from `GET /api/v1/me` (roles and parts).
- [x] i18n: the app's `t()` (`apps/mobile/src/lib/i18n/`), `lang-sync.sh` scanning `apps/mobile`.
- [ ] i18n: the dictionaries moved from `apps/web/src/locales` to `packages/locales`. Until then the app reads the
  web panel's files, which `lang-sync.sh` fills for both.
- [x] App lock (Face ID / fingerprint), the cover in the app switcher.
- [x] Query cache kept on the phone (encrypted), offline banner, polling pause in the background.

**Done when** a person can add a server, sign in with two-factor, see their own name from `/me`, lock and unlock the
app, go offline and back, and sign out — on both phones, in English and one other language.

### Phase 4 — Release 1.0 screens · 4–6 weeks

- [x] Home (dashboard) with live charts.
- [x] Docker › Containers: list, actions, logs, stats.
- [x] Settings › Services.
- [x] AI Chat: list, conversation, composer, steps, approve/refuse, stop.
- [x] Notifications.
- [x] Systems.
- [x] Profile (minimal), App settings, Licence.
- [x] `lib/server-features.ts` with the first entries.
- [x] Each screen: its loading, empty and error states; its permission rule; its texts in `t()`; its unit tests;
  checked beside the web panel's page for names and look.

**Done when** each screen of §7.1 works against the development stack and a released server, by a person with each
role (owner, admin, operator, viewer).

### Phase 5 — Testing and the beta · 2–3 weeks

- [ ] Maestro flows of §14; screenshots for the stores from them.
- [ ] Real phones on: home network over HTTP, Tailscale, a domain with HTTPS; a slow network; Arabic.
- [ ] Against the oldest supported server.
- [ ] `preview` builds to TestFlight and Google Play's internal track; a group of real users for two weeks.
- [ ] Fix what they find; speed (start time, long lists), memory, battery (no polling in the background).

**Done when** two weeks of beta pass with no crash and no blocking problem left open.

### Phase 6 — Into the stores · 1–2 weeks (review time included)

- [ ] The demo server and account for Apple's review (§15.3).
- [ ] Store pages, screenshots, privacy answers, review notes.
- [ ] `production` builds, `eas submit`, answer the reviewers.
- [ ] Staged rollout; a note in the panel's release notes and on techshan.app that the apps exist.

**Done when** Servix 1.0 is in both stores.

### Phase 7 — Release 1.1 · 4–6 weeks

- [ ] `src/web-screens/`: terminal (xterm.js), with the key bar; VM console (noVNC); editor (CodeMirror).
- [ ] The screens of §7.2.
- [ ] With the owner's yes: push notifications (§10) — server, relay and app together.

### Phase 8 — Release 1.2 and after

- [ ] The rest of the menu (§7.3), page by page, most used first.
- [ ] With the owner's yes: SSO in the app (§3), self-signed certificates with pinning (§2.3), the relay (§2.2).
- [ ] Every server release: does it need an app change? Every app release: does it still work with the oldest
  supported server?

### The order at a glance

```
Phase 0  decisions & accounts   ████████████
Phase 1  server (done) + release ███
Phase 2  project                   ████
Phase 3  foundations                   ██████████
Phase 4  1.0 screens                             ████████████████████
Phase 5  testing & beta                                              ██████████
Phase 6  stores                                                                ██████
Phase 7  1.1                                                                         ████████████████████
```

About four to five months from the start of Phase 2 to 1.0 in the stores, for one developer full time; Phase 0 runs
beside the first phases.

## 17. Decisions for the owner

| # | Decision | Proposed | Decided |
|---|---|---|---|
| 1 | App name, bundle id | Servix, `app.techshan.servix` | |
| 2 | QR pairing (a QR code in the panel's Profile) | Yes, in Phase 1 | |
| 3 | Push notifications through a TECHSHAN relay | Yes, in 1.1 | |
| 4 | AI Chat "waiting for your approval" as a notification | Yes, with push | |
| 5 | Crash reports (e.g. Sentry), opt-in, no personal data | No in 1.0; decide after the beta | |
| 6 | SSO in the app | Later (1.2+) | |
| 7 | Self-signed certificates with pinning | Later (1.2+) | |
| 8 | The relay (HTTPS address for every server) | Later; a product decision | |
| 9 | The oldest server supported | The first release after `v1.0.315` | |
| 10 | App lock on by default | Yes, after 5 minutes away | |
| 11 | Minimum iOS and Android versions | Those of the Expo SDK at Phase 2 | |

## 18. Risks

| Risk | What we do |
|---|---|
| Apple rejects the app (it cannot sign in, or "just a website") | The demo server and clear review notes; native screens, not a web wrapper |
| Metro and pnpm disagree in the monorepo | Checked first in Phase 2; fixed in `metro.config.js` |
| A server change breaks the app in people's hands | §12: the API only grows, `oasdiff` in CI, the test matrix |
| Users cannot reach their server from outside | Clear help on Add server (§2.2); VPN and `servix https` already in the panel; the relay later |
| Plain HTTP on public addresses | Asked before connecting; HTTPS made easy by `servix https` |
| The terminal is hard to use on a phone | The key bar; tmux so a session survives; landscape |
| Two copies of a screen (web and app) drift apart | Shared types, validation, permissions and texts; each app screen checked beside its web page |
| Library versions move fast | Expo SDK upgrades twice a year, planned as their own small tasks |
