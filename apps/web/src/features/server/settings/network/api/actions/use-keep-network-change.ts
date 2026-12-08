'use client';

import type { NetPending } from '@servix/types';
import { useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';
import { api, ApiError } from '@/lib/api';
import { invalidateNetwork } from '../invalidate';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * After a network change, prove this browser still reaches the server by
 * confirming it (a few seconds later, retrying while the link settles). If
 * no confirmation gets through before the deadline, the host rolls it back.
 */
export function useKeepNetworkChange() {
  const qc = useQueryClient();
  return useCallback(
    async (p: NetPending): Promise<'kept' | 'reverted'> => {
      const deadline = Date.parse(p.revertAt) - 10_000;
      await sleep(4000);
      while (Date.now() < deadline) {
        try {
          await api('/server/network/confirm', { method: 'POST', body: JSON.stringify({ id: p.id }) });
          invalidateNetwork(qc);
          return 'kept';
        } catch (e) {
          if (e instanceof ApiError && (e.status === 410 || e.status === 404)) break;
          await sleep(3000);
        }
      }
      invalidateNetwork(qc);
      return 'reverted';
    },
    [qc],
  );
}
