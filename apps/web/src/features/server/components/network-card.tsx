// Author: RAUSHAN KUMAR CHAUDHARY
import type { HostHistory, HostNetwork } from '@servix/types';
import { ArrowDown, ArrowUp, Network } from 'lucide-react';
import { mbps, rate } from '../server-format';
import { Card, Dot } from './card';
import { TimeSeries } from '@/components/charts/time-series';
import { recent } from './cpu-card';
import { t } from '@/lib/i18n';

const compact = (n: number) => (n >= 1e9 ? `${(n / 1e9).toFixed(1)} G` : n >= 1e6 ? `${(n / 1e6).toFixed(1)} M` : n >= 1e3 ? `${(n / 1e3).toFixed(1)} K` : String(n));

export function NetworkCard({ net, history, onMore }: { net: HostNetwork; history?: HostHistory; onMore: () => void }) {
  const pts = recent(history);
  const peak = Math.max(0.1, ...pts.flatMap((p) => [mbps(p.rx), mbps(p.tx)]));
  const top = peak < 1 ? Math.ceil(peak * 10) / 10 : Math.ceil(peak / 5) * 5;
  const up = net.state === 'up';
  return (
    <Card icon={Network} title={t('Network')} onMore={onMore}>
      <div className="mt-[0.4rem] grid min-h-0 flex-1 grid-cols-1 sm:grid-cols-2 lg:grid-cols-[14.5rem_12.8rem_minmax(0,1fr)] gap-[1rem] pb-[0.4rem]">
        <div className="text-[0.78rem]">
          <div className="flex items-start justify-between">
            <p className="text-[0.9rem] text-white">
              {net.iface ?? '—'} <span className="text-ink-2">{t('(Primary)')}</span>
            </p>
            <div className="text-right">
              <p className={`flex items-center justify-end gap-[0.35rem] ${up ? 'text-green' : 'text-red'}`}>
                <Dot tone={up ? 'green' : 'red'} /> {up ? t('Connected') : t('Disconnected')}
              </p>
              <p className="text-[0.66rem] text-ink-2">{net.speedMbps ? `${net.speedMbps >= 1000 ? `${net.speedMbps / 1000} Gbps` : `${net.speedMbps} Mbps`}${net.duplex ? ` (${net.duplex === 'full' ? 'Full' : 'Half'} Duplex)` : ''}` : t('Speed n/a')}</p>
            </div>
          </div>
          <dl className="mt-[0.7rem] space-y-[0.2rem]">
            {(
              [
                ['IP Address', net.ipv4 ?? '—'],
                ['Gateway', net.gateway ?? '—'],
                ['DNS', net.dns.join(', ') || '—'],
              ] as const
            ).map(([k, v]) => (
              <div key={k} className="grid grid-cols-[5.5rem_minmax(0,1fr)]">
                <dt className="text-ink-2">{k}</dt>
                <dd className="truncate text-white">{v}</dd>
              </div>
            ))}
          </dl>
        </div>
        <div className="text-[0.78rem]">
          <div className="grid grid-cols-2">
            <div>
              <p className="text-ink-2">{t('Download')}</p>
              <p className="flex items-center gap-[0.2rem] text-[1.02rem] font-semibold text-white">
                <ArrowDown className="h-[1rem] w-[1rem] text-green" /> {rate(net.rxRate)}
              </p>
            </div>
            <div>
              <p className="text-ink-2">{t('Upload')}</p>
              <p className="flex items-center gap-[0.2rem] text-[1.02rem] font-semibold text-white">
                <ArrowUp className="h-[1rem] w-[1rem] text-purple" /> {rate(net.txRate)}
              </p>
            </div>
          </div>
          <dl className="mt-[0.4rem] rounded-[0.4rem] border border-line bg-panel-2/60 px-[0.6rem] py-[0.25rem] text-[0.72rem] leading-[1.02rem]">
            {(
              [
                ['Packets In', compact(net.packetsIn)],
                ['Packets Out', compact(net.packetsOut)],
                ['Errors In', net.errorsIn],
                ['Errors Out', net.errorsOut],
              ] as const
            ).map(([k, v]) => (
              <div key={k} className="grid grid-cols-[6.4rem_minmax(0,1fr)]">
                <dt className="text-ink-2">{k}</dt>
                <dd className="text-white">{v}</dd>
              </div>
            ))}
          </dl>
        </div>
        <div className="flex min-w-0 flex-col">
          <ul className="flex justify-center gap-[1.4rem] text-[0.7rem] text-ink">
            <li className="flex items-center gap-[0.35rem]">
              <Dot tone="green" /> {t('Download')}
            </li>
            <li className="flex items-center gap-[0.35rem]">
              <span className="h-[0.55rem] w-[0.55rem] rounded-full bg-purple" /> {t('Upload')}
            </li>
          </ul>
          <TimeSeries
            className="mt-[0.7rem] mr-[0.2rem] mb-[1.3rem] ml-[3rem] min-h-0 flex-1 max-lg:min-h-[7rem]"
            label={t('Network throughput, last 20 minutes')}
            times={pts.map((p) => p.t)}
            series={[
              { key: 'rx', color: '#17e67f', values: pts.map((p) => mbps(p.rx)) },
              { key: 'tx', color: '#a855f7', values: pts.map((p) => mbps(p.tx)) },
            ]}
            max={top}
            yLabel={(v) => (v === 0 ? '0' : `${v < 1 ? v.toFixed(1) : Math.round(v)} MB/s`)}
          />
        </div>
      </div>
    </Card>
  );
}
