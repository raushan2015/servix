// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { authClient } from '@/lib/auth-client';

const KEY = ['me', 'passkeys'] as const;

export interface PasskeyRow {
  id: string;
  name?: string | null;
  createdAt?: Date | string | null;
  deviceType: string;
  backedUp: boolean;
  aaguid?: string | null;
}

async function unwrap<T>(
  p: Promise<{ data: T | null; error: { message?: string; status?: number } | null }>,
): Promise<T> {
  const { data, error } = await p;
  if (error) throw new Error(error.message || 'Something went wrong');
  return data as T;
}

/** My passkeys (Better Auth). */
export const usePasskeys = () =>
  useQuery({
    queryKey: KEY,
    queryFn: () => unwrap(authClient.passkey.listUserPasskeys()) as Promise<PasskeyRow[]>,
  });

/** Create a passkey on this device (the browser/OS shows its own prompt). */
export function useAddPasskey() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (name: string) => {
      const r = await authClient.passkey.addPasskey({ name });
      if (r?.error)
        throw new Error(
          r.error.message?.includes('cancel') || r.error.message?.includes('NotAllowed')
            ? 'Cancelled — no passkey was created.'
            : (r.error.message ?? 'Could not create the passkey'),
        );
    },
    onSettled: () => void qc.invalidateQueries({ queryKey: KEY }),
  });
}

export function useRenamePasskey() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, name }: { id: string; name: string }) =>
      unwrap(authClient.passkey.updatePasskey({ id, name })),
    onSettled: () => void qc.invalidateQueries({ queryKey: KEY }),
  });
}

export function useDeletePasskey() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => unwrap(authClient.passkey.deletePasskey({ id })),
    onSettled: () => void qc.invalidateQueries({ queryKey: KEY }),
  });
}
