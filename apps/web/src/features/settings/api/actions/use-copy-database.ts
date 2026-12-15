// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { HostTask } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { qk } from '@/lib/query-keys';

/** Copy now — the server copies the whole database of the panel (a background task on the server). */
export function useCopyDatabase() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api<HostTask>('/settings/server/database/copies', { method: 'POST' }),
    onSuccess: () => {
      // Its end shows as a new line in the list: asked again now and a little later.
      void qc.invalidateQueries({ queryKey: qk.databaseCopies });
      setTimeout(() => void qc.invalidateQueries({ queryKey: qk.databaseCopies }), 4000);
    },
  });
}
