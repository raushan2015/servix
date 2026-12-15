// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { PackageRepo, RepoKey } from '@servix/types';
import { Database, Edit, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Button, Panel, PanelHeader } from '@servix/ui';
import { ConfirmDialog } from '@/components/form/confirm-dialog';
import { SimpleInputDialog } from '@/components/form/simple-input-dialog';
import { useAddPpa } from '../api/actions/use-add-ppa';
import { useAddRepo } from '../api/actions/use-add-repo';
import { useAddRepoKey } from '../api/actions/use-add-repo-key';
import { useDeleteRepo } from '../api/actions/use-delete-repo';
import { useDeleteRepoKey } from '../api/actions/use-delete-repo-key';
import { useSetRepoEnabled } from '../api/actions/use-set-repo-enabled';
import { useUpdateRepo } from '../api/actions/use-update-repo';
import { useRepoKeys } from '../api/queries';
import type { CardProps } from '../card-props';
import { RepoDialog } from './repo-dialog';
import { RepoKeyDialog } from './repo-key-dialog';
import { t } from '@/lib/i18n';

type Tab = 'official' | 'ppa' | 'custom' | 'keys';
type Dialog = { kind: 'add' } | { kind: 'ppa' } | { kind: 'key' } | { kind: 'edit'; repo: PackageRepo } | { kind: 'delete'; repo: PackageRepo } | { kind: 'delete-key'; key: RepoKey } | null;

/** The package manager's real repositories and trusted signing keys. */
export function RepositoriesCard({ data, canManage, report, onTask }: CardProps) {
  const [tab, setTab] = useState<Tab>('official');
  const [dialog, setDialog] = useState<Dialog>(null);
  const keys = useRepoKeys(tab === 'keys');
  const add = useAddRepo();
  const update = useUpdateRepo();
  const del = useDeleteRepo();
  const enable = useSetRepoEnabled();
  const ppa = useAddPpa();
  const addKey = useAddRepoKey();
  const delKey = useDeleteRepoKey();
  const off = !canManage || !data.supported;
  const tool = data.toolName?.split(' ')[0] ?? 'package';

  const count = (...kinds: string[]) => data.repos.filter((r) => kinds.includes(r.kind)).length;
  const visible = data.repos.filter((r) => (tab === 'official' ? r.kind === 'official' || r.kind === 'security' : r.kind === tab));
  const icon = 'h-7 w-7 p-0';

  return (
    <Panel className="flex flex-col p-4">
      <PanelHeader
        title={
          <div className="flex items-center gap-2">
            <Database className="h-5 w-5 text-brand" />
            {t('Repositories')}
          </div>
        }
        action={
          <Button variant="primary" className="h-9 px-3" disabled={off} onClick={() => setDialog(tab === 'keys' ? { kind: 'key' } : tab === 'ppa' && data.ppa ? { kind: 'ppa' } : { kind: 'add' })}>
            <Plus className="mr-2 h-4 w-4" /> {tab === 'keys' ? t('Add Key') : tab === 'ppa' && data.ppa ? t('Add PPA') : t('Add Repository')}
          </Button>
        }
      />
      <p className="mt-1 text-[0.8rem] text-ink-2">{t('Manage {tool} repositories and package sources.', { tool })}</p>

      <div className="mt-4 flex border-b border-line">
        <TabButton active={tab === 'official'} onClick={() => setTab('official')}>{t('Official Repositories ({v1})', { v1: count('official', 'security') })}</TabButton>
        {(data.packageManager === 'apt' || count('ppa') > 0) && <TabButton active={tab === 'ppa'} onClick={() => setTab('ppa')}>{t('PPAs ({v1})', { v1: count('ppa') })}</TabButton>}
        <TabButton active={tab === 'custom'} onClick={() => setTab('custom')}>{t('Custom Repositories ({v1})', { v1: count('custom') })}</TabButton>
        <TabButton active={tab === 'keys'} onClick={() => setTab('keys')}>{t('Repository Keys')}</TabButton>
      </div>

      <div className="mt-4 max-h-[22rem] overflow-auto rounded-md border border-line">
        {tab !== 'keys' ? (
          <table className="w-full text-left text-sm">
            <thead className="bg-panel-hover text-ink-2">
              <tr>
                <th className="w-12 px-2 py-2 font-medium">#</th>
                <th className="px-2 py-2 font-medium">{t('Repository')}</th>
                <th className="px-2 py-2 font-medium">{t('Type')}</th>
                <th className="px-2 py-2 font-medium">{t('Status')}</th>
                <th className="px-2 py-2 font-medium">{t('Components')}</th>
                <th className="w-24 px-2 py-2 font-medium">{t('Actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {visible.map((repo, i) => (
                <tr key={repo.id}>
                  <td className="px-2 py-3 text-ink-2">{i + 1}</td>
                  <td className="max-w-[200px] px-2 py-3 text-ink" title={`${repo.url}\n${repo.file}`}>
                    <p className="truncate">{repo.name ?? repo.url}</p>
                    <p className="truncate text-xs text-ink-2">{repo.name ? repo.url : repo.suites.join(' ')}</p>
                  </td>
                  <td className="px-2 py-3 text-ink-2">{repo.type}</td>
                  <td className="px-2 py-3">
                    <button
                      type="button"
                      disabled={off || enable.isPending}
                      title={repo.enabled ? t('Click to disable') : t('Click to enable')}
                      onClick={() => void report(enable.mutateAsync({ id: repo.id, enabled: !repo.enabled }), t('{v1} {v2}. Check for updates to refresh the index.', { v1: repo.enabled ? 'Disabled' : 'Enabled', v2: repo.name ?? repo.url }))}
                      className={`inline-flex items-center gap-1 disabled:cursor-not-allowed ${repo.enabled ? 'text-green-500' : 'text-ink-2'}`}
                    >
                      <span className={`h-2 w-2 rounded-full ${repo.enabled ? 'bg-green-500' : 'bg-ink-2'}`} />
                      {repo.enabled ? t('Enabled') : t('Disabled')}
                    </button>
                  </td>
                  <td className="max-w-[150px] truncate px-2 py-3 text-ink-2">{repo.components.join(', ') || '-'}</td>
                  <td className="px-2 py-3">
                    <div className="flex gap-2">
                      <Button variant="outline" className={icon} title={t('Edit')} disabled={off} onClick={() => setDialog({ kind: 'edit', repo })}>
                        <Edit className="h-3.5 w-3.5" />
                      </Button>
                      <Button variant="outline" className={`${icon} text-red hover:bg-red/10 hover:text-red`} disabled={off || repo.system} title={repo.system ? t('Shipped by the distribution: disable it instead') : t('Delete')} onClick={() => setDialog({ kind: 'delete', repo })}>
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
              {visible.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-2 py-8 text-center text-ink-2">{t('No repositories found in this category.')}</td>
                </tr>
              )}
            </tbody>
          </table>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="bg-panel-hover text-ink-2">
              <tr>
                <th className="px-2 py-2 font-medium">{t('Key')}</th>
                <th className="px-2 py-2 font-medium">{t('Fingerprint')}</th>
                <th className="px-2 py-2 font-medium">{t('Expires')}</th>
                <th className="w-16 px-2 py-2 font-medium" />
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {(keys.data ?? []).map((k) => (
                <tr key={k.id}>
                  <td className="max-w-[240px] px-2 py-3 text-ink" title={k.source}>
                    <p className="truncate">{k.uids[0] ?? k.source}</p>
                    <p className="truncate text-xs text-ink-2">{k.source}</p>
                  </td>
                  <td className="px-2 py-3 font-mono text-xs text-ink-2">{k.fingerprint ? `…${k.fingerprint.slice(-16)}` : '—'}</td>
                  <td className="px-2 py-3 text-ink-2">{k.expires ? new Date(k.expires).toLocaleDateString() : t('Never')}</td>
                  <td className="px-2 py-3">
                    <Button variant="outline" className={`${icon} text-red hover:bg-red/10 hover:text-red`} disabled={off || !k.removable} title={k.removable ? t('Remove key') : t('Distribution key')} onClick={() => setDialog({ kind: 'delete-key', key: k })}>
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </td>
                </tr>
              ))}
              {!keys.data?.length && (
                <tr>
                  <td colSpan={4} className="px-2 py-8 text-center text-ink-2">{keys.isLoading ? t('Reading the keyrings…') : keys.error ? keys.error.message : t('No signing keys found.')}</td>
                </tr>
              )}
            </tbody>
          </table>
        )}
      </div>

      {dialog?.kind === 'add' && <RepoDialog pm={data.packageManager} onClose={() => setDialog(null)} onSave={(r) => add.mutateAsync(r).then(() => report(Promise.resolve(), t('Repository added. Check for updates to load its package list.')))} />}
      {dialog?.kind === 'edit' && <RepoDialog pm={data.packageManager} repo={dialog.repo} onClose={() => setDialog(null)} onSave={(r) => update.mutateAsync({ ...r, id: dialog.repo.id }).then(() => report(Promise.resolve(), t('Repository saved.')))} />}
      {dialog?.kind === 'key' && <RepoKeyDialog onClose={() => setDialog(null)} onSave={(k) => addKey.mutateAsync(k).then((r) => report(Promise.resolve(), r.path ? t('Key saved to {path} — use that path as the repository’s signing key.', { path: r.path }) : t('Key trusted.')))} />}
      {dialog?.kind === 'ppa' && (
        <SimpleInputDialog
          title={t('Add PPA')}
          label={t('PPA')}
          placeholder={t('ppa:owner/name')}
          submit={t('Add PPA')}
          pending={t('Starting…')}
          onClose={() => setDialog(null)}
          onSubmit={(v) => ppa.mutateAsync({ ppa: v.trim() }).then(onTask)}
        />
      )}
      {dialog?.kind === 'delete' && (
        <ConfirmDialog
          title={t('Delete repository')}
          body={
            <>
              {t('Remove')} <b className="text-white">{dialog.repo.name ?? dialog.repo.url}</b> {t('from')} {dialog.repo.file}{t('? Packages already installed from it stay, but will no longer be updated.')}
            </>
          }
          confirm={t('Delete Repository')}
          onClose={() => setDialog(null)}
          onConfirm={() => del.mutateAsync({ id: dialog.repo.id }).then(() => report(Promise.resolve(), t('Repository removed.')))}
        />
      )}
      {dialog?.kind === 'delete-key' && (
        <ConfirmDialog
          title={t('Remove signing key')}
          body={<>{t('Stop trusting')} <b className="text-white">{dialog.key.uids[0] ?? dialog.key.source}</b>{t('? Repositories signed with it will fail to verify.')}</>}
          confirm={t('Remove Key')}
          onClose={() => setDialog(null)}
          onConfirm={() => delKey.mutateAsync({ id: dialog.key.id }).then(() => report(Promise.resolve(), t('Key removed.')))}
        />
      )}
    </Panel>
  );
}

function TabButton({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" className={`border-b-2 px-2 py-2 text-sm font-medium transition-colors ${active ? 'border-brand text-brand' : 'border-transparent text-ink-2 hover:text-ink'}`} onClick={onClick}>
      {children}
    </button>
  );
}
