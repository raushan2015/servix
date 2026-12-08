'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { TERMINAL_SESSIONS } from '../queries';

/** End a tmux session and everything running in it. */
export function useKillTerminalSession() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (name: string) => api('/server/terminal/sessions/kill', { method: 'POST', body: JSON.stringify({ name }) }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: TERMINAL_SESSIONS }),
  });
}
