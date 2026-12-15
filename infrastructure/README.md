<!-- Author: RAUSHAN KUMAR CHAUDHARY -->
# Infrastructure

## Development stack (Docker, live reload)

```
pnpm dev:up      # build image + start everything (Postgres, Redis, packages, api, worker, web)
pnpm dev:logs    # follow logs of all app containers
pnpm dev:ps      # status
pnpm dev:down    # stop app containers (data volumes are kept)
pnpm infra:up    # Postgres + Redis only (run apps on the host instead)
```

| Container | Runs | Live reload |
|---|---|---|
| `servix-web` | `next dev` on `0.0.0.0:3210` | Next.js HMR in the browser |
| `servix-api` | `tsc --watch` + `node --watch` on `:3221` (127.0.0.1 only) | restarts on API or shared-package changes |
| `servix-worker` | same, BullMQ worker | restarts on change |
| `servix-packages` | `tsc --watch` for `packages/*` | rebuilds shared libraries |
| `servix-postgres` | Postgres 18 on `127.0.0.1:5440` | — |
| `servix-redis` | Redis 8 on `127.0.0.1:6391` (6390 belongs to a production install on the same machine) | — |

The repository is bind-mounted at `/workspace`, so edits on the host apply immediately.
Containers read the root `.env`; inside Docker, `DATABASE_URL`, `REDIS_URL` and `API_URL`
are overridden to use service names. All containers restart automatically (`unless-stopped`).

After changing dependencies run `pnpm install` on the host, then `pnpm dev:up`.

## CI on the self-hosted runner

The integration tests need a PostgreSQL role that may create databases and a Redis. On the runner machine these are
its own: a second PostgreSQL cluster (`pg_createcluster 18 ci --port 5441`, role `ci` with `CREATEDB`; its address
is the repository secret `TEST_DATABASE_URL`) and a `redis-server` the workflow starts on `127.0.0.1:6391` for the
run and stops afterwards. Neither the development containers nor a production install on that machine is touched.

## Folders

| Folder | Contents |
|---|---|
| `docker/` | `compose.dev.yml`, `Dockerfile.dev` — development only. |
| `native/` | Production install without Docker: `setup.sh` (packages, Node.js, database, build, services) and the `servix` command. Started by `install.sh` in the repository root. |
| `postgres/init/` | SQL run on first volume creation (extensions). |
| `redis/` | `redis.conf` (`noeviction`, required by BullMQ) |

## Production (native, no Docker)

One line on the server (see the README); `install.sh` downloads the ready-made release bundle when it fits the
server and builds from source otherwise. What it sets up:

| Where | What |
|---|---|
| `/opt/servix/app` | source and build (built on the server) |
| `/opt/servix/node` | private Node.js 24 and pnpm; the server's own Node.js is not touched |
| `/opt/servix/stacks` | Compose stacks deployed from the Docker page |
| `/etc/servix/servix.env` | settings and secrets of web, API and worker (root + `servix` group) |
| `/etc/servix/agent.env` | the host agent's own file: its token and folders, no database secrets (root only) |
| `/etc/servix/redis.conf` | Servix's own Redis instance: `127.0.0.1:6390`, password, `noeviction` |
| `/var/lib/servix` | Redis data, agent state, build logs |
| `/var/lib/servix/postgres` | Servix's own PostgreSQL: `127.0.0.1:6391` (`POSTGRES_PORT`), role and database `servix`, nobody else may sign in |
| `/etc/servix/packages`, `users` | the packages and system users the installer brought in (PostgreSQL, Redis): uninstalling removes them, unless something else needs them by then |

| Service | Runs as | Command |
|---|---|---|
| `servix-postgres` | `servix` | the distribution's `postgres` with the data in `/var/lib/servix/postgres` |
| `servix-redis` | `servix` | `redis-server` (or `valkey-server`) with `/etc/servix/redis.conf` |
| `servix-agent` | root | host agent on `/run/servix/host-agent.sock` (group `servix`, mode 660) |
| `servix-api` | `servix` | API on `127.0.0.1:3221` |
| `servix-worker` | `servix` | background jobs |
| `servix-web` | `servix` | `next start` on `0.0.0.0:<WEB_PORT>` |

systemd units are written to `/etc/systemd/system`, OpenRC scripts to `/etc/init.d` (logs in `/var/log/servix`).
Running `install.sh` again is the update: settings are kept, the source is refreshed, rebuilt, migrated and restarted
(`servix update` does exactly that). The first account registered on an empty database owns the server; the
installer creates it, so the panel is never open for someone else to claim.

Release bundle: `scripts/build-release.sh <version>` packs the committed source of HEAD, its build and the production
dependencies into `servix-linux-x64.tar.xz` (never the working folder, so no `.env`). The Auto tag workflow builds it
for every release and publishes the release once the bundle is attached. `SERVIX_DOWNLOADS=<address>` makes the
installer fetch `servix-linux-<arch>.tar.xz` and its `.sha256` from another place (for example the project's website).

Versions before 1.0.314 were installed under the name techshan (`/opt/techshan`, `/etc/techshan/techshan.env`,
`/var/lib/techshan`, the users `techshan` and `techshan-web`, the `techshan-*` services, the database user and database
`techshan`, the `techshan` command). Their first update moves everything to the names above before it does anything
else, and moves it back when the update does not go through; once it has, the files the host agent wrote into the
system get the new name as well (`*-techshan*` files, `# Managed by TECHSHAN` and the other markers, the crontab of
Scheduled Jobs, `.techshan-bak` copies, the Orca service) — `native/from-techshan.sh`. The release carries its bundle
under the old name too (`techshan-linux-<arch>.tar.xz`), which is what the updater of such an install asks for.

HTTPS: `servix https <domain>` adds the service `servix-proxy` (Caddy, downloaded to `/opt/servix/caddy`,
config in `/etc/servix/Caddyfile`) in front of the web panel.

Tested in throwaway containers with the distribution's init system as PID 1 — see `docs/ROADMAP.md` Phase 9 for the list.
