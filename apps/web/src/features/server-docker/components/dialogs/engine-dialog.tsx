// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { DockerEngineSettings, DockerSummary } from '@servix/types';
import { useQueryClient } from '@tanstack/react-query';
import { Button } from '@servix/ui';
import { RotateCw, TriangleAlert } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ConfirmDialog } from '@/components/form/confirm-dialog';
import { Dialog } from '@/components/form/dialog';
import { Field, SelectInput, TextArea, TextInput } from '@/components/form/fields';
import { Toggle } from '@/components/form/toggle';
import { qk } from '@/lib/query-keys';
import { useRestartEngine } from '../../api/actions/use-restart-engine';
import { useSaveEngineSettings } from '../../api/actions/use-save-engine-settings';
import { useDockerSummary, useEngineSettings } from '../../api/queries';
import { size } from '../../docker-format';
import { t as tr, tk } from '@/lib/i18n';

type Tab = 'overview' | 'settings' | 'file';
const TABS: [Tab, string][] = [
  ['overview', tk('Overview')],
  ['settings', tk('Settings')],
  ['file', tk('File')],
];
const lines = (v: string) =>
  v
    .split(/[\n,]/)
    .map((x) => x.trim())
    .filter(Boolean);

const formOf = (e: DockerEngineSettings) => ({
  logDriver: e.logDriver,
  logMaxSize: e.logMaxSize,
  logMaxFile: e.logMaxFile,
  registryMirrors: e.registryMirrors.join('\n'),
  insecureRegistries: e.insecureRegistries.join('\n'),
  dns: e.dns.join('\n'),
  liveRestore: e.liveRestore,
  debug: e.debug,
});

/** Docker Engine: what the engine reports, its settings (daemon.json) as a form and as a file, and restarting it. */
export function EngineDialog({ summary, onClose }: { summary: DockerSummary; onClose: () => void }) {
  const qc = useQueryClient();
  const save = useSaveEngineSettings();
  const restart = useRestartEngine();
  /** When a restart was asked for: until the engine reports a later start, the dialog waits. */
  const [restartedFrom, setRestartedFrom] = useState<string | null>(null);
  const live = useDockerSummary().data ?? summary;
  const settings = useEngineSettings(restartedFrom != null);
  const s = settings.data;
  const [tab, setTab] = useState<Tab>('overview');
  const [f, setF] = useState<ReturnType<typeof formOf>>();
  const [raw, setRaw] = useState<string>();
  const [msg, setMsg] = useState<{ ok: boolean; text: string }>();
  const [confirm, setConfirm] = useState(false);

  // The form starts from the file, and again from the file after each save.
  useEffect(() => {
    if (!s) return;
    setF(formOf(s));
    setRaw(s.raw);
  }, [s?.raw]); // oxlint-disable-line react-hooks/exhaustive-deps

  // Back once the engine reports a start later than the one before the restart.
  const back = restartedFrom != null && live.engine.running && live.engine.startedAt != null && live.engine.startedAt !== restartedFrom && settings.isSuccess && !settings.isFetching;
  useEffect(() => {
    if (!back) return;
    setRestartedFrom(null);
    setMsg({ ok: true, text: tr('Docker restarted. The saved settings are in use.') });
  }, [back]);

  // While Docker restarts, ask more often than the page does (it may be away with Docker and come back).
  useEffect(() => {
    if (restartedFrom == null) return;
    const t = setInterval(() => void qc.invalidateQueries({ queryKey: qk.docker.summary }), 3000);
    return () => clearInterval(t);
  }, [restartedFrom, qc]);

  const e = live.engine;
  const rows: [string, string | number | null][] = [
    ['Version', e.version],
    ['API version', e.apiVersion],
    ['Started', e.startedAt ? new Date(e.startedAt).toLocaleString() : null],
    ['Storage driver', e.storageDriver],
    ['Root directory', e.rootDir],
    ['Cgroup driver', e.cgroupDriver],
    ['Logging driver', e.loggingDriver],
    ['CPUs', e.cpus],
    ['Memory', e.memTotal ? size(e.memTotal) : null],
  ];
  const sized = !f || ['', 'json-file', 'local'].includes(f.logDriver);
  const restarting = restartedFrom != null;
  const busy = save.isPending || restarting;

  async function submit(input: Parameters<typeof save.mutateAsync>[0]) {
    setMsg(undefined);
    try {
      const r = await save.mutateAsync(input);
      setMsg({
        ok: true,
        text: r.result === 'unchanged' ? tr('Nothing to change.') : r.result === 'applied' ? tr('Saved — Docker uses the new settings now.') : tr('Saved. {v1} {v2} after Docker is restarted.', { v1: r.restartNeeded.join(', '), v2: r.restartNeeded.length === 1 ? 'applies' : 'apply' }),
      });
    } catch (err) {
      if (err instanceof Error && err.message !== 'Cancelled') setMsg({ ok: false, text: err.message });
    }
  }
  const saveForm = () =>
    f &&
    submit({
      settings: { logDriver: f.logDriver, logMaxSize: sized ? f.logMaxSize : '', logMaxFile: sized ? f.logMaxFile : '', registryMirrors: lines(f.registryMirrors), insecureRegistries: lines(f.insecureRegistries), dns: lines(f.dns), liveRestore: f.liveRestore, debug: f.debug },
    });

  const waiting = s?.restartNeeded ?? [];

  return (
    <Dialog
      title={tr('Docker Engine')}
      subtitle={tab === 'overview' ? tr('What the running engine reports') : tr('Settings of the engine ({v1} on this server)', { v1: s?.file ?? '/etc/docker/daemon.json' })}
      width="38rem"
      onClose={onClose}
      footer={
        tab === 'overview' ? undefined : (
          <>
            <Button onClick={onClose} className="h-[2.3rem] px-[1rem]">
              {tr('Close')}
            </Button>
            <button
              type="button"
              disabled={busy || !s || (tab === 'settings' && !s.readable)}
              onClick={() => void (tab === 'settings' ? saveForm() : submit({ raw: raw ?? '' }))}
              className="h-[2.3rem] rounded-[0.45rem] bg-brand-deep px-[1.2rem] text-[0.85rem] font-medium text-white hover:bg-brand disabled:opacity-50"
            >
              {save.isPending ? tr('Checking…') : tab === 'settings' ? tr('Save settings') : tr('Save file')}
            </button>
          </>
        )
      }
    >
      <div role="tablist" className="mb-[0.9rem] grid grid-cols-3 border-b border-line">
        {TABS.map(([id, l]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className={`h-[2.1rem] text-[0.8rem] ${tab === id ? 'rounded-t-[0.35rem] bg-brand/15 text-white shadow-[inset_0_-2px_0_#2f84fc]' : 'text-ink hover:bg-white/5'}`}>
            {tr(l)}
          </button>
        ))}
      </div>

      {(waiting.length > 0 || restarting) && (
        <div className="mb-[0.9rem] flex items-center gap-[0.7rem] rounded-[0.45rem] border border-amber/40 bg-amber/10 px-[0.8rem] py-[0.6rem] text-[0.8rem] text-ink">
          <TriangleAlert className="h-[1rem] w-[1rem] shrink-0 text-amber" />
          <span className="min-w-0 flex-1 basis-[12rem]">
            {restarting ? tr('Docker is restarting. If this panel runs in Docker it is away for a moment too — this window continues on its own.') : tr('Saved, not in use yet: {v1}. Restart Docker to apply.', { v1: waiting.join(', ') })}
          </span>
          {!restarting && s?.canRestart && (
            <button type="button" onClick={() => setConfirm(true)} className="flex h-[2rem] shrink-0 flex-nowrap items-center gap-[0.35rem] rounded-[0.4rem] border border-amber/60 px-[0.7rem] text-[0.78rem] text-white hover:bg-amber/20">
              <RotateCw className="h-[0.8rem] w-[0.8rem]" /> {tr('Restart Docker')}
            </button>
          )}
        </div>
      )}

      {tab === 'overview' && (
        <>
          <dl className="divide-y divide-line-soft">
            {rows.map(([k, v]) => (
              <div key={k} className="grid grid-cols-[9rem_minmax(0,1fr)] py-[0.45rem] text-[0.84rem]">
                <dt className="text-ink-2">{k}</dt>
                <dd className="font-mono text-[0.8rem] break-all text-ink">{v ?? '—'}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-[0.9rem] flex items-center justify-between gap-[0.7rem] text-[0.76rem] text-muted">
            <span className="min-w-0 flex-1 basis-[12rem]">{tr('Change log limits, registry mirrors, DNS and more on the Settings tab.')}</span>
            {s?.canRestart && !restarting && (
              <button type="button" onClick={() => setConfirm(true)} className="flex h-[2rem] shrink-0 flex-nowrap items-center gap-[0.35rem] rounded-[0.4rem] border border-line-strong px-[0.7rem] text-[0.78rem] text-ink hover:border-brand/60">
                <RotateCw className="h-[0.8rem] w-[0.8rem]" /> {tr('Restart Docker')}
              </button>
            )}
          </div>
        </>
      )}

      {tab !== 'overview' && !s && <p className="text-[0.82rem] text-ink-2">{settings.isError && !restarting ? settings.error.message : tr('Reading the settings…')}</p>}

      {tab === 'settings' && s && f && (
        <div className="space-y-[0.9rem]">
          {!s.readable && <p className="rounded-[0.4rem] border border-red/30 bg-red/10 px-[0.7rem] py-[0.45rem] text-[0.8rem] text-red">{tr('The settings file is not valid JSON, so it cannot be shown as a form. Repair it on the File tab.')}</p>}
          <fieldset disabled={!s.readable || busy} className="space-y-[0.9rem] disabled:opacity-60">
            <div className="grid grid-cols-1 gap-[0.8rem] sm:grid-cols-3">
              <Field label={tr('Container logs go to')}>
                <SelectInput value={f.logDriver} onChange={(ev) => setF({ ...f, logDriver: ev.target.value })}>
                  <option value="">{tr('Default (json-file)')}</option>
                  {[...new Set([...s.logDrivers, ...(f.logDriver ? [f.logDriver] : [])])].map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </SelectInput>
              </Field>
              <Field label={tr('Largest log file')} hint={sized ? tr('e.g. 10m — empty = no limit') : tr('Not used by this driver')}>
                <TextInput value={sized ? f.logMaxSize : ''} disabled={!sized} placeholder="10m" onChange={(ev) => setF({ ...f, logMaxSize: ev.target.value })} />
              </Field>
              <Field label={tr('Log files kept')} hint={sized ? tr('per container') : undefined}>
                <TextInput value={sized ? f.logMaxFile : ''} disabled={!sized} inputMode="numeric" placeholder="3" onChange={(ev) => setF({ ...f, logMaxFile: ev.target.value })} />
              </Field>
            </div>
            <div className="grid grid-cols-1 gap-[0.8rem] sm:grid-cols-2">
              <Field label={tr('Registry mirrors')} hint={tr('One address per line, e.g. https://mirror.gcr.io')}>
                <TextArea value={f.registryMirrors} spellCheck={false} onChange={(ev) => setF({ ...f, registryMirrors: ev.target.value })} className="min-h-[4.2rem] font-mono text-[0.78rem]" />
              </Field>
              <Field label={tr('Registries without TLS')} hint={tr('One per line, e.g. registry.lan:5000')}>
                <TextArea value={f.insecureRegistries} spellCheck={false} onChange={(ev) => setF({ ...f, insecureRegistries: ev.target.value })} className="min-h-[4.2rem] font-mono text-[0.78rem]" />
              </Field>
            </div>
            <Field label={tr('DNS servers for containers')} hint={tr("One address per line; empty = the server's own DNS")}>
              <TextArea value={f.dns} spellCheck={false} onChange={(ev) => setF({ ...f, dns: ev.target.value })} className="min-h-[3.4rem] font-mono text-[0.78rem]" />
            </Field>
            <div className="flex flex-nowrap items-center justify-between gap-[0.8rem] text-[0.82rem] text-ink">
              <span>
                {tr('Keep containers running while Docker restarts')}
                <span className="block text-[0.72rem] text-muted">{tr('Live restore — an update or restart of Docker no longer stops them.')}</span>
              </span>
              <Toggle label={tr('Keep containers running while Docker restarts')} checked={f.liveRestore} onChange={(v) => setF({ ...f, liveRestore: v })} />
            </div>
            <div className="flex flex-nowrap items-center justify-between gap-[0.8rem] text-[0.82rem] text-ink">
              <span>
                {tr('Detailed engine log')}
                <span className="block text-[0.72rem] text-muted">{tr('Debug mode — for finding a problem; it writes a lot.')}</span>
              </span>
              <Toggle label={tr('Detailed engine log')} checked={f.debug} onChange={(v) => setF({ ...f, debug: v })} />
            </div>
          </fieldset>
          <p className="text-[0.74rem] text-muted">{tr('Docker checks every change before it is saved. Log, DNS and address settings need a restart of Docker; the others apply at once.')}</p>
        </div>
      )}

      {tab === 'file' && s && (
        <div className="space-y-[0.6rem]">
          <TextArea aria-label={tr('daemon.json')} value={raw ?? ''} disabled={busy} spellCheck={false} onChange={(ev) => setRaw(ev.target.value)} className="min-h-[18rem] font-mono text-[0.78rem] leading-[1.25rem] whitespace-pre" />
          <p className="text-[0.74rem] text-muted">
            {tr('The whole file, for settings the form does not have. Docker checks it before it is saved, and the previous version is kept as')} {s.file}{tr('.servix-bak.')}{!s.exists && tr(' The file does not exist yet; saving creates it.')}
          </p>
        </div>
      )}

      {msg && (
        <p role="status" className={`mt-[0.8rem] rounded-[0.4rem] border px-[0.7rem] py-[0.45rem] text-[0.8rem] ${msg.ok ? 'border-green/30 bg-green/10 text-green' : 'border-red/30 bg-red/10 text-red'}`}>
          {msg.text}
        </p>
      )}

      {confirm && (
        <ConfirmDialog
          title={tr('Restart Docker?')}
          body={
            s?.liveRestore
              ? tr('Docker restarts; containers keep running (live restore is on). Deploying and managing containers is not possible for a moment.')
              : tr('All {running} running containers stop and the ones set to restart come back within a minute or two. Anything they serve is unreachable meanwhile — including this panel, if it runs in Docker.', { running: live.containers.running })
          }
          confirm={tr('Restart Docker')}
          onConfirm={async () => {
            await restart.mutateAsync();
            setMsg(undefined);
            setRestartedFrom(e.startedAt ?? '');
          }}
          onClose={() => setConfirm(false)}
        />
      )}
    </Dialog>
  );
}
