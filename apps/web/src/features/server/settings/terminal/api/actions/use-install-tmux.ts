'use client';

import type { HostTask } from '@servix/types';
import { useMutation } from '@tanstack/react-query';
import { api } from '@/lib/api';

/** Install tmux from the server's package manager; returns the task to follow. */
export function useInstallTmux() {
  return useMutation({ mutationFn: () => api<HostTask>('/server/terminal/tmux/install', { method: 'POST', body: '{}' }) });
}
