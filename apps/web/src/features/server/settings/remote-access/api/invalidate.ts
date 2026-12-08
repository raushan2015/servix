import type { QueryClient } from '@tanstack/react-query';

/** A change to sshd, keys, users or Fail2ban can show anywhere on the page (and in the activity feed). */
export function invalidateRemoteAccess(qc: QueryClient) {
  return Promise.all([
    qc.invalidateQueries({ queryKey: ['server', 'remote-access'] }),
    qc.invalidateQueries({ queryKey: ['activity'] }),
  ]);
}
