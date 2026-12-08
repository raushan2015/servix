import type { QueryClient } from '@tanstack/react-query';

export function invalidateAutomations(qc: QueryClient): void {
  void qc.invalidateQueries({ queryKey: ['server', 'automations'] });
  void qc.invalidateQueries({ queryKey: ['server', 'jobs'] });
  void qc.invalidateQueries({ queryKey: ['activity'] });
}
