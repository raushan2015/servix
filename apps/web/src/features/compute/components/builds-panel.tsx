// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { GitBranch } from 'lucide-react';
import { t } from '@/lib/i18n';
import { advice, buildStatus } from '../build-status';
import { useBuildSetup } from '../use-build-setup';

const button = 'rounded-md border border-line-strong bg-field px-3 py-2 font-medium text-ink hover:border-brand disabled:opacity-50';
const primary = 'rounded-md bg-brand px-4 py-2 font-semibold text-white disabled:opacity-50';

export function BuildsPanel() {
  const { view, open, setOpen, projects, list, selected, select, toggle, submit, save, failed } = useBuildSetup();
  if (!view) return <p className="text-muted">{failed ? t('GitHub builds unavailable') : t('Loading…')}</p>;
  const enabled = view.settings.enabled;
  return (
    <section className="space-y-3 rounded-card border border-line bg-panel p-4 text-[0.9rem] text-ink-2">
      <div className="flex flex-wrap items-center gap-3">
        <GitBranch className="size-5 text-ink" />
        <h2 className="mr-auto text-[1.05rem] font-semibold text-ink">{t('GitHub builds')}</h2>
        <span role="status" className={view.issue ? 'text-amber' : enabled ? 'text-green' : 'text-muted'}>{t(buildStatus(view))}</span>
      </div>
      <p>{t('Run GitHub checks on this server. Servix adjusts speed to keep your apps responsive.')}</p>
      {enabled && <p className="break-all">{view.repository ?? (view.settings.repositories.length === 1 ? t('1 project selected') : t('{count} projects selected', { count: view.settings.repositories.length }))}
        {view.lastChecked && ' · ' + t('Last checked {time}', { time: new Date(view.lastChecked).toLocaleTimeString() })}</p>}
      {view.issue && <p className="text-amber">{t(advice[view.issue])}</p>}
      {failed && <p role="alert">{t('GitHub builds unavailable')}</p>}
      {open ? (
        <fieldset disabled={save.isPending} className="min-w-0 space-y-3 border-t border-line pt-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <strong className="text-ink">{t('Choose trusted projects')}</strong>
            {list.length > 0 && list.length <= 50 && <button type="button" className="text-brand-2" onClick={() => select(selected.length ? [] : list.map(p => p.name))}>
              {selected.length ? t('Clear selection') : t('Select all')}</button>}
          </div>
          <p className="text-[0.82rem]">{t('Only choose projects whose workflows you trust. Public projects can receive outside contributions.')}</p>
          {projects.isPending ? <p>{t('Finding your projects…')}</p> : projects.isError || !list.length ?
            <button type="button" className="text-amber" onClick={() => void projects.refetch()}>{t(advice.github)} {t('Retry')}</button> :
            <div className="grid max-h-[18rem] gap-1 overflow-y-auto sm:grid-cols-2">
              {list.map(p => <label key={p.name} className="flex items-center gap-2 rounded-md bg-field p-2">
                <input type="checkbox" checked={selected.includes(p.name)} onChange={() => toggle(p.name)} />
                <span className="mr-auto break-all">{p.name}</span>
                {!p.private && <span className="text-[0.8rem] text-muted">{t('Public')}</span>}
              </label>)}
            </div>}
          <p>{selected.length === 1 ? t('1 project selected') : selected.length > 50 ? t('Choose up to 50 projects.') : t('{count} projects selected', { count: selected.length })}</p>
          <p>{t('Servix will prepare a clean machine for each build. Workflows must already use a Servix runner.')}</p>
          {view.needsDefaults && <p>{t('This also enables resource sharing with automatic limits. No other servers are connected.')}</p>}
          {view.legacy && <p>{t('Servix will test the new setup before switching off your previous runner.')}</p>}
          <div className="flex flex-wrap gap-2">
            <button type="button" className={primary} disabled={failed || !selected.length || selected.length > 50 || projects.isError || projects.isPending}
              onClick={() => submit(true)}>{view.legacy ? t('Switch to Servix') : enabled ? t('Save changes') : t('Turn on builds')}</button>
            <button type="button" className={button} onClick={() => setOpen(false)}>{t('Cancel')}</button>
          </div>
        </fieldset>
      ) : <div className="flex flex-wrap gap-2">
        {view.issue !== 'unsupported' && <button type="button" className={enabled ? button : primary} disabled={failed || save.isPending} onClick={() => setOpen(true)}>
          {enabled ? t('Change projects') : t('Choose projects')}</button>}
        {enabled && <button type="button" className={button} disabled={save.isPending} onClick={() => submit(false)}>{t('Stop new builds')}</button>}
      </div>}
      {save.isError && <p role="alert" className="text-amber">{save.error.message}</p>}
    </section>
  );
}
