import { useQuery } from '@tanstack/react-query';
import type { DiagnosticsOverview } from '@servix/types';
import { api } from '@/lib/api';

export function useDiagnosticsOverview() {
  return useQuery({
    queryKey: ['server', 'settings', 'diagnostics'],
    queryFn: () => api<DiagnosticsOverview>('/server/diagnostics'),
    staleTime: 5000,
  });
}
