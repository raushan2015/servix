// Author: RAUSHAN KUMAR CHAUDHARY
import type { QueryClient } from '@tanstack/react-query';

/** Service changes show on Services, Security (firewall / Fail2ban state) and Remote Access (sshd). */
export function invalidateServices(qc: QueryClient, serverId = 'local') {
  if (serverId !== 'local') {
    return qc.invalidateQueries({ queryKey: ['remote', serverId] });
  }
  return Promise.all([
    ...['services', 'security', 'remote-access', 'monitoring', 'diagnostics'].map((k) =>
      qc.invalidateQueries({ queryKey: ['server', k] }),
    ),
    qc.invalidateQueries({ queryKey: ['activity'] }),
  ]);
}
