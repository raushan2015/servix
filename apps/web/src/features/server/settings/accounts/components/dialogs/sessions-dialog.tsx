// Author: RAUSHAN KUMAR CHAUDHARY
import type { HostUser, LoginSession } from '@servix/types';
import { Dialog } from '@/components/form/dialog';
import { Btn } from '../../../components/btn';
import { dateTime } from '../../../settings-format';
import { t } from '@/lib/i18n';

/** Who is logged in now, and everyone's last login. */
export function SessionsDialog({ sessions, users, onClose }: { sessions: LoginSession[]; users: HostUser[]; onClose: () => void }) {
  const last = users.filter((u) => u.lastLogin).sort((a, b) => (b.lastLogin ?? '').localeCompare(a.lastLogin ?? ''));
  return (
    <Dialog title={t('Login Sessions')} width="40rem" onClose={onClose} footer={<Btn size="md" onClick={onClose}>{t('Close')}</Btn>}>
      <p className="mb-[0.4rem] text-[0.8rem] font-medium text-white">{t('Logged in now ({length})', { length: sessions.length })}</p>
      <table className="mb-[1rem] w-full text-left text-[0.78rem]">
        <thead className="text-ink-2">
          <tr>
            <th className="font-normal">{t('User')}</th>
            <th className="font-normal">{t('Terminal')}</th>
            <th className="font-normal">{t('From')}</th>
            <th className="font-normal">{t('Since')}</th>
          </tr>
        </thead>
        <tbody className="text-ink">
          {sessions.map((s, i) => (
            <tr key={i}>
              <td className="text-white">{s.user}</td>
              <td>
                {s.line} ({s.kind})
              </td>
              <td>{s.from ?? '—'}</td>
              <td>{dateTime(s.since)}</td>
            </tr>
          ))}
          {!sessions.length && (
            <tr>
              <td colSpan={4} className="text-muted">
                {t('Nobody is logged in.')}
              </td>
            </tr>
          )}
        </tbody>
      </table>
      <p className="mb-[0.4rem] text-[0.8rem] font-medium text-white">{t('Last logins')}</p>
      <table className="w-full text-left text-[0.78rem]">
        <tbody className="text-ink">
          {last.map((u) => (
            <tr key={u.name}>
              <td className="text-white">{u.name}</td>
              <td>{dateTime(u.lastLogin)}</td>
              <td>{u.lastLoginFrom ?? '—'}</td>
            </tr>
          ))}
          {!last.length && (
            <tr>
              <td className="text-muted">{t('No login history on this server.')}</td>
            </tr>
          )}
        </tbody>
      </table>
    </Dialog>
  );
}
