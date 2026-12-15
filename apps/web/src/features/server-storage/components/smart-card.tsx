// Author: RAUSHAN KUMAR CHAUDHARY
import type { SmartReport } from '@servix/types';
import { CircleCheck, CircleHelp, CircleX } from 'lucide-react';
import { Panel } from './panel';
import { t } from '@/lib/i18n';

/** SMART verdict and the counters that matter; View All opens every attribute. */
export function SmartCard({ smart, onViewAll }: { smart?: SmartReport; onViewAll: () => void }) {
  const n = (v: number | null | undefined, unit = '') => (v == null ? '—' : `${v.toLocaleString()}${unit}`);
  const rows: [string, string, boolean][] = smart
    ? [
        ['Temperature', n(smart.temperatureC, ' °C'), (smart.temperatureC ?? 0) < 60],
        ['Power On Hours', smart.powerOnHours == null ? '—' : `${smart.powerOnHours.toLocaleString()} hours`, true],
        ['Power Cycle Count', n(smart.powerCycles), true],
        ['Reallocated Sector Count', n(smart.reallocatedSectors), !smart.reallocatedSectors],
        ['Current Pending Sectors', n(smart.pendingSectors), !smart.pendingSectors],
        ['Uncorrectable Sectors', n(smart.uncorrectableSectors), !smart.uncorrectableSectors],
        ['Percentage Used', n(smart.percentageUsed, '%'), (smart.percentageUsed ?? 0) < 90],
      ]
    : [];
  const passed = smart?.passed;
  return (
    <Panel
      title={t('SMART Information')}
      right={
        <button type="button" onClick={onViewAll} disabled={!smart?.available} className="text-[0.8rem] text-link hover:underline disabled:opacity-40">
          {t('View All')}
        </button>
      }
    >
      {!smart ? (
        <p className="px-[0.85rem] text-[0.8rem] text-ink-2">{t('Select a drive.')}</p>
      ) : !smart.available ? (
        <p className="px-[0.85rem] text-[0.8rem] text-ink-2">{smart.reason}</p>
      ) : (
        <div className="flex flex-1 flex-col px-[0.85rem] pb-[0.6rem]">
          <div className={`flex h-[2.7rem] items-center gap-[0.8rem] rounded-[0.45rem] border px-[0.7rem] ${passed ? 'border-green/25 bg-green/10' : passed === false ? 'border-red/30 bg-red/10' : 'border-line bg-panel-2'}`}>
            {passed ? <CircleCheck className="h-[1.5rem] w-[1.5rem] fill-green text-[#0b2a1d]" /> : passed === false ? <CircleX className="h-[1.5rem] w-[1.5rem] fill-red text-[#2a0b0b]" /> : <CircleHelp className="h-[1.5rem] w-[1.5rem] text-ink-2" />}
            <span className={`text-[1.05rem] font-bold ${passed ? 'text-green' : passed === false ? 'text-red' : 'text-ink'}`}>{passed ? 'PASSED' : passed === false ? 'FAILED' : 'UNKNOWN'}</span>
            <span className="text-[0.8rem] text-ink">{passed ? t('Drive is healthy') : passed === false ? t('Back up this drive now') : t('No overall verdict')}</span>
          </div>
          <ul className="mt-[0.45rem] space-y-[0.28rem] text-[0.78rem]">
            {rows.map(([k, v, ok]) => (
              <li key={k} className="flex items-center gap-[0.55rem]">
                <span className={`h-[0.6rem] w-[0.6rem] shrink-0 rounded-full ${ok ? 'bg-green' : 'bg-amber'}`} />
                <span className="text-ink">{k}</span>
                <span className="ml-auto text-white">{v}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Panel>
  );
}
