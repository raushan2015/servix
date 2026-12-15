// Author: RAUSHAN KUMAR CHAUDHARY
import type { SecurityOverview } from '@servix/types';
import { Ban, Gavel, LayoutGrid, ShieldCheck, ShieldHalf, UserX } from 'lucide-react';
import { StatTile } from '../../components/stat-tile';
import { t } from '@/lib/i18n';

/** Security Status, Firewall, Fail2ban, AppArmor/SELinux, Blocked IPs, Failed Logins. */
export function SecurityStats({ s }: { s: SecurityOverview | undefined }) {
  const bad = s?.checks.filter((c) => c.status === 'bad').length ?? 0;
  const warn = s?.checks.filter((c) => c.status === 'warn').length ?? 0;
  const fw = s?.firewall;
  const f2b = s?.fail2ban;
  const mac = s?.mac;
  const macName = mac?.kind === 'selinux' ? 'SELinux' : 'AppArmor';
  const enforcing = mac?.kind === 'selinux' ? mac.mode === 'enforcing' : !!mac?.profiles.some((p) => p.mode === 'enforce');
  const tone = (ok: boolean) => (ok ? 'text-green' : 'text-amber');
  return (
    <div className="grid lg:h-[5rem] shrink-0 grid-cols-1 sm:grid-cols-2 lg:grid-cols-[11.7rem_9.7rem_9.5rem_10.5rem_10.5rem_minmax(0,1fr)] gap-[0.75rem]">
      <StatTile icon={ShieldCheck} tone={bad ? 'red' : 'green'} label={t('Security Status')} value={<span className={!s ? '' : bad ? 'text-red' : tone(!warn)}>{!s ? '—' : bad ? t('{bad} issue{v2}', { bad, v2: bad === 1 ? '' : 's' }) : t('Secure')}</span>} sub={!s ? '' : bad ? t('{warn} warning{v2} too', { warn, v2: warn === 1 ? '' : 's' }) : warn ? t('{warn} recommendation{v2}', { warn, v2: warn === 1 ? '' : 's' }) : t('No critical issues')} dense compact />
      <StatTile icon={LayoutGrid} tone="green" label={fw?.backend === 'ufw' ? t('Firewall (UFW)') : fw?.backend === 'firewalld' ? t('Firewall (firewalld)') : t('Firewall')} value={<span className={!fw ? '' : tone(fw.active)}>{!fw ? '—' : fw.active ? t('Active') : fw.installed ? t('Inactive') : t('None')}</span>} sub={fw ? t('{length} rules', { length: fw.rules.length }) : ''} dense compact />
      <StatTile icon={Gavel} tone="amber" label={t('Fail2ban')} value={<span className={!f2b ? '' : tone(f2b.running)}>{!f2b ? '—' : f2b.running ? t('Active') : f2b.installed ? t('Stopped') : t('Not installed')}</span>} sub={f2b ? t('{length} jail{v2}', { length: f2b.jails.length, v2: f2b.jails.length === 1 ? '' : 's' }) : ''} dense compact />
      <StatTile icon={ShieldHalf} label={macName} value={<span className={!mac ? '' : tone(enforcing)}>{!mac ? '—' : !mac.kind ? t('Unavailable') : enforcing ? t('Enforcing') : mac.kind === 'selinux' ? (mac.mode ?? '').replace(/^./, (c) => c.toUpperCase()) : t('Complain')}</span>} sub={!mac?.kind ? t('Not in this kernel') : mac.kind === 'apparmor' ? t('{length} of {length2} profiles enforcing', { length: mac.profiles.filter((p) => p.mode === 'enforce').length, length2: mac.profiles.length }) : t('Policy {v1}', { v1: mac.policy ?? '—' })} dense compact />
      <StatTile icon={Ban} tone="red" label={t('Blocked IPs (24h)')} value={s ? s.bans.day : '—'} sub={s ? t('(+{today} today)', { today: s.bans.today }) : ''} dense compact />
      <StatTile icon={UserX} tone="red" label={t('Failed Login Attempts (24h)')} value={s ? (s.failed24h ?? '—') : '—'} sub={s ? t('(banned now: {v1})', { v1: f2b?.banned.length ?? 0 }) : ''} dense compact />
    </div>
  );
}
