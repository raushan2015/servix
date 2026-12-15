// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { ContainerItem } from '@servix/types';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { RefreshCw } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useIsPhone } from '@/lib/use-is-phone';
import { useNow } from '@/lib/use-now';
import { HostTaskDialog } from '../server/settings/components/host-task-dialog';
import { useCheckImageUpdates } from './api/actions/use-check-image-updates';
import { useContainerAction } from './api/actions/use-container-action';
import { useUpdateContainerImage } from './api/actions/use-update-container-image';
import { invalidateDocker } from './api/invalidate';
import { since } from './docker-format';
import { useCreateNetwork } from './api/actions/use-create-network';
import { useCreateVolume } from './api/actions/use-create-volume';
import { usePullImage } from './api/actions/use-pull-image';
import { useRegistryLogout } from './api/actions/use-registry-logout';
import { useRemoveContainer } from './api/actions/use-remove-container';
import { useRemoveImage } from './api/actions/use-remove-image';
import { useRemoveNetwork } from './api/actions/use-remove-network';
import { useRemoveVolume } from './api/actions/use-remove-volume';
import { useStackAction } from './api/actions/use-stack-action';
import { useStackDown } from './api/actions/use-stack-down';
import { useContainer, useContainers, useDockerSummary, useDockerUpdates, useImages, useNetworks, useRegistries, useStacks, useVolumes } from './api/queries';
import { DeployStackCard } from './components/bottom/deploy-stack-card';
import { ImagesCard } from './components/bottom/images-card';
import { VolumesCard } from './components/bottom/volumes-card';
import type { RowAction } from './components/container-row-menu';
import { ContainersTable, type BulkAction } from './components/containers-table';
import { CleanupDialog } from './components/dialogs/cleanup-dialog';
import { EditContainerDialog } from './components/dialogs/edit-container-dialog';
import { EditStackDialog } from './components/dialogs/edit-stack-dialog';
import { RegistryLoginDialog } from './components/dialogs/registry-login-dialog';
import type { ImageAction } from './components/image-row-menu';
import { ConfirmDialog } from '@/components/form/confirm-dialog';
import { CreateContainerDialog } from './components/dialogs/create-container-dialog';
import { DeployStackDialog, type DeploySource } from './components/dialogs/deploy-stack-dialog';
import { SimpleInputDialog } from '@/components/form/simple-input-dialog';
import { DockerHeader } from './components/docker-header';
import { DockerMissing } from './components/docker-missing';
import { DockerTabs, type CreateKind, type DockerTab } from './components/docker-tabs';
import { ContainerInspector, type InspectorTab } from './components/inspector/container-inspector';
import { ImagesTable } from './components/tabs/images-table';
import { NetworksTable } from './components/tabs/networks-table';
import { RegistriesPanel } from './components/tabs/registries-panel';
import { StacksTable } from './components/tabs/stacks-table';
import { VolumesTable } from './components/tabs/volumes-table';
import { useActiveServer } from '@/features/connect/active-server-context';
import { RemoteReadOnlyBanner } from '@/features/connect/components/remote-banner';
import { useMe } from '@/features/profile/api/queries';
import { t, tk } from '@/lib/i18n';

type Dialog =
  | { kind: 'create'; image?: string }
  | { kind: 'edit'; id: string }
  | { kind: 'cleanup' }
  | { kind: 'registry'; host?: string }
  | { kind: 'stack-edit'; name: string }
  | { kind: 'pull' }
  | { kind: 'volume' }
  | { kind: 'network' }
  | { kind: 'deploy'; source: DeploySource }
  | { kind: 'task'; title: string; taskId: string }
  | { kind: 'confirm'; title: string; body: string; confirm: string; option?: string; run: (opt: boolean) => Promise<unknown> }
  | null;

const STATES = [
  ['', tk('All')],
  ['running', tk('Running')],
  ['exited', tk('Stopped')],
  ['paused', tk('Paused')],
] as const;

/** My-server-docker.png — ?container= selects, ?action= comes from the sidebar Quick Actions. */
export function DockerView() {
  const { activeId, isRemote } = useActiveServer();
  return <DockerViewContent key={activeId} activeId={activeId} isRemote={isRemote} />;
}

function DockerViewContent({ activeId, isRemote }: { activeId: string; isRemote: boolean }) {
  const { hasScope } = useActiveServer();
  const me = useMe().data;
  const localManage = me?.permissions.includes('server:manage') ?? false;
  const localOperate = me?.permissions.includes('server:operate') ?? false;
  const canOperateDocker = localOperate && (!isRemote || hasScope('docker:manage'));
  const canManageDocker = localManage && (!isRemote || hasScope('docker:manage'));
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const summary = useDockerSummary();
  const containers = useContainers();
  const now = useNow()?.getTime() ?? containers.dataUpdatedAt;
  const images = useImages();
  const volumes = useVolumes();
  const networks = useNetworks();
  const stacks = useStacks();
  const registries = useRegistries();
  const updates = useDockerUpdates();
  const qc = useQueryClient();

  const [tab, setTab] = useState<DockerTab>('containers');
  const [q, setQ] = useState('');
  const [state, setState] = useState('');
  const [filter, setFilter] = useState('');
  // Until someone picks a view: cards on a phone (a nine-column table does not fit), the table on a desktop.
  const phone = useIsPhone();
  const [pickedView, setView] = useState<'list' | 'grid'>();
  const view = pickedView ?? (phone ? 'grid' : 'list');
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('overview');
  const [error, setError] = useState<string>();

  const all = useMemo(() => containers.data ?? [], [containers.data]);
  // On a phone the details open over the page, so nothing is selected until a container is tapped.
  const picked = params.get('container');
  const selectedId = picked ?? (phone ? undefined : all.find((c) => c.state === 'running')?.id);
  const detail = useContainer(selectedId);
  const [dialog, setDialog] = useState<Dialog>(null);
  const editing = useContainer(dialog?.kind === 'edit' ? dialog.id : undefined);

  const action = useContainerAction();
  const remove = useRemoveContainer();
  const pull = usePullImage();
  const removeImage = useRemoveImage();
  const createVolume = useCreateVolume();
  const removeVolume = useRemoveVolume();
  const createNetwork = useCreateNetwork();
  const removeNetwork = useRemoveNetwork();
  const stackAction = useStackAction();
  const stackDown = useStackDown();
  const registryLogout = useRegistryLogout();
  const checkUpdates = useCheckImageUpdates();
  const updateImage = useUpdateContainerImage();

  // Sidebar Quick Actions: ?action=deploy|pull|create|compose
  const intent = params.get('action');
  useEffect(() => {
    if (!intent) return;
    const next = new URLSearchParams(params);
    next.delete('action');
    router.replace(`${pathname}?${next}`, { scroll: false });
  }, [intent, params, pathname, router]);
  // Open the requested dialog once (the effect above then clears ?action= from the URL).
  const [handled, setHandled] = useState<string | null>(null);
  if (intent && intent !== handled) {
    setHandled(intent);
    const d: Dialog = intent === 'pull' ? { kind: 'pull' } : intent === 'create' ? { kind: 'create' } : intent === 'compose' ? { kind: 'deploy', source: { kind: 'custom' } } : null;
    if (d) setDialog(d);
  } else if (!intent && handled) setHandled(null);
  const shown = dialog;
  const closeDialog = () => setDialog(null);

  const select = (id: string) => {
    const next = new URLSearchParams(params);
    next.set('container', id);
    router.replace(`${pathname}?${next}`, { scroll: false });
  };
  const run = (p: Promise<unknown>) => p.catch((e: unknown) => e instanceof Error && e.message !== 'Cancelled' && setError(e.message));

  const term = q.toLowerCase();
  const visible = all.filter(
    (c) =>
      (!state || c.state === state) &&
      (!term || `${c.name} ${c.image} ${c.description}`.toLowerCase().includes(term)) &&
      (!filter || (filter === 'compose' ? !!c.project : filter === 'standalone' ? !c.project : c.ports.some((p) => p.includes(':')))),
  );
  const counts = { '': all.length, running: all.filter((c) => c.state === 'running').length, exited: all.filter((c) => c.state === 'exited' || c.state === 'created' || c.state === 'dead').length, paused: all.filter((c) => c.state === 'paused').length };

  function onToggle(c: ContainerItem) {
    if (!canOperateDocker) {
      setError(t('Docker management permission is not enabled for this server.'));
      return;
    }
    void run(action.mutateAsync({ id: c.id, name: c.name, action: c.state === 'running' ? 'stop' : c.state === 'paused' ? 'unpause' : 'start' }));
  }
  function onRowAction(c: ContainerItem, a: RowAction) {
    // Logs, terminal, files and inspect are tabs of the details; the other actions leave the selection alone.
    if (a === 'logs' || a === 'inspect' || a === 'terminal' || a === 'files') {
      select(c.id);
      setInspectorTab(a);
      return;
    }
    if (!canOperateDocker || ((a === 'edit' || a === 'update' || a === 'remove') && !canManageDocker)) {
      setError(t('Docker management permission is not enabled for this server.'));
      return;
    }
    if (a === 'edit') setDialog({ kind: 'edit', id: c.id });
    else if (a === 'update') void run(updateImage.mutateAsync({ id: c.id, name: c.name }).then((task) => setDialog({ kind: 'task', title: t('Update {name}', { name: c.name }), taskId: task.id })));
    else if (a === 'remove')
      setDialog({ kind: 'confirm', title: t('Remove {name}?', { name: c.name }), body: t('The container is deleted{v1}. Its named volumes stay unless you tick the box.', { v1: c.state === 'running' ? ' (it is running and will be stopped first)' : '' }), confirm: t('Remove container'), option: 'Also remove its anonymous volumes', run: (opt) => remove.mutateAsync({ id: c.id, name: c.name, force: true, volumes: opt }) });
    else void run(action.mutateAsync({ id: c.id, name: c.name, action: a }));
  }
  /** One action on every chosen container, one after the other; the first failure stops it and is shown. */
  function onBulk(chosen: ContainerItem[], a: BulkAction): Promise<unknown> {
    if (!canOperateDocker || (a === 'remove' && !canManageDocker)) {
      setError(t('Docker management permission is not enabled for this server.'));
      return Promise.resolve();
    }
    if (a === 'remove')
      return new Promise((done) =>
        setDialog({
          kind: 'confirm',
          title: t('Remove {length} container{v2}?', { length: chosen.length, v2: chosen.length > 1 ? 's' : '' }),
          body: t('{v1} — running ones are stopped first. Named volumes stay unless you tick the box.', { v1: chosen.map((c) => c.name).join(', ') }),
          confirm: t('Remove containers'),
          option: 'Also remove their anonymous volumes',
          run: async (opt) => {
            for (const c of chosen) await remove.mutateAsync({ id: c.id, name: c.name, force: true, volumes: opt });
            done(undefined);
          },
        }),
      );
    const todo = chosen.filter((c) => (a === 'start' ? c.state !== 'running' && c.state !== 'paused' : a === 'stop' ? c.state === 'running' || c.state === 'paused' : c.state === 'running'));
    return run(
      (async () => {
        for (const c of todo) await action.mutateAsync({ id: c.id, name: c.name, action: a });
      })(),
    );
  }
  const dockerDown = summary.isError || (summary.data !== undefined && !summary.data.engine.running);
  const dockerReason = summary.error instanceof Error ? summary.error.message : undefined;
  const needDocker = (fn: () => void) =>
    dockerDown ? setError(dockerReason ?? t('Docker is not installed or not running on this server.')) : fn();

  function onImageAction(i: { id: string; repository: string; tag: string }, a: ImageAction) {
    if (!canManageDocker) {
      setError(t('Docker management permission is not enabled for this server.'));
      return;
    }
    if (a === 'run') needDocker(() => setDialog({ kind: 'create', image: `${i.repository}:${i.tag}` }));
    else if (a === 'pull') needDocker(() => void run(pull.mutateAsync(`${i.repository}:${i.tag}`)));
    else confirmImage(i);
  }
  function onCreate(k: CreateKind) {
    if (!canManageDocker) {
      setError(t('Docker management permission is not enabled for this server.'));
      return;
    }
    needDocker(() => {
      if (k === 'container') setDialog({ kind: 'create' });
      else if (k === 'pull') setDialog({ kind: 'pull' });
      else if (k === 'volume') setDialog({ kind: 'volume' });
      else if (k === 'network') setDialog({ kind: 'network' });
      else if (k === 'registry') setDialog({ kind: 'registry' });
      else if (k === 'cleanup') setDialog({ kind: 'cleanup' });
      else setDialog({ kind: 'deploy', source: { kind: 'custom' } });
    });
  }
  const confirmImage = (i: { id: string; repository: string; tag: string }) =>
    setDialog({ kind: 'confirm', title: t('Remove {repository}:{tag}?', { repository: i.repository, tag: i.tag }), body: t('The image is deleted from the server. Containers using it must be removed first unless you force it.'), confirm: t('Remove image'), option: 'Force (untag even if used)', run: (force) => removeImage.mutateAsync({ id: i.tag === '<none>' ? i.id : `${i.repository}:${i.tag}`, force }) });
  const confirmVolume = (v: { name: string }) => setDialog({ kind: 'confirm', title: t('Remove volume {name}?', { name: v.name }), body: t('All data in the volume is permanently deleted.'), confirm: t('Delete volume'), run: () => removeVolume.mutateAsync(v.name) });

  return (
    <section className="lg:col-span-2 lg:col-start-2 lg:row-start-1 flex min-h-0 flex-col pt-[0.3rem]">
      <RemoteReadOnlyBanner />
      <DockerHeader summary={summary.data} now={now} />
      <div className="mt-[0.7rem]">
        <DockerTabs tab={tab} onTab={setTab} q={q} onQ={setQ} view={view} onView={setView} filter={filter} onFilter={setFilter} onCreate={onCreate} />
      </div>
      {error && (
        <p role="alert" className="mt-[0.4rem] flex items-center justify-between rounded-[0.4rem] border border-red/30 bg-red/10 px-[0.8rem] py-[0.35rem] text-[0.78rem] text-red">
          {error}
          <button type="button" onClick={() => setError(undefined)} className="text-ink-2">
            {t('Dismiss')}
          </button>
        </p>
      )}
      <div className="mt-[0.7rem] grid lg:h-[31rem] shrink-0 grid-cols-1 lg:grid-cols-[minmax(0,1fr)_24.3rem] gap-[0.8rem]">
        <div className="flex min-h-0 flex-col rounded-card border border-line bg-panel">
          {tab === 'containers' && (
            <>
              <div className="flex items-center gap-[0.6rem] px-[0.9rem] py-[0.6rem]">
                <h2 className="mr-auto text-[1.05rem] font-semibold text-white">{t('Containers ({length})', { length: all.length })}</h2>
                {(() => {
                  const u = updates.data;
                  const checking = checkUpdates.isPending || !!u?.checking;
                  return (
                    <button
                      type="button"
                      disabled={!canManageDocker || checking || dockerDown}
                      onClick={() => canManageDocker && void run(checkUpdates.mutateAsync())}
                      title={u?.checkedAt ? t('Last checked {v1} ago. Check the registries again now.', { v1: since(u.checkedAt, now) }) : t('Ask the registries whether newer images are out for these containers')}
                      className={`flex h-[1.75rem] shrink-0 items-center gap-[0.35rem] rounded-[0.35rem] border px-[0.7rem] text-[0.72rem] disabled:opacity-60 ${u?.available ? 'border-brand bg-brand-deep text-white' : 'border-line-strong text-ink hover:border-brand/60'}`}
                    >
                      <RefreshCw className={`h-[0.8rem] w-[0.8rem] ${checking ? 'animate-spin' : ''}`} />
                      {checking ? t('Checking…') : u?.available ? t('{v1} update(s) available', { v1: u.available }) : t('Check for updates')}
                    </button>
                  );
                })()}
                {STATES.map(([s, l]) => (
                  <button key={s} type="button" onClick={() => setState(s)} className={`flex h-[1.75rem] items-center gap-[0.35rem] rounded-[0.35rem] border px-[0.7rem] text-[0.72rem] ${state === s ? 'border-brand bg-brand-deep text-white' : 'border-line-strong text-ink'}`}>
                    {s && <span className={`h-[0.45rem] w-[0.45rem] rounded-full ${s === 'running' ? 'bg-green' : s === 'exited' ? 'bg-red' : 'bg-brand-2'}`} />}
                    {t(l)} ({counts[s]})
                  </button>
                ))}
              </div>
              {dockerDown ? (
                <DockerMissing reason={dockerReason} />
              ) : (
                <ContainersTable items={visible} view={view} now={now} selectedId={selectedId} onSelect={select} onToggle={onToggle} onAction={onRowAction} onBulk={onBulk} busyId={action.isPending ? action.variables?.id : undefined} />
              )}
            </>
          )}
          {tab === 'images' && <ImagesTable items={(images.data ?? []).filter((i) => `${i.repository}:${i.tag}`.includes(q))} now={now} onAction={onImageAction} />}
          {tab === 'volumes' && <VolumesTable items={(volumes.data ?? []).filter((v) => v.name.includes(q))} onRemove={confirmVolume} />}
          {tab === 'networks' && (
            <NetworksTable
              items={(networks.data ?? []).filter((n) => n.name.includes(q))}
              onRemove={(n) => setDialog({ kind: 'confirm', title: t('Remove network {name}?', { name: n.name }), body: t('Containers can no longer join it.'), confirm: t('Remove network'), run: () => removeNetwork.mutateAsync(n.name) })}
            />
          )}
          {tab === 'stacks' && (
            <StacksTable
              items={(stacks.data ?? []).filter((s) => s.name.includes(q))}
              onAction={(s, a) => void run(stackAction.mutateAsync({ name: s.name, action: a }))}
              onEdit={(s) => setDialog({ kind: 'stack-edit', name: s.name })}
              onDown={(s) =>
                setDialog(
                  s.services
                    ? { kind: 'confirm', title: t('Take down {name}?', { name: s.name }), body: t('docker compose down: its containers and network are removed. Volumes and the stack folder stay, so it can be started again.'), confirm: t('Take down'), run: () => stackDown.mutateAsync(s.name) }
                    : { kind: 'confirm', title: t('Delete {name}?', { name: s.name }), body: t('The stack is already down. This deletes its folder {v1} and every file in it. Docker volumes stay.', { v1: s.workingDir ?? '' }), confirm: t('Delete files'), run: () => stackDown.mutateAsync(s.name) },
                )
              }
            />
          )}
          {tab === 'compose' && (
            <div className="p-[1rem] text-[0.84rem] text-ink-2">
              <p>{t("Paste a docker-compose.yml, clone one from Git, or start from a template (below). Stacks deployed here live in the server's stacks folder and can be managed under Stacks.")}</p>
              <div className="mt-[0.8rem] flex gap-[0.6rem]">
                <button type="button" onClick={() => needDocker(() => setDialog({ kind: 'deploy', source: { kind: 'custom' } }))} className="rounded-[0.4rem] bg-brand-deep px-[1rem] py-[0.45rem] text-white hover:bg-brand">
                  {t('Import compose file')}
                </button>
                <button type="button" onClick={() => needDocker(() => setDialog({ kind: 'deploy', source: { kind: 'git' } }))} className="rounded-[0.4rem] border border-line-strong px-[1rem] py-[0.45rem] text-ink hover:border-brand/60">
                  {t('From Git')}
                </button>
              </div>
            </div>
          )}
          {tab === 'registries' && <RegistriesPanel items={registries.data ?? []} busy={registryLogout.isPending ? registryLogout.variables?.host : undefined} onLogin={(host) => setDialog({ kind: 'registry', host })} onLogout={(r) => void run(registryLogout.mutateAsync({ host: r.host }))} />}
        </div>
        {/* Phones: the details of the tapped container cover the page below the top bar; closing them returns to the list. */}
        <div className={`min-h-0 flex-col ${phone ? (picked ? 'fixed inset-x-0 top-[3.5rem] bottom-0 z-30 flex overscroll-contain bg-[#020b18] p-[0.5rem]' : 'hidden') : 'flex'}`}>
          {detail.data ? (
            <ContainerInspector key={`${activeId}:${detail.data.id}`} c={detail.data} tab={inspectorTab} onTab={setInspectorTab} onMenu={(a) => onRowAction(detail.data!, a)} now={now} onClose={() => router.replace(pathname, { scroll: false })} />
          ) : (
            <div className="flex flex-1 items-center justify-center rounded-card border border-dashed border-line text-[0.82rem] text-ink-2">
              {picked ? (
                detail.isError ? (
                  <button type="button" onClick={() => router.replace(pathname, { scroll: false })} className="text-brand-2">
                    {t('This container no longer exists — back to the list')}
                  </button>
                ) : (
                  t('Loading…')
                )
              ) : (
                t('Select a container')
              )}
            </div>
          )}
        </div>
      </div>
      <div className="mt-[0.8rem] grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[minmax(0,0.97fr)_minmax(0,1.19fr)_minmax(0,1.08fr)] gap-[0.8rem]">
        <DeployStackCard onDeploy={(source) => needDocker(() => setDialog({ kind: 'deploy', source }))} />
        <ImagesCard items={images.data ?? []} now={now} onPull={() => needDocker(() => setDialog({ kind: 'pull' }))} onAction={onImageAction} />
        <VolumesCard items={volumes.data ?? []} onCreate={() => needDocker(() => setDialog({ kind: 'volume' }))} onRemove={confirmVolume} />
      </div>

      {shown?.kind === 'create' && <CreateContainerDialog image={shown.image} networks={networks.data ?? []} onClose={closeDialog} onCreated={phone ? () => undefined : select} />}
      {shown?.kind === 'edit' && editing.data?.id === shown.id && <EditContainerDialog c={editing.data} networks={networks.data ?? []} onClose={closeDialog} onRemade={(id) => selectedId === shown.id && select(id)} />}
      {shown?.kind === 'cleanup' && <CleanupDialog containers={all} images={images.data ?? []} volumes={volumes.data ?? []} networks={networks.data ?? []} onClose={closeDialog} />}
      {shown?.kind === 'registry' && <RegistryLoginDialog host={shown.host} onClose={closeDialog} />}
      {shown?.kind === 'stack-edit' && <EditStackDialog name={shown.name} onClose={closeDialog} />}
      {shown?.kind === 'pull' && <SimpleInputDialog title={t('Pull Image')} subtitle={t('Downloads from Docker Hub or any registry the server is logged in to.')} label={t('Image')} placeholder={t('redis:7 or ghcr.io/org/app:tag')} submit={t('Pull')} pending={t('Pulling…')} onSubmit={(v) => pull.mutateAsync(v)} onClose={closeDialog} />}
      {shown?.kind === 'volume' && <SimpleInputDialog title={t('Create Volume')} label={t('Name')} placeholder={t('app_data')} submit={t('Create')} pending={t('Creating…')} onSubmit={(v) => createVolume.mutateAsync(v)} onClose={closeDialog} />}
      {shown?.kind === 'network' && <SimpleInputDialog title={t('Create Network')} subtitle={t('A user-defined bridge network.')} label={t('Name')} placeholder={t('app_network')} submit={t('Create')} pending={t('Creating…')} onSubmit={(v) => createNetwork.mutateAsync({ name: v, driver: 'bridge' })} onClose={closeDialog} />}
      {shown?.kind === 'deploy' && <DeployStackDialog source={shown.source} onClose={closeDialog} />}
      {shown?.kind === 'task' && <HostTaskDialog title={shown.title} taskId={shown.taskId} onDone={() => invalidateDocker(qc, activeId)} onClose={closeDialog} />}
      {shown?.kind === 'confirm' && <ConfirmDialog title={shown.title} body={shown.body} confirm={shown.confirm} option={shown.option} onConfirm={shown.run} onClose={closeDialog} />}
    </section>
  );
}
