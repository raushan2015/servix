'use client';

import { useMutation } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';

/** Ask for leave to open a shell in a container (carries the password prompt); the shell itself is a WebSocket. */
export function useOpenContainerShell() {
  return useMutation({
    mutationFn: (input: { id: string }) => withStepUp(() => api<{ ok: true }>('/server/docker/containers/shell', { method: 'POST', body: JSON.stringify(input) })),
  });
}
