// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { Button } from '@servix/ui';
import { Database, Download } from 'lucide-react';
import { bytes } from '@/features/server/server-format';
import { useBackupNow } from '../api/actions/use-backup-now';
import { useCopyDatabase } from '../api/actions/use-copy-database';
import { useDatabaseCopies, useSettingsOverview } from '../api/queries';
import { SectionCard } from './section-card';
import { t } from '@/lib/i18n';

/** Settings › Database: the whole copies of the panel's database kept on the server, and a file of its settings to take away. */
export function DatabaseBackupSection() {
  const exportSettings = useBackupNow();
  const copies = useDatabaseCopies();
  const copy = useCopyDatabase();
  const { data } = useSettingsOverview();
  const list = copies.data?.copies ?? [];
  const busy = copy.isPending || !!copies.data?.running;
  return (
    <div className="grid grid-cols-2 gap-[1rem] max-lg:grid-cols-1">
      <SectionCard title={t('Database Backup')}>
        <p className="text-[0.84rem] text-ink-2">
          {t('A copy of the whole database of the panel — accounts, settings, conversations, the audit log. One is made every day and before every update; the newest seven are kept on the server, where only root reads them. “sudo servix restore” on the server puts a copy back.')}
        </p>
        {copies.data && !copies.data.available ? (
          <p className="mt-[0.9rem] text-[0.8rem] text-amber">{t('This copy of Servix was not installed with the installer, so its database is not copied from here.')}</p>
        ) : (
          <>
            <Button variant="solid" disabled={busy || !copies.data} onClick={() => copy.mutate()} className="mt-[1rem] h-[2.4rem] px-[1.2rem]">
              <Database className="h-[1rem] w-[1rem]" /> {busy ? t('Copying…') : t('Copy now')}
            </Button>
            {copy.isError && <p className="mt-[0.6rem] text-[0.8rem] text-red">{copy.error.message}</p>}
            {!busy && copies.data?.failed && <p className="mt-[0.6rem] text-[0.8rem] text-red">{t('The last copy was not made: {why}', { why: copies.data.failed })}</p>}
            <ul className="scrollbar-thin mt-[0.9rem] max-h-[11rem] space-y-[0.3rem] overflow-y-auto text-[0.8rem]">
              {list.map((c) => (
                <li key={c.name} className="grid grid-cols-[minmax(0,1fr)_auto_auto] gap-[0.8rem]">
                  <span className="truncate font-mono text-ink">{c.name}</span>
                  <span className="text-ink-2">{bytes(c.sizeBytes)}</span>
                  <span className="text-ink-2" suppressHydrationWarning>
                    {new Date(c.madeAt).toLocaleString()}
                  </span>
                </li>
              ))}
              {copies.data && !list.length && <li className="text-ink-2">{t('No copy has been made yet.')}</li>}
            </ul>
            {copies.data && list.length > 0 && <p className="mt-[0.6rem] text-[0.74rem] text-muted">{t('Kept in {folder} on the server.', { folder: copies.data.folder })}</p>}
          </>
        )}
      </SectionCard>
      <div className="flex flex-col gap-[1rem]">
        <SectionCard title={t('Database')}>
          <dl className="space-y-[0.55rem] text-[0.84rem]">
            <div className="grid grid-cols-[9rem_1fr]">
              <dt className="text-ink-2">{t('Engine')}</dt>
              <dd className="text-ink">{data?.info.database ?? '—'}</dd>
            </div>
            <div className="grid grid-cols-[9rem_1fr]">
              <dt className="text-ink-2">{t('Status')}</dt>
              <dd className="text-ink capitalize">{data?.status.find((s) => s.key === 'database')?.state.replace('_', ' ') ?? '—'}</dd>
            </div>
          </dl>
        </SectionCard>
        <SectionCard title={t('Settings Export')}>
          <p className="text-[0.84rem] text-ink-2">
            {t('Downloads the settings of the panel, the list of its services and recent activity as one JSON file. It is not a backup: accounts, conversations and the audit log are not in it, and it cannot be put back.')}
          </p>
          <Button disabled={exportSettings.isPending} onClick={() => exportSettings.mutate()} className="mt-[1rem] h-[2.4rem] px-[1.2rem]">
            <Download className="h-[1rem] w-[1rem]" /> {exportSettings.isPending ? t('Exporting…') : t('Export')}
          </Button>
          {exportSettings.isSuccess && <p className="mt-[0.6rem] text-[0.8rem] text-green">{t('Downloaded, and recorded in the audit log.')}</p>}
          {exportSettings.isError && <p className="mt-[0.6rem] text-[0.8rem] text-red">{exportSettings.error.message}</p>}
        </SectionCard>
      </div>
    </div>
  );
}
