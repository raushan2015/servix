import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { useFeedback } from '../../../use-feedback';
import { t } from '@/lib/i18n';

export function useRunAllDiagnostics() {
  const queryClient = useQueryClient();
  const fb = useFeedback();

  return useMutation({
    mutationFn: () => api('/server/diagnostics/run-all', { method: 'POST', body: '{}' }),
    onSuccess: () => {
      fb.setNotice(t('Diagnostics completed successfully'));
      queryClient.invalidateQueries({ queryKey: ['server', 'settings', 'diagnostics'] });
    },
    onError: (err: any) => {
      fb.setError(err.message || t('Failed to run diagnostics'));
    },
  });
}
