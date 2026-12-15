// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { SmbConnection, SmbGroup, SmbShare, SmbUser } from '@servix/types';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ConfirmDialog } from '@/components/form/confirm-dialog';
import { useActiveServer } from '@/features/connect/active-server-context';
import { RemoteReadOnlyBanner } from '@/features/connect/components/remote-banner';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useDeleteShare } from './api/actions/use-delete-share';
import { useDeleteSmbGroup } from './api/actions/use-delete-smb-group';
import { useDeleteSmbUser } from './api/actions/use-delete-smb-user';
import { useDisconnectSession } from './api/actions/use-disconnect-session';
import { useFixSharePermissions } from './api/actions/use-fix-share-permissions';
import { useSetShareEnabled } from './api/actions/use-set-share-enabled';
import { useSmbService } from './api/actions/use-smb-service';
import { useUpdateShare } from './api/actions/use-update-share';
import { useUpdateSmbUser } from './api/actions/use-update-smb-user';
import { useShareAccess, useShareStorage, useSmbActivity, useSmbConnections, useSmbGroups, useSmbLogs, useSmbSettings, useSmbShares, useSmbSummary, useSmbUsers } from './api/queries';
import { AccessSummaryCard } from './components/access-summary-card';
import { ActiveConnectionsCard } from './components/active-connections-card';
import { GroupDialog } from './components/dialogs/group-dialog';
import { ImportConfigDialog } from './components/dialogs/import-config-dialog';
import { ActivityDialog, ConnectionsDialog } from './components/dialogs/list-dialogs';
import { ShareDialog } from './components/dialogs/share-dialog';
import { UserDialog } from './components/dialogs/user-dialog';
import { RecentActivityCard } from './components/recent-activity-card';
import { SambaMissing } from './components/samba-missing';
import { ShareDetailCard } from './components/share-detail-card';
import { ShareSettingsCard, type SettingKey } from './components/share-settings-card';
import { SharesGrid } from './components/shares-grid';
import { SharesTable, type ShareAction } from './components/shares-table';
import { SmbHeader } from './components/smb-header';
import { SmbQuickActions, type SmbQuick } from './components/smb-quick-actions';
import { SmbStats } from './components/smb-stats';
import { SmbTabs, type SmbFilter, type SmbTab } from './components/smb-tabs';
import { StorageUsageCard } from './components/storage-usage-card';
import { AccessTab } from './components/tabs/access-tab';
import { GroupsTab } from './components/tabs/groups-tab';
import { LogsTab } from './components/tabs/logs-tab';
import { PermissionsTab } from './components/tabs/permissions-tab';
import { SettingsTab } from './components/tabs/settings-tab';
import { UsersTab } from './components/tabs/users-tab';
import { t as tr } from '@/lib/i18n';

type Dialog =
  | { kind: 'share'; share?: SmbShare }
  | { kind: 'user'; user?: SmbUser }
  | { kind: 'group'; group?: SmbGroup }
  | { kind: 'import' }
  | { kind: 'connections' }
  | { kind: 'activity' }
  | { kind: 'confirm'; title: string; body: string; confirm: string; option?: string; run: (opt: boolean) => Promise<unknown> }
  | null;

const TAB_IDS: SmbTab[] = ['shares', 'users', 'groups', 'permissions', 'access', 'settings', 'logs'];

/** My-server-SMB-Shares.png — ?share= is the selected share, ?tab= the page tab. */
export function SmbView() {
  const { activeId, isRemote } = useActiveServer();
  return <SmbViewContent key={activeId} activeId={activeId} isRemote={isRemote} />;
}

function SmbViewContent({ activeId, isRemote }: { activeId: string; isRemote: boolean }) {
  const { activeServer } = useActiveServer();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const summary = useSmbSummary();
  const on = !!summary.data?.service.installed;
  const shares = useSmbShares(on);
  const connections = useSmbConnections(on);
  const users = useSmbUsers(on);
  const groups = useSmbGroups(on);
  const activity = useSmbActivity(on, 50);
  const tabParam = params.get('tab') as SmbTab | null;
  const tab: SmbTab = tabParam && TAB_IDS.includes(tabParam) ? tabParam : 'shares';
  const logs = useSmbLogs(on && tab === 'logs');
  const settings = useSmbSettings(on && (tab === 'settings' || tab === 'access'));
  const all = shares.data ?? [];
  const share = all.find((s) => s.name === params.get('share')) ?? all[0] ?? null;
  const access = useShareAccess(share?.name ?? null);
  const storage = useShareStorage(share?.name ?? null);
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<SmbFilter>('');
  const [view, setView] = useState<'list' | 'grid'>('list');
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [dialog, setDialog] = useState<Dialog>(null);
  const [error, setError] = useState<string>();
  const [notice, setNotice] = useState<string>();

  const enable = useSetShareEnabled();
  const update = useUpdateShare();
  const del = useDeleteShare();
  const fix = useFixSharePermissions();
  const disconnect = useDisconnectSession();
  const updateUser = useUpdateSmbUser();
  const delUser = useDeleteSmbUser();
  const delGroup = useDeleteSmbGroup();
  const service = useSmbService();

  const nav = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) {
      if (v == null) next.delete(k);
      else next.set(k, v);
    }
    router.replace(`${pathname}?${next}`, { scroll: false });
  };
  const run = (p: Promise<unknown>, done?: string) =>
    p.then(
      () => done && setNotice(done),
      (e: unknown) => e instanceof Error && e.message !== 'Cancelled' && setError(e.message),
    );

  // ?action=create|import|logs|files (sidebar Quick Actions) — once, then out of the URL.
  const intent = params.get('action');
  const [handled, setHandled] = useState<string | null>(null);
  if (intent && intent !== handled && summary.data) {
    setHandled(intent);
    if (intent === 'create' && on) setDialog({ kind: 'share' });
    if (intent === 'import' && on) setDialog({ kind: 'import' });
  } else if (!intent && handled) setHandled(null);
  useEffect(() => {
    if (!intent || !summary.data) return;
    const next = new URLSearchParams(params);
    next.delete('action');
    if (intent === 'logs') next.set('tab', 'logs');
    if (intent === 'files') {
      router.push(`/server/files?path=${encodeURIComponent(share?.path ?? '/mnt')}`);
      return;
    }
    router.replace(`${pathname}?${next}`, { scroll: false });
  }, [intent, summary.data, params, pathname, router, share?.path]);

  const host = isRemote ? activeServer.name : (typeof window === 'undefined' ? 'server' : window.location.hostname);
  const openShare = (s: SmbShare) => {
    // smb:// opens Finder/Files; Windows users paste the \\host\share path (copied too).
    void navigator.clipboard?.writeText(`\\\\${host}\\${s.name}`).catch(() => undefined);
    window.open(`smb://${host}/${encodeURIComponent(s.name)}`, '_blank');
    setNotice(`Opening smb://${host}/${s.name} — the Windows path \\\\${host}\\${s.name} is on your clipboard.`);
  };
  const exportConfig = async () => {
    try {
      const { text } = await serverAwareApi<{ text: string }>(activeId, '/server/smb/config');
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
      a.download = 'smb.conf';
      a.click();
      URL.revokeObjectURL(a.href);
    } catch (e) {
      setError(e instanceof Error ? e.message : tr('Export failed'));
    }
  };

  const onShare = (s: SmbShare, a: ShareAction) => {
    if (a === 'open') return openShare(s);
    if (a === 'edit') return setDialog({ kind: 'share', share: s });
    if (a === 'browse') return router.push(`/server/files?path=${encodeURIComponent(s.path)}`);
    if (a === 'copy') return void navigator.clipboard?.writeText(`\\\\${host}\\${s.name}`).then(() => setNotice(`Copied \\\\${host}\\${s.name}`));
    if (a === 'toggle') return void run(enable.mutateAsync({ name: s.name, enabled: !s.enabled }), `${s.name} ${s.enabled ? 'disabled' : 'enabled'}.`);
    if (a === 'permissions') return void run(fix.mutateAsync({ name: s.name }).then((r) => setNotice(`${s.name}: ${r.result}`)));
    if (a === 'delete')
      return setDialog({
        kind: 'confirm',
        title: tr('Delete share {name}?', { name: s.name }),
        body: tr('{path} is no longer shared. The folder and its files stay on the server.', { path: s.path }),
        confirm: tr('Delete Share'),
        run: async () => {
          await del.mutateAsync({ name: s.name });
          nav({ share: null });
        },
      });
  };

  const onToggle = (k: SettingKey, value: boolean) => {
    if (!share) return;
    let grants = share.grants;
    if (k === 'guest') {
      grants = value ? [...grants.filter((g) => g.kind !== 'everyone'), { kind: 'everyone', name: '', level: 'read' }] : grants.filter((g) => g.kind !== 'everyone');
      if (!grants.some((g) => g.level !== 'none')) return setError(tr('Give someone else access before turning guest access off.'));
    }
    if (k === 'readOnly') grants = grants.map((g) => (value ? (g.level === 'write' || g.level === 'full' ? { ...g, level: 'read' } : g) : g.level === 'read' && (g.kind === 'everyone' || g.kind === 'users' || grants.length === 1) ? { ...g, level: 'write' } : g));
    void run(
      update.mutateAsync({
        ...share,
        grants,
        browseable: k === 'browseable' ? value : share.browseable,
        hideUnreadable: k === 'hide' ? value : share.hideUnreadable,
        recycleBin: k === 'recycle' ? value : share.recycleBin,
        applyPermissions: false,
      }),
    );
  };

  const onQuick = (a: SmbQuick) => {
    if (a === 'share') return setDialog({ kind: 'share' });
    if (a === 'user') return setDialog({ kind: 'user' });
    if (a === 'group') return setDialog({ kind: 'group' });
    if (a === 'import') return setDialog({ kind: 'import' });
    if (a === 'export') return void exportConfig();
    if (a === 'files') return router.push(`/server/files?path=${encodeURIComponent(share?.path ?? '/mnt')}`);
  };

  const askDisconnect = (c: SmbConnection) =>
    setDialog({
      kind: 'confirm',
      title: tr('Disconnect {user}?', { user: c.user }),
      body: tr('{user} on {ip} loses the connection{v3}. Their computer may reconnect on its own.', { user: c.user, ip: c.ip, v3: c.openFiles ? ` and ${c.openFiles} open file${c.openFiles === 1 ? '' : 's'}` : '' }),
      confirm: tr('Disconnect'),
      run: () => disconnect.mutateAsync({ pid: c.pid }),
    });

  const term = q.trim().toLowerCase();
  const visible = all.filter(
    (s) =>
      (!term || `${s.name} ${s.path} ${s.comment}`.toLowerCase().includes(term)) &&
      (filter === '' || (filter === 'active' && s.enabled) || (filter === 'disabled' && !s.enabled) || (filter === 'guest' && s.guestOk) || (filter === 'connected' && s.connections > 0)),
  );
  const d = dialog;
  const close = () => setDialog(null);
  const svc = summary.data?.service;

  return (
    <section className="lg:col-span-2 lg:col-start-2 lg:row-start-1 flex min-h-0 flex-col pt-[0.3rem]">
      <RemoteReadOnlyBanner />
      <SmbHeader
        summary={summary.data}
        onCreate={() => setDialog({ kind: 'share' })}
        onService={() => (on ? nav({ tab: 'settings' }) : undefined)}
      />
      <div className="mt-[0.75rem]">
        <SmbStats s={summary.data} />
      </div>
      {(error || notice) && (
        <p role={error ? 'alert' : 'status'} className={`mt-[0.5rem] flex justify-between rounded-[0.4rem] border px-[0.8rem] py-[0.3rem] text-[0.8rem] ${error ? 'border-red/30 bg-red/10 text-red' : 'border-brand/30 bg-brand/10 text-link'}`}>
          {error ?? notice}
          <button
            type="button"
            onClick={() => {
              setError(undefined);
              setNotice(undefined);
            }}
            className="text-ink-2"
          >
            {tr('Dismiss')}
          </button>
        </p>
      )}
      {svc && !svc.installed ? (
        <div className="mt-[0.75rem] flex min-h-0 flex-1">
          <SambaMissing service={svc} />
        </div>
      ) : (
        <>
          {svc && !svc.running && (
            <p className="mt-[0.5rem] flex items-center justify-between rounded-[0.4rem] border border-amber/40 bg-amber/10 px-[0.8rem] py-[0.35rem] text-[0.82rem] text-amber">
              {tr('Samba is installed but not running — nothing is shared right now.')}
              <button type="button" disabled={service.isPending} onClick={() => void run(service.mutateAsync({ action: 'start' }), 'Samba started.')} className="rounded-[0.3rem] border border-amber/50 px-[0.7rem] py-[0.1rem] hover:bg-amber/15">
                {service.isPending ? tr('Starting…') : tr('Start Samba')}
              </button>
            </p>
          )}
          <div className="mt-[0.75rem]">
            <SmbTabs tab={tab} onTab={(t) => nav({ tab: t === 'shares' ? null : t })} q={q} onQ={setQ} view={view} onView={setView} filter={filter} onFilter={setFilter} />
          </div>
          <div className="mt-[0.75rem] grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[minmax(0,1fr)_24.2rem] gap-[0.75rem]">
            <div className="grid min-h-0 lg:grid-rows-[minmax(0,1fr)_17.9rem] gap-[0.75rem]">
              <section className="flex min-h-0 flex-col rounded-card border border-line bg-panel pt-[0.75rem]">
                {tab === 'shares' && (
                  <>
                    <header className="flex items-center px-[0.95rem] pb-[0.55rem]">
                      <h2 className="text-[1.05rem] font-semibold text-white">{tr('SMB Shares ({length})', { length: all.length })}</h2>
                      {checked.size > 0 && (
                        <span className="ml-auto flex items-center gap-[0.5rem] text-[0.8rem] text-ink">
                          {checked.size} {tr('selected')}
                          {(['Enable', 'Disable'] as const).map((verb) => (
                            <button
                              key={verb}
                              type="button"
                              onClick={() => {
                                const names = [...checked];
                                void run(
                                  names.reduce((p, name) => p.then(() => enable.mutateAsync({ name, enabled: verb === 'Enable' })), Promise.resolve<unknown>(undefined)),
                                  `${names.length} share${names.length === 1 ? '' : 's'} ${verb.toLowerCase()}d.`,
                                ).then(() => setChecked(new Set()));
                              }}
                              className="rounded-[0.3rem] border border-line-strong px-[0.6rem] py-[0.1rem] hover:border-brand/60"
                            >
                              {verb}
                            </button>
                          ))}
                        </span>
                      )}
                    </header>
                    {view === 'list' ? (
                      <SharesTable
                        shares={visible}
                        selected={share?.name ?? null}
                        checked={checked}
                        loading={shares.isLoading}
                        onCheck={(names, v) =>
                          setChecked((c) => {
                            const n = new Set(c);
                            for (const x of names) {
                              if (v) n.add(x);
                              else n.delete(x);
                            }
                            return n;
                          })
                        }
                        onSelect={(name) => nav({ share: name })}
                        onAction={onShare}
                      />
                    ) : (
                      <SharesGrid shares={visible} selected={share?.name ?? null} onSelect={(name) => nav({ share: name })} />
                    )}
                  </>
                )}
                {tab === 'users' && (
                  <UsersTab
                    users={users.data ?? []}
                    loading={users.isLoading}
                    onAdd={() => setDialog({ kind: 'user' })}
                    onEdit={(u) => setDialog({ kind: 'user', user: u })}
                    onToggle={(u) => void run(updateUser.mutateAsync({ name: u.name, enabled: !u.enabled }), `${u.name} ${u.enabled ? 'disabled' : 'enabled'}.`)}
                    onDelete={(u) =>
                      setDialog({
                        kind: 'confirm',
                        title: tr('Delete user {name}?', { name: u.name }),
                        body: tr('{name} can no longer sign in to shares. Their files stay.', { name: u.name }),
                        confirm: tr('Delete User'),
                        option: 'Also remove the system account Servix created for them',
                        run: (removeAccount) => delUser.mutateAsync({ name: u.name, removeAccount }),
                      })
                    }
                  />
                )}
                {tab === 'groups' && (
                  <GroupsTab
                    groups={groups.data ?? []}
                    shares={all}
                    loading={groups.isLoading}
                    onAdd={() => setDialog({ kind: 'group' })}
                    onEdit={(g) => setDialog({ kind: 'group', group: g })}
                    onDelete={(g) => setDialog({ kind: 'confirm', title: tr('Delete group {name}?', { name: g.name }), body: tr('Shares that name this group lose that access line.'), confirm: tr('Delete Group'), run: () => delGroup.mutateAsync({ name: g.name }) })}
                  />
                )}
                {tab === 'permissions' && <PermissionsTab shares={all} selected={share} users={users.data ?? []} groups={groups.data ?? []} onSelect={(name) => nav({ share: name })} />}
                {tab === 'access' && <AccessTab settings={settings.data} shares={all} onEditShare={(s) => setDialog({ kind: 'share', share: s })} />}
                {tab === 'settings' && svc && <SettingsTab settings={settings.data} service={svc} onExport={() => void exportConfig()} onImport={() => setDialog({ kind: 'import' })} />}
                {tab === 'logs' && <LogsTab lines={logs.data?.lines ?? []} loading={logs.isLoading} />}
              </section>
              <div className="grid min-h-0 grid-cols-1 lg:grid-cols-[22.2rem_minmax(0,1fr)] lg:grid-rows-[9.7rem_minmax(0,1fr)] gap-[0.75rem]">
                <StorageUsageCard storage={storage.data} />
                <ActiveConnectionsCard connections={connections.data ?? []} onDisconnect={askDisconnect} onViewAll={() => setDialog({ kind: 'connections' })} />
                <SmbQuickActions onAction={onQuick} />
                <RecentActivityCard items={activity.data ?? []} onViewAll={() => setDialog({ kind: 'activity' })} />
              </div>
            </div>
            <div className="grid min-h-0 lg:grid-rows-[18.2rem_minmax(0,1fr)_10.6rem] gap-[0.75rem]">
              <ShareDetailCard share={share} onAction={onShare} onExpand={() => share && setDialog({ kind: 'share', share })} />
              <ShareSettingsCard share={share} busy={update.isPending} onToggle={onToggle} onEdit={() => share && setDialog({ kind: 'share', share })} />
              <AccessSummaryCard summary={access.data} onManage={() => nav({ tab: 'permissions' })} />
            </div>
          </div>
        </>
      )}

      {d?.kind === 'share' && <ShareDialog share={d.share} users={users.data ?? []} groups={groups.data ?? []} onClose={close} />}
      {d?.kind === 'user' && <UserDialog user={d.user} groups={groups.data ?? []} onClose={close} />}
      {d?.kind === 'group' && <GroupDialog group={d.group} users={users.data ?? []} onClose={close} />}
      {d?.kind === 'import' && <ImportConfigDialog onClose={close} />}
      {d?.kind === 'connections' && <ConnectionsDialog connections={connections.data ?? []} onDisconnect={askDisconnect} onClose={close} />}
      {d?.kind === 'activity' && <ActivityDialog items={activity.data ?? []} onClose={close} />}
      {d?.kind === 'confirm' && <ConfirmDialog title={d.title} body={d.body} confirm={d.confirm} option={d.option} onConfirm={d.run} onClose={close} />}
    </section>
  );
}
