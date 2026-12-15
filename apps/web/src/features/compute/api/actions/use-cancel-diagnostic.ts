// Author: RAUSHAN KUMAR CHAUDHARY
import type { ComputeDiagnosticRunView } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useActiveServer } from '@/features/connect/active-server-context';
import { useServerApi } from '@/lib/use-server-api';
import { invalidateCompute } from '../invalidate';

export function useCancelComputeDiagnostic() {
  const qc = useQueryClient();
  const { activeId } = useActiveServer();
  const { api: sApi } = useServerApi();
  return useMutation({
    mutationFn: (id: string) =>
      sApi<ComputeDiagnosticRunView>(`/compute/diagnostics/${encodeURIComponent(id)}/cancel`, {
        method: 'POST',
        body: JSON.stringify({}),
        remoteActionLabel: 'Cancel Compute Diagnostic',
      }),
    onSuccess: () => invalidateCompute(qc, activeId),
  });
}
