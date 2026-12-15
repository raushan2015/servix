// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { HermesMessagingActionResult } from '@servix/types';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';

/** Test a configured Hermes messaging platform's live connectivity and authorization posture. */
export function useTestHermesPlatform() {
  return useScopedMutation<string, HermesMessagingActionResult>(
    (serverId, platform) =>
      serverAwareApi<HermesMessagingActionResult>(serverId, `/ai-agents/hermes/messaging/platforms/${encodeURIComponent(platform)}/test`, {
        method: 'POST',
        body: '{}',
        targetResource: platform,
        remoteActionLabel: `Test Hermes ${platform} platform`,
      }),
    () => undefined,
  );
}
