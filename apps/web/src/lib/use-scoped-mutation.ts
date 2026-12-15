// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import {
  useMutation,
  useQueryClient,
  type QueryClient,
  type UseMutationOptions,
} from '@tanstack/react-query';
import { useRef } from 'react';
import { useActiveServer } from '@/features/connect/active-server-context';

/**
 * Runs a server-scoped mutation while pinning `activeId` captured at invocation time.
 * Ensures switching servers mid-flight never updates or invalidates another server's cache,
 * and preserves exact `TData` return values for existing callers.
 */
export function useScopedMutation<TInput, TData = unknown>(
  run: (serverId: string, input: TInput) => Promise<TData>,
  invalidate: (qc: QueryClient, serverId: string, data: TData, input: TInput) => Promise<unknown> | unknown,
  options?: Omit<UseMutationOptions<TData, Error, TInput>, 'mutationFn'>,
) {
  const qc = useQueryClient();
  const { activeId } = useActiveServer();
  const activeIdRef = useRef(activeId);
  activeIdRef.current = activeId;

  return useMutation({
    ...options,
    mutationFn: async (input: TInput) => {
      const targetId = activeIdRef.current;
      const data = await run(targetId, input);
      await invalidate(qc, targetId, data, input);
      return data;
    },
  });
}
