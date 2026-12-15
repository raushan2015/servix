// Author: RAUSHAN KUMAR CHAUDHARY
import type { Me } from '@servix/types';
import type { QueryClient } from '@tanstack/react-query';
import { qk } from '@/lib/query-keys';

/** Profile writes return the fresh Me; store it and refresh the activity feed. */
export function storeMe(qc: QueryClient, me: Me) {
  qc.setQueryData(qk.me, me);
  void qc.invalidateQueries({ queryKey: ['activity'] });
}
