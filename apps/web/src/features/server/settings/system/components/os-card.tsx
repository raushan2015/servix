// Author: RAUSHAN KUMAR CHAUDHARY
import type { SystemInfo } from '@servix/types';
import { Monitor } from 'lucide-react';
import { Panel } from '../../components/panel';
import { dateTime, shortDate } from '../../settings-format';
import { t } from '@/lib/i18n';

export function OsCard({ s }: { s?: SystemInfo }) {
  const rows: [string, string][] = [
    ['Distribution', s?.distribution ?? '—'],
    ['Version', s?.osVersion || '—'],
    ['Kernel', s?.kernel ?? '—'],
    ['Architecture', s?.arch ?? '—'],
    ['Installation Date', s?.installedAt ? shortDate(s.installedAt) : '—'],
    ['Last Boot', s ? dateTime(s.bootedAt) : '—'],
    ['System Type', s?.systemType ?? '—'],
    ['Virtualization', s ? (s.virtualization ?? 'Not detected') : '—'],
  ];
  return (
    <Panel icon={Monitor} title={t('Operating System')} tight>
      <dl className="mx-[0.8rem] mt-[0.5rem] mb-[0.5rem]">
        {rows.map(([k, v]) => (
          <div key={k} className="grid h-[1.48rem] grid-cols-[8.2rem_minmax(0,1fr)] items-center text-[0.78rem]">
            <dt className="text-ink">{k}</dt>
            <dd className="truncate text-white" title={v} suppressHydrationWarning>
              {v}
            </dd>
          </div>
        ))}
      </dl>
    </Panel>
  );
}
