// Author: RAUSHAN KUMAR CHAUDHARY
import { Stethoscope, Monitor, Settings, Clock, CheckCircle2, Play, FileText } from 'lucide-react';
import type { DiagnosticsOverview } from '@servix/types';
import { useRunAllDiagnostics } from '../api/actions/use-run-all-diagnostics';
import { Button } from '@servix/ui';
import { t } from '@/lib/i18n';

export function StatusCards({ data }: { data: DiagnosticsOverview }) {
  const { mutate: runAll, isPending } = useRunAllDiagnostics();

  // Generate Report = run every check, then download the real report the agent wrote.
  const generateReport = async () => {
    const api = (await import('@/lib/api')).api;
    const r = (await api<{ ok: boolean; id: string; findings: number }>('/server/diagnostics/run-all', { method: 'POST', body: '{}' })) as { ok: boolean; id: string; findings: number };
    const report = (await api(`/server/diagnostics/report?id=${encodeURIComponent(r.id)}`)) as unknown as Record<string, unknown>;
    const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `diagnostic-report-${r.id.slice(0, 8)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-[0.7rem]">
      {/* System Health */}
      <div className="bg-canvas-1/50 border border-white/5 rounded-xl p-4 flex items-center gap-4">
        <div className="bg-blue-600/20 p-3 rounded-lg text-blue-500">
          <Stethoscope className="w-6 h-6" />
        </div>
        <div>
          <div className="text-xs text-ink-3 font-medium mb-1">{t('System Health')}</div>
          <div className="flex items-center gap-2 mb-1">
            <CheckCircle2 className="w-4 h-4 text-green-500" />
            <span className="text-green-500 font-semibold">{data.systemHealth.status}</span>
          </div>
          <div className="text-xs text-ink-3">{data.systemHealth.message}</div>
        </div>
      </div>

      {/* Hardware Status */}
      <div className="bg-canvas-1/50 border border-white/5 rounded-xl p-4 flex items-center gap-4">
        <div className="bg-blue-600/20 p-3 rounded-lg text-blue-500">
          <Monitor className="w-6 h-6" />
        </div>
        <div>
          <div className="text-xs text-ink-3 font-medium mb-1">{t('Hardware Status')}</div>
          <div className="flex items-center gap-2 mb-1">
            <CheckCircle2 className="w-4 h-4 text-green-500" />
            <span className="text-green-500 font-semibold">{data.hardwareStatus.status}</span>
          </div>
          <div className="text-xs text-ink-3">{data.hardwareStatus.message}</div>
        </div>
      </div>

      {/* Service Status */}
      <div className="bg-canvas-1/50 border border-white/5 rounded-xl p-4 flex items-center gap-4">
        <div className="bg-blue-600/20 p-3 rounded-lg text-blue-500">
          <Settings className="w-6 h-6" />
        </div>
        <div>
          <div className="text-xs text-ink-3 font-medium mb-1">{t('Service Status')}</div>
          <div className="flex items-center gap-2 mb-1">
            <CheckCircle2 className="w-4 h-4 text-green-500" />
            <span className="text-green-500 font-semibold">{data.serviceStatus.status}</span>
          </div>
          <div className="text-xs text-ink-3">{t('All services running ({running} / {total})', { running: data.serviceStatus.running, total: data.serviceStatus.total })}</div>
        </div>
      </div>

      {/* Last Diagnostic */}
      <div className="bg-canvas-1/50 border border-white/5 rounded-xl p-4 flex flex-col justify-center">
        <div className="flex items-center gap-3 mb-3">
          <div className="bg-blue-600/20 p-2 rounded-lg text-blue-500 shrink-0">
            <Clock className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs text-ink-3 font-medium mb-0.5">{t('Last Diagnostic')}</div>
            <div className="flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5 text-green-500" />
              <span className="text-sm font-medium">{data.lastDiagnostic.timestamp}</span>
            </div>
            <div className="text-[10px] text-ink-3">{data.lastDiagnostic.result}</div>
          </div>
        </div>
        <div className="flex gap-2">
          <Button variant="primary" className="flex-1 text-xs py-1 h-7" onClick={() => runAll()} disabled={isPending}>
            <Play className="w-3 h-3 mr-1" /> {t('Run All Diagnostics')}
          </Button>
          <Button variant="outline" className="flex-1 text-xs py-1 h-7 bg-white/5 border-white/5 hover:bg-white/10 text-white" onClick={generateReport} disabled={isPending}>
            <FileText className="w-3 h-3 mr-1" /> {t('Generate Report')}
          </Button>
        </div>
      </div>
    </div>
  );
}
