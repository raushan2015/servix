// Author: RAUSHAN KUMAR CHAUDHARY
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateServerQueries } from '@/lib/use-server-api';
import { useFeedback } from '../../../use-feedback';
import { t } from '@/lib/i18n';

export function useRunAllDiagnostics() {
  const fb = useFeedback();

  return useScopedMutation<void, unknown>(
    (serverId) =>
      serverAwareApi(serverId, '/server/diagnostics/run-all', {
        method: 'POST',
        body: '{}',
        targetResource: 'diagnostics',
        remoteActionLabel: 'Run all diagnostics',
      }),
    (qc, serverId) => invalidateServerQueries(qc, serverId, [['server', 'settings', 'diagnostics']]),
    {
      onSuccess: () => {
        fb.setNotice(t('Diagnostics completed successfully'));
      },
      onError: (err: Error) => {
        fb.setError(err.message || t('Failed to run diagnostics'));
      },
    },
  );
}
