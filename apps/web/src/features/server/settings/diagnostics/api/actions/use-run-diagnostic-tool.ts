// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateServerQueries } from '@/lib/use-server-api';
import { useFeedback } from '../../../use-feedback';
import type { DiagnosticToolRun, DiagnosticTool } from '../tools';
import { t } from '@/lib/i18n';

/** Run one diagnostic tool on the host (a real report is written there). */
export function useRunDiagnosticTool() {
  const fb = useFeedback();
  return useScopedMutation<{ tool: DiagnosticTool }, DiagnosticToolRun>(
    (serverId, input) =>
      serverAwareApi<DiagnosticToolRun>(serverId, '/server/diagnostics/tool', {
        method: 'POST',
        body: JSON.stringify(input),
        targetResource: input.tool,
        remoteActionLabel: `Run diagnostic ${input.tool}`,
      }),
    (qc, serverId) => invalidateServerQueries(qc, serverId, [['server', 'settings', 'diagnostics']]),
    {
      onSuccess: (r) => {
        fb.setNotice(r.ok ? t('Test passed') : t('Test completed with findings'));
      },
      onError: (err: Error) => fb.setError(err.message || t('The diagnostic test failed')),
    },
  );
}
