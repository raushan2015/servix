// Author: RAUSHAN KUMAR CHAUDHARY
import type { HostServiceDetail } from '@servix/types';
import { FilePen } from 'lucide-react';
import { Btn } from '../../../components/btn';
import { t } from '@/lib/i18n';

/** Configuration tab: the unit file (`systemctl cat`) or init script, with the key settings on top. */
export function ConfigTab({ d, systemd, canManage, onEdit }: { d: HostServiceDetail; systemd: boolean; canManage: boolean; onEdit: () => void }) {
  const facts = [
    ['Type', d.type],
    ['User', d.user],
    ['Restart', d.restart],
    ['ExecStart', d.execStart],
  ].filter(([, v]) => v) as [string, string][];
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-[0.45rem]">
      {facts.length > 0 && (
        <dl className="grid shrink-0 grid-cols-[4.6rem_minmax(0,1fr)] gap-y-[0.15rem] text-[0.7rem]">
          {facts.map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="text-ink-2">{k}</dt>
              <dd className="truncate font-mono text-white" title={v}>
                {v}
              </dd>
            </div>
          ))}
        </dl>
      )}
      <pre className="min-h-0 flex-1 overflow-auto rounded-[0.3rem] border border-line bg-[#040f22] p-[0.5rem] font-mono text-[0.64rem] leading-[0.95rem] text-ink">{d.unitText.trim() || 'No unit file text.'}</pre>
      <div className="flex shrink-0 items-center gap-[0.5rem]">
        <span className="min-w-0 flex-1 truncate text-[0.66rem] text-ink-2" title={systemd ? d.overridePath ?? '' : d.file ?? ''}>
          {systemd ? t('Changes go to {overridePath}', { overridePath: d.overridePath }) : d.file}
        </span>
        <Btn size="xs" disabled={!canManage || (!systemd && !d.file?.startsWith('/etc/'))} onClick={onEdit} icon={<FilePen className="h-[0.75rem] w-[0.75rem]" />}>
          {systemd ? t('Edit Override') : t('Edit Script')}
        </Btn>
      </div>
    </div>
  );
}
