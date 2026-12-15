// Author: RAUSHAN KUMAR CHAUDHARY
import { hostCmd } from '../../host-cmd.js';
import { journalAvailable } from '../logs/journal.js';
import { initSystem } from './init.js';
import { findService } from './list.js';

/**
 * Recent log lines for one service: the journal when journald runs, else the
 * syslog files most distros write (lines that name the service), else the
 * service's own /var/log/<name>* file.
 */
export async function serviceLogs(name: unknown, lines: unknown): Promise<{ lines: string[]; source: string }> {
  const s = await findService(name);
  const n = Math.min(Math.max(Number(lines) || 200, 10), 2000);
  if ((await initSystem()) === 'systemd' && (await journalAvailable())) {
    const r = await hostCmd(['journalctl', '-u', s.unit, '-n', String(n), '--no-pager', '-q', '-o', 'short-iso'], 30_000);
    return { lines: r.out.split('\n').filter(Boolean), source: `journalctl -u ${s.unit}` };
  }
  // Syslog tags are the daemon's program name ("sshd[123]:"), rarely the script name ("ssh").
  const tags = [...new Set([s.name, s.name.replace(/d$/, ''), `${s.name}d`])].join('|');
  const script = `for f in /var/log/syslog /var/log/messages /var/log/daemon.log /var/log/auth.log /var/log/secure; do [ -f "$f" ] && grep -hE " ($1)(\\[[0-9]+\\])?:" "$f" | tail -n "$2" && echo "@@source $f"; done; for f in /var/log/"$3".log /var/log/"$3"/*.log; do [ -f "$f" ] && tail -n "$2" "$f" && echo "@@source $f"; done; true`;
  const r = await hostCmd(['sh', '-c', script, 'sh', tags, String(n), s.name], 30_000);
  const out: string[] = [];
  const sources: string[] = [];
  for (const l of r.out.split('\n')) {
    if (l.startsWith('@@source ')) sources.push(l.slice(9));
    else if (l) out.push(l);
  }
  return { lines: out.slice(-n), source: sources.join(', ') || 'no log file mentions this service' };
}
