// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { SshAuthorizedKey } from '@servix/types';
import { KeyRound, Plus, Trash2 } from 'lucide-react';
import { Btn } from '../../components/btn';
import { Panel } from '../../components/panel';
import { shortDate } from '../../settings-format';
import { t } from '@/lib/i18n';

const short = (fp: string) => (fp.length > 22 ? `${fp.slice(0, 11)}…${fp.slice(-4)}` : fp);

/** Authorized Keys: public keys that may log in, per user. */
export function AuthorizedKeysCard({ keys, canManage, onAdd, onRemove }: { keys: SshAuthorizedKey[]; canManage: boolean; onAdd: () => void; onRemove: (k: SshAuthorizedKey) => void }) {
  return (
    <Panel
      icon={KeyRound}
      title={t('Authorized Keys')}
      subtitle={t('Manage SSH public keys for user authentication.')}
      tight
      className="lg:col-start-1 lg:row-span-2 lg:row-start-2"
      actions={
        <Btn variant="primary" disabled={!canManage} onClick={onAdd} icon={<Plus className="h-[0.85rem] w-[0.85rem]" />}>
          {t('Add Key')}
        </Btn>
      }
    >
      <div className="mx-[0.45rem] mt-[0.5rem] mb-[0.5rem] min-h-0 flex-1 overflow-y-auto rounded-[0.35rem] border border-line">
        <table className="w-full table-fixed text-left text-[0.74rem]">
          <colgroup>
            <col className="w-[4.8rem]" />
            <col className="w-[4.8rem]" />
            <col />
            <col className="w-[6.1rem]" />
            <col className="w-[3.7rem]" />
          </colgroup>
          <thead className="sticky top-0 z-[1] bg-[#0a1e3d] text-ink-2">
            <tr className="h-[1.8rem]">
              <th className="pl-[0.6rem] font-normal">{t('User')}</th>
              <th className="font-normal">{t('Key Type')}</th>
              <th className="font-normal">{t('Fingerprint')}</th>
              <th className="font-normal">{t('Added')}</th>
              <th className="pr-[0.6rem] text-right font-normal">{t('Actions')}</th>
            </tr>
          </thead>
          <tbody>
            {keys.map((k) => (
              <tr key={`${k.user}-${k.fingerprint}`} className="h-[2.1rem] border-t border-line text-ink">
                <td className="truncate pl-[0.6rem] text-white">{k.user}</td>
                <td className="truncate">{k.label}</td>
                <td className="truncate" title={`${k.fingerprint}${k.comment ? `\n${k.comment}` : ''}${k.options ? `\nOptions: ${k.options}` : ''}`}>
                  {short(k.fingerprint)}
                </td>
                <td>{shortDate(k.addedAt)}</td>
                <td className="pr-[0.6rem] text-right">
                  <button type="button" aria-label={t('Remove key {fingerprint} of {user}', { fingerprint: k.fingerprint, user: k.user })} disabled={!canManage} onClick={() => onRemove(k)} className="inline-flex h-[1.6rem] w-[2.1rem] items-center justify-center rounded-[0.3rem] border border-red/60 bg-[#5a1422] text-[#ff8a9a] hover:bg-[#7a1a2e] disabled:opacity-40">
                    <Trash2 className="h-[0.85rem] w-[0.85rem]" />
                  </button>
                </td>
              </tr>
            ))}
            {!keys.length && (
              <tr>
                <td colSpan={5} className="py-[1.2rem] text-center text-muted">
                  {t('No authorized keys yet')}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}
