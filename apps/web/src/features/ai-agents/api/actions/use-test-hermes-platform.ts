'use client';

import type { HermesMessagingActionResult } from '@servix/types';
import { useMutation } from '@tanstack/react-query';
import { api } from '@/lib/api';

/** Test a configured Hermes messaging platform's live connectivity and authorization posture. */
export function useTestHermesPlatform() {
  return useMutation({
    mutationFn: (platform: string) =>
      api<HermesMessagingActionResult>(`/ai-agents/hermes/messaging/platforms/${encodeURIComponent(platform)}/test`, {
        method: 'POST',
        body: '{}',
      }),
  });
}
