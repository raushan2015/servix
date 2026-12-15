// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { AutomationRun } from '@servix/types';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Download,
  FileText,
  Info,
  Loader2,
  Maximize2,
  Minimize2,
  RefreshCw,
  Search,
  Square,
  XCircle,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Btn } from '@/features/server/settings/components/btn';
import { Badge } from '@/features/server/settings/components/status-dot';
import { dateTime, downloadText, duration } from '@/features/server/settings/settings-format';
import { useActiveServer } from '@/features/connect/active-server-context';
import { t } from '@/lib/i18n';
import { fetchAutomationLogChunk } from '../api/queries';
import { RUN_STATUS_TONE, runStatusLabel } from '../automations-format';

function RunStatusIcon({ status }: { status: AutomationRun['status'] }) {
  if (status === 'success') return <CheckCircle2 className="h-[0.85rem] w-[0.85rem] shrink-0 text-green" />;
  if (status === 'running' || status === 'queued') return <Loader2 className="h-[0.85rem] w-[0.85rem] shrink-0 animate-spin text-brand-2" />;
  if (status === 'failed') return <XCircle className="h-[0.85rem] w-[0.85rem] shrink-0 text-red" />;
  if (status === 'timed_out' || status === 'interrupted') return <AlertTriangle className="h-[0.85rem] w-[0.85rem] shrink-0 text-amber" />;
  return <Clock className="h-[0.85rem] w-[0.85rem] shrink-0 text-muted" />;
}

export function RunConsoleDrawer({
  runs,
  selectedRunId,
  canReadLogs,
  canRun,
  refreshing,
  onSelectRun,
  onRefresh,
  onStopRun,
}: {
  runs: AutomationRun[];
  selectedRunId: string | null;
  canReadLogs: boolean;
  canRun: boolean;
  refreshing: boolean;
  onSelectRun: (runId: string) => void;
  onRefresh: () => void;
  onStopRun: (runId: string) => void;
}) {
  const { activeId: serverId } = useActiveServer();
  const [paneTab, setPaneTab] = useState<'logs' | 'details'>('logs');
  const [logSearch, setLogSearch] = useState('');
  const [fullscreen, setFullscreen] = useState(false);
  const [logState, setLogState] = useState<{
    runId: string | null;
    text: string;
    truncated: boolean;
    loaded: boolean;
    error: string | null;
  }>({ runId: null, text: '', truncated: false, loaded: false, error: null });
  const offsetRef = useRef(0);
  const preRef = useRef<HTMLPreElement>(null);

  const selectedRun = runs.find((r) => r.id === selectedRunId) ?? runs[0] ?? null;
  const activeRunId = selectedRun?.id ?? null;
  const activeAutoId = selectedRun?.automationId;

  const isSameRun = logState.runId === activeRunId;
  const logText = isSameRun ? logState.text : '';
  const truncated = isSameRun ? logState.truncated : false;
  const logError = isSameRun ? logState.error : null;
  const logLoading = Boolean(activeRunId && canReadLogs && !isSameRun);

  // Incremental cursor-based log polling (every 1.5s while running/queued; stops at eof).
  useEffect(() => {
    if (!activeRunId || !canReadLogs) {
      offsetRef.current = 0;
      return;
    }

    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    offsetRef.current = 0;

    const poll = async () => {
      try {
        const chunk = await fetchAutomationLogChunk(activeRunId, activeAutoId, offsetRef.current, 65_536, serverId);
        if (cancelled) return;
        const startOfRun = offsetRef.current === 0;
        offsetRef.current = chunk.nextOffset;
        setLogState((prev) => ({
          runId: activeRunId,
          text: startOfRun || prev.runId !== activeRunId ? chunk.text : `${prev.text}${chunk.text}`,
          truncated: chunk.truncated,
          loaded: true,
          error: null,
        }));
        if (!chunk.eof) {
          timer = setTimeout(() => void poll(), 1500);
        }
      } catch (e) {
        if (cancelled) return;
        setLogState({
          runId: activeRunId,
          text: '',
          truncated: false,
          loaded: true,
          error: e instanceof Error ? e.message : t('Unable to load log output'),
        });
      }
    };

    void poll();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [activeRunId, activeAutoId, canReadLogs, serverId]);

  // Auto-scroll to bottom when live output appends
  useEffect(() => {
    if (preRef.current && selectedRun && (selectedRun.status === 'running' || selectedRun.status === 'queued')) {
      preRef.current.scrollTop = preRef.current.scrollHeight;
    }
  }, [logText, selectedRun]);

  const filteredLog = useMemo(() => {
    if (!logSearch.trim()) return logText;
    const needle = logSearch.toLowerCase();
    return logText
      .split('\n')
      .filter((l) => l.toLowerCase().includes(needle))
      .join('\n');
  }, [logText, logSearch]);

  return (
    <section
      className={
        fullscreen
          ? 'fixed inset-0 z-50 grid grid-cols-1 gap-[0.6rem] bg-app p-[1rem] lg:grid-cols-[19rem_minmax(0,1fr)]'
          : 'grid h-[15.5rem] shrink-0 grid-cols-1 gap-[0.6rem] lg:grid-cols-[19rem_minmax(0,1fr)]'
      }
    >
      {/* Bottom-left: Run History list (matches mockup) */}
      <div className="flex min-h-0 flex-col overflow-hidden rounded-[0.55rem] border border-line bg-panel">
        <div className="flex items-center justify-between border-b border-line px-[0.75rem] py-[0.5rem]">
          <div className="flex items-center gap-[0.45rem]">
            <h3 className="text-[0.8rem] font-semibold text-white">{t('Run History')}</h3>
            <button
              type="button"
              aria-label={t('Refresh run history')}
              onClick={onRefresh}
              className="text-muted hover:text-white"
            >
              <RefreshCw className={`h-[0.78rem] w-[0.78rem] ${refreshing ? 'animate-spin' : ''}`} />
            </button>
          </div>
          <span className="text-[0.68rem] text-subtle tabular-nums">{runs.length}</span>
        </div>

        <div className="min-h-0 flex-1 space-y-[0.2rem] overflow-y-auto p-[0.4rem]">
          {runs.length === 0 ? (
            <p className="py-[1.5rem] text-center text-[0.72rem] text-muted">{t('No executions recorded yet.')}</p>
          ) : (
            runs.map((run) => {
              const active = selectedRun?.id === run.id;
              return (
                <button
                  key={run.id}
                  type="button"
                  onClick={() => onSelectRun(run.id)}
                  className={`flex w-full items-center justify-between gap-[0.4rem] rounded-[0.38rem] border px-[0.55rem] py-[0.4rem] text-left text-[0.72rem] transition-colors ${
                    active
                      ? 'border-purple/75 bg-[#121936] text-white'
                      : 'border-transparent text-ink-2 hover:bg-panel-2'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-[0.4rem]">
                    <RunStatusIcon status={run.status} />
                    <span className="font-medium">{runStatusLabel(run.status)}</span>
                  </div>
                  <span className="truncate text-[0.66rem] text-muted">{dateTime(run.startedAt)}</span>
                  <span className="shrink-0 font-mono text-[0.66rem] text-subtle tabular-nums">
                    ({run.durationSec != null ? duration(run.durationSec) : '…'})
                  </span>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Bottom-right: Logs / Run Details console (matches mockup) */}
      <div className="flex min-h-0 flex-col overflow-hidden rounded-[0.55rem] border border-line bg-[#020b18]">
        <div className="flex flex-wrap items-center justify-between gap-[0.45rem] border-b border-line bg-panel px-[0.75rem] py-[0.4rem]">
          <div className="flex items-center gap-[0.35rem]">
            <button
              type="button"
              onClick={() => setPaneTab('logs')}
              className={`inline-flex items-center gap-[0.35rem] rounded-[0.35rem] px-[0.55rem] py-[0.28rem] text-[0.74rem] font-medium ${
                paneTab === 'logs' ? 'bg-purple/20 text-white' : 'text-muted hover:text-ink'
              }`}
            >
              <FileText className="h-[0.78rem] w-[0.78rem]" /> {t('Logs')}
            </button>
            <button
              type="button"
              onClick={() => setPaneTab('details')}
              className={`inline-flex items-center gap-[0.35rem] rounded-[0.35rem] px-[0.55rem] py-[0.28rem] text-[0.74rem] font-medium ${
                paneTab === 'details' ? 'bg-purple/20 text-white' : 'text-muted hover:text-ink'
              }`}
            >
              <Info className="h-[0.78rem] w-[0.78rem]" /> {t('Run Details')}
            </button>
            {selectedRun && <Badge tone={RUN_STATUS_TONE[selectedRun.status]}>{runStatusLabel(selectedRun.status)}</Badge>}
          </div>

          <div className="flex items-center gap-[0.4rem]">
            {paneTab === 'logs' && canReadLogs && (
              <div className="relative hidden sm:block">
                <Search className="pointer-events-none absolute top-1/2 left-[0.45rem] h-[0.72rem] w-[0.72rem] -translate-y-1/2 text-subtle" />
                <input
                  type="search"
                  value={logSearch}
                  onChange={(e) => setLogSearch(e.target.value)}
                  placeholder={t('Filter log...')}
                  aria-label={t('Filter log output')}
                  className="h-[1.6rem] w-[9.5rem] rounded-[0.32rem] border border-line-strong bg-field pr-[0.45rem] pl-[1.55rem] text-[0.68rem] text-white"
                />
              </div>
            )}
            {selectedRun && canRun && (selectedRun.status === 'running' || selectedRun.status === 'queued') && (
              <Btn variant="danger" size="xs" icon={<Square className="h-[0.7rem] w-[0.7rem]" />} onClick={() => onStopRun(selectedRun.id)}>
                {t('Stop')}
              </Btn>
            )}
            {selectedRun && canReadLogs && (
              <Btn
                variant="outline"
                size="xs"
                disabled={!logText}
                icon={<Download className="h-[0.72rem] w-[0.72rem]" />}
                onClick={() => downloadText(`${selectedRun.automationId}-${selectedRun.id}.log`, logText)}
              >
                {t('Download Log')}
              </Btn>
            )}
            <Btn
              variant="outline"
              size="xs"
              aria-label={fullscreen ? t('Exit fullscreen logs') : t('Fullscreen logs')}
              icon={fullscreen ? <Minimize2 className="h-[0.72rem] w-[0.72rem]" /> : <Maximize2 className="h-[0.72rem] w-[0.72rem]" />}
              onClick={() => setFullscreen((v) => !v)}
            />
          </div>
        </div>

        {paneTab === 'logs' ? (
          <div className="flex min-h-0 flex-1 flex-col">
            {truncated && (
              <div className="border-b border-amber/30 bg-amber/10 px-[0.75rem] py-[0.25rem] text-[0.68rem] text-amber">
                {t('Log output reached the configured byte limit and was truncated.')}
              </div>
            )}
            {!canReadLogs ? (
              <div className="flex flex-1 items-center justify-center p-[1rem] text-[0.74rem] text-muted">
                {t('Reading execution logs requires the automation:read_logs permission.')}
              </div>
            ) : !selectedRun ? (
              <div className="flex flex-1 items-center justify-center p-[1rem] text-[0.74rem] text-muted">
                {t('Select a run or click Run Now to inspect live output.')}
              </div>
            ) : logError ? (
              <div className="p-[0.8rem] text-[0.74rem] text-red">{logError}</div>
            ) : (
              <pre
                ref={preRef}
                className="min-h-0 flex-1 overflow-auto p-[0.7rem] font-mono text-[0.72rem] leading-[1.55] whitespace-pre-wrap text-ink"
              >
                {logLoading && !logText ? t('Loading log output...') : filteredLog || t('(No output captured)')}
              </pre>
            )}
          </div>
        ) : (
          <div className="min-h-0 flex-1 overflow-auto p-[0.75rem]">
            {!selectedRun ? (
              <p className="text-[0.74rem] text-muted">{t('No run selected.')}</p>
            ) : (
              <dl className="grid grid-cols-2 gap-x-[1rem] gap-y-[0.45rem] text-[0.72rem] sm:grid-cols-3">
                <div>
                  <dt className="text-subtle">{t('Run ID')}</dt>
                  <dd className="font-mono text-white">{selectedRun.id}</dd>
                </div>
                <div>
                  <dt className="text-subtle">{t('Version')}</dt>
                  <dd className="font-mono text-white">
                    {selectedRun.versionNumber ? `v${selectedRun.versionNumber} (${selectedRun.versionId})` : '—'}
                  </dd>
                </div>
                <div>
                  <dt className="text-subtle">{t('Trigger / Actor')}</dt>
                  <dd className="text-white">
                    {selectedRun.trigger} · {selectedRun.triggeredByName ?? t('System')}
                  </dd>
                </div>
                <div>
                  <dt className="text-subtle">{t('Interpreter / User')}</dt>
                  <dd className="font-mono text-white">
                    {selectedRun.interpreter ?? '—'} · {selectedRun.runAs ?? '—'}
                  </dd>
                </div>
                <div>
                  <dt className="text-subtle">{t('Exit code / Signal')}</dt>
                  <dd className="font-mono text-white">
                    {selectedRun.exitCode ?? '—'} {selectedRun.signal ? `(${selectedRun.signal})` : ''}
                  </dd>
                </div>
                <div>
                  <dt className="text-subtle">{t('Duration')}</dt>
                  <dd className="text-white">{selectedRun.durationSec != null ? duration(selectedRun.durationSec) : t('Running')}</dd>
                </div>
                {selectedRun.reason && (
                  <div className="col-span-full">
                    <dt className="text-subtle">{t('Reason')}</dt>
                    <dd className="text-amber">{selectedRun.reason}</dd>
                  </div>
                )}
              </dl>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
