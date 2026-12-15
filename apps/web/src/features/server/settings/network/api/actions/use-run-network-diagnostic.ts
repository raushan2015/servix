// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { netDiagSchema } from '@servix/validation';
import type { z } from 'zod';
import type { NetDiagResult } from '@servix/types';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateNetwork } from '../invalidate';

/** Run ping, traceroute, a DNS lookup, a port, interface or speed test from the server. */
export function useRunNetworkDiagnostic() {
  return useScopedMutation<z.input<typeof netDiagSchema>, NetDiagResult>(
    (serverId, input) =>
      serverAwareApi<NetDiagResult>(serverId, '/server/network/diagnose', {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    (qc, serverId) => invalidateNetwork(qc, serverId),
  );
}
