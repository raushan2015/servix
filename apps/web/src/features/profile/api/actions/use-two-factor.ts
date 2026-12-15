// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { authClient } from '@/lib/auth-client';
import { qk } from '@/lib/query-keys';

/** Better Auth answers { data, error }; turn an error into a thrown Error for react-query. */
async function unwrap<T>(p: Promise<{ data: T | null; error: { message?: string; status?: number } | null }>): Promise<T> {
  const { data, error } = await p;
  if (error) throw new Error(error.status === 400 || error.status === 401 ? (error.message?.includes('assword') ? 'Wrong password' : (error.message ?? 'Not accepted')) : (error.message ?? 'Something went wrong'));
  return data as T;
}

/** Step 1 of enrolment: password → secret (as otpauth URI) + backup codes. Not active until a code is confirmed. */
export function useStartTwoFactor() {
  return useMutation({ mutationFn: (password: string) => unwrap(authClient.twoFactor.enable({ password })) });
}

/** Step 2: the first code from the app turns 2FA on. */
export function useConfirmTwoFactor() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (code: string) => unwrap(authClient.twoFactor.verifyTotp({ code })),
    onSuccess: () => void qc.invalidateQueries({ queryKey: qk.me }),
  });
}

export function useDisableTwoFactor() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (password: string) => unwrap(authClient.twoFactor.disable({ password })),
    onSuccess: () => void qc.invalidateQueries({ queryKey: qk.me }),
  });
}

/** New backup codes (the old ones stop working). */
export function useRegenerateBackupCodes() {
  return useMutation({ mutationFn: (password: string) => unwrap(authClient.twoFactor.generateBackupCodes({ password })) });
}
