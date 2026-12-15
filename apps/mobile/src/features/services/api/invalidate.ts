// Author: RAUSHAN KUMAR CHAUDHARY
import type { QueryClient } from '@tanstack/react-query';
import { qk } from '@/lib/query-keys';

export function invalidateHostServices(qc: QueryClient, serverId: string): void {
  void qc.invalidateQueries({ queryKey: qk(serverId).hostServices.all });
}
