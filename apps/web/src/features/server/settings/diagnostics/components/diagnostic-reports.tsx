// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { FileText, Download, Eye, Loader2 } from 'lucide-react';
import { useState } from 'react';
import type { DiagnosticsOverview } from '@servix/types';
import { Button } from '@servix/ui';
import { useServerApi } from '@/lib/use-server-api';
import { useFeedback } from '../../use-feedback';
import { t } from '@/lib/i18n';

export function DiagnosticReports({ reports }: { reports: DiagnosticsOverview['reports'] }) {
  const fb = useFeedback();
  const { api: serverApi } = useServerApi();
  const [busy, setBusy] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  const [viewing, setViewing] = useState<{ id: string; text: string } | null>(null);

  // Reports live on the host (stateDir/reports) — download/view the real JSON.
  const download = async (id: string) => {
    setBusy(id);
    try {
      const report = (await serverApi(`/server/diagnostics/report?id=${encodeURIComponent(id.replace(/^report:/, ''))}`)) as unknown as Record<string, unknown>;
      const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `diagnostic-report-${id.slice(0, 8)}.json`;
      a.click();
      URL.revokeObjectURL(a.href);
    } catch (e) {
      fb.setError((e as Error).message || t('Could not read the report'));
    } finally {
      setBusy(null);
    }
  };

  const view = async (id: string) => {
    setBusy(id);
    try {
      const report = (await serverApi(`/server/diagnostics/report?id=${encodeURIComponent(id.replace(/^report:/, ''))}`)) as unknown as Record<string, unknown>;
      setViewing({ id, text: JSON.stringify(report, null, 2) });
    } catch (e) {
      fb.setError((e as Error).message || t('Could not read the report'));
    } finally {
      setBusy(null);
    }
  };
  return (
    <div className="bg-canvas-1/50 border border-white/5 rounded-xl p-4 flex flex-col">
      <div className="flex items-center gap-2 mb-4">
        <div className="bg-blue-600/20 p-1.5 rounded-md text-blue-500">
          <FileText className="w-4 h-4" />
        </div>
        <h3 className="text-sm font-medium">{t('Recent Diagnostic Reports')}</h3>
      </div>

      <div className="overflow-x-auto rounded-lg border border-white/5 mb-3 flex-1">
        <table className="w-full text-left text-sm whitespace-nowrap">
          <thead className="bg-black/20 text-ink-3 text-xs border-b border-white/5">
            <tr>
              <th className="font-medium px-4 py-2">{t('Date & Time')}</th>
              <th className="font-medium px-4 py-2">{t('Type')}</th>
              <th className="font-medium px-4 py-2">{t('Status')}</th>
              <th className="font-medium px-4 py-2">{t('Size')}</th>
              <th className="font-medium px-4 py-2 text-right">{t('Actions')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/5">
            {(all ? reports : reports.slice(0, 5)).map((report) => (
              <tr key={report.id} className="hover:bg-white/5 transition-colors text-xs">
                <td className="px-4 py-2 text-ink-2 font-mono">{report.timestamp}</td>
                <td className="px-4 py-2 text-white">{report.type}</td>
                <td className="px-4 py-2">
                  <span className={`border px-2 py-0.5 rounded font-medium ${
                    report.status === 'Success' 
                      ? 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20' 
                      : 'bg-red-500/10 text-red-500 border-red-500/20'
                  }`}>
                    {report.status}
                  </span>
                </td>
                <td className="px-4 py-2 text-ink-2">{report.size}</td>
                <td className="px-4 py-2 text-right">
                  <div className="flex items-center justify-end gap-1">
                    <button aria-label={t('Download report')} className="rounded p-1 text-ink-2 transition-colors hover:bg-white/10" onClick={() => void download(report.id)} disabled={busy === report.id}>
                      {busy === report.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
                    </button>
                    <button aria-label={t('View report')} className="rounded p-1 text-ink-2 transition-colors hover:bg-white/10" onClick={() => void view(report.id)}>
                      <Eye className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      
      {reports.length > 5 && (
        <Button variant="outline" className="h-8 w-full border-white/5 bg-white/5 text-xs text-white hover:bg-white/10" onClick={() => setAll((a) => !a)}>
          {all ? t('Show Fewer') : t('View All Reports ({length})', { length: reports.length })}
        </Button>
      )}
      {reports.length === 0 && <p className="text-center text-xs text-ink-3">{t('No reports yet — run a diagnostic to create one.')}</p>}
      {viewing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-6" onClick={() => setViewing(null)}>
          <div className="max-h-[80vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-line bg-panel p-5" onClick={(e) => e.stopPropagation()}>
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-base font-semibold text-white">{t('Report {v1}', { v1: viewing.id.slice(0, 8) })}</h3>
              <button className="rounded border border-line px-2 py-1 text-xs text-white hover:bg-white/5" onClick={() => setViewing(null)}>
                {t('Close')}
              </button>
            </div>
            <pre className="max-h-[60vh] overflow-auto rounded-lg bg-black/30 p-3 font-mono text-xs text-ink">{viewing.text}</pre>
          </div>
        </div>
      )}
    </div>
  );
}
