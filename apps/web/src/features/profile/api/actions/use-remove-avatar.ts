// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { Me } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/api';
import { storeMe } from '../invalidate';

/** Remove — back to initials. */
export function useRemoveAvatar() {
  const qc = useQueryClient();
  const router = useRouter();
  return useMutation({
    mutationFn: () => api<Me>('/me/avatar', { method: 'DELETE' }),
    onSuccess: (me) => {
      storeMe(qc, me);
      router.refresh();
    },
  });
}
