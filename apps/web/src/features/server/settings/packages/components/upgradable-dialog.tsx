// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { useState } from 'react';
import { Dialog } from '@/components/form/dialog';
import { Btn } from '../../components/btn';
import { TextViewerDialog } from '../../components/text-viewer-dialog';
import { usePackageChangelog, useUpgradablePackages } from '../api/queries';
import { t } from '@/lib/i18n';

/** Pending upgrades with each package's changelog; upgrade a selection or everything. */
export function UpgradableDialog({ canManage, onUpgrade, onClose }: { canManage: boolean; onUpgrade: (names: string[]) => void; onClose: () => void }) {
  const list = useUpgradablePackages(true);
  const [picked, setPicked] = useState<string[]>([]);
  const [log, setLog] = useState<string | null>(null);
  const changelog = usePackageChangelog(log);
  const rows = list.data ?? [];
  const toggle = (n: string) => setPicked((p) => (p.includes(n) ? p.filter((x) => x !== n) : [...p, n]));

  return (
    <Dialog
      title={t('Pending Upgrades')}
      subtitle={list.isLoading ? t('Asking the package manager…') : t('{length} package{v2} can be upgraded', { length: rows.length, v2: rows.length === 1 ? '' : 's' })}
      width="52rem"
      onClose={onClose}
      footer={
        <>
          <Btn size="md" onClick={onClose}>
            {t('Close')}
          </Btn>
          <Btn size="md" variant="primary" disabled={!canManage || !picked.length} onClick={() => onUpgrade(picked)}>
            {t('Upgrade Selected ({length})', { length: picked.length })}
          </Btn>
        </>
      }
    >
      {list.error && <p className="text-[0.8rem] text-red">{list.error.message}</p>}
      <div className="max-h-[26rem] overflow-y-auto rounded-[0.4rem] border border-line">
        <table className="w-full text-left text-[0.8rem]">
          <thead className="sticky top-0 bg-[#0a1e3d] text-ink-2">
            <tr className="h-[2rem]">
              <th className="w-[2.2rem] pl-[0.7rem]" />
              <th className="font-normal">{t('Package')}</th>
              <th className="font-normal">{t('Installed')}</th>
              <th className="font-normal">{t('New version')}</th>
              <th className="font-normal">{t('Kind')}</th>
              <th className="pr-[0.7rem] text-right font-normal">{t('Changelog')}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((p) => (
              <tr key={p.name} className="h-[2.1rem] border-t border-line text-ink">
                <td className="pl-[0.7rem]">
                  <input type="checkbox" aria-label={t('Select {name}', { name: p.name })} checked={picked.includes(p.name)} onChange={() => toggle(p.name)} disabled={!canManage} />
                </td>
                <td className="text-white">{p.name}</td>
                <td className="font-mono text-[0.72rem]">{p.from ?? '—'}</td>
                <td className="font-mono text-[0.72rem]">{p.to}</td>
                <td>{p.security ? <span className="text-red">{t('Security')}</span> : p.kernel ? <span className="text-amber">{t('Kernel')}</span> : t('Regular')}</td>
                <td className="pr-[0.7rem] text-right">
                  <Btn size="xs" onClick={() => setLog(p.name)}>
                    {t('View')}
                  </Btn>
                </td>
              </tr>
            ))}
            {!rows.length && !list.isLoading && (
              <tr>
                <td colSpan={6} className="py-[1.2rem] text-center text-muted">
                  {t('Every package is up to date.')}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {log && <TextViewerDialog title={t('Changelog: {log}', { log })} text={changelog.data?.text} loading={changelog.isLoading} error={changelog.error?.message} fileName={`${log}-changelog.txt`} onClose={() => setLog(null)} />}
    </Dialog>
  );
}
