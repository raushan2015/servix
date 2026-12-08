'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { useFeedback } from '../../../use-feedback';
import type { DiagnosticToolRun, DiagnosticTool } from '../tools';
import { t } from '@/lib/i18n';

/** Run one diagnostic tool on the host (a real report is written there). */
export function useRunDiagnosticTool() {
  const qc = useQueryClient();
  const fb = useFeedback();
  return useMutation({
    mutationFn: (input: { tool: DiagnosticTool }) => api<DiagnosticToolRun>('/server/diagnostics/tool', { method: 'POST', body: JSON.stringify(input) }),
    onSuccess: (r) => {
      fb.setNotice(r.ok ? t('Test passed') : t('Test completed with findings'));
      void qc.invalidateQueries({ queryKey: ['server', 'settings', 'diagnostics'] });
    },
    onError: (err: Error) => fb.setError(err.message || t('The diagnostic test failed')),
  });
}
