// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { LogCategory, LogEntry, LogQueryResult } from '@servix/types';
import { FileText } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ConfirmDialog } from '@/components/form/confirm-dialog';
import { useMe } from '@/features/profile/api/queries';
import { ServerTerminal } from '@/features/server/components/server-terminal';
import { FeedbackBar } from '@/features/server/settings/components/feedback-bar';
import { SettingsHeader } from '@/features/server/settings/components/settings-header';
import { SettingsShell } from '@/features/server/settings/components/settings-shell';
import { downloadText } from '@/features/server/settings/settings-format';
import { useFeedback } from '@/features/server/settings/use-feedback';
import { qs } from '@/lib/query-keys';
import { useServerApi } from '@/lib/use-server-api';
import { useClearLogs } from './api/actions/use-clear-logs';
import { useLogEntries, useLogSources, useLogStats, type LogQuery } from './api/queries';
import { CustomLogsDialog } from './components/dialogs/custom-logs-dialog';
import { LogDetailsCard } from './components/log-details-card';
import { LogFilesCard } from './components/log-files-card';
import { LogFilters, type LogFilterState } from './components/log-filters';
import { LogStats } from './components/log-stats';
import { LogTabs } from './components/log-tabs';
import { LogViewer, type ViewOrder } from './components/log-viewer';
import { RelatedActionsCard, type RelatedAction } from './components/related-actions-card';
import { CATEGORIES } from './logs-format';
import { t as tr } from '@/lib/i18n';

const DEFAULTS: LogFilterState = { q: '', level: '', source: '', range: '24h', since: null, until: null, autoRefresh: true, timestamps: true, highlight: true, follow: true };

/** My Server › Settings › Logs. ?source= and ?q= open it on a source or search (links from other pages). */
export function LogsView() {
  const router = useRouter();
  const params = useSearchParams();
  const { activeId, can, api: serverApi, invalidate } = useServerApi();
  const localManage = useMe().data?.permissions.includes('server:manage') ?? false;
  const canManage = localManage && can('system:config');
  const sources = useLogSources();
  const stats = useLogStats();
  const fb = useFeedback();
  const clear = useClearLogs();
  const all = sources.data ?? [];
  const initialSource = params.get('source') ?? '';
  const [tab, setTab] = useState<LogCategory>('system');
  const [f, setF] = useState<LogFilterState>(() => ({ ...DEFAULTS, q: params.get('q') ?? '', source: initialSource, since: Date.now() - 86_400_000 }));
  const [q, setQ] = useState(f.q);
  const [order, setOrder] = useState<ViewOrder>('live');
  const [selected, setSelected] = useState<LogEntry | null>(null);
  const [dialog, setDialog] = useState<'custom' | 'terminal' | 'delete' | null>(null);

  // A ?source= link picks its tab once the sources are known.
  const [placed, setPlaced] = useState(false);
  if (!placed && all.length) {
    setPlaced(true);
    const s = all.find((x) => x.id === initialSource);
    if (s) setTab(s.category);
  }
  // Search waits for typing to pause.
  useEffect(() => {
    const t = setTimeout(() => setQ(f.q), 400);
    return () => clearTimeout(t);
  }, [f.q]);

  const cat = CATEGORIES.find((c) => c.id === tab)!;
  const inTab = all.filter((s) => s.category === tab);
  const aggregate = cat.all && all.some((s) => s.id === cat.all) ? cat.all : null;
  // The "All …" option stands for the tab's aggregate source, which is not listed twice.
  const listed = inTab.filter((s) => s.id !== aggregate);
  const sourceId = f.source && all.some((s) => s.id === f.source) ? f.source : (aggregate ?? listed[0]?.id);
  const source = all.find((s) => s.id === sourceId) ?? null;
  const query: LogQuery = { source: sourceId, level: f.level || undefined, q: q.trim() || undefined, since: f.since ?? undefined, until: f.until ?? undefined, limit: 500 };
  const entries = useLogEntries(query, f.autoRefresh);
  const data: LogQueryResult | undefined = entries.data;

  const patch = (p: Partial<LogFilterState>) => setF((cur) => ({ ...cur, ...p }));
  const onTab = (c: LogCategory) => {
    setTab(c);
    patch({ source: '' });
    setSelected(null);
  };
  const exportLogs = async () => {
    try {
      const r = await serverApi<LogQueryResult>(`/server/logs/entries${qs({ ...query, limit: 5000 })}`);
      downloadText(`${(source?.label ?? 'logs').replace(/[^\w.-]+/g, '_')}-${new Date().toISOString().slice(0, 19).replace(/:/g, '')}.log`, r.entries.map((e) => e.raw).join('\n'));
    } catch (e) {
      fb.setError(e instanceof Error ? e.message : tr('Export failed'));
    }
  };
  const onRelated = (a: RelatedAction) => {
    if (!selected) return a === 'terminal' ? setDialog('terminal') : undefined;
    if (a === 'similar') return patch({ q: selected.message.replace(/\d+/g, ' ').split(/\s+/).filter(Boolean).slice(0, 4).join(' ') });
    if (a === 'terminal') return setDialog('terminal');
    if (a === 'service') {
      const unit = selected.unit && all.find((s) => s.id === `unit:${selected.unit}`);
      if (unit) {
        setTab('service');
        return patch({ source: unit.id, q: '' });
      }
      return router.push(`/server/settings/processes?q=${encodeURIComponent(selected.service)}`);
    }
    window.open(`https://www.google.com/search?q=${encodeURIComponent(`${selected.service} "${selected.message.slice(0, 80)}"`)}`, '_blank', 'noopener');
  };

  return (
    <SettingsShell
      header={
        <SettingsHeader
          icon={FileText}
          crumb={tr('Logs')}
          title={tr('Logs')}
          subtitle={tr('View and analyze system logs, service logs, and application logs. Search, filter, and troubleshoot issues on your server.')}
          updatedAt={entries.dataUpdatedAt || stats.dataUpdatedAt || undefined}
          refreshing={entries.isFetching || stats.isFetching}
          onRefresh={() => void invalidate([['server', 'logs']])}
        />
      }
    >
      <div key={activeId}>
      <LogStats s={stats.data} />
      <div className="mt-[0.7rem]">
        <LogTabs sources={all} active={tab} onTab={onTab} onCustom={() => setDialog('custom')} />
      </div>
      <div className="mt-[0.5rem]">
        <LogFilters
          f={f}
          sources={listed}
          allLabel={aggregate ? (tab === 'service' ? 'All Services' : tab === 'kernel' ? 'This Boot' : tab === 'security' ? 'All Sources' : 'All Services') : null}
          canDelete={canManage && !!source?.deletable}
          onChange={(p) => {
            patch(p);
            if ('source' in p || 'level' in p) setSelected(null);
          }}
          onExport={() => void exportLogs()}
          onClear={() => {
            setF({ ...DEFAULTS, since: Date.now() - 86_400_000 });
            setSelected(null);
          }}
          onDelete={() => setDialog('delete')}
        />
      </div>
      {(fb.error || fb.notice || sources.error) && (
        <div className="mt-[0.4rem]">
          <FeedbackBar error={fb.error ?? sources.error?.message} notice={fb.notice} onDismiss={fb.dismiss} />
        </div>
      )}
      <div className="mt-[0.5rem] grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[minmax(0,1fr)_22.2rem] gap-[0.6rem]">
        <LogViewer
          entries={data?.entries ?? []}
          loading={entries.isLoading && !!sourceId}
          error={entries.error?.message ?? (!sourceId && sources.data ? 'No logs in this category on this server.' : undefined)}
          truncated={!!data?.truncated}
          selected={selected?.id ?? null}
          order={order}
          live={f.autoRefresh}
          follow={f.follow}
          timestamps={f.timestamps}
          highlight={f.highlight}
          onOrder={setOrder}
          onPause={() => patch({ autoRefresh: !f.autoRefresh })}
          onSelect={setSelected}
        />
        <div className="grid min-h-0 lg:grid-rows-[minmax(0,1fr)_auto_auto] gap-[0.6rem]">
          <LogDetailsCard e={selected} onClose={() => setSelected(null)} />
          <RelatedActionsCard enabled={!!selected} canManage={canManage} onAction={onRelated} />
          <LogFilesCard path={source?.path ?? null} />
        </div>
      </div>

      {dialog === 'custom' && (
        <CustomLogsDialog
          custom={all.filter((s) => s.category === 'custom')}
          canManage={canManage}
          onAdded={(s) => {
            setTab('custom');
            patch({ source: s.id });
          }}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === 'terminal' && <ServerTerminal onClose={() => setDialog(null)} />}
      {dialog === 'delete' && source && (
        <ConfirmDialog
          title={tr('Delete {label}?', { label: source.label })}
          body={source.id === 'journal' ? tr('Removes every archived journal file (journalctl --vacuum). Entries written from now on are kept. This cannot be undone.') : tr('Empties {v1}. The program keeps writing to it. This cannot be undone.', { v1: source.kind === 'docker' ? `the log of container ${source.label}` : source.path })}
          confirm={tr('Delete Logs')}
          onConfirm={() => clear.mutateAsync({ source: source.id }).then(() => fb.setNotice(tr('Deleted logs: {label}.', { label: source.label })))}
          onClose={() => setDialog(null)}
        />
      )}
      </div>
    </SettingsShell>
  );
}
