// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { Me } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/api';
import { storeMe } from '../invalidate';
import { resizeImage } from '../../resize-image';

/** Change Photo — resize in the browser to 400×400, then upload. */
export function useSetAvatar() {
  const qc = useQueryClient();
  const router = useRouter();
  return useMutation({
    mutationFn: async (file: File) => api<Me>('/me/avatar', { method: 'PUT', body: JSON.stringify({ dataUrl: await resizeImage(file, 400) }) }),
    onSuccess: (me) => {
      storeMe(qc, me);
      router.refresh();
    },
  });
}
