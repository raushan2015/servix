// Author: RAUSHAN KUMAR CHAUDHARY
import type { HistoryWindow, HostHistory } from '@servix/types';
import { ChartLine } from 'lucide-react';
import { mbps } from '../server-format';
import { Card } from './card';
import { TimeSeries } from '@/components/charts/time-series';
import { t, tk } from '@/lib/i18n';

const WINDOWS: [HistoryWindow, string][] = [
  ['1h', tk('1 Hour')],
  ['6h', tk('6 Hours')],
  ['1d', tk('1 Day')],
  ['7d', tk('7 Days')],
];
const SERIES = [
  { key: 'cpu', get label() { return t('CPU (%)'); }, color: '#1e9bff' },
  { key: 'mem', get label() { return t('RAM (%)'); }, color: '#a855f7' },
  { key: 'net', get label() { return t('Network (MB/s)'); }, color: '#17e67f' },
  { key: 'disk', get label() { return t('Disk I/O (MB/s)'); }, color: '#f9b250' },
] as const;

/** CPU/RAM (%) and network/disk (MB/s) on one axis; history kept by the host agent. */
export function ResourceTrends({ history, window, onWindow }: { history?: HostHistory; window: HistoryWindow; onWindow: (w: HistoryWindow) => void }) {
  const pts = history?.points ?? [];
  const values = {
    cpu: pts.map((p) => p.cpu),
    mem: pts.map((p) => p.mem),
    net: pts.map((p) => mbps(p.rx + p.tx)),
    disk: pts.map((p) => mbps(p.diskRead + p.diskWrite)),
  };
  const max = Math.max(100, Math.ceil(Math.max(0, ...values.net, ...values.disk) / 50) * 50);
  return (
    <Card
      icon={ChartLine}
      title={t('Resource Trends')}
      action={
        <div role="radiogroup" aria-label={t('Time window')} className="flex rounded-[0.4rem] border border-line bg-panel-2/60 p-[0.12rem]">
          {WINDOWS.map(([w, label]) => (
            <button
              key={w}
              type="button"
              role="radio"
              aria-checked={window === w}
              onClick={() => onWindow(w)}
              className={`h-[1.6rem] w-[4.2rem] rounded-[0.3rem] text-[0.72rem] ${window === w ? 'bg-brand-deep text-white' : 'text-ink hover:bg-white/5'}`}
            >
              {t(label)}
            </button>
          ))}
        </div>
      }
    >
      <ul className="mt-[0.55rem] flex gap-[1.1rem] text-[0.72rem] text-ink">
        {SERIES.map((s) => (
          <li key={s.key} className="flex items-center gap-[0.35rem]">
            <span className="h-[0.55rem] w-[0.55rem] rounded-full" style={{ background: s.color }} /> {s.label}
          </li>
        ))}
      </ul>
      <TimeSeries
        className="mt-[0.8rem] mr-[0.3rem] mb-[1.45rem] ml-[1.8rem] min-h-0 flex-1 max-lg:min-h-[9rem]"
        label={t('Resource trends, last {window}', { window })}
        times={pts.map((p) => p.t)}
        series={SERIES.map((s) => ({ key: s.key, color: s.color, values: values[s.key], area: s.key === 'cpu' || s.key === 'mem' }))}
        max={max}
        yLabel={(v) => String(Math.round(v))}
      />
    </Card>
  );
}
