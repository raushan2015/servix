// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { ServerToolGroup } from '@servix/types';
import { useQueryClient } from '@tanstack/react-query';
import { Boxes, Database, HardDrive, MonitorCog, Network, PackageCheck, Share2, ShieldCheck, Wrench } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useMe } from '@/features/profile/api/queries';
import { RemoteReadOnlyBanner } from '@/features/connect/components/remote-banner';
import { invalidateServerQueries, useServerApi } from '@/lib/use-server-api';
import { Btn } from '../components/btn';
import { FeedbackBar } from '../components/feedback-bar';
import { deriveHostTaskProgress, HostTaskDialog } from '../components/host-task-dialog';
import { SettingsHeader } from '../components/settings-header';
import { SettingsNav } from '../components/settings-nav';
import { useHostTask } from '../packages/api/queries';
import { useFeedback } from '../use-feedback';
import { useInstallTools } from './api/actions/use-install-tools';
import { TOOLS_KEY, useServerTools } from './api/queries';
import { ToolGroupCard } from './components/tool-group-card';
import { t as tr } from '@/lib/i18n';

const GROUPS: { group: ServerToolGroup; icon: typeof HardDrive }[] = [
  { group: 'Storage', icon: HardDrive },
  { group: 'File sharing', icon: Share2 },
  { group: 'Network', icon: Network },
  { group: 'Security', icon: ShieldCheck },
  { group: 'Backup', icon: Database },
  { group: 'Containers', icon: Boxes },
  { group: 'Virtual machines', icon: MonitorCog },
  { group: 'System', icon: Wrench },
];

interface ActiveToolInstall {
  taskId: string;
  title: string;
  total: number;
  dialogOpen: boolean;
}

/** My Server › Settings › Server Tools: tick the tools this server should have, install them in one go. */
export function ServerToolsView() {
  const { activeId, can } = useServerApi();
  const { data, dataUpdatedAt, isFetching, refetch } = useServerTools();
  const localManage = useMe().data?.permissions.includes('server:manage') ?? false;
  const canManage = localManage && can('packages:manage');
  const qc = useQueryClient();
  const fb = useFeedback();
  const install = useInstallTools();
  const [ticked, setTicked] = useState<Set<string>>(new Set());
  const [activeInstall, setActiveInstall] = useState<(ActiveToolInstall & { serverId: string }) | null>(null);
  const completedTaskRef = useRef<string | null>(null);

  const liveTask = useHostTask(activeInstall?.taskId ?? null).data;
  const isInstalling = !!activeInstall && (!liveTask || liveTask.state === 'running');
  const progress = activeInstall ? deriveHostTaskProgress(liveTask, activeInstall.total) : null;

  useEffect(() => {
    if (!activeInstall || !liveTask || liveTask.state === 'running') return;
    if (completedTaskRef.current === activeInstall.taskId) return;
    completedTaskRef.current = activeInstall.taskId;
    setTicked(new Set());
    void invalidateServerQueries(qc, activeInstall.serverId, [TOOLS_KEY]);
    if (liveTask.state === 'done') fb.setNotice(tr('The selected tools are installed.'));
    else fb.setError(tr('Some tools could not be installed — the log names them.'));
  }, [activeInstall, liveTask, qc, fb]);

  const tools = data?.tools ?? [];
  const installable = tools.filter((t) => !t.installed && t.available);
  const chosen = installable.filter((t) => ticked.has(t.key));
  const noManager = !!data && !data.packageManager;
  const toggle = (key: string) =>
    setTicked((s) => {
      const next = new Set(s);
      if (!next.delete(key)) next.add(key);
      return next;
    });

  return (
    <section key={activeId} className="lg:col-span-2 lg:col-start-2 lg:row-start-1 flex min-h-0 flex-col pt-[0.3rem]">
      <RemoteReadOnlyBanner />
      <SettingsHeader
        icon={PackageCheck}
        crumb={tr('Server Tools')}
        title={tr('Server Tools')}
        subtitle={tr('The programs this panel works with. Tick what this server should have — pages whose tool is missing say so and offer the same install.')}
        updatedAt={dataUpdatedAt || undefined}
        refreshing={isFetching}
        onRefresh={() => void refetch()}
      />

      <div className="mt-[0.9rem] grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[12.35rem_minmax(0,1fr)] lg:grid-rows-[1fr] gap-x-[0.8rem]">
        <div className="flex min-h-0 flex-col">
          <SettingsNav />
        </div>

        <div className="flex min-h-0 flex-col gap-[0.7rem] overflow-y-auto pr-2 pb-4">
          <div className="flex flex-wrap items-center gap-[0.6rem]">
            <p className="min-w-0 flex-1 truncate text-[0.78rem] text-ink-2">
              {!data
                ? tr('Looking for tools on this server…')
                : noManager
                  ? tr('No supported package manager was found on this server — install tools with your system commands.')
                  : tr('{length} of {length2} installed · installs with {packageManager}', { length: tools.filter((t) => t.installed).length, length2: tools.length, packageManager: data.packageManager })}
            </p>
            {chosen.length > 0 && <Btn onClick={() => setTicked(new Set())}>{tr('Clear')}</Btn>}
            <Btn disabled={!canManage || noManager || !installable.length || chosen.length === installable.length || isInstalling} onClick={() => setTicked(new Set(installable.map((t) => t.key)))}>
              {tr('Tick All Missing')}
            </Btn>
            <Btn
              variant="primary"
              disabled={!canManage || !chosen.length || install.isPending || isInstalling}
              onClick={() => {
                const count = chosen.length;
                completedTaskRef.current = null;
                void install
                  .mutateAsync({ keys: chosen.map((t) => t.key) })
                  .then((started) => setActiveInstall({ taskId: started.id, title: started.title, total: count, dialogOpen: true, serverId: activeId }))
                  .catch((e: Error) => fb.setError(e.message || tr('The installation could not start')));
              }}
            >
              {install.isPending ? tr('Starting…') : tr('Install Selected{v1}', { v1: chosen.length ? ` (${chosen.length})` : '' })}
            </Btn>
          </div>

          {activeInstall && progress && (
            <div className="rounded-[0.5rem] border border-line bg-[#061628] px-[0.8rem] py-[0.6rem]">
              <div className="flex items-center justify-between gap-[0.6rem]">
                <span className="min-w-0 truncate text-[0.75rem] font-medium text-white">
                  {!liveTask || liveTask.state === 'running'
                    ? progress.total > 1
                      ? progress.currentItem
                        ? tr('Installing {v1} of {v2}: {v3}', { v1: Math.min(progress.completed + 1, progress.total), v2: progress.total, v3: progress.currentItem })
                        : tr('Installing {v1} of {v2}…', { v1: progress.completed, v2: progress.total })
                      : tr('Installing {v1}…', { v1: activeInstall.title.replace(/^Install\s+/i, '') })
                    : liveTask.state === 'done'
                      ? tr('Installation complete')
                      : tr('Installation finished with errors')}
                </span>
                <div className="flex shrink-0 items-center gap-[0.45rem]">
                  <span className="font-mono text-[0.7rem] text-ink-2">{progress.percent}%</span>
                  <Btn onClick={() => setActiveInstall((cur) => (cur ? { ...cur, dialogOpen: true } : null))}>{tr('View log')}</Btn>
                  {liveTask && liveTask.state !== 'running' && <Btn onClick={() => setActiveInstall(null)}>{tr('Dismiss')}</Btn>}
                </div>
              </div>
              <div
                role="progressbar"
                aria-valuenow={progress.percent}
                aria-valuemin={0}
                aria-valuemax={100}
                className="mt-[0.45rem] h-[0.3rem] w-full overflow-hidden rounded-full bg-white/10"
              >
                <div
                  className={`h-full rounded-full transition-all duration-500 ${
                    liveTask?.state === 'done' ? 'bg-green' : liveTask?.state === 'failed' ? 'bg-red' : 'bg-blue animate-pulse'
                  }`}
                  style={{ width: `${progress.percent}%` }}
                />
              </div>
            </div>
          )}

          <FeedbackBar error={fb.error} notice={fb.notice} onDismiss={fb.dismiss} />

          {!data ? (
            <div className="p-8 text-center text-ink-2">{tr('Loading…')}</div>
          ) : (
            <div className="grid grid-cols-1 items-start gap-[0.8rem] xl:grid-cols-2">
              {GROUPS.map((g) => (
                <ToolGroupCard key={g.group} title={g.group} icon={g.icon} tools={tools.filter((t) => t.group === g.group)} ticked={ticked} canManage={canManage && !noManager && !isInstalling} onToggle={toggle} />
              ))}
            </div>
          )}
        </div>
      </div>

      {activeInstall?.dialogOpen && (
        <HostTaskDialog
          title={activeInstall.title}
          taskId={activeInstall.taskId}
          totalItems={activeInstall.total}
          onClose={() =>
            setActiveInstall((cur) => {
              if (!cur) return null;
              return !liveTask || liveTask.state === 'running' ? { ...cur, dialogOpen: false } : null;
            })
          }
        />
      )}
    </section>
  );
}
