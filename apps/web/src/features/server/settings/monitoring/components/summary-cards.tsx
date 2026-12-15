// Author: RAUSHAN KUMAR CHAUDHARY
import { Activity, Cpu, MemoryStick, HardDrive, Network, Cuboid, Box, MonitorPlay } from 'lucide-react';
import { StatTile } from '../../components/stat-tile';
import type { MonitoringOverviewData } from '@servix/types';

export function SummaryCards({ summary }: { summary: MonitoringOverviewData['summary'] }) {
  if (!summary) return null;

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-[0.8rem]">
      <StatTile
        icon={Activity}
        tone="green"
        label={summary.health.label}
        value={<span className="text-green-500">{summary.health.value}</span>}
        sub={summary.health.subtext}
      />
      <StatTile
        icon={Cpu}
        tone="blue"
        label={summary.cpu.label}
        value={summary.cpu.value}
        sub={
          <div className="flex flex-col gap-1">
            <span className="text-ink-2">{summary.cpu.subtext}</span>
            {summary.cpu.progress && (
              <div className="h-1 w-full bg-white/10 rounded-full overflow-hidden">
                <div className="h-full bg-blue-500" style={{ width: `${(summary.cpu.progress.current / summary.cpu.progress.total) * 100}%` }} />
              </div>
            )}
          </div>
        }
      />
      <StatTile
        icon={MemoryStick}
        tone="purple"
        label={summary.memory.label}
        value={summary.memory.value}
        sub={
          <div className="flex flex-col gap-1">
            <span className="text-purple-400">{summary.memory.subtext}</span>
            {summary.memory.progress && (
              <div className="h-1 w-full bg-white/10 rounded-full overflow-hidden">
                <div className="h-full bg-purple-500" style={{ width: `${(summary.memory.progress.current / summary.memory.progress.total) * 100}%` }} />
              </div>
            )}
          </div>
        }
      />
      <StatTile
        icon={HardDrive}
        tone="green"
        label={summary.disk.label}
        value={summary.disk.value}
        sub={
          <div className="flex flex-col gap-1">
            <span className="text-ink-2">{summary.disk.subtext}</span>
            {summary.disk.progress && (
              <div className="h-1 w-full bg-white/10 rounded-full overflow-hidden">
                <div className="h-full bg-green-500" style={{ width: `${(summary.disk.progress.current / summary.disk.progress.total) * 100}%` }} />
              </div>
            )}
          </div>
        }
      />
      <StatTile
        icon={Network}
        tone="blue"
        label={summary.network.label}
        value={summary.network.value}
        sub={<span className="text-green-400">{summary.network.subtext}</span>}
      />
      <StatTile
        icon={Cuboid}
        tone="blue"
        label={summary.services.label}
        value={summary.services.value}
        sub={
          <div className="flex flex-col gap-1">
            <span className="hidden">{summary.services.subtext}</span>
            {summary.services.progress && (
              <div className="h-1 w-full bg-white/10 rounded-full overflow-hidden">
                <div className="h-full bg-blue-500" style={{ width: `${(summary.services.progress.current / summary.services.progress.total) * 100}%` }} />
              </div>
            )}
          </div>
        }
      />
      <StatTile
        icon={Box}
        tone="blue"
        label={summary.containers.label}
        value={summary.containers.value}
        sub={
          <div className="flex flex-col gap-1">
            <span className="hidden">{summary.containers.subtext}</span>
            {summary.containers.progress && (
              <div className="h-1 w-full bg-white/10 rounded-full overflow-hidden">
                <div className="h-full bg-blue-500" style={{ width: `${(summary.containers.progress.current / summary.containers.progress.total) * 100}%` }} />
              </div>
            )}
          </div>
        }
      />
      <StatTile
        icon={MonitorPlay}
        tone="blue"
        label={summary.vms.label}
        value={summary.vms.value}
        sub={
          <div className="flex flex-col gap-1">
            <span className="hidden">{summary.vms.subtext}</span>
            {summary.vms.progress && (
              <div className="h-1 w-full bg-white/10 rounded-full overflow-hidden">
                <div className="h-full bg-blue-500" style={{ width: `${(summary.vms.progress.current / summary.vms.progress.total) * 100}%` }} />
              </div>
            )}
          </div>
        }
      />
    </div>
  );
}
