// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';

/** Export — downloads the panel's settings, its services and recent activity as one JSON file. */
export function useBackupNow() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const data = await api<unknown>('/settings/backup');
      const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
      Object.assign(document.createElement('a'), { href: url, download: `servix-settings-${new Date().toISOString().slice(0, 10)}.json` }).click();
      URL.revokeObjectURL(url);
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['settings'] });
      void qc.invalidateQueries({ queryKey: ['systems'] });
    },
  });
}
