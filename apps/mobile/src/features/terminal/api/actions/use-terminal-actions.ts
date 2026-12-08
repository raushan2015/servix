import type { ExecResult } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { serverApi } from '@/lib/api';
import { qk } from '@/lib/query-keys';
import { withStepUp } from '@/lib/step-up';
import { isDestructiveShellCommand, runTicketedShellCommand } from '@/lib/terminal-exec';
import type { TerminalSnippet } from '../queries';

export function useCreateTerminalSession(serverId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (name?: string) =>
      serverApi<{ name: string }>(serverId, '/server/terminal/sessions', {
        method: 'POST',
        body: JSON.stringify(name ? { name } : {}),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk(serverId).terminal.sessions });
    },
  });
}

export function useKillTerminalSession(serverId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (name: string) =>
      serverApi(serverId, '/server/terminal/sessions/kill', {
        method: 'POST',
        body: JSON.stringify({ name }),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk(serverId).terminal.sessions });
    },
  });
}

export function useInstallTmux(serverId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () =>
      serverApi(serverId, '/server/terminal/tmux/install', {
        method: 'POST',
        body: JSON.stringify({}),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk(serverId).terminal.sessions });
    },
  });
}

export function useSaveTerminalSnippet(serverId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { name: string; command: string }) =>
      serverApi<TerminalSnippet>(serverId, '/server/terminal/snippets', {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk(serverId).terminal.snippets });
    },
  });
}

export function useDeleteTerminalSnippet(serverId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      serverApi(serverId, '/server/terminal/snippets/delete', {
        method: 'POST',
        body: JSON.stringify({ id }),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk(serverId).terminal.snippets });
    },
  });
}

export function useClearTerminalHistory(serverId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () =>
      serverApi(serverId, '/server/terminal/history', {
        method: 'DELETE',
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk(serverId).terminal.history });
    },
  });
}

function wrapWithBash(command: string): string {
  const escaped = command.replace(/'/g, "'\\''");
  return `if [ -x /bin/bash ]; then /bin/bash -c '${escaped}'; else ${command}; fi`;
}

export function useExecCommand(serverId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: { command: string; cwd: string }) => {
      // Read-only and routine commands run directly on the authenticated bash PTY
      // without prompting "Confirm it's you". Only destructive/sudo commands use step-up exec.
      if (!isDestructiveShellCommand(body.command)) {
        try {
          return await runTicketedShellCommand(serverId, body.command, body.cwd);
        } catch {
          // Fall through to audited HTTP exec if the PTY WebSocket is unavailable
        }
      }

      return withStepUp(serverId, async () => {
        const bashCommand = wrapWithBash(body.command);
        try {
          return await serverApi<ExecResult>(serverId, '/server/files/exec', {
            method: 'POST',
            body: JSON.stringify({ cwd: body.cwd, command: bashCommand }),
          });
        } catch {
          const safeTarget = `'${(body.cwd || '/').replace(/'/g, "'\\''")}'`;
          return serverApi<ExecResult>(serverId, '/server/files/exec', {
            method: 'POST',
            body: JSON.stringify({
              cwd: '/home',
              command: `cd ${safeTarget} && ${bashCommand}`,
            }),
          });
        }
      });
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk(serverId).terminal.history });
    },
  });
}
