// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Panel } from '../../components/panel';
import { Settings, Bell, BarChart2, CheckCircle2, XCircle, AlertTriangle, Info, RotateCcw, Check, X } from 'lucide-react';
import type { MonitoringOverviewData } from '@servix/types';
import { Donut, StatusDot } from '@servix/ui';
import { Dialog } from '@/components/form/dialog';
import { Btn } from '../../components/btn';
import { useFeedback } from '../../use-feedback';
import { useSaveMonitored } from '../api/actions/use-save-monitored';
import { useServiceAction } from '../../services/api/actions/use-service-action';
import { t } from '@/lib/i18n';

function Badge({ children, tone }: { children: React.ReactNode; tone: 'red' | 'amber' | 'blue' | 'green' }) {
  const colorMap = { red: 'bg-red-500/20 text-red-400 border-red-500/30', amber: 'bg-amber-500/20 text-amber-400 border-amber-500/30', blue: 'bg-blue-500/20 text-blue-400 border-blue-500/30', green: 'bg-green-500/20 text-green-400 border-green-500/30' };
  return <span className={`rounded border px-2 py-0.5 text-[0.62rem] font-medium ${colorMap[tone]}`}>{children}</span>;
}

export function ServicesAndAlertsRow({
  services,
  recentAlerts,
  alertSummary,
}: {
  services: MonitoringOverviewData['services'];
  recentAlerts: MonitoringOverviewData['recentAlerts'];
  alertSummary: MonitoringOverviewData['alertSummary'];
}) {
  const fb = useFeedback();
  const router = useRouter();
  const saveMonitored = useSaveMonitored();
  const serviceAction = useServiceAction();
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('All Status');
  const [managing, setManaging] = useState(false);
  const [viewingAlerts, setViewingAlerts] = useState(false);
  const [draftUnits, setDraftUnits] = useState<string>('');
  const [restarting, setRestarting] = useState<string | null>(null);

  const rows = services.filter(
    (s) => (!q || s.name.toLowerCase().includes(q.toLowerCase())) && (status === 'All Status' || s.status === status),
  );

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[1fr_1fr_0.8fr] gap-[0.8rem]">
      {managing && (
        <Dialog
          title={t('Monitored Services')}
          subtitle={t('One systemd unit per line — these are probed for real status, uptime and response time.')}
          width="36rem"
          onClose={() => setManaging(false)}
          footer={
            <div className="flex justify-end gap-2">
              <Btn onClick={() => setManaging(false)}>{t('Cancel')}</Btn>
              <Btn
                variant="primary"
                onClick={() =>
                  saveMonitored.mutate(
                    draftUnits.split('\n').map((u) => u.trim().replace(/\.service$/, '')).filter(Boolean),
                    {
                      onSuccess: () => {
                        fb.setNotice(t('Monitored services saved'));
                        setManaging(false);
                      },
                      onError: (e: Error) => fb.setError(e.message || t('Could not save')),
                    },
                  )
                }
              >
                {t('Save')}
              </Btn>
            </div>
          }
        >
          <textarea
            value={draftUnits}
            onChange={(e) => setDraftUnits(e.target.value)}
            rows={10}
            className="w-full rounded-[0.4rem] border border-line bg-panel-2 px-[0.6rem] py-[0.4rem] font-mono text-xs text-white"
          />
        </Dialog>
      )}
      {viewingAlerts && (
        <Dialog
          title={t('All Recent Alerts')}
          subtitle={t('Fired by the rules engine on this host (kept 7 days).')}
          width="44rem"
          onClose={() => setViewingAlerts(false)}
          footer={
            <div className="flex justify-end">
              <Btn onClick={() => setViewingAlerts(false)}>{t('Close')}</Btn>
            </div>
          }
        >
          <div className="max-h-[24rem] overflow-y-auto">
            {recentAlerts.length === 0 && <p className="p-4 text-center text-sm text-ink-2">{t('No alerts have fired in the last 7 days.')}</p>}
            {recentAlerts.map((a) => (
              <div key={a.id} className="flex items-start gap-3 border-b border-line/50 p-2 last:border-0">
                <div className="mt-0.5">
                  {a.severity === 'Critical' && <XCircle className="h-5 w-5 text-red-500" />}
                  {a.severity === 'Warning' && <AlertTriangle className="h-5 w-5 text-amber-500" />}
                  {a.severity === 'Info' && <Info className="h-5 w-5 text-blue-500" />}
                  {a.severity === 'Success' && <CheckCircle2 className="h-5 w-5 text-green-500" />}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium text-white">{a.title}</div>
                  <div className="truncate text-xs text-ink-2">{a.description}</div>
                </div>
                <div className="flex flex-col items-end gap-1">
                  <span className="text-xs text-ink-2">{a.time}</span>
                  <Badge tone={a.severity === 'Critical' ? 'red' : a.severity === 'Warning' ? 'amber' : a.severity === 'Info' ? 'blue' : 'green'}>{a.severity}</Badge>
                </div>
              </div>
            ))}
          </div>
        </Dialog>
      )}

      <Panel
        icon={Settings}
        title={t('Monitored Services')}
        compact
        actions={
          <div className="flex gap-2">
            <input
              type="text"
              placeholder={t('Search services...')}
              value={q}
              onChange={(e) => setQ(e.target.value)}
              className="rounded border border-line bg-transparent px-2 py-1 text-sm"
            />
            <select value={status} onChange={(e) => setStatus(e.target.value)} className="rounded border border-line bg-transparent px-2 py-1 text-sm">
              {['All Status', 'Running', 'Stopped', 'Error'].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
            <button
              className="rounded border border-line bg-white/5 px-3 py-1 text-sm"
              onClick={() => {
                setDraftUnits(services.map((s) => s.name).join('\n'));
                setManaging(true);
              }}
            >
              {t('Manage')}
            </button>
          </div>
        }
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-line text-ink-2">
                <th className="p-3 font-medium">{t('Service Name')}</th>
                <th className="p-3 font-medium">{t('Status')}</th>
                <th className="p-3 font-medium">{t('Response Time')}</th>
                <th className="p-3 font-medium">{t('Uptime')}</th>
                <th className="p-3 font-medium">{t('Last Checked')}</th>
                <th className="p-3 font-medium">{t('Actions')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 && (
                <tr>
                  <td colSpan={6} className="p-4 text-center text-ink-2">
                    {t('No monitored services match.')}
                  </td>
                </tr>
              )}
              {rows.map((s) => (
                <tr key={s.id} className="border-b border-line/50 hover:bg-white/[0.02]">
                  <td className="flex items-center gap-2 p-3">
                    <div className="flex h-5 w-5 items-center justify-center rounded bg-blue-500/20 text-xs text-blue-400">@</div>
                    <span>{s.name}</span>
                  </td>
                  <td className="p-3">
                    <div className="flex items-center gap-1.5">
                      <StatusDot color={s.status === 'Running' ? '#22c55e' : s.status === 'Error' ? '#ef4444' : '#94a3b8'} />
                      <span className={s.status === 'Running' ? 'text-green-400' : ''}>{s.status}</span>
                    </div>
                  </td>
                  <td className="p-3">{s.responseTime}</td>
                  <td className="p-3">{s.uptime}</td>
                  <td className="p-3 text-ink-2">{s.lastChecked}</td>
                  <td className="flex items-center gap-1 p-3">
                    {restarting === s.name ? (
                      <>
                        <span className="text-xs text-ink-2">{t('Restart?')}</span>
                        <button
                          aria-label={t('Confirm restart')}
                          className="rounded border border-blue/40 bg-blue/10 p-1 text-blue-400"
                          onClick={() => {
                            serviceAction.mutate(
                              { name: s.name, action: 'restart' },
                              {
                                onSuccess: () => {
                                  fb.setNotice(t('{name} restarted', { name: s.name }));
                                  setRestarting(null);
                                },
                                onError: (e: Error) => {
                                  fb.setError(e.message || t('Restart failed'));
                                  setRestarting(null);
                                },
                              },
                            );
                          }}
                        >
                          <Check className="h-4 w-4" />
                        </button>
                        <button aria-label={t('Cancel restart')} className="rounded border border-line p-1" onClick={() => setRestarting(null)}>
                          <X className="h-4 w-4" />
                        </button>
                      </>
                    ) : (
                      <>
                        <button aria-label={t('Metrics')} title={t('Open the dashboard')} className="rounded p-1 hover:bg-white/10" onClick={() => router.push('/server')}>
                          <BarChart2 className="h-4 w-4 text-ink-2" />
                        </button>
                        <button aria-label={t('Restart')} title={t('Restart the service')} className="rounded p-1 hover:bg-white/10" onClick={() => setRestarting(s.name)}>
                          <RotateCcw className="h-4 w-4 text-ink-2" />
                        </button>
                        <button aria-label={t('Configure')} title={t('Open in Services')} className="rounded p-1 hover:bg-white/10" onClick={() => router.push('/server/settings/services')}>
                          <Settings className="h-4 w-4 text-ink-2" />
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      <Panel
        icon={Bell}
        title={t('Recent Alerts')}
        compact
        actions={
          <button className="text-sm text-blue-400 hover:underline" onClick={() => setViewingAlerts(true)}>
            {t('View All Alerts')} {'>'}
          </button>
        }
      >
        <div className="flex flex-col gap-1 p-2">
          {recentAlerts.length === 0 && <p className="p-4 text-center text-sm text-ink-2">{t('No alerts in the last 7 days — all rules quiet.')}</p>}
          {recentAlerts.slice(0, 8).map((a) => (
            <div key={a.id} className="flex items-start gap-3 rounded border-b border-line/50 p-2 last:border-0 hover:bg-white/[0.02]">
              <div className="mt-0.5">
                {a.severity === 'Critical' && <XCircle className="h-5 w-5 text-red-500" />}
                {a.severity === 'Warning' && <AlertTriangle className="h-5 w-5 text-amber-500" />}
                {a.severity === 'Info' && <Info className="h-5 w-5 text-blue-500" />}
                {a.severity === 'Success' && <CheckCircle2 className="h-5 w-5 text-green-500" />}
              </div>
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium text-white">{a.title}</div>
                <div className="truncate text-xs text-ink-2">{a.description}</div>
              </div>
              <div className="flex flex-col items-end gap-1">
                <span className="text-xs text-ink-2">{a.time}</span>
                <Badge tone={a.severity === 'Critical' ? 'red' : a.severity === 'Warning' ? 'amber' : a.severity === 'Info' ? 'blue' : 'green'}>{a.severity}</Badge>
              </div>
            </div>
          ))}
        </div>
      </Panel>

      <Panel icon={BarChart2} title={t('Alert Summary (Last 7 Days)')} compact>
        <div className="flex flex-1 flex-col items-center justify-center p-4">
          <div className="h-40 w-40">
            <Donut
              segments={[
                { label: t('Critical'), value: alertSummary.critical, color: '#ef4444' },
                { label: t('Warning'), value: alertSummary.warning, color: '#f59e0b' },
                { label: t('Info'), value: alertSummary.info, color: '#3b82f6' },
                { label: t('Success'), value: alertSummary.success, color: '#22c55e' },
              ]}
              thickness={20}
              gap={2}
            >
              <div className="flex flex-col items-center">
                <span className="text-2xl font-bold">{alertSummary.critical + alertSummary.warning + alertSummary.info + alertSummary.success}</span>
                <span className="text-xs text-ink-2">{t('Total Alerts')}</span>
              </div>
            </Donut>
          </div>
          <div className="mt-4 flex w-full flex-col gap-2">
            {[
              { label: t('Critical'), value: alertSummary.critical, color: 'bg-red-500' },
              { label: t('Warning'), value: alertSummary.warning, color: 'bg-amber-500' },
              { label: t('Info'), value: alertSummary.info, color: 'bg-blue-500' },
              { label: t('Success'), value: alertSummary.success, color: 'bg-green-500' },
            ].map((s) => (
              <div key={s.label} className="flex items-center justify-between text-sm">
                <div className="flex items-center gap-2">
                  <div className={`h-3 w-3 rounded-sm ${s.color}`} />
                  <span className="text-ink-2">{s.label}</span>
                </div>
                <span>{s.value}</span>
              </div>
            ))}
          </div>
        </div>
      </Panel>
    </div>
  );
}
