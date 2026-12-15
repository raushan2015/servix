// Author: RAUSHAN KUMAR CHAUDHARY
import { Panel } from '../../components/panel';
import { TimeSeries, type Series } from '@/components/charts/time-series';
import type { MonitoringOverviewData } from '@servix/types';
import { ShieldAlert, Network } from 'lucide-react';
import { t } from '@/lib/i18n';

export function ChartsRow({ charts }: { charts: MonitoringOverviewData['charts'] }) {
  const resourceTimes = charts.resourceUsage.map(d => d.time);
  const resourceSeries: Series[] = [
    { key: 'cpu', color: '#3b82f6', values: charts.resourceUsage.map(d => d.cpu) },
    { key: 'memory', color: '#a855f7', values: charts.resourceUsage.map(d => d.memory) },
    { key: 'disk', color: '#22c55e', values: charts.resourceUsage.map(d => d.disk) },
  ];

  const networkTimes = charts.networkTraffic.map(d => d.time);
  const networkSeries: Series[] = [
    { key: 'download', color: '#3b82f6', values: charts.networkTraffic.map(d => d.download) },
    { key: 'upload', color: '#f59e0b', values: charts.networkTraffic.map(d => d.upload) },
  ];

  const maxNetwork = Math.max(...charts.networkTraffic.flatMap(d => [d.download, d.upload]), 100);

  return (
    <div className="grid grid-cols-2 gap-[0.8rem]">
      <Panel icon={ShieldAlert} title={t('CPU, Memory & Disk Usage (Last 24 Hours)')} compact actions={<select className="bg-transparent border border-line rounded px-2 py-1 text-sm"><option>{t('Last 24 hours')}</option></select>}>
        <div className="h-[12rem] p-4 flex flex-col">
          <div className="flex-1 min-h-0 ml-8 mb-4">
            <TimeSeries
              className="h-full w-full"
              times={resourceTimes}
              series={resourceSeries}
              max={100}
              yLabel={(v) => `${v.toFixed(0)}%`}
              label={t('Resource Usage')}
            />
          </div>
          <div className="flex items-center justify-center gap-6 mt-2">
            <div className="flex items-center gap-2"><span className="w-3 h-3 rounded-sm bg-blue-500"></span><span className="text-xs text-ink-2">{t('CPU Usage (%)')}</span></div>
            <div className="flex items-center gap-2"><span className="w-3 h-3 rounded-sm bg-purple-500"></span><span className="text-xs text-ink-2">{t('Memory Usage (%)')}</span></div>
            <div className="flex items-center gap-2"><span className="w-3 h-3 rounded-sm bg-green-500"></span><span className="text-xs text-ink-2">{t('Disk Usage (%)')}</span></div>
          </div>
        </div>
      </Panel>
      <Panel icon={Network} title={t('Network Traffic (Last 24 Hours)')} compact actions={<select className="bg-transparent border border-line rounded px-2 py-1 text-sm"><option>{t('Last 24 hours')}</option></select>}>
        <div className="h-[12rem] p-4 flex flex-col">
          <div className="flex-1 min-h-0 ml-10 mb-4">
            <TimeSeries
              className="h-full w-full"
              times={networkTimes}
              series={networkSeries}
              max={maxNetwork}
              yLabel={(v) => `${v.toFixed(0)} Mbps`}
              label={t('Network Traffic')}
            />
          </div>
          <div className="flex items-center justify-center gap-6 mt-2">
            <div className="flex items-center gap-2"><span className="w-3 h-3 rounded-sm bg-blue-500"></span><span className="text-xs text-ink-2">{t('Download (Mbps)')}</span></div>
            <div className="flex items-center gap-2"><span className="w-3 h-3 rounded-sm bg-amber-500"></span><span className="text-xs text-ink-2">{t('Upload (Mbps)')}</span></div>
          </div>
        </div>
      </Panel>
    </div>
  );
}
