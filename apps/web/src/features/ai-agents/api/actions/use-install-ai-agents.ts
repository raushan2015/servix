'use client';

import type { RuntimeTask } from '@servix/types';
import { useMutation } from '@tanstack/react-query';
import { api } from '@/lib/api';

/** Install AI agents on this server, or bring them to their newest release. */
export function useInstallAiAgents() {
  return useMutation({
    mutationFn: (v: { tools: string[]; update: boolean }) => api<RuntimeTask>('/ai-agents/install', { method: 'POST', body: JSON.stringify(v) }),
  });
}
