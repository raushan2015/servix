// Author: RAUSHAN KUMAR CHAUDHARY
import type { Me } from '@servix/types';
import type { QueryClient } from '@tanstack/react-query';
import { qk } from '@/lib/query-keys';

export function storeMe(qc: QueryClient, serverId: string, me: Me): void {
  qc.setQueryData(qk(serverId).me, me);
}

export function invalidateMe(qc: QueryClient, serverId: string): void {
  void qc.invalidateQueries({ queryKey: qk(serverId).me });
}
