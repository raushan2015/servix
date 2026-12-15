// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { ConnectPermissionRequestView } from '@servix/types';
import type { DecidePermissionRequestInput } from '@servix/validation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateConnect } from '../invalidate';

export function useDecidePermissionRequest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...body }: { id: string } & DecidePermissionRequestInput) =>
      withStepUp(() =>
        api<ConnectPermissionRequestView>(`/connect/permission-requests/${encodeURIComponent(id)}/decide`, {
          method: 'POST',
          body: JSON.stringify(body),
        }),
      ),
    onSuccess: () => invalidateConnect(qc),
  });
}
