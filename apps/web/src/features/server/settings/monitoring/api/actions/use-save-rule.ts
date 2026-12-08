'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { AlertRule } from '@servix/types';
import { api } from '@/lib/api';
import { qk } from '@/lib/query-keys';

/** Create or update an alert rule (evaluated on the host against real samples). */
export function useSaveRule() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (rule: AlertRule) => api('/server/monitoring/rules', { method: 'POST', body: JSON.stringify({ rule }) }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: qk.monitoring.overview }),
  });
}
