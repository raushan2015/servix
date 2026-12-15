<!-- Author: RAUSHAN KUMAR CHAUDHARY -->
@[Project Rules](./CLAUDE.md)

# Workspace Rules

- **Web and Mobile parity (permanent):** Implement and verify every requested feature, UI update, command, agent, setting, or fix in both `apps/web` and `apps/mobile` by default, unless the owner explicitly asks for only one platform.
- Follow `docs/CONVENTIONS.md` (i18n with `t(...)` / `tk(...)` + `./lang-sync.sh`, one command/query/component per file).
- Use `RAUSHAN KUMAR CHAUDHARY` as the sole author name in project files and `Raushan` for Git commits. Preserve third-party notices and list files that cannot carry headers in `AUTHORSHIP.md`. Never delete `apps/api/dist` or `apps/worker/dist`.
