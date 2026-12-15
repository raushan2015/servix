// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { useState } from 'react';
import { Wrench, HeartPulse, Cpu, Globe, Database, Settings, BarChart2, Loader2 } from 'lucide-react';
import type { Finding, ToolResult } from '../api/tools';
import { useRunDiagnosticTool } from '../api/actions/use-run-diagnostic-tool';
import { t as tr } from '@/lib/i18n';

const TOOLS: { key: string; title: string; description: string; icon: typeof HeartPulse }[] = [
  { key: 'system', get title() { return tr('System Health Check'); }, get description() { return tr('Failed units, load average and memory pressure.'); }, icon: HeartPulse },
  { key: 'hardware', get title() { return tr('Hardware Test'); }, get description() { return tr('SMART per disk and kernel hardware errors.'); }, icon: Cpu },
  { key: 'network', get title() { return tr('Network Test'); }, get description() { return tr('Gateway reachability, DNS resolution, egress.'); }, icon: Globe },
  { key: 'storage', get title() { return tr('Storage Test'); }, get description() { return tr('Disk health, RAID and a real write test.'); }, icon: Database },
  { key: 'service', get title() { return tr('Service Test'); }, get description() { return tr('The enabled key services and failed units.'); }, icon: Settings },
  { key: 'performance', get title() { return tr('Performance Test'); }, get description() { return tr('CPU benchmark and disk write speed.'); }, icon: BarChart2 },
];

export function DiagnosticTools({ only }: { only?: string[] }) {
  const run = useRunDiagnosticTool();
  const [running, setRunning] = useState<string | null>(null);
  const [result, setResult] = useState<ToolResult | null>(null);

  const runTool = (key: string) => {
    setRunning(key);
    run.mutate(
      { tool: key as Parameters<typeof run.mutate>[0]['tool'] },
      {
        onSuccess: (r) => {
          setResult(r);
          setRunning(null);
        },
        onError: () => setRunning(null),
      },
    );
  };

  return (
    <div className="bg-canvas-1/50 border border-white/5 rounded-xl p-4 flex flex-col">
      {result && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-6" onClick={() => setResult(null)}>
          <div className="max-h-[80vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-line bg-panel p-5" onClick={(e) => e.stopPropagation()}>
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-base font-semibold text-white">{result.tool ?? tr('Diagnostic result')}</h3>
              <span className={`rounded-full px-3 py-1 text-xs font-medium ${result.ok ? 'bg-green/10 text-green' : 'bg-amber/10 text-amber'}`}>{result.ok ? tr('Passed') : tr('Findings')}</span>
            </div>
            <table className="w-full text-left text-sm">
              <tbody className="divide-y divide-line-soft">
                {(result.findings ?? []).map((f: Finding, i: number) => (
                  <tr key={i}>
                    <td className="py-2 pr-4 font-medium text-white">{f.item}</td>
                    <td className={`py-2 pr-4 ${f.status === 'ok' ? 'text-green' : f.status === 'warn' ? 'text-amber' : 'text-red'}`}>{f.status.toUpperCase()}</td>
                    <td className="py-2 text-ink-2">{f.detail}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <button className="mt-4 w-full rounded-lg border border-line bg-panel-2 py-2 text-sm text-white hover:bg-white/5" onClick={() => setResult(null)}>
              {tr('Close')}
            </button>
          </div>
        </div>
      )}
      <div className="mb-4 flex items-center gap-2">
        <div className="rounded-md bg-blue-600/20 p-1.5 text-blue-500">
          <Wrench className="h-4 w-4" />
        </div>
        <h3 className="text-sm font-medium">{tr('Diagnostic Tools')}</h3>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
        {TOOLS.filter((t) => !only || only.includes(t.key)).map((tool) => (
          <div key={tool.key} className="flex flex-col gap-3 rounded-lg border border-white/5 bg-black/20 p-3">
            <div className="flex items-start gap-3">
              <div className="shrink-0 rounded-md bg-blue-600/20 p-2 text-blue-500">
                <tool.icon className="h-4 w-4" />
              </div>
              <div className="flex-1">
                <div className="mb-1 line-clamp-1 text-xs font-medium">{tool.title}</div>
                <div className="line-clamp-2 min-h-[1.75rem] text-[10px] leading-tight text-ink-3">{tool.description}</div>
              </div>
            </div>
            <button
              onClick={() => runTool(tool.key)}
              disabled={running !== null}
              className="flex h-7 w-full items-center justify-center gap-2 rounded bg-blue-600 text-xs font-medium text-white transition-colors hover:bg-blue-500 disabled:opacity-60"
            >
              {running === tool.key ? <Loader2 className="h-3 w-3 animate-spin" /> : null}
              {running === tool.key ? tr('Running…') : tr('Run Test')}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
