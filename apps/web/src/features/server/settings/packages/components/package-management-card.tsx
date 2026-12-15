// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { DownloadCloud, Package, Search } from 'lucide-react';
import { useState } from 'react';
import { Button, Panel, PanelHeader } from '@servix/ui';
import { dateTime } from '../../settings-format';
import { useInstallPackages } from '../api/actions/use-install-packages';
import { useRemovePackages } from '../api/actions/use-remove-packages';
import { useUpgradePackages } from '../api/actions/use-upgrade-packages';
import { useInstalledPackages, usePackageSearch, useUpgradablePackages } from '../api/queries';
import type { CardProps } from '../card-props';
import { PackageHistoryDialog } from './package-history-dialog';
import { RemovePackageDialog } from './remove-package-dialog';
import { t as tr } from '@/lib/i18n';

type Tab = 'search' | 'installed' | 'upgrade' | 'remove';
const PAGE = 50;
const TERM = /^[A-Za-z0-9+._-]{2,64}$/;

/** Search the repositories, install, upgrade and remove packages with the host's own package manager. */
export function PackageManagementCard({ data, canManage, report, onTask }: CardProps) {
  const [tab, setTab] = useState<Tab>('search');
  const [text, setText] = useState('');
  const [query, setQuery] = useState('');
  const [shown, setShown] = useState(PAGE);
  const [removing, setRemoving] = useState<string | null>(null);
  const [history, setHistory] = useState(false);

  const search = usePackageSearch(tab === 'search' ? query : '');
  const installed = useInstalledPackages(tab === 'installed' || tab === 'remove');
  const upgradable = useUpgradablePackages(tab === 'upgrade');
  const install = useInstallPackages();
  const remove = useRemovePackages();
  const upgrade = useUpgradePackages();
  const off = !canManage || !data.supported;
  const start = (p: Promise<Parameters<typeof onTask>[0]>) => void report(p).then((t) => t && onTask(t));
  const needle = text.trim().toLowerCase();
  const pick = (t: Tab) => {
    setTab(t);
    setShown(PAGE);
  };

  const filteredInstalled = (installed.data ?? []).filter((p) => !needle || p.name.toLowerCase().includes(needle));
  const filteredUpgradable = (upgradable.data ?? []).filter((p) => !needle || p.name.toLowerCase().includes(needle));
  const row = 'flex items-center justify-between gap-3 border-b border-line px-3 py-2 last:border-b-0';
  const small = 'h-7 shrink-0 px-3 text-xs';
  const more = (total: number) =>
    total > shown && (
      <button type="button" onClick={() => setShown((n) => n + PAGE)} className="w-full py-2 text-center text-xs text-brand hover:underline">
        {tr('Show more (')}{total - shown} {tr('left)')}
      </button>
    );
  const empty = (msg: string) => <p className="px-3 py-6 text-center text-sm text-ink-2">{msg}</p>;

  return (
    <Panel className="flex flex-col p-4">
      <PanelHeader
        title={
          <div className="flex items-center gap-2">
            <Package className="h-5 w-5 text-brand" />
            {tr('Package Management')}
          </div>
        }
      />
      <p className="mt-1 text-[0.8rem] text-ink-2">{tr('Install, remove and manage packages.')}</p>

      <div className="mt-4 flex rounded-md bg-panel-hover p-1">
        <TabButton active={tab === 'search'} onClick={() => pick('search')}>{tr('Search & Install')}</TabButton>
        <TabButton active={tab === 'installed'} onClick={() => pick('installed')}>{tr('Installed Packages')}</TabButton>
        <TabButton active={tab === 'upgrade'} onClick={() => pick('upgrade')}>{tr('Upgrade')}</TabButton>
        <TabButton active={tab === 'remove'} onClick={() => pick('remove')}>{tr('Remove')}</TabButton>
      </div>

      <form
        className="mt-4 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (tab === 'search') setQuery(text.trim());
        }}
      >
        <div className="relative flex-1">
          <Search className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ink-2" />
          <input
            type="text"
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setShown(PAGE);
            }}
            placeholder={tab === 'search' ? tr('Search for packages (e.g. nginx, docker, python3...)') : tr('Filter by name…')}
            className="w-full rounded-md border border-line bg-transparent py-2 pr-4 pl-9 text-sm outline-none focus:border-brand"
          />
        </div>
        {tab === 'search' && (
          <Button variant="primary" type="submit" className="h-9 px-3" disabled={!data.supported || !TERM.test(text.trim()) || search.isFetching}>
            <Search className="mr-2 h-4 w-4" /> {search.isFetching ? tr('Searching…') : tr('Search')}
          </Button>
        )}
        {tab === 'upgrade' && (
          <Button variant="primary" className="h-9 px-3" disabled={off || !upgradable.data?.length || upgrade.isPending} onClick={() => start(upgrade.mutateAsync({ names: [] }))}>
            {tr('Upgrade All')}
          </Button>
        )}
      </form>
      {tab === 'search' && !!text.trim() && !TERM.test(text.trim()) && <p className="mt-1 text-xs text-ink-2">{tr('Use 2–64 letters, digits or + . _ -')}</p>}

      {tab === 'search' && query && (
        <div className="mt-4 max-h-[20rem] overflow-y-auto rounded-md border border-line">
          {search.error ? empty(search.error.message) : search.isLoading ? empty(tr('Searching the repositories…')) : !search.data?.length ? empty(tr('Nothing matches “{query}”.', { query })) : null}
          {search.data?.slice(0, shown).map((p) => (
            <div key={p.name} className={row}>
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-ink">
                  {p.name} <span className="font-mono text-xs font-normal text-ink-2">{p.version}</span>
                </p>
                <p className="truncate text-xs text-ink-2">{p.summary}</p>
              </div>
              <Button variant={p.installed ? 'outline' : 'primary'} className={small} disabled={off || p.installed || install.isPending} onClick={() => start(install.mutateAsync({ names: [p.name] }))}>
                {p.installed ? tr('Installed') : tr('Install')}
              </Button>
            </div>
          ))}
          {more(search.data?.length ?? 0)}
        </div>
      )}

      {(tab === 'installed' || tab === 'remove') && (
        <div className="mt-4 max-h-[26rem] overflow-y-auto rounded-md border border-line">
          {installed.error ? empty(installed.error.message) : installed.isLoading ? empty(tr('Reading the package database…')) : !filteredInstalled.length ? empty(tr('No installed package matches.')) : null}
          {filteredInstalled.slice(0, shown).map((p) => (
            <div key={p.name} className={row}>
              <p className="min-w-0 truncate text-sm text-ink">
                {p.name} <span className="font-mono text-xs text-ink-2">{p.version}</span>
              </p>
              {tab === 'remove' && (
                <Button variant="outline" className={`${small} text-red hover:bg-red/10`} disabled={off} onClick={() => setRemoving(p.name)}>
                  {tr('Remove')}
                </Button>
              )}
            </div>
          ))}
          {more(filteredInstalled.length)}
        </div>
      )}

      {tab === 'upgrade' && (
        <div className="mt-4 max-h-[26rem] overflow-y-auto rounded-md border border-line">
          {upgradable.error ? empty(upgradable.error.message) : upgradable.isLoading ? empty(tr('Asking the package manager…')) : !filteredUpgradable.length ? empty(tr('Every package is up to date.')) : null}
          {filteredUpgradable.slice(0, shown).map((p) => (
            <div key={p.name} className={row}>
              <p className="min-w-0 truncate text-sm text-ink">
                {p.name}{' '}
                <span className="font-mono text-xs text-ink-2">
                  {p.from ?? '?'} → {p.to}
                </span>
                {p.security && <span className="ml-2 text-xs text-red">{tr('security')}</span>}
              </p>
              <Button variant="outline" className={small} disabled={off || upgrade.isPending} onClick={() => start(upgrade.mutateAsync({ names: [p.name] }))}>
                {tr('Upgrade')}
              </Button>
            </div>
          ))}
          {more(filteredUpgradable.length)}
        </div>
      )}

      {tab === 'search' && (
        <div className="mt-6">
          <h4 className="text-sm font-semibold text-ink">{tr('Popular Packages')}</h4>
          <div className="mt-3 grid grid-cols-2 gap-3 xl:grid-cols-3">
            {Object.entries(data.popular).map(([pkg, version]) => (
              <div key={pkg} className="flex items-center justify-between gap-2 rounded-md border border-line p-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-ink">{pkg}</p>
                  <p className="truncate text-xs text-ink-2">{version ?? tr('Available')}</p>
                </div>
                <Button variant={version ? 'outline' : 'primary'} className={small} disabled={off || !!version || install.isPending} onClick={() => start(install.mutateAsync({ names: [pkg] }))}>
                  {version ? tr('Installed') : tr('Install')}
                </Button>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="mt-6">
        <div className="flex items-center justify-between">
          <h4 className="text-sm font-semibold text-ink">{tr('Recent Package Operations')}</h4>
          <Button variant="ghost" className="h-7 px-2 text-xs" onClick={() => setHistory(true)}>
            {tr('View History')}
          </Button>
        </div>
        <div className="mt-3 overflow-hidden rounded-md border border-line">
          <table className="w-full text-left text-sm">
            <thead className="bg-panel-hover text-ink-2">
              <tr>
                <th className="px-4 py-2 font-medium">{tr('Action')}</th>
                <th className="px-4 py-2 font-medium">{tr('Package')}</th>
                <th className="px-4 py-2 font-medium">{tr('Version')}</th>
                <th className="px-4 py-2 font-medium">{tr('Status')}</th>
                <th className="px-4 py-2 font-medium">{tr('Date')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {data.history.slice(0, 4).map((op, i) => (
                <tr key={i}>
                  <td className="flex items-center gap-2 px-4 py-2 text-ink capitalize">
                    <DownloadCloud className="h-4 w-4 text-ink-2" /> {op.action}
                  </td>
                  <td className="px-4 py-2 text-ink">{op.package}</td>
                  <td className="px-4 py-2 text-ink-2">{op.version ?? '-'}</td>
                  <td className="px-4 py-2">
                    <span className={`inline-flex items-center gap-1 ${op.ok ? 'text-green-500' : 'text-red'}`}>
                      <span className={`h-2 w-2 rounded-full ${op.ok ? 'bg-green-500' : 'bg-red'}`} />
                      {op.ok ? tr('Success') : tr('Failed')}
                    </span>
                  </td>
                  <td className="px-4 py-2 text-ink-2">{dateTime(op.at)}</td>
                </tr>
              ))}
              {data.history.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-ink-2">{tr('No recent operations')}</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {history && <PackageHistoryDialog history={data.history} onClose={() => setHistory(false)} />}
      {removing && (
        <RemovePackageDialog
          name={removing}
          onClose={() => setRemoving(null)}
          onRemove={(purge) => {
            const name = removing;
            setRemoving(null);
            start(remove.mutateAsync({ names: [name], purge }));
          }}
        />
      )}
    </Panel>
  );
}

function TabButton({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" className={`flex-1 rounded-sm py-1.5 text-sm font-medium transition-colors ${active ? 'bg-brand text-white' : 'text-ink-2 hover:text-ink'}`} onClick={onClick}>
      {children}
    </button>
  );
}
