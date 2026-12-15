// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { NetDiagTool, NetInterface, NetPending, NetRoute } from '@servix/types';
import { Settings } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ConfirmDialog } from '@/components/form/confirm-dialog';
import { SimpleInputDialog } from '@/components/form/simple-input-dialog';
import { useMe } from '@/features/profile/api/queries';
import { ServerTerminal } from '@/features/server/components/server-terminal';
import { useServerApi } from '@/lib/use-server-api';
import { FeedbackBar } from '../components/feedback-bar';
import { SettingsHeader } from '../components/settings-header';
import { SettingsShell } from '../components/settings-shell';
import { ConfigFileDialog } from '../config-files/components/config-file-dialog';
import { downloadText } from '../settings-format';
import { useFeedback } from '../use-feedback';
import { useDeleteRoute } from './api/actions/use-delete-route';
import { useKeepNetworkChange } from './api/actions/use-keep-network-change';
import { useRemoveInterface } from './api/actions/use-remove-interface';
import { useRestartInterface } from './api/actions/use-restart-interface';
import { useRevertNetworkChange } from './api/actions/use-revert-network-change';
import { useSetDns } from './api/actions/use-set-dns';
import { useSetInterfaceConfig } from './api/actions/use-set-interface-config';
import { useSetLinkState } from './api/actions/use-set-link-state';
import { useBluetoothOverview, useInterfaceConfig, useInterfaceTraffic, useNetworkOverview } from './api/queries';
import { AddRouteDialog } from './components/dialogs/add-route-dialog';
import { AddInterfaceDialog } from './components/dialogs/add-interface-dialog';
import { BluetoothDialog } from './components/dialogs/bluetooth-dialog';
import { WifiDialog } from './components/dialogs/wifi-dialog';
import { VpnDialog } from './components/dialogs/vpn-dialog';
import { DiagnosticDialog } from './components/dialogs/diagnostic-dialog';
import { DiagnosticsCard } from './components/diagnostics-card';
import { DnsCard, type DnsInput } from './components/dns-card';
import type { DetailAction } from './components/interface-actions';
import { editableFile, InterfaceDetailCard, type DetailTab } from './components/interface-detail-card';
import type { InterfaceAction } from './components/interface-row-menu';
import { InterfacesCard } from './components/interfaces-card';
import { IpConfigCard, type IpSettings } from './components/ip-config-card';
import { NetworkStats } from './components/network-stats';
import { PendingBar } from './components/pending-bar';
import { RoutingCard } from './components/routing-card';
import { listed } from './net-format';
import { t as tr } from '@/lib/i18n';

type Dialog =
  | { kind: 'vlan' }
  | { kind: 'wifi'; name: string | null }
  | { kind: 'bluetooth' }
  | { kind: 'vpn' }
  | { kind: 'route' }
  | { kind: 'dns' }
  | { kind: 'diag'; tool: NetDiagTool }
  | { kind: 'file'; path: string }
  | { kind: 'terminal' }
  | { kind: 'confirm'; title: string; body: string; confirm: string; run: () => Promise<unknown> }
  | null;

/** My Server › Settings › Network (My-server-Settings-Network.png). */
export function NetworkView() {
  const router = useRouter();
  const { activeId, can, api: serverApi, invalidate } = useServerApi();
  const localManage = useMe().data?.permissions.includes('server:manage') ?? false;
  const canManage = localManage && can('network:manage');
  const net = useNetworkOverview();
  const bluetooth = useBluetoothOverview(false);
  const n = net.data;
  const rows = (n?.interfaces ?? []).filter(listed);
  const [picked, setPicked] = useState<string | null>(null);
  const name = picked && rows.some((r) => r.name === picked) ? picked : (n?.primary ?? rows[0]?.name ?? null);
  const iface = rows.find((r) => r.name === name);
  const cfg = useInterfaceConfig(name);
  const traffic = useInterfaceTraffic(name);
  const fb = useFeedback();
  const [tab, setTab] = useState<DetailTab>('overview');
  const [dialog, setDialog] = useState<Dialog>(null);
  const [busy, setBusy] = useState<DetailAction | 'config' | 'dns' | 'report' | 'pending' | null>(null);

  const setConfig = useSetInterfaceConfig();
  const setLink = useSetLinkState();
  const restart = useRestartInterface();
  const remove = useRemoveInterface();
  const delRoute = useDeleteRoute();
  const setDns = useSetDns();
  const revert = useRevertNetworkChange();
  const keep = useKeepNetworkChange();

  /** A change is live but undone unless this browser can still reach the server: prove it. */
  const confirmReach = (p: NetPending) => {
    fb.setNotice(tr('{summary} — applied; checking this browser can still reach the server…', { summary: p.summary }));
    void keep(p).then((r) => (r === 'kept' ? fb.setNotice(tr('{summary} — applied and kept.', { summary: p.summary })) : fb.setError(tr('{summary}: the server could not be reached afterwards, so the change was undone.', { summary: p.summary }))));
  };
  const pendingOrOk = (r: NetPending | { ok: true }, done: string) => ('id' in r ? confirmReach(r) : fb.setNotice(done));
  const act = <T,>(b: typeof busy, p: Promise<T>, then: (r: T) => void) => {
    setBusy(b);
    fb.setError(undefined);
    return fb
      .run(p)
      .then((r) => r !== undefined && then(r))
      .finally(() => setBusy(null));
  };
  const primaryWarn = (i: NetInterface) => (i.name === n?.primary ? ' This is the interface the default route uses — this page may lose its connection; the change is undone after two minutes if it does.' : '');

  const toggle = (i: NetInterface) => {
    if (!i.adminUp) return void act('toggle', setLink.mutateAsync({ name: i.name, up: true }), (r) => pendingOrOk(r, `${i.name} enabled.`));
    setDialog({ kind: 'confirm', title: tr('Disable {name}?', { name: i.name }), body: tr('The interface goes down until it is enabled again or the server restarts.{v1}', { v1: primaryWarn(i) }), confirm: tr('Disable'), run: () => setLink.mutateAsync({ name: i.name, up: false }).then((r) => pendingOrOk(r, `${i.name} disabled.`)) });
  };
  const doRestart = (i: NetInterface) => setDialog({ kind: 'confirm', title: tr('Restart {name}?', { name: i.name }), body: tr('The interface goes down and comes back up and renews its addresses.{v1}', { v1: primaryWarn(i) }), confirm: tr('Restart'), run: () => restart.mutateAsync({ name: i.name }).then(() => fb.setNotice(tr('{name} restarted.', { name: i.name }))) });
  const openConfig = () => {
    if (canManage && editableFile(cfg.data?.source)) setDialog({ kind: 'file', path: cfg.data!.source! });
    else setTab('configuration');
  };

  const onRow = (i: NetInterface, a: InterfaceAction) => {
    setPicked(i.name);
    if (a === 'details') return setTab('overview');
    if (a === 'configure') return setTab('configuration');
    if (a === 'enable' || a === 'disable') return toggle(i);
    if (a === 'restart') return doRestart(i);
    if (a === 'logs') return router.push(`/server/settings/logs?q=${encodeURIComponent(i.name)}`);
    if (a === 'wifi') return setDialog({ kind: 'wifi', name: i.name });
    setDialog({ kind: 'confirm', title: tr('Remove {name}?', { name: i.name }), body: tr("{name} is deleted and removed from the server's network configuration.{v2}", { name: i.name, v2: primaryWarn(i) }), confirm: tr('Remove'), run: () => remove.mutateAsync({ name: i.name }).then(confirmReach) });
  };
  const onDetail = (a: DetailAction) => {
    if (!iface) return;
    if (a === 'toggle') return toggle(iface);
    if (a === 'restart') return doRestart(iface);
    if (a === 'edit') return openConfig();
    if (a === 'logs') return router.push(`/server/settings/logs?q=${encodeURIComponent(iface.name)}`);
    if (a === 'terminal') return setDialog({ kind: 'terminal' });
    setTab('advanced');
  };
  const apply = (s: IpSettings) => {
    const { ipv4, ipv6 } = s;
    if (!name || ipv4.method === 'unknown' || ipv6.method === 'unknown') return fb.setError(tr('Choose how IPv4 and IPv6 are configured in IP Configuration first.'));
    void act('config', setConfig.mutateAsync({ ...s, name, ipv4: { ...ipv4, method: ipv4.method }, ipv6: { ...ipv6, method: ipv6.method } }), confirmReach);
  };
  const saveDns = (d: DnsInput, done: string) => void act('dns', setDns.mutateAsync(d), () => fb.setNotice(done));
  const configured = (n?.dns.servers ?? []).filter((s) => s.configured).map((s) => s.address);
  const copyRoute = (r: NetRoute) => {
    const cmd = `ip ${r.family === 6 ? '-6 ' : ''}route add ${r.destination}${r.gateway ? ` via ${r.gateway}` : ''}${r.dev ? ` dev ${r.dev}` : ''}${r.metric ? ` metric ${r.metric}` : ''}`;
    void navigator.clipboard?.writeText(cmd).then(() => fb.setNotice(tr('Copied: {cmd}', { cmd })));
  };
  const diagTarget = (t: NetDiagTool) => (t === 'interface' ? (name ?? '') : t === 'dns' ? (n?.dns.searchDomains[0] ?? '') : (n?.defaultRoute?.gateway ?? ''));

  return (
    <SettingsShell
      header={
        <SettingsHeader
          icon={Settings}
          crumb={tr('Network')}
          title={tr('Network Settings')}
          subtitle={tr('Configure network interfaces, IP settings, DNS, routing and network diagnostics.')}
          updatedAt={net.dataUpdatedAt || undefined}
          refreshing={net.isFetching}
          onRefresh={() => void invalidate([['server', 'network']])}
        />
      }
    >
      <div key={activeId}>
      <NetworkStats n={n} />
      {n?.pending && (
        <div className="mt-[0.5rem]">
          <PendingBar
            p={n.pending}
            busy={busy === 'pending'}
            onKeep={() =>
              void act(
                'pending',
                serverApi('/server/network/confirm', {
                  method: 'POST',
                  body: JSON.stringify({ id: n.pending!.id }),
                  targetResource: n.pending!.id,
                  remoteActionLabel: 'Confirm network change',
                }),
                () => fb.setNotice(tr('Change kept.')),
              )
            }
            onUndo={() => void act('pending', revert.mutateAsync({ id: n.pending!.id }), () => fb.setNotice(tr('Change undone.')))}
          />
        </div>
      )}
      {(fb.error || fb.notice || net.error) && (
        <div className="mt-[0.5rem]">
          <FeedbackBar error={fb.error ?? net.error?.message} notice={fb.notice} onDismiss={fb.dismiss} />
        </div>
      )}
      <div className="mt-[0.8rem] grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[35.8rem_minmax(0,1fr)] lg:grid-rows-[minmax(0,1fr)_13.25rem_12.1rem] gap-x-[0.8rem] gap-y-[0.5rem]">
        <InterfacesCard rows={rows} selected={name} canManage={canManage} refreshing={net.isFetching} onSelect={setPicked} onRefresh={() => void invalidate([['server', 'network']])} onAdd={() => setDialog({ kind: 'vlan' })} onAction={onRow} onWifi={(n?.interfaces ?? []).some((i) => i.kind === 'wifi') ? () => setDialog({ kind: 'wifi', name: null }) : undefined} onBluetooth={bluetooth.data?.adapter ? () => setDialog({ kind: 'bluetooth' }) : undefined} onVpn={() => setDialog({ kind: 'vpn' })} />
        <InterfaceDetailCard
          i={iface}
          cfg={cfg.data}
          dns={n?.dns}
          gateway={n?.routes.find((r) => r.family === 4 && r.destination === 'default' && r.dev === name)?.gateway ?? null}
          traffic={traffic.data ?? []}
          tab={tab}
          canManage={canManage}
          busy={busy === 'toggle' || busy === 'restart' ? busy : null}
          onTab={setTab}
          onAction={onDetail}
          onOpenFile={(path) => setDialog({ kind: 'file', path })}
          onSaveMtu={(mtu) => cfg.data && apply({ ipv4: cfg.data.ipv4, ipv6: cfg.data.ipv6, dns: cfg.data.dns, routes: cfg.data.routes, mtu })}
        />
        <IpConfigCard key={`${name}-${cfg.dataUpdatedAt}`} cfg={cfg.data} canManage={canManage} busy={busy === 'config'} onApply={apply} />
        <div className="lg:col-span-2 mt-[0.3rem] grid min-h-0 grid-cols-1 sm:grid-cols-2 lg:grid-cols-[23rem_22.6rem_minmax(0,1fr)] gap-[0.8rem]">
          <DnsCard dns={n?.dns} canManage={canManage} busy={busy === 'dns'} onAddServer={() => setDialog({ kind: 'dns' })} onSave={saveDns} />
          <RoutingCard
            routes={n?.routes ?? []}
            canManage={canManage}
            onAdd={() => setDialog({ kind: 'route' })}
            onCopy={copyRoute}
            onDelete={(r) => setDialog({ kind: 'confirm', title: tr('Delete route {destination}?', { destination: r.destination }), body: tr('Traffic for {destination} stops going {v2}.{v3}', { destination: r.destination, v2: r.gateway ? `via ${r.gateway}` : `out of ${r.dev}`, v3: r.destination === 'default' ? ' Without a default route the server loses internet access — the change is undone after two minutes unless this page can still reach it.' : '' }), confirm: tr('Delete'), run: () => delRoute.mutateAsync({ dev: r.dev ?? '', destination: r.destination, gateway: r.gateway, metric: r.metric, protocol: r.protocol }).then(confirmReach) })}
          />
          <DiagnosticsCard canManage={canManage} reporting={busy === 'report'} onRun={(tool) => setDialog({ kind: 'diag', tool })} onReport={() => void act('report', serverApi<{ text: string; name: string }>('/server/network/report'), (r) => (downloadText(r.name, r.text), fb.setNotice(tr('Network report downloaded.'))))} />
        </div>
      </div>

      {dialog?.kind === 'vlan' && <AddInterfaceDialog interfaces={n?.interfaces ?? []} primary={n?.primary ?? null} onAdded={confirmReach} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'wifi' && <WifiDialog initial={dialog.name} canManage={canManage} primary={n?.primary ?? null} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'bluetooth' && <BluetoothDialog canManage={canManage} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'vpn' && <VpnDialog canManage={canManage} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'route' && <AddRouteDialog interfaces={rows.filter((i) => !i.managedBy)} defaultDev={name} onAdded={confirmReach} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'dns' && <SimpleInputDialog title={tr('Add DNS Server')} subtitle={tr('Saved system-wide{v1}.', { v1: n ? ` (${n.dns.configPath})` : '' })} label={tr('Server address')} placeholder={tr('IPv4 or IPv6 address')} submit={tr('Add')} pending={tr('Adding…')} onSubmit={(v) => setDns.mutateAsync({ servers: [...configured, v], searchDomains: n?.dns.searchDomains ?? [], options: n?.dns.options ?? [] }).then(() => fb.setNotice(tr('Added DNS server {v}.', { v })))} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'diag' && <DiagnosticDialog tool={dialog.tool} defaultTarget={diagTarget(dialog.tool)} interfaces={rows} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'file' && <ConfigFileDialog path={dialog.path} onSaved={(m) => fb.setNotice(tr('{m} Apply it with Restart on the interface.', { m }))} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'terminal' && <ServerTerminal onClose={() => setDialog(null)} />}
      {dialog?.kind === 'confirm' && <ConfirmDialog title={dialog.title} body={dialog.body} confirm={dialog.confirm} onConfirm={dialog.run} onClose={() => setDialog(null)} />}
      </div>
    </SettingsShell>
  );
}
