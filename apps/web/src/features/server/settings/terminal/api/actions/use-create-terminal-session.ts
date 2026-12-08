'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { TERMINAL_SESSIONS } from '../queries';

/** Start a new tmux session on the server; the answer names it. */
export function useCreateTerminalSession() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (name?: string) => api<{ name: string }>('/server/terminal/sessions', { method: 'POST', body: JSON.stringify(name ? { name } : {}) }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: TERMINAL_SESSIONS }),
  });
}
