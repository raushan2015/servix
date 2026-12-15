// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { ComputeDiagnosticTemplate } from '@servix/types';
import { useMemo, useState } from 'react';
import { useActiveServer } from '@/features/connect/active-server-context';
import { t, tk } from '@/lib/i18n';
import { useCancelComputeDiagnostic } from '../api/actions/use-cancel-diagnostic';
import { useRunComputeDiagnostic } from '../api/actions/use-run-diagnostic';
import { useComputeDiagnostics } from '../api/queries';
import { formatBytes, formatMillicores } from '../compute-format';
import { ComputeHeader } from './compute-header';

const TEMPLATES: { id: ComputeDiagnosticTemplate; labelKey: string; descKey: string }[] = [
  { id: 'cpu_quota_verify', labelKey: tk('CPU Quota Verification'), descKey: tk('Runs bounded CPU work to verify cpu.max throttling.') },
  { id: 'memory_limit_verify', labelKey: tk('Memory Limit Verification'), descKey: tk('Verifies memory.high, memory.max, and zero swap enforcement.') },
  { id: 'disk_io_verify', labelKey: tk('Disk I/O Verification'), descKey: tk('Tests isolated workspace read/write throughput and cleanup.') },
  { id: 'pids_limit_verify', labelKey: tk('Process Limit Verification'), descKey: tk('Tests bounded child spawning against pids.max.') },
  { id: 'reservation_contention_verify', labelKey: tk('Reservation Contention Verification'), descKey: tk('Fires simultaneous reservation claims to verify zero double-allocation.') },
  { id: 'dynamic_throttle_verify', labelKey: tk('Dynamic CPU Throttling Verification'), descKey: tk('Lowers CPU quota mid-run on an active cgroup workload.') },
  { id: 'emergency_stop_verify', labelKey: tk('Emergency Stop Verification'), descKey: tk('Terminates a running diagnostic via emergency stop and verifies cleanup.') },
  { id: 'cleanup_verify', labelKey: tk('Cleanup Verification'), descKey: tk('Verifies zero orphaned cgroups or temp directories remain.') },
];

export function ComputeDiagnosticsView() {
  const { activeServer } = useActiveServer();
  const runsQ = useComputeDiagnostics(50);
  const runMut = useRunComputeDiagnostic();
  const cancelMut = useCancelComputeDiagnostic();

  const [template, setTemplate] = useState<ComputeDiagnosticTemplate>('cpu_quota_verify');
  const [runtime, setRuntime] = useState<'restricted_host' | 'docker'>('restricted_host');
  const [cpuMillicores, setCpuMillicores] = useState(500);
  const [memoryMib, setMemoryMib] = useState(128);
  const [pidsLimit, setPidsLimit] = useState(16);
  const [durationSec, setDurationSec] = useState(6);
  const [err, setErr] = useState<string | null>(null);

  const isProd = activeServer.roleLabel === 'production';

  // A confirmation covers one run on one target with these exact settings.
  const diagnostic = useMemo(() => ({
    target: activeServer.id, installationId: activeServer.installationId, isProd,
    input: {
      template, runtime, cpuMillicores, pidsLimit, durationSec,
      memoryBytes: memoryMib * 1024 * 1024,
      storageBytes: 64 * 1024 * 1024,
    },
  }), [activeServer.id, activeServer.installationId, isProd, template, runtime, cpuMillicores, pidsLimit, durationSec, memoryMib]);
  const [approval, setApproval] = useState<typeof diagnostic | null>(null);
  const confirmProd = isProd && approval === diagnostic;

  const handleRun = () => {
    if (runMut.isPending || (isProd && !confirmProd)) return;
    setApproval(null);
    setErr(null);
    runMut.mutate(
      { ...diagnostic.input, confirmProductionExecution: confirmProd },
      {
        onError: (e) => setErr(e instanceof Error ? e.message : t('Diagnostic execution failed')),
      },
    );
  };

  const runs = runsQ.data ?? [];

  return (
    <section className="lg:col-start-2 lg:col-span-2 lg:row-start-1 flex min-h-0 flex-col gap-[0.9rem] overflow-y-auto pt-[0.35rem] pb-[1rem]">
      <ComputeHeader
        title={t('Resource Enforcement Diagnostics')}
        subtitle={t('Predefined, bounded verification tests to prove OS-level cgroup limits, atomic reservations, and cleanup. Arbitrary scripts are strictly disabled.')}
      />

      <div className="rounded-card border border-line bg-panel p-[1rem]">
        <h2 className="text-[0.95rem] font-semibold text-white">{t('Run Bounded Diagnostic Test')}</h2>
        <div className="mt-[0.7rem] grid grid-cols-1 gap-[0.7rem] sm:grid-cols-2 lg:grid-cols-3">
          <label className="block text-[0.78rem] text-ink-2 sm:col-span-2 lg:col-span-1">
            {t('Diagnostic Template')}
            <select
              value={template}
              onChange={(e) => setTemplate(e.target.value as ComputeDiagnosticTemplate)}
              className="mt-[0.25rem] h-[2.2rem] w-full rounded-[0.4rem] border border-line-strong bg-field px-[0.6rem] text-[0.82rem] text-white"
            >
              {TEMPLATES.map((tpl) => (
                <option key={tpl.id} value={tpl.id}>
                  {t(tpl.labelKey)}
                </option>
              ))}
            </select>
          </label>

          <label className="block text-[0.78rem] text-ink-2">
            {t('Isolation Runtime')}
            <select
              value={runtime}
              onChange={(e) => setRuntime(e.target.value as 'restricted_host' | 'docker')}
              className="mt-[0.25rem] h-[2.2rem] w-full rounded-[0.4rem] border border-line-strong bg-field px-[0.6rem] text-[0.82rem] text-white"
            >
              <option value="restricted_host">{t('Restricted Host (systemd / cgroups v2)')}</option>
              <option value="docker">{t('Hardened Docker Container')}</option>
            </select>
          </label>

          <label className="block text-[0.78rem] text-ink-2">
            {t('CPU Budget (millicores)')}
            <input
              type="number"
              min={100}
              max={8000}
              step={50}
              value={cpuMillicores}
              onChange={(e) => setCpuMillicores(Number(e.target.value))}
              className="mt-[0.25rem] h-[2.2rem] w-full rounded-[0.4rem] border border-line-strong bg-field px-[0.6rem] text-[0.82rem] text-white"
            />
          </label>

          <label className="block text-[0.78rem] text-ink-2">
            {t('Memory Limit (MiB)')}
            <input
              type="number"
              min={32}
              max={2048}
              step={32}
              value={memoryMib}
              onChange={(e) => setMemoryMib(Number(e.target.value))}
              className="mt-[0.25rem] h-[2.2rem] w-full rounded-[0.4rem] border border-line-strong bg-field px-[0.6rem] text-[0.82rem] text-white"
            />
          </label>

          <label className="block text-[0.78rem] text-ink-2">
            {t('Process Limit (pids.max)')}
            <input
              type="number"
              min={4}
              max={256}
              value={pidsLimit}
              onChange={(e) => setPidsLimit(Number(e.target.value))}
              className="mt-[0.25rem] h-[2.2rem] w-full rounded-[0.4rem] border border-line-strong bg-field px-[0.6rem] text-[0.82rem] text-white"
            />
          </label>

          <label className="block text-[0.78rem] text-ink-2">
            {t('Max Duration (seconds)')}
            <input
              type="number"
              min={2}
              max={60}
              value={durationSec}
              onChange={(e) => setDurationSec(Number(e.target.value))}
              className="mt-[0.25rem] h-[2.2rem] w-full rounded-[0.4rem] border border-line-strong bg-field px-[0.6rem] text-[0.82rem] text-white"
            />
          </label>
        </div>

        <p className="mt-[0.55rem] text-[0.76rem] text-ink-2">
          {t(TEMPLATES.find((x) => x.id === template)?.descKey ?? '')}
        </p>

        {isProd && (
          <label className="mt-[0.65rem] flex items-center gap-[0.45rem] rounded-[0.4rem] border border-amber/40 bg-amber/10 px-[0.75rem] py-[0.5rem] text-[0.8rem] text-amber">
            <input
              type="checkbox"
              checked={confirmProd}
              onChange={(e) => setApproval(e.target.checked ? diagnostic : null)}
              className="h-[0.95rem] w-[0.95rem] accent-amber"
            />
            {t('I confirm executing this bounded diagnostic on a production-designated server ({name}).', { name: activeServer.name })}
          </label>
        )}

        {err && <p className="mt-[0.55rem] text-[0.8rem] text-red">{err}</p>}

        <div className="mt-[0.8rem] flex justify-end">
          <button
            type="button"
            disabled={runMut.isPending || (isProd && !confirmProd)}
            onClick={handleRun}
            className="h-[2.2rem] rounded-[0.45rem] bg-brand px-[1rem] text-[0.84rem] font-semibold text-white hover:bg-brand-2 disabled:opacity-50"
          >
            {runMut.isPending ? t('Running Diagnostic...') : t('Run Bounded Diagnostic')}
          </button>
        </div>
      </div>

      <div className="space-y-[0.7rem]">
        {runs.map((run) => (
          <div key={run.id} className="rounded-card border border-line bg-panel p-[0.95rem]">
            <div className="flex flex-wrap items-center justify-between gap-[0.5rem]">
              <div>
                <div className="flex items-center gap-[0.5rem]">
                  <span className="font-semibold text-white">{run.template}</span>
                  <span
                    className={`rounded px-[0.45rem] py-[0.1rem] text-[0.72rem] font-semibold uppercase ${
                      run.status === 'passed'
                        ? 'bg-green/15 text-green'
                        : run.status === 'running'
                          ? 'bg-brand/15 text-brand-2'
                          : 'bg-red/15 text-red'
                    }`}
                  >
                    {run.status}
                  </span>
                  <span className="text-[0.72rem] text-muted">
                    {t('Cleanup: {status}', { status: run.cleanupStatus })}
                  </span>
                </div>
                <p className="mt-[0.15rem] text-[0.76rem] text-ink-2">
                  {run.destinationServerName ?? run.destinationInstallationId} · {formatMillicores(run.requestedCpuMillicores)} · {formatBytes(run.requestedMemoryBytes)} · {run.maxDurationSec}s
                </p>
              </div>
              <div className="flex items-center gap-[0.5rem]">
                <span className="text-[0.72rem] text-muted">{new Date(run.startedAt).toLocaleString()}</span>
                {run.status === 'running' && (
                  <button
                    type="button"
                    onClick={() => cancelMut.mutate(run.id)}
                    className="rounded border border-red/40 bg-red/10 px-[0.55rem] py-[0.2rem] text-[0.74rem] text-red"
                  >
                    {t('Cancel')}
                  </button>
                )}
              </div>
            </div>

            {run.measurements && (
              <pre className="mt-[0.6rem] overflow-x-auto rounded-[0.4rem] border border-line bg-[#040d1a] p-[0.65rem] text-[0.72rem] text-ink">
                {JSON.stringify(run.measurements, null, 2)}
              </pre>
            )}
            {run.logs.length > 0 && (
              <div className="mt-[0.45rem] space-y-[0.15rem] text-[0.72rem] text-ink-2">
                {run.logs.map((line, i) => (
                  <div key={i}>{line}</div>
                ))}
              </div>
            )}
            {run.status !== 'passed' && run.errorMessage && <p className="mt-[0.4rem] text-[0.76rem] text-red">{run.errorMessage}</p>}
          </div>
        ))}
      </div>
    </section>
  );
}
