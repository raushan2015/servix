// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { VmItem } from '@servix/types';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { ConfirmDialog } from '@/components/form/confirm-dialog';
import { SimpleInputDialog } from '@/components/form/simple-input-dialog';
import { useIsPhone } from '@/lib/use-is-phone';
import { useNow } from '@/lib/use-now';
import { useCloneVm } from './api/actions/use-clone-vm';
import { useCreateSnapshot } from './api/actions/use-create-snapshot';
import { useCreateStoragePool } from './api/actions/use-create-storage-pool';
import { useCreateVmNetwork } from './api/actions/use-create-vm-network';
import { useDeleteSnapshot } from './api/actions/use-delete-snapshot';
import { useDeleteVm } from './api/actions/use-delete-vm';
import { useDeleteVolume } from './api/actions/use-delete-volume';
import { useForceOffVm } from './api/actions/use-force-off-vm';
import { useRemoveStoragePool } from './api/actions/use-remove-storage-pool';
import { useRemoveVmNetwork } from './api/actions/use-remove-vm-network';
import { useRevertSnapshot } from './api/actions/use-revert-snapshot';
import { useStoragePoolAction } from './api/actions/use-storage-pool-action';
import { useVmAction } from './api/actions/use-vm-action';
import { useVmNetworkAction } from './api/actions/use-vm-network-action';
import {
  useIsos,
  useSnapshots,
  useStoragePools,
  useVm,
  useVmActivity,
  useVmNetworks,
  useVms,
  useVmSummary,
  useVmTemplates,
  useVmVolumes,
} from './api/queries';
import { CreateVmCard } from './components/bottom/create-vm-card';
import { RecentActivityCard } from './components/bottom/recent-activity-card';
import { StoragePoolsCard } from './components/bottom/storage-pools-card';
import { SystemResourcesCard } from './components/bottom/system-resources-card';
import { ActivityDialog } from './components/dialogs/activity-dialog';
import { CreateVmDialog, type CreateVmStart } from './components/dialogs/create-vm-dialog';
import { EditVmDialog } from './components/dialogs/edit-vm-dialog';
import { DownloadIsoDialog } from './components/dialogs/download-iso-dialog';
import { TwoFieldDialog } from './components/dialogs/two-field-dialog';
import { VmInspector, type InspectorTab } from './components/inspector/vm-inspector';
import type { PowerAction } from './components/inspector/vm-power-bar';
import { LibvirtMissing } from './components/libvirt-missing';
import { IsosTable } from './components/tabs/isos-table';
import { NetworksTable } from './components/tabs/networks-table';
import { PoolsTable } from './components/tabs/pools-table';
import { SnapshotsTable } from './components/tabs/snapshots-table';
import { TemplatesPanel } from './components/tabs/templates-panel';
import { TasksToast } from './components/tasks-toast';
import type { VmPrimary } from './components/vm-actions';
import type { VmRowAction } from './components/vm-row-menu';
import { VmsHeader } from './components/vms-header';
import { VmsTable, type VmBulkAction } from './components/vms-table';
import { VmsTabs, type CreateKind, type VmsTab } from './components/vms-tabs';
import { useActiveServer } from '@/features/connect/active-server-context';
import { RemoteReadOnlyBanner } from '@/features/connect/components/remote-banner';
import { t as tr, tk } from '@/lib/i18n';

type Dialog =
  | { kind: 'create'; start: CreateVmStart }
  | { kind: 'edit'; vm: string }
  | { kind: 'iso'; template?: string }
  | { kind: 'network' }
  | { kind: 'pool' }
  | { kind: 'snapshot'; vm: string }
  | { kind: 'clone'; vm: string }
  | { kind: 'activity' }
  | {
      kind: 'confirm';
      title: string;
      body: string;
      confirm: string;
      option?: string;
      run: (opt: boolean) => Promise<unknown>;
    }
  | null;

const STATES = [
  ['', tk('All'), ''],
  ['running', tk('Running'), 'bg-green'],
  ['shutoff', tk('Stopped'), 'bg-red'],
  ['paused', tk('Paused'), 'bg-brand-2'],
] as const;
const TAB_IDS: VmsTab[] = ['vms', 'templates', 'snapshots', 'isos', 'networks', 'pools'];
const stamp = () =>
  new Date()
    .toISOString()
    .slice(0, 16)
    .replace(/[-:T]/g, '')
    .replace(/^(\d{8})(\d{4})$/, '$1-$2');

/** My-server-virtual-machine.png — ?vm= selects, ?tab= / ?action= come from the sidebar Quick Actions. */
export function VmsView() {
  const { activeId, isRemote } = useActiveServer();
  return <VmsViewContent key={activeId} activeId={activeId} isRemote={isRemote} />;
}

function VmsViewContent({ activeId, isRemote }: { activeId: string; isRemote: boolean }) {
  const { hasScope } = useActiveServer();
  const canReadVm = !isRemote || hasScope('vms:read');
  const canManageVm = !isRemote || hasScope('vms:manage');
  const canConsoleVm = !isRemote || hasScope('vms:console');
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const summary = useVmSummary();
  const on = summary.data?.libvirt.available ?? false;
  const vms = useVms(on);
  const now = useNow()?.getTime() ?? vms.dataUpdatedAt;
  const templates = useVmTemplates();
  const activity = useVmActivity(10);
  const snapshots = useSnapshots(on);
  const networks = useVmNetworks(on);
  const pools = useStoragePools(on);
  const isos = useIsos(on);
  const volumes = useVmVolumes(on);

  const [q, setQ] = useState('');
  const [state, setState] = useState('');
  const [filter, setFilter] = useState('');
  // Until someone picks a view: cards on a phone (a ten-column table does not fit), the table on a desktop.
  const phone = useIsPhone();
  const [pickedView, setView] = useState<'list' | 'grid'>();
  const view = pickedView ?? (phone ? 'grid' : 'list');
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('overview');
  const [dialog, setDialog] = useState<Dialog>(null);
  const [error, setError] = useState<string>();

  const all = useMemo(() => vms.data ?? [], [vms.data]);
  // On a phone the details open over the page, so nothing is selected until a VM is tapped.
  const picked = params.get('vm');
  const selected =
    picked ?? (phone ? undefined : (all.find((v) => v.state === 'running')?.name ?? all[0]?.name));
  const detail = useVm(on ? selected : undefined);

  const action = useVmAction();
  const forceOff = useForceOffVm();
  const deleteVm = useDeleteVm();
  const snapshot = useCreateSnapshot();
  const clone = useCloneVm();
  const revert = useRevertSnapshot();
  const dropSnapshot = useDeleteSnapshot();
  const createNetwork = useCreateVmNetwork();
  const networkAction = useVmNetworkAction();
  const removeNetwork = useRemoveVmNetwork();
  const createPool = useCreateStoragePool();
  const poolAction = useStoragePoolAction();
  const removePool = useRemoveStoragePool();
  const deleteVolume = useDeleteVolume();

  // The tab lives in the URL (?tab=), so sidebar Quick Actions and reloads land on it.
  const tabParam = params.get('tab') as VmsTab | null;
  const tab: VmsTab = tabParam && TAB_IDS.includes(tabParam) ? tabParam : 'vms';
  const setTab = (t: VmsTab) => {
    const next = new URLSearchParams(params);
    if (t === 'vms') next.delete('tab');
    else next.set('tab', t);
    router.replace(`${pathname}?${next}`, { scroll: false });
  };
  // ?action=create|import (Quick Actions) opens the dialog once, then leaves the URL.
  const intent = params.get('action');
  const [handled, setHandled] = useState<string | null>(null);
  if (intent && intent !== handled) {
    setHandled(intent);
    if (intent === 'create' || intent === 'import')
      setDialog({
        kind: 'create',
        start: intent === 'import' ? { source: 'import' } : { source: 'template' },
      });
  } else if (!intent && handled) setHandled(null);
  useEffect(() => {
    if (!intent) return;
    const next = new URLSearchParams(params);
    next.delete('action');
    router.replace(`${pathname}?${next}`, { scroll: false });
  }, [intent, params, pathname, router]);
  const shown = dialog;
  const closeDialog = () => setDialog(null);

  const select = (name: string, t?: InspectorTab) => {
    const next = new URLSearchParams(params);
    next.set('vm', name);
    router.replace(`${pathname}?${next}`, { scroll: false });
    if (t) setInspectorTab(t);
  };
  const run = (p: Promise<unknown>) =>
    p.catch((e: unknown) => e instanceof Error && e.message !== 'Cancelled' && setError(e.message));
  const needLibvirt = (fn: () => void) => () =>
    !canManageVm
      ? setError(tr('VM administration permission is required on this server.'))
      : on
        ? fn()
        : setError(tr('libvirt is not running on this server — see the setup steps in the list.'));

  const term = q.toLowerCase();
  const visible = all.filter(
    (v) =>
      (!state ||
        (state === 'paused'
          ? v.state === 'paused' || v.state === 'suspended'
          : state === 'shutoff'
            ? v.state === 'shutoff' || v.state === 'crashed'
            : v.state === state)) &&
      (!term ||
        `${v.name} ${v.description ?? ''} ${v.os ?? ''} ${v.ip ?? ''}`
          .toLowerCase()
          .includes(term)) &&
      (!filter ||
        (filter === 'windows'
          ? v.osFamily === 'windows'
          : filter === 'linux'
            ? v.osFamily !== 'windows' && v.osFamily !== 'other'
            : v.autostart)),
  );
  const counts: Record<string, number> = {
    '': all.length,
    running: summary.data?.running ?? 0,
    shutoff: summary.data?.stopped ?? 0,
    paused: summary.data?.paused ?? 0,
  };

  const confirmForceOff = (vm: string) =>
    setDialog({
      kind: 'confirm',
      title: tr('Force {vm} off?', { vm }),
      body: tr('Like pulling the power cord: the guest gets no chance to shut down and unsaved data inside it is lost. Use Shutdown when you can.'),
      confirm: tr('Force off'),
      run: () => forceOff.mutateAsync({ name: vm }),
    });
  const confirmRevert = (vm: string, s: string) =>
    setDialog({
      kind: 'confirm',
      title: tr('Revert {vm} to {s}?', { vm, s }),
      body: tr('The VM’s disk and (for live snapshots) memory go back to the snapshot. Everything since is lost unless you snapshot it first.'),
      confirm: tr('Revert'),
      run: () => revert.mutateAsync({ name: vm, snapshot: s }),
    });
  const confirmDropSnapshot = (vm: string, s: string) =>
    setDialog({
      kind: 'confirm',
      title: tr('Delete snapshot {s}?', { s }),
      body: tr('The snapshot of {vm} is removed; the VM itself is not changed.', { vm }),
      confirm: tr('Delete snapshot'),
      run: () => dropSnapshot.mutateAsync({ name: vm, snapshot: s }),
    });

  function vmAct(vm: VmItem, a: 'start' | 'shutdown' | 'reboot' | 'suspend' | 'resume') {
    if (!canManageVm) {
      setError(tr('VM administration permission is required on this server.'));
      return;
    }
    void run(action.mutateAsync({ name: vm.name, action: a }));
  }
  /** The VM's screen in a browser tab of its own, filling it (one tab per VM: pressing again returns to it). */
  const openConsole = (name: string) => {
    if (!canConsoleVm) {
      setError(tr('Live VM console access requires the VM Consoles permission.'));
      return;
    }
    const qs = new URLSearchParams({ name });
    if (isRemote) qs.set('serverId', activeId);
    window.open(`/vm-console?${qs.toString()}`, `vm-console-${activeId}-${name}`);
  };
  function onPrimary(vm: VmItem, a: VmPrimary) {
    if (a === 'console') openConsole(vm.name);
    else vmAct(vm, a);
  }
  function onRowAction(vm: VmItem, a: VmRowAction) {
    if (a === 'console') return openConsole(vm.name);
    if (a === 'logs') return canReadVm && select(vm.name, a);
    if (a === 'settings') return select(vm.name, a);
    if (!canManageVm) {
      setError(tr('VM administration permission is required on this server.'));
      return;
    }
    if (a === 'reboot' || a === 'suspend' || a === 'resume') vmAct(vm, a);
    else if (a === 'force-off') confirmForceOff(vm.name);
    else if (a === 'edit') setDialog({ kind: 'edit', vm: vm.name });
    else if (a === 'snapshot') setDialog({ kind: 'snapshot', vm: vm.name });
    else if (a === 'clone') setDialog({ kind: 'clone', vm: vm.name });
    else if (a === 'autostart')
      void run(
        action.mutateAsync({
          name: vm.name,
          action: vm.autostart ? 'autostart-off' : 'autostart-on',
        }),
      );
    else if (a === 'delete')
      setDialog({
        kind: 'confirm',
        title: tr('Delete {name}?', { name: vm.name }),
        body: tr('The VM definition and its snapshots are removed. Its disk images stay in the storage location unless you tick the box.'),
        confirm: tr('Delete VM'),
        option: 'Also delete its disk images',
        run: (opt) => deleteVm.mutateAsync({ name: vm.name, removeStorage: opt }),
      });
  }
  /** One action on every chosen VM it applies to, one after the other; the first failure stops it and is shown. */
  function onBulk(chosen: VmItem[], a: VmBulkAction): Promise<unknown> {
    if (!canManageVm) {
      setError(tr('VM administration permission is required on this server.'));
      return Promise.resolve();
    }
    const on = (v: VmItem) => v.state === 'running';
    const held = (v: VmItem) => v.state === 'paused' || v.state === 'suspended';
    if (a === 'force-off') {
      const todo = chosen.filter((v) => on(v) || held(v));
      if (!todo.length) return Promise.resolve();
      return new Promise((done) =>
        setDialog({
          kind: 'confirm',
          title: tr('Force {length} VM{v2} off?', { length: todo.length, v2: todo.length > 1 ? 's' : '' }),
          body: tr('{v1} — like pulling the power cord: unsaved data inside them is lost. Use Shut down when you can.', { v1: todo.map((v) => v.name).join(', ') }),
          confirm: tr('Force off'),
          run: async () => {
            for (const v of todo) await forceOff.mutateAsync({ name: v.name });
            done(undefined);
          },
        }),
      );
    }
    const todo = chosen.filter((v) => (a === 'start' ? !on(v) : on(v)));
    return run(
      (async () => {
        for (const v of todo)
          await action.mutateAsync({
            name: v.name,
            action: a === 'start' && held(v) ? 'resume' : a,
          });
      })(),
    );
  }
  function onPower(a: PowerAction) {
    const vm = detail.data;
    if (!vm) return;
    if (a === 'console') openConsole(vm.name);
    else if (a === 'force-off') confirmForceOff(vm.name);
    else vmAct(vm, a);
  }
  function onCreate(k: CreateKind) {
    if (k === 'vm')
      needLibvirt(() => setDialog({ kind: 'create', start: { source: 'template' } }))();
    else if (k === 'import')
      needLibvirt(() => setDialog({ kind: 'create', start: { source: 'import' } }))();
    else if (k === 'iso') needLibvirt(() => setDialog({ kind: 'iso' }))();
    else if (k === 'network') needLibvirt(() => setDialog({ kind: 'network' }))();
    else needLibvirt(() => setDialog({ kind: 'pool' }))();
  }

  const libvirt = summary.data?.libvirt;
  return (
    <section className="lg:col-span-2 lg:col-start-2 lg:row-start-1 flex min-h-0 flex-col pt-[0.3rem]">
      <RemoteReadOnlyBanner />
      <VmsHeader summary={summary.data} />
      <div className="mt-[0.75rem]">
        <VmsTabs
          tab={tab}
          onTab={setTab}
          q={q}
          onQ={setQ}
          view={view}
          onView={setView}
          filter={filter}
          onFilter={setFilter}
          onCreate={onCreate}
        />
      </div>
      {error && (
        <p
          role="alert"
          className="mt-[0.4rem] flex items-center justify-between rounded-[0.4rem] border border-red/30 bg-red/10 px-[0.8rem] py-[0.35rem] text-[0.78rem] text-red"
        >
          {error}
          <button type="button" onClick={() => setError(undefined)} className="text-ink-2">
            {tr('Dismiss')}
          </button>
        </p>
      )}
      <div className="mt-[0.45rem] grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[minmax(0,1fr)_28.4rem] gap-[0.8rem]">
        <div className="flex min-h-0 flex-col gap-[0.75rem]">
          <div className="flex shrink-0 flex-col rounded-card border border-line bg-panel lg:h-[29.6rem]">
            {libvirt && !libvirt.available ? (
              <LibvirtMissing reason={libvirt.reason} kvm={summary.data?.kvm ?? false} />
            ) : (
              <>
                {tab === 'vms' && (
                  <>
                    <div className="flex items-center gap-[0.6rem] px-[0.9rem] py-[0.7rem]">
                      <h2 className="mr-[1.6rem] text-[1.05rem] font-semibold text-white">
                        {tr('Virtual Machines ({length})', { length: all.length })}
                      </h2>
                      {STATES.map(([s, l, dot]) => (
                        <button
                          key={s}
                          type="button"
                          onClick={() => setState(s)}
                          className={`flex h-[1.8rem] items-center gap-[0.4rem] rounded-[0.35rem] border px-[0.75rem] text-[0.72rem] ${state === s ? 'border-brand bg-brand-deep text-white' : 'border-line-strong text-ink'}`}
                        >
                          {dot && (
                            <span className={`h-[0.45rem] w-[0.45rem] rounded-full ${dot}`} />
                          )}
                          {tr(l)} ({counts[s]})
                        </button>
                      ))}
                    </div>
                    <VmsTable
                      items={visible}
                      view={view}
                      now={now}
                      selected={selected}
                      onSelect={(n) => select(n)}
                      onPrimary={onPrimary}
                      onAction={onRowAction}
                      onBulk={onBulk}
                      busy={action.isPending ? action.variables?.name : undefined}
                    />
                  </>
                )}
                {tab === 'templates' && (
                  <TemplatesPanel
                    templates={templates.data ?? []}
                    isos={isos.data ?? []}
                    q={q}
                    onDownload={(t) => setDialog({ kind: 'iso', template: t.key })}
                    onCreate={(t) =>
                      setDialog({ kind: 'create', start: { source: 'template', template: t.key } })
                    }
                  />
                )}
                {tab === 'snapshots' && (
                  <SnapshotsTable
                    items={(snapshots.data ?? []).filter((s) =>
                      `${s.vm} ${s.name}`.toLowerCase().includes(term),
                    )}
                    now={now}
                    onRevert={(s) => confirmRevert(s.vm, s.name)}
                    onDelete={(s) => confirmDropSnapshot(s.vm, s.name)}
                  />
                )}
                {tab === 'isos' && (
                  <IsosTable
                    items={(isos.data ?? []).filter((i) => i.name.toLowerCase().includes(term))}
                    onDownload={() => setDialog({ kind: 'iso' })}
                    onCreate={(i) =>
                      setDialog({ kind: 'create', start: { source: 'iso', isoPath: i.path } })
                    }
                    onDelete={(i) =>
                      setDialog({
                        kind: 'confirm',
                        title: tr('Delete {name}?', { name: i.name }),
                        body: tr('The ISO file is deleted from {pool}. VMs that still have it in their CD drive will fail to start.', { pool: i.pool }),
                        confirm: tr('Delete ISO'),
                        run: () => deleteVolume.mutateAsync({ pool: i.pool, name: i.name }),
                      })
                    }
                  />
                )}
                {tab === 'networks' && (
                  <NetworksTable
                    items={(networks.data ?? []).filter((n) => n.name.toLowerCase().includes(term))}
                    onCreate={() => setDialog({ kind: 'network' })}
                    onToggle={(n) =>
                      void run(
                        networkAction.mutateAsync({
                          name: n.name,
                          action: n.active ? 'stop' : 'start',
                        }),
                      )
                    }
                    onAutostart={(n, v) =>
                      void run(
                        networkAction.mutateAsync({
                          name: n.name,
                          action: v ? 'autostart-on' : 'autostart-off',
                        }),
                      )
                    }
                    onRemove={(n) =>
                      setDialog({
                        kind: 'confirm',
                        title: tr('Remove network {name}?', { name: n.name }),
                        body: tr('The network is stopped and deleted. VMs attached to it lose connectivity and will not start until you pick another network.'),
                        confirm: tr('Remove network'),
                        run: () => removeNetwork.mutateAsync({ name: n.name }),
                      })
                    }
                  />
                )}
                {tab === 'pools' && (
                  <PoolsTable
                    items={(pools.data ?? []).filter((p) => p.name.toLowerCase().includes(term))}
                    onCreate={() => setDialog({ kind: 'pool' })}
                    onAction={(p, a) =>
                      void run(poolAction.mutateAsync({ name: p.name, action: a }))
                    }
                    onRemove={(p) =>
                      setDialog({
                        kind: 'confirm',
                        title: tr('Remove storage location {name}?', { name: p.name }),
                        body: tr('The location is no longer used for VMs. The folder and the files in it stay on disk.'),
                        confirm: tr('Remove location'),
                        run: () => removePool.mutateAsync({ name: p.name }),
                      })
                    }
                  />
                )}
              </>
            )}
          </div>
          <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[minmax(0,1.16fr)_minmax(0,1fr)_minmax(0,1.02fr)] gap-[0.75rem]">
            <CreateVmCard
              templates={templates.data ?? []}
              isos={isos.data ?? []}
              onCreate={(s) =>
                needLibvirt(() =>
                  setDialog({
                    kind: 'create',
                    start: s.source === 'custom' ? { source: 'iso' } : s,
                  }),
                )()
              }
            />
            <SystemResourcesCard summary={summary.data} />
            <StoragePoolsCard
              pools={pools.data ?? []}
              onAdd={needLibvirt(() => setDialog({ kind: 'pool' }))}
              onOpen={() => setTab('pools')}
            />
          </div>
        </div>
        <div className="flex min-h-0 flex-col gap-[0.45rem]">
          {/* Phones: the details of the tapped VM cover the page below the top bar; closing them returns to the list. */}
          <div
            className={`min-h-0 flex-col ${phone ? (picked ? 'fixed inset-x-0 top-[3.5rem] bottom-0 z-30 flex overscroll-contain bg-[#020b18] p-[0.5rem]' : 'hidden') : 'flex flex-1'}`}
          >
            {detail.data ? (
              <VmInspector
                vm={detail.data}
                isos={isos.data ?? []}
                tab={inspectorTab}
                onTab={setInspectorTab}
                now={now}
                busy={action.isPending}
                onClose={() => router.replace(pathname, { scroll: false })}
                onPower={onPower}
                onMenu={(a) => onRowAction(detail.data!, a)}
                onSnapshot={(k, s) =>
                  k === 'revert'
                    ? confirmRevert(detail.data!.name, s)
                    : confirmDropSnapshot(detail.data!.name, s)
                }
              />
            ) : (
              <div className="flex flex-1 items-center justify-center rounded-card border border-dashed border-line text-[0.82rem] text-ink-2">
                {picked ? (
                  detail.isError ? (
                    <button
                      type="button"
                      onClick={() => router.replace(pathname, { scroll: false })}
                      className="text-brand-2"
                    >
                      {tr('This VM no longer exists — back to the list')}
                    </button>
                  ) : (
                    tr('Loading…')
                  )
                ) : on ? (
                  all.length ? (
                    tr('Select a virtual machine')
                  ) : (
                    tr('No virtual machines yet')
                  )
                ) : (
                  tr('Virtual machines appear here once libvirt runs')
                )}
              </div>
            )}
          </div>
          <div className="shrink-0 lg:h-[13.6rem]">
            <RecentActivityCard
              items={activity.data ?? []}
              now={now}
              onViewAll={() => setDialog({ kind: 'activity' })}
            />
          </div>
        </div>
      </div>

      <TasksToast />
      {shown?.kind === 'create' && (
        <CreateVmDialog
          start={shown.start}
          templates={templates.data ?? []}
          isos={isos.data ?? []}
          volumes={volumes.data ?? []}
          pools={pools.data ?? []}
          networks={networks.data ?? []}
          onClose={closeDialog}
        />
      )}
      {shown?.kind === 'edit' && (
        <EditVmDialog
          name={shown.vm}
          isos={isos.data ?? []}
          volumes={volumes.data ?? []}
          pools={pools.data ?? []}
          networks={networks.data ?? []}
          onClose={closeDialog}
        />
      )}
      {shown?.kind === 'iso' && (
        <DownloadIsoDialog
          templates={templates.data ?? []}
          pools={pools.data ?? []}
          initialTemplate={shown.template}
          onClose={closeDialog}
        />
      )}
      {shown?.kind === 'network' && (
        <TwoFieldDialog
          title={tr('Add Network')}
          subtitle={tr('A NAT network with DHCP; VMs on it reach the internet through the server.')}
          second={{
            label: tr('Subnet'),
            placeholder: '192.168.150.0/24',
            hint: tr('A free /24, e.g. 192.168.150.0/24'),
            initial: '192.168.150.0/24',
          }}
          submit={tr('Add network')}
          onSubmit={(name, subnet) => createNetwork.mutateAsync({ name, subnet })}
          onClose={closeDialog}
        />
      )}
      {shown?.kind === 'pool' && (
        <TwoFieldDialog
          title={tr('Add Storage Location')}
          subtitle={tr('A folder on the server that holds VM disks and ISOs. It is created if missing.')}
          second={{
            label: tr('Folder'),
            placeholder: '/mnt/user/domains',
            hint: tr('Absolute path on the server'),
            initial: '/var/lib/libvirt/images',
          }}
          submit={tr('Add location')}
          onSubmit={(name, path) => createPool.mutateAsync({ name, path })}
          onClose={closeDialog}
        />
      )}
      {shown?.kind === 'snapshot' && (
        <SimpleInputDialog
          title={tr('Snapshot {vm}', { vm: shown.vm })}
          subtitle={tr('Saves the disk (and memory, if the VM is running) so you can roll back later.')}
          label={tr('Snapshot name')}
          placeholder={tr('before-upgrade')}
          initial={`${shown.vm}-${stamp()}`}
          submit={tr('Take snapshot')}
          pending={tr('Saving…')}
          onSubmit={(v) => snapshot.mutateAsync({ name: shown.vm, snapshot: v })}
          onClose={closeDialog}
        />
      )}
      {shown?.kind === 'clone' && (
        <SimpleInputDialog
          title={tr('Clone {vm}', { vm: shown.vm })}
          subtitle={tr('A full, independent copy: every disk is copied, and the copy gets its own name and network address. It runs in the background.')}
          label={tr('Name of the copy')}
          placeholder={`${shown.vm}-copy`}
          initial={`${shown.vm}-copy`}
          submit={tr('Clone')}
          pending={tr('Starting…')}
          onSubmit={(v) => clone.mutateAsync({ name: shown.vm, newName: v })}
          onClose={closeDialog}
        />
      )}
      {shown?.kind === 'activity' && <ActivityDialog now={now} onClose={closeDialog} />}
      {shown?.kind === 'confirm' && (
        <ConfirmDialog
          title={shown.title}
          body={shown.body}
          confirm={shown.confirm}
          option={shown.option}
          onConfirm={shown.run}
          onClose={closeDialog}
        />
      )}
    </section>
  );
}
