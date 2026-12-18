// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { t } from '@/lib/i18n';
import { useResourceManager } from '../api/use-resource-manager';
import { useSaveResourcePolicy } from '../api/use-save-resource-policy';
import { actionLabels, pressureLabels, resourceFields, toggleTarget } from '../resource-fields';
import { usePolicyField } from '../use-policy-field';

export function ResourceManagerPanel({ editable }: { editable: boolean }) {
  const query = useResourceManager();
  const save = useSaveResourcePolicy();
  const data = query.data;
  const [draft, setDraft] = usePolicyField(String(data?.policy.revision), data?.policy);
  if (!data || !draft) return <p className="text-[0.9rem] text-muted">{query.isError ? t('Resource manager unavailable') : t('Loading…')}</p>;
  const sample = data.sample;
  const invalid = resourceFields.some(([key, , min, max]) => !Number.isInteger(draft[key]) || draft[key] < min || draft[key] > max);
  const dirty = JSON.stringify(draft) !== JSON.stringify(data.policy);

  return (
    <div className="shrink-0 space-y-3 rounded-card border border-line bg-panel p-4 text-[0.9rem] text-ink-2">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="mr-auto text-[1rem] font-semibold text-ink">{t('Resource manager')}</h2>
        {data.quiet && <span className="text-green">{t('Quiet period')}</span>}
        <span className="rounded bg-field px-2 py-1 text-[0.8rem]">{data.policy.enabled ? t('Automatic') : t('Monitor only')}</span>
        <span className={data.pressure === 'normal' ? 'text-green' : 'text-amber'}>{t(pressureLabels[data.pressure])}</span>
      </div>
      {sample && <div className="grid grid-cols-2 gap-3 rounded-md bg-field p-3 tabular-nums md:grid-cols-4">
        <span>{t('CPU')} <strong className="block text-ink">{sample.cpuPct}%</strong></span>
        <span>{t('Available RAM')} <strong className="block text-ink">{sample.availableMiB} MiB</strong></span>
        <span>{t('I/O pressure')} <strong className="block text-ink">{sample.ioPressure == null ? '—' : sample.ioPressure + '%'}</strong></span>
        <span>{t('Memory pressure')} <strong className="block text-ink">{sample.memoryPressure == null ? '—' : sample.memoryPressure + '%'}</strong></span>
      </div>}
      {query.isError && <p role="alert" className="text-amber">{t('Resource manager unavailable')}</p>}
      {!!data.issues.length && <p className="break-all text-amber">{t('Check these resources')} · {data.issues.join(', ')}</p>}
      <details>
        <summary className="cursor-pointer text-brand-2">{t('Top CPU and memory users')}</summary>
        <table className="mt-2 w-full table-fixed text-right text-[0.8rem] tabular-nums">
          <thead className="text-muted"><tr><th className="w-1/2 text-left">{t('Process')}</th><th>PID</th><th>{t('CPU')}</th><th>RSS (MiB)</th></tr></thead>
          <tbody>{data.processes.map(p => <tr key={p.pid} className="border-t border-line">
            <td className="break-all py-1 text-left">{p.name}</td><td>{p.pid}</td><td>{p.cpuPct}%</td><td>{Math.round(p.rss / 1048576)}</td>
          </tr>)}</tbody>
        </table>
      </details>
      <details>
        <summary className="cursor-pointer text-brand-2">{t('Resource limits and scheduling')}</summary>
        <fieldset disabled={!editable || save.isPending} className="mt-3 min-w-0 space-y-3">
          <label className="flex items-center gap-2 font-medium text-ink">
            <input type="checkbox" checked={draft.enabled} onChange={e => setDraft({ ...draft, enabled: e.target.checked })} />
            {t('Enable automatic resource management')}
          </label>
          <p className="text-[0.8rem] text-muted">{t('Only selected services slow down under pressure. Servix restores their limits after recovery.')}</p>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {resourceFields.map(([key, label, min, max]) => <label key={key} className="grid content-between gap-1 text-[0.8rem]">
              {t(label)}
              <input type="number" min={min} max={max} value={draft[key] || ''} onChange={e => setDraft({ ...draft, [key]: Number(e.target.value) })}
                className="min-w-0 rounded border border-line-strong bg-field p-2 tabular-nums text-ink invalid:border-red" />
              <span className="text-muted">{min}–{max}</span>
            </label>)}
          </div>
          <h3 className="font-semibold text-ink">{t('Background services')}</h3>
          {!data.units.length && <p>{t('No eligible runners or batch services')}</p>}
          {data.units.map(u => <label key={u.name} className="flex items-center gap-2 break-all">
            <input type="checkbox" checked={draft.units.includes(u.name)} onChange={() => setDraft({ ...draft, units: toggleTarget(draft.units, u.name) })} />
            {u.name} {!u.available ? t('Unavailable') : u.limited ? t('Limits applied') : ''}
          </label>)}
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={draft.deferTagged} onChange={e => setDraft({ ...draft, deferTagged: e.target.checked })} />
            {t('Delay one-time automations tagged low-traffic until the server is quiet')}
          </label>
          <h3 className="font-semibold text-ink">{t('Development app sleep')}</h3>
          <p className="text-[0.8rem] text-muted">{t('Use only stateless development containers. Add the Docker label servix.wake=22000:8080 and route requests through 127.0.0.1:22000. Servix stops idle apps and starts them on the next connection.')}</p>
          {data.apps.map(a => <label key={a.id} className="flex items-center gap-2 break-all">
            <input type="checkbox" checked={draft.apps.includes(a.id)} onChange={() => setDraft({ ...draft, apps: toggleTarget(draft.apps, a.id) })} />
            {a.name} · {a.port || '—'} {a.sleeping ? t('App asleep') : a.listening ? t('Listening') : ''}
          </label>)}
          {editable && <div className="flex flex-wrap items-center gap-3">
            <button type="button" disabled={!dirty || invalid || query.isError} className="rounded-md bg-brand px-4 py-2 font-semibold text-white disabled:opacity-50" onClick={() => save.mutate(draft)}>
              {save.isPending ? t('Saving…') : t('Save policy')}
            </button>
            {dirty && <button type="button" onClick={() => setDraft(data.policy)}>{t('Discard changes')}</button>}
            {save.isError && <span role="alert" className="text-amber">{save.error.message}</span>}
            {save.isSuccess && !dirty && <span role="status" className="text-green">{t('Saved')}</span>}
          </div>}
        </fieldset>
      </details>
      {!!data.events.length && <details>
        <summary className="cursor-pointer text-brand-2">{t('Recent actions')}</summary>
        {data.events.map((e,i) => <p key={i} className="mt-1 break-words text-[0.8rem]">{new Date(e.at).toLocaleString()} · {t(actionLabels[e.action])} · {e.target}</p>)}
      </details>}
    </div>
  );
}
