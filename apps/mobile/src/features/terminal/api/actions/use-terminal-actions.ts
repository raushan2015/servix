// Author: RAUSHAN KUMAR CHAUDHARY
import type { ExecResult } from '@servix/types';
import { qk } from '@/lib/query-keys';
import { peerAwareServerApi } from '@/lib/server-aware-api';
import { isDestructiveShellCommand, runTicketedShellCommand } from '@/lib/terminal-exec';
import { useMobileScopedMutation } from '@/lib/use-scoped-mutation';
import type { TerminalSnippet } from '../queries';

export function useCreateTerminalSession(serverId: string) {
  return useMobileScopedMutation<string | undefined, { name: string }>(
    serverId,
    (ctx, name) =>
      peerAwareServerApi<{ name: string }>(ctx.serverId, ctx.peerId, '/server/terminal/sessions', {
        method: 'POST',
        body: JSON.stringify(name ? { name } : {}),
        targetResource: name || 'tmux',
      }),
    (qc, ctx) => qc.invalidateQueries({ queryKey: qk(ctx.scopeId).terminal.sessions }),
  );
}

export function useKillTerminalSession(serverId: string) {
  return useMobileScopedMutation<string, unknown>(
    serverId,
    (ctx, name) =>
      peerAwareServerApi(ctx.serverId, ctx.peerId, '/server/terminal/sessions/kill', {
        method: 'POST',
        body: JSON.stringify({ name }),
        targetResource: name,
      }),
    (qc, ctx) => qc.invalidateQueries({ queryKey: qk(ctx.scopeId).terminal.sessions }),
  );
}

export function useInstallTmux(serverId: string) {
  return useMobileScopedMutation<void, unknown>(
    serverId,
    (ctx) =>
      peerAwareServerApi(ctx.serverId, ctx.peerId, '/server/terminal/tmux/install', {
        method: 'POST',
        body: JSON.stringify({}),
        targetResource: 'tmux',
      }),
    (qc, ctx) => qc.invalidateQueries({ queryKey: qk(ctx.scopeId).terminal.sessions }),
  );
}

export function useSaveTerminalSnippet(serverId: string) {
  return useMobileScopedMutation<{ name: string; command: string }, TerminalSnippet>(
    serverId,
    (ctx, body) =>
      peerAwareServerApi<TerminalSnippet>(ctx.serverId, ctx.peerId, '/server/terminal/snippets', {
        method: 'POST',
        body: JSON.stringify(body),
        targetResource: body.name,
      }),
    (qc, ctx) => qc.invalidateQueries({ queryKey: qk(ctx.scopeId).terminal.snippets }),
  );
}

export function useDeleteTerminalSnippet(serverId: string) {
  return useMobileScopedMutation<string, unknown>(
    serverId,
    (ctx, id) =>
      peerAwareServerApi(ctx.serverId, ctx.peerId, '/server/terminal/snippets/delete', {
        method: 'POST',
        body: JSON.stringify({ id }),
        targetResource: id,
      }),
    (qc, ctx) => qc.invalidateQueries({ queryKey: qk(ctx.scopeId).terminal.snippets }),
  );
}

export function useClearTerminalHistory(serverId: string) {
  return useMobileScopedMutation<void, unknown>(
    serverId,
    (ctx) =>
      peerAwareServerApi(ctx.serverId, ctx.peerId, '/server/terminal/history', {
        method: 'DELETE',
        targetResource: 'terminal-history',
      }),
    (qc, ctx) => qc.invalidateQueries({ queryKey: qk(ctx.scopeId).terminal.history }),
  );
}

function wrapWithBash(command: string): string {
  const escaped = command.replace(/'/g, "'\\''");
  return `if [ -x /bin/bash ]; then /bin/bash -c '${escaped}'; else ${command}; fi`;
}

export function useExecCommand(serverId: string) {
  return useMobileScopedMutation<{ command: string; cwd: string }, ExecResult>(
    serverId,
    async (ctx, body) => {
      if (!isDestructiveShellCommand(body.command)) {
        try {
          return await runTicketedShellCommand(
            ctx.serverId,
            body.command,
            body.cwd,
            20_000,
            ctx.peerId,
          );
        } catch {
          // Fall through to audited HTTP exec if the PTY WebSocket is unavailable
        }
      }

      const bashCommand = wrapWithBash(body.command);
      try {
        return await peerAwareServerApi<ExecResult>(ctx.serverId, ctx.peerId, '/server/files/exec', {
          method: 'POST',
          body: JSON.stringify({ cwd: body.cwd, command: bashCommand }),
          requiresStepUp: true,
          targetResource: body.cwd,
        });
      } catch {
        const safeTarget = `'${(body.cwd || '/').replace(/'/g, "'\\''")}'`;
        return peerAwareServerApi<ExecResult>(ctx.serverId, ctx.peerId, '/server/files/exec', {
          method: 'POST',
          body: JSON.stringify({
            cwd: '/home',
            command: `cd ${safeTarget} && ${bashCommand}`,
          }),
          requiresStepUp: true,
          targetResource: body.cwd,
        });
      }
    },
    (qc, ctx) => qc.invalidateQueries({ queryKey: qk(ctx.scopeId).terminal.history }),
  );
}
