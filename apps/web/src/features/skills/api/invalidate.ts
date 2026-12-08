import type { QueryClient } from '@tanstack/react-query';

/** Everything that shows which skills are in use (library, details, agents). */
export function invalidateSkills(qc: QueryClient) {
  return Promise.all([
    qc.invalidateQueries({ queryKey: ['skills'] }),
    qc.invalidateQueries({ queryKey: ['agents'] }),
  ]);
}
