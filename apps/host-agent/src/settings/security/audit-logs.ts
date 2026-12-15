// Author: RAUSHAN KUMAR CHAUDHARY
import type { AuditLogLine } from '@servix/types';
import { hostCmd } from '../../host-cmd.js';
import { hostTimeZone } from '../../host-time.js';
import { parseLine } from '../logs/parse.js';

export type AuditCategory = 'auth' | 'sudo' | 'fail2ban' | 'firewall';

const J = 'command -v journalctl >/dev/null 2>&1 && [ -d /run/systemd/journal ]';
const SOURCES: Record<AuditCategory, string> = {
  auth: `{ ${J} && journalctl -q --no-pager -o short-iso -n 400 _COMM=sshd; ${J} && journalctl -q --no-pager -o short-iso -n 400 _COMM=sshd-session; for f in /var/log/auth.log /var/log/secure; do [ -f "$f" ] && tail -n 3000 "$f" | grep sshd; done; } 2>/dev/null | grep -E "Accepted|Failed|Invalid user|authentication failure|Disconnected from invalid"`,
  sudo: `{ ${J} && journalctl -q --no-pager -o short-iso -n 400 _COMM=sudo; for f in /var/log/auth.log /var/log/secure; do [ -f "$f" ] && tail -n 3000 "$f" | grep "sudo:"; done; } 2>/dev/null | grep -E "COMMAND=|authentication failure|incorrect password"`,
  fail2ban: `{ [ -f /var/log/fail2ban.log ] && tail -n 3000 /var/log/fail2ban.log; ${J} && journalctl -q --no-pager -o short-iso -n 400 -u fail2ban; } 2>/dev/null | grep -E " (Ban|Unban|Restore Ban|Found) "`,
  firewall: `{ ${J} && journalctl -q --no-pager -o short-iso -k -n 2000 | grep -E "UFW BLOCK|FINAL_REJECT|_DROP|_REJECT"; for f in /var/log/ufw.log /var/log/kern.log /var/log/firewalld; do [ -f "$f" ] && tail -n 3000 "$f" | grep -E "UFW BLOCK|FINAL_REJECT|_DROP|_REJECT|ERROR"; done; } 2>/dev/null`,
};

/** Recent security-related log lines, newest first, one copy each. */
export async function auditLog(category: unknown, limit = 60): Promise<AuditLogLine[]> {
  const cat = (Object.keys(SOURCES).includes(category as string) ? category : 'auth') as AuditCategory;
  const [r, zone] = await Promise.all([hostCmd(['sh', '-c', SOURCES[cat]], 30_000), hostTimeZone()]);
  const seen = new Set<string>();
  const out: AuditLogLine[] = [];
  for (const line of r.out.split('\n').filter(Boolean)) {
    // fail2ban.log: "2026-09-22 10:12:01,123 fail2ban.actions [123]: NOTICE [sshd] Ban 1.2.3.4"
    const f2b = /^(\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}),\d+\s+\S+\s+\[\d+\]:\s+\w+\s+(.*)$/.exec(line);
    const e = f2b ? { at: parseLine(`${f2b[1]!.replace(' ', 'T')} host fail2ban: x`, '', '', null, zone).at, message: f2b[2]! } : (() => {
      const p = parseLine(line, '', '', null, zone);
      return { at: p.at, message: p.message };
    })();
    const key = `${e.at?.slice(0, 19)}|${e.message}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(e);
  }
  return out.sort((a, b) => (b.at ?? '').localeCompare(a.at ?? '')).slice(0, limit);
}

/** Bans in the last 24 h and since midnight (host time). */
export async function recentBans(): Promise<{ day: number; today: number }> {
  const lines = await auditLog('fail2ban', 5000);
  const now = Date.now();
  const midnight = new Date();
  midnight.setHours(0, 0, 0, 0);
  const bans = lines.filter((l) => / Ban /.test(` ${l.message} `) && l.at);
  return { day: bans.filter((l) => now - Date.parse(l.at!) < 86_400_000).length, today: bans.filter((l) => Date.parse(l.at!) >= midnight.getTime()).length };
}
