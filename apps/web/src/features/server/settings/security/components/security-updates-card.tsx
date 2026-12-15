// Author: RAUSHAN KUMAR CHAUDHARY
import { CheckCircle2, Download, RefreshCw, ShieldAlert } from 'lucide-react';
import { Btn } from '../../components/btn';
import { Panel } from '../../components/panel';
import { dateTime } from '../../settings-format';
import { t } from '@/lib/i18n';

/** Security Updates: pending security fixes and when packages last changed. */
export function SecurityUpdatesCard({ u, canManage, checking, onCheck, onInstall }: { u: { count: number | null; lastUpdate: string | null; packageManager: string | null } | undefined; canManage: boolean; checking: boolean; onCheck: () => void; onInstall: () => void }) {
  const pending = (u?.count ?? 0) > 0;
  return (
    <Panel icon={ShieldAlert} title={t('Security Updates')} subtitle={t('Keep your system secure with latest security patches.')} tight>
      <div className="flex flex-1 flex-col px-[0.8rem] pt-[0.3rem] pb-[0.45rem]">
        <div className="flex items-center gap-[0.6rem]">
          {pending ? <ShieldAlert className="h-[1.5rem] w-[1.5rem] shrink-0 text-amber" /> : <CheckCircle2 className="h-[1.5rem] w-[1.5rem] shrink-0 text-green" fill="currentColor" fillOpacity={0.2} />}
          <span className={`text-[0.8rem] ${pending ? 'text-amber' : 'text-green'}`}>{u == null ? '…' : u.count == null ? t('Unknown (this package manager does not mark security updates)') : t('{count} pending security update{v2}', { count: u.count, v2: u.count === 1 ? '' : 's' })}</span>
        </div>
        <p className="mt-[0.25rem] text-[0.7rem] text-ink">{t('Last package update')}</p>
        <p className="text-[0.76rem] text-white">{dateTime(u?.lastUpdate ?? null)}</p>
        <div className="mt-auto flex justify-end gap-[0.4rem]">
          {pending && (
            <Btn variant="amber" disabled={!canManage} onClick={onInstall} icon={<Download className="h-[0.85rem] w-[0.85rem]" />}>
              {t('Install')}
            </Btn>
          )}
          <Btn variant="primary" disabled={!canManage || checking} onClick={onCheck} icon={<RefreshCw className={`h-[0.85rem] w-[0.85rem] ${checking ? 'animate-spin' : ''}`} />}>
            {checking ? t('Checking…') : t('Check for Updates')}
          </Btn>
        </div>
      </div>
    </Panel>
  );
}
