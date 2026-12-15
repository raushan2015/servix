// Author: RAUSHAN KUMAR CHAUDHARY
import { BarChart3, Cpu, MemoryStick, HardDrive, Network } from 'lucide-react';
import type { DiagnosticsOverview } from '@servix/types';
import { t } from '@/lib/i18n';

function Sparkline({ data, color }: { data: number[], color: string }) {
  if (!data || data.length === 0) return null;
  const max = Math.max(...data, 100);
  const min = 0;
  
  const width = 120;
  const height = 24;
  
  const points = data.map((val, i) => {
    const x = (i / (data.length - 1)) * width;
    const y = height - ((val - min) / (max - min)) * height;
    return `${x},${y}`;
  }).join(' ');

  return (
    <svg width={width} height={height} className="overflow-visible">
      <polyline
        points={points}
        fill="none"
        stroke={color}
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function ResourceUsage({ data }: { data: DiagnosticsOverview['resourceUsage'] }) {
  return (
    <div className="bg-canvas-1/50 border border-white/5 rounded-xl p-4 flex flex-col">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <div className="bg-blue-600/20 p-1.5 rounded-md text-blue-500">
            <BarChart3 className="w-4 h-4" />
          </div>
          <h3 className="text-sm font-medium">{t('Resource Usage')}</h3>
        </div>
        <span className="rounded-md border border-white/5 bg-white/5 px-2 py-1 text-xs text-ink-2">{t('Last 24 hours')}</span>
      </div>

      <div className="flex flex-col gap-3">
        {/* CPU */}
        <div className="bg-black/20 rounded-lg p-3 flex items-center justify-between border border-white/5">
          <div className="flex items-center gap-3">
            <div className="bg-blue-600/20 p-2 rounded-md text-blue-500">
              <Cpu className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xs text-ink-3 mb-0.5">{t('CPU Usage')}</div>
              <div className="text-sm font-semibold">{data.currentCpu}%</div>
            </div>
          </div>
          <Sparkline data={data.cpu} color="#3b82f6" />
        </div>

        {/* Memory */}
        <div className="bg-black/20 rounded-lg p-3 flex items-center justify-between border border-white/5">
          <div className="flex items-center gap-3">
            <div className="bg-purple-600/20 p-2 rounded-md text-purple-500">
              <MemoryStick className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xs text-ink-3 mb-0.5">{t('Memory Usage')}</div>
              <div className="text-sm font-semibold">{Math.round((data.currentMemory / data.totalMemory) * 100)}%</div>
              <div className="text-[10px] text-ink-4">{t('{currentMemory} GB / {totalMemory} GB', { currentMemory: data.currentMemory, totalMemory: data.totalMemory })}</div>
            </div>
          </div>
          <Sparkline data={data.memory} color="#a855f7" />
        </div>

        {/* Disk */}
        <div className="bg-black/20 rounded-lg p-3 flex items-center justify-between border border-white/5">
          <div className="flex items-center gap-3">
            <div className="bg-emerald-600/20 p-2 rounded-md text-emerald-500">
              <HardDrive className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xs text-ink-3 mb-0.5">{t('Disk Usage')}</div>
              <div className="text-sm font-semibold">{Math.round((data.currentDisk / data.totalDisk) * 100)}%</div>
              <div className="text-[10px] text-ink-4">{t('{currentDisk} GB / {totalDisk} GB', { currentDisk: data.currentDisk, totalDisk: data.totalDisk })}</div>
            </div>
          </div>
          <Sparkline data={data.disk} color="#10b981" />
        </div>

        {/* Network */}
        <div className="bg-black/20 rounded-lg p-3 flex items-center justify-between border border-white/5">
          <div className="flex items-center gap-3">
            <div className="bg-cyan-600/20 p-2 rounded-md text-cyan-500">
              <Network className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xs text-ink-3 mb-0.5">{t('Network I/O')}</div>
              <div className="text-sm font-semibold">{t('{v1} MB/s', { v1: (data.networkRx + data.networkTx).toFixed(1) })}</div>
              <div className="text-[10px] flex items-center gap-2 text-ink-4">
                <span className="text-emerald-500">{t('↑ {networkTx} MB/s', { networkTx: data.networkTx })}</span>
                <span className="text-blue-500">{t('↓ {networkRx} MB/s', { networkRx: data.networkRx })}</span>
              </div>
            </div>
          </div>
          <Sparkline data={data.network} color="#06b6d4" />
        </div>
      </div>
    </div>
  );
}
