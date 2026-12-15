// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { useMutation } from '@tanstack/react-query';
import { api } from '@/lib/api';

/** Download My Data — saves the JSON export as my-data.json. */
export function useExportMyData() {
  return useMutation({
    mutationFn: async () => {
      const data = await api<unknown>('/me/export');
      const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
      const a = Object.assign(document.createElement('a'), { href: url, download: `my-data-${new Date().toISOString().slice(0, 10)}.json` });
      a.click();
      URL.revokeObjectURL(url);
    },
  });
}
