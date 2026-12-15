// Author: RAUSHAN KUMAR CHAUDHARY
import { useQuery } from '@tanstack/react-query';
import type { DiagnosticsOverview } from '@servix/types';
import { useServerApi } from '@/lib/use-server-api';

export function useDiagnosticsOverview() {
  const { activeId, api, key } = useServerApi();
  return useQuery({
    queryKey: key(['server', 'settings', 'diagnostics']),
    queryFn: () => api<DiagnosticsOverview>('/server/diagnostics'),
    staleTime: 5000,
    enabled: !!activeId,
  });
}
