// Author: RAUSHAN KUMAR CHAUDHARY
import type { AccountsOverview } from '@servix/types';
import { Clock, KeyRound, ShieldCheck, ShieldHalf, User, Users } from 'lucide-react';
import { StatTile } from '../../components/stat-tile';
import { t } from '@/lib/i18n';

const day = (iso: string) => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
const time = (iso: string) => new Date(iso).toLocaleTimeString('en-GB');

/** Users, Groups, Sudo Users, Active Sessions, Last Login, Password Policy. */
export function AccountsStats({ a }: { a: AccountsOverview | undefined }) {
  const users = a?.users ?? [];
  const regular = users.filter((u) => !u.system);
  const sysUsers = users.filter((u) => u.system && (u.uid === 0 || u.loginShell));
  const groups = a?.groups ?? [];
  const sudoRegular = regular.filter((u) => u.sudo).length;
  const sessions = a?.sessions ?? [];
  const last = users.map((u) => u.lastLogin).filter((x): x is string => !!x).sort().pop();
  const p = a?.policy;
  const enforced = !!p && (p.qualityEnforced || !!p.minLength);
  return (
    <div className="lg:col-span-2 grid min-w-0 grid-cols-1 sm:grid-cols-2 lg:grid-cols-[10.9rem_11.9rem_10.4rem_10.8rem_11.2rem_minmax(0,1fr)] gap-[0.65rem]">
      <StatTile icon={User} label={t('Users')} value={a ? regular.length + sysUsers.length : '—'} sub={a ? t('{length} regular · {length2} system', { length: regular.length, length2: sysUsers.length }) : ''} dense compact />
      <StatTile icon={Users} label={t('Groups')} value={a ? groups.length : '—'} sub={a ? t('{length} system · {length2} custom', { length: groups.filter((g) => g.system).length, length2: groups.filter((g) => !g.system).length }) : ''} dense compact />
      <StatTile icon={ShieldHalf} tone="red" label={t('Sudo Users')} value={a ? users.filter((u) => u.sudo && (u.uid === 0 || !u.system)).length : '—'} sub={a && regular.length ? t('{v1}% of regular users', { v1: Math.round((sudoRegular / regular.length) * 100) }) : ''} dense compact />
      <StatTile icon={KeyRound} label={t('Active Sessions')} value={a ? sessions.length : '—'} sub={a ? t('{length} SSH · {length2} Console', { length: sessions.filter((s) => s.kind === 'ssh').length, length2: sessions.filter((s) => s.kind !== 'ssh').length }) : ''} dense compact />
      <StatTile icon={Clock} label={t('Last Login')} value={last ? day(last) : a ? 'None' : '—'} sub={last ? time(last) : ''} dense compact />
      <StatTile icon={ShieldCheck} tone={enforced ? 'green' : 'amber'} label={t('Password Policy')} value={<span className={enforced ? 'text-green' : 'text-amber'}>{!p ? '—' : enforced ? t('Enabled') : t('Basic')}</span>} sub={!p ? '' : p.complexity && (p.minLength ?? 0) >= 10 ? t('Strong passwords') : p.minLength ? t('Min {minLength} characters', { minLength: p.minLength }) : t('No length rule')} dense compact />
    </div>
  );
}
