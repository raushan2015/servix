// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { NotificationChannel } from '@servix/types';
import { qk } from '@/lib/query-keys';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateServerQueries } from '@/lib/use-server-api';

/** Create or update a notification channel (persisted on the host). */
export function useSaveChannel() {
  return useScopedMutation<NotificationChannel, unknown>(
    (serverId, channel) =>
      serverAwareApi(serverId, '/server/monitoring/channels', {
        method: 'POST',
        body: JSON.stringify({ channel }),
        requiresStepUp: true,
        targetResource: channel.id,
        remoteActionLabel: `Save ${channel.channel} notification channel`,
      }),
    (qc, serverId) => invalidateServerQueries(qc, serverId, [qk.monitoring.overview]),
  );
}
