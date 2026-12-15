// Author: RAUSHAN KUMAR CHAUDHARY
import type { NetDiagTool } from '@servix/types';
import { Activity, FileText, Gauge, Globe, Network, Plug, Route } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Btn } from '../../components/btn';
import { Panel } from '../../components/panel';
import { t as tr, tk } from '@/lib/i18n';

const TOOLS: [NetDiagTool, string, string, LucideIcon][] = [
  ['ping', tk('Ping'), tk('Test connectivity'), Activity],
  ['traceroute', tk('Traceroute'), tk('Trace network route'), Route],
  ['dns', tk('DNS Lookup'), tk('Test DNS resolution'), Globe],
  ['port', tk('Port Test'), tk('Check port status'), Plug],
  ['interface', tk('Interface Test'), tk('Test interface'), Network],
  ['speed', tk('Speed Test'), tk('Network speed'), Gauge],
];

/** Network Diagnostics: run a check from the server, or download a full report. */
export function DiagnosticsCard({ canManage, reporting, onRun, onReport }: { canManage: boolean; reporting: boolean; onRun: (t: NetDiagTool) => void; onReport: () => void }) {
  return (
    <Panel title={tr('Network Diagnostics')} tight>
      <div className="flex min-h-0 flex-1 flex-col gap-[0.5rem] px-[0.7rem] pt-[0.55rem] pb-[0.65rem]">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-[0.4rem]">
          {TOOLS.map(([t, title, hint, Icon]) => (
            <button key={t} type="button" disabled={!canManage} onClick={() => onRun(t)} className="flex h-[2.85rem] items-center gap-[0.35rem] rounded-[0.35rem] border border-line-strong bg-[#071d39] px-[0.4rem] text-left hover:border-brand/60 disabled:cursor-not-allowed disabled:opacity-45">
              <Icon className="h-[1.05rem] w-[1.05rem] shrink-0 text-white" />
              <span className="min-w-0">
                <span className="block truncate text-[0.64rem] text-white">{tr(title)}</span>
                <span className="block truncate text-[0.52rem] text-ink-2">{tr(hint)}</span>
              </span>
            </button>
          ))}
        </div>
        <Btn size="md" disabled={reporting} onClick={onReport} className="mt-auto w-full" icon={<FileText className="h-[1rem] w-[1rem]" />}>
          {reporting ? tr('Generating…') : tr('Generate Network Report')}
        </Btn>
      </div>
    </Panel>
  );
}
