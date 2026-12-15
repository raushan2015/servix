// Author: RAUSHAN KUMAR CHAUDHARY
import type { QueryClient } from '@tanstack/react-query';
import { invalidateServerQueries } from '@/lib/use-server-api';

export function invalidateAutomations(qc: QueryClient, serverId = 'local'): void {
  void invalidateServerQueries(qc, serverId, [['server', 'automations'], ['server', 'jobs'], ['activity']]);
}
