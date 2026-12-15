// Author: RAUSHAN KUMAR CHAUDHARY
import type { ComputeReservationView } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useActiveServer } from '@/features/connect/active-server-context';
import { useServerApi } from '@/lib/use-server-api';
import { invalidateCompute } from '../invalidate';

export function useReleaseComputeReservation() {
  const qc = useQueryClient();
  const { activeId } = useActiveServer();
  const { api: sApi } = useServerApi();
  return useMutation({
    mutationFn: (id: string) =>
      sApi<ComputeReservationView>(`/compute/reservations/${encodeURIComponent(id)}/release`, {
        method: 'POST',
        body: JSON.stringify({}),
        remoteActionLabel: 'Release Compute Reservation',
      }),
    onSuccess: () => invalidateCompute(qc, activeId),
  });
}
