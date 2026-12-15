// Author: RAUSHAN KUMAR CHAUDHARY
import type { ComputeDiagnosticRunView } from '@servix/types';
import type { RunComputeDiagnosticInput } from '@servix/validation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useActiveServer } from '@/features/connect/active-server-context';
import { useServerApi } from '@/lib/use-server-api';
import { invalidateCompute } from '../invalidate';

export function useRunComputeDiagnostic() {
  const qc = useQueryClient();
  const { activeId } = useActiveServer();
  const { api: sApi } = useServerApi();
  return useMutation({
    mutationFn: (body: RunComputeDiagnosticInput) =>
      sApi<ComputeDiagnosticRunView>('/compute/diagnostics/run', {
        method: 'POST',
        body: JSON.stringify(body),
        requiresStepUp: true,
        remoteActionLabel: `Run Compute Diagnostic (${body.template})`,
      }),
    onSuccess: () => invalidateCompute(qc, activeId),
  });
}
