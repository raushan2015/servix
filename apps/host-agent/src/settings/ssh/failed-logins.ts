// Author: RAUSHAN KUMAR CHAUDHARY
import { hostCmd } from '../../host-cmd.js';
import { parseLine } from '../logs/parse.js';
import { hostTimeZone } from '../../host-time.js';

const FAILED = /Failed (password|publickey|none|keyboard-interactive)|Invalid user|authentication failure.*(sshd|rhost=)|maximum authentication attempts exceeded/;

/** Failed SSH logins in text log lines newer than `since` (journal and syslog copies counted once). Pure (tested). */
export function countFailed(text: string, since: number, zone = 'UTC'): number {
  const seen = new Set<string>();
  for (const line of text.split('\n')) {
    if (!FAILED.test(line) || !/sshd/.test(line)) continue;
    const e = parseLine(line, '', 'sshd', null, zone);
    if (!e.at || Date.parse(e.at) < since) continue;
    seen.add(`${e.at.slice(0, 19)}|${e.message}`);
  }
  return seen.size;
}

/** Failed SSH logins in the last 24 hours, from journald and the auth logs distros keep. */
export async function failedLogins24h(): Promise<number | null> {
  const script = 'found=0; if command -v journalctl >/dev/null 2>&1 && [ -d /run/systemd/journal ]; then found=1; journalctl -q --no-pager -o short-iso --since "-24h" _COMM=sshd 2>/dev/null; journalctl -q --no-pager -o short-iso --since "-24h" _COMM=sshd-session 2>/dev/null; fi; for f in /var/log/auth.log /var/log/secure /var/log/messages /var/log/syslog; do [ -f "$f" ] && { found=1; tail -n 100000 "$f" | grep -E "sshd"; }; done; [ $found = 1 ]';
  const r = await hostCmd(['sh', '-c', script], 30_000);
  if (r.code !== 0 && !r.out) return null;
  return countFailed(r.out, Date.now() - 86_400_000, await hostTimeZone());
}
