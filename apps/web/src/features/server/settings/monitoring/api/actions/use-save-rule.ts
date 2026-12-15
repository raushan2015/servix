// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { AlertRule } from '@servix/types';
import { qk } from '@/lib/query-keys';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateServerQueries } from '@/lib/use-server-api';

/** Create or update an alert rule (evaluated on the host against real samples). */
export function useSaveRule() {
  return useScopedMutation<AlertRule, unknown>(
    (serverId, rule) =>
      serverAwareApi(serverId, '/server/monitoring/rules', {
        method: 'POST',
        body: JSON.stringify({ rule }),
        targetResource: rule.ruleName || rule.id || 'alert-rule',
        remoteActionLabel: `Save alert rule ${rule.ruleName || ''}`.trim(),
      }),
    (qc, serverId) => invalidateServerQueries(qc, serverId, [qk.monitoring.overview]),
  );
}
