// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { Me } from '@servix/types';
import type { UpdateProfileInput } from '@servix/validation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/api';
import { storeMe } from '../invalidate';

/** Edit Profile — personal and professional information. */
export function useUpdateProfile() {
  const qc = useQueryClient();
  const router = useRouter();
  return useMutation({
    mutationFn: (input: UpdateProfileInput) => api<Me>('/me', { method: 'PATCH', body: JSON.stringify(input) }),
    onSuccess: (me) => {
      storeMe(qc, me);
      router.refresh(); // top bar name/title
    },
  });
}
