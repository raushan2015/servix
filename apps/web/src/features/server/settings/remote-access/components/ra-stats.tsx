// Author: RAUSHAN KUMAR CHAUDHARY
import type { RemoteAccessOverview } from '@servix/types';
import { Folder, Globe, KeyRound, Network, ShieldAlert } from 'lucide-react';
import { StatTile } from '../../components/stat-tile';
import { StatusDot } from '../../components/status-dot';
import { t } from '@/lib/i18n';

/** SSH Service, Active Sessions, Failed Logins (24h), Authorized Keys, SFTP Users. */
export function RaStats({ o }: { o: RemoteAccessOverview | undefined }) {
  const idle = (o?.sessions ?? []).filter((s) => (s.idleSec ?? 0) > 300).length;
  const users = new Set((o?.keys ?? []).map((k) => k.user)).size;
  return (
    <div className="grid lg:h-[5.3rem] shrink-0 grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-[0.75rem]">
      <StatTile
        icon={Globe}
        label={t('SSH Service')}
        value={!o ? '—' : !o.status.installed ? <span className="text-amber">{t('Not installed')}</span> : <StatusDot tone={o.status.running ? 'green' : 'red'}>{o.status.running ? t('Running') : t('Stopped')}</StatusDot>}
        sub={o?.config ? t('Port {v1}', { v1: o.config.ports.join(', ') }) : ''}
        dense
      />
      <StatTile icon={Network} label={t('Active Sessions')} value={o?.sessions.length ?? '—'} sub={o ? t('{idle} idle, {v2} active', { idle, v2: o.sessions.length - idle }) : ''} dense />
      <StatTile icon={ShieldAlert} tone="red" label={t('Failed Logins (24h)')} value={o ? (o.failed24h ?? '—') : '—'} sub={o ? t('Blocked IPs: {v1}', { v1: o.fail2ban.banned.length + o.blocked.length }) : ''} dense />
      <StatTile icon={KeyRound} label={t('Authorized Keys')} value={o?.keys.length ?? '—'} sub={o ? t('For {users} user{v2}', { users, v2: users === 1 ? '' : 's' }) : ''} dense />
      <StatTile icon={Folder} label={t('SFTP Users')} value={o?.sftp.users.length ?? '—'} sub={o ? (!o.sftp.enabled ? t('SFTP off') : o.sftp.chrootDirectory ? t('Chroot enabled') : t('No chroot')) : ''} dense />
    </div>
  );
}
