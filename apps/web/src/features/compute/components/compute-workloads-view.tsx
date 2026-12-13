'use client';

import type { ComputeWorkloadCategory, ComputeWorkloadView } from '@servix/types';
import { useState } from 'react';
import { useMe } from '@/features/profile/api/queries';
import { t, tk } from '@/lib/i18n';
import { useCancelComputeWorkload } from '../api/actions/use-cancel-workload';
import { useSubmitComputeBatch } from '../api/actions/use-submit-batch';
import { useSubmitComputeWorkload } from '../api/actions/use-submit-workload';
import { useTriggerComputeRebalance } from '../api/actions/use-trigger-rebalance';
import { useComputeBatches, useComputePool, useComputeWorkload, useComputeWorkloads } from '../api/queries';
import { formatBytes, formatMillicores } from '../compute-format';
import { ComputeHeader } from './compute-header';

const CATEGORIES: { id: ComputeWorkloadCategory; labelKey: string }[] = [
  { id: 'general', labelKey: tk('General') },
  { id: 'batch', labelKey: tk('Batch') },
  { id: 'data_processing', labelKey: tk('Data Processing') },
  { id: 'image_processing', labelKey: tk('Image Processing') },
  { id: 'video_encoding', labelKey: tk('Video Encoding') },
  { id: 'scientific', labelKey: tk('Scientific') },
  { id: 'application_task', labelKey: tk('Application Task') },
  { id: 'ai_inference', labelKey: tk('AI Inference') },
  { id: 'containerized', labelKey: tk('Containerized') },
  { id: 'compilation', labelKey: tk('Compilation') },
  { id: 'testing', labelKey: tk('Testing') },
];

export function ComputeWorkloadsView() {
  const me = useMe().data;
  const canSubmit = me?.permissions.includes('compute:workloads:submit') ?? false;
  const canCancel = me?.permissions.includes('compute:workloads:cancel') ?? false;
  const workloadsQ = useComputeWorkloads(100);
  const batchesQ = useComputeBatches(20);
  const poolQ = useComputePool();
  const submitMut = useSubmitComputeWorkload();
  const submitBatchMut = useSubmitComputeBatch();
  const cancelMut = useCancelComputeWorkload();
  const rebalanceMut = useTriggerComputeRebalance();

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const detailQ = useComputeWorkload(selectedId);

  const [name, setName] = useState('');
  const [category, setCategory] = useState<ComputeWorkloadCategory>('data_processing');
  const [image, setImage] = useState('');
  const [imageDigest, setImageDigest] = useState('');
  const [cmdText, setCmdText] = useState('sh -c "echo ok"');
  const [cpuMillicores, setCpuMillicores] = useState(500);
  const [memoryMib, setMemoryMib] = useState(128);
  const [storageMib, setStorageMib] = useState(16);
  const [maxDurationSec, setMaxDurationSec] = useState(60);
  const [targetInstall, setTargetInstall] = useState('');
  const [batchCount, setBatchCount] = useState(1);
  const [err, setErr] = useState<string | null>(null);

  const handleSubmit = () => {
    setErr(null);
    const trimmedDigest = imageDigest.trim();
    const trimmedImage = image.trim();
    const parts = cmdText.trim() ? ['sh', '-c', cmdText] : [];
    const baseSpec = {
      name: name.trim() || `task-${Date.now().toString(36)}`,
      category,
      runtime: 'docker' as const,
      image: trimmedImage.includes('@') ? trimmedImage : `${trimmedImage}@${trimmedDigest}`,
      imageDigest: trimmedDigest,
      command: parts,
      arguments: [],
      secretNames: [],
      inputArtifacts: [],
      outputDeclarations: [],
      cpuMillicores,
      memoryBytes: memoryMib * 1024 * 1024,
      storageBytes: storageMib * 1024 * 1024,
      pidsLimit: 32,
      maxDurationSec,
      priority: 50,
      capabilities: ['remotely_executable', 'independently_executable', 'stateless', 'restartable', 'preemptible'] as const,
      distributionStrategy: 'offload_single' as const,
      networkAccess: 'none' as const,
      allowedDestinations: [],
      dependencyIds: [],
      maxRetries: 2,
      targetInstallationId: targetInstall || null,
      workStealEligible: true,
    };

    if (batchCount > 1) {
      const tasks = Array.from({ length: batchCount }, (_, i) => ({
        ...baseSpec,
        capabilities: [...baseSpec.capabilities],
        distributionStrategy: 'parallel_batch' as const,
        name: `${baseSpec.name} #${i + 1}`,
      }));
      submitBatchMut.mutate(
        { name: baseSpec.name, category, preserveOrder: false, tasks },
        { onError: (e) => setErr(e instanceof Error ? e.message : t('Batch submission failed')) },
      );
      return;
    }

    submitMut.mutate(
      { ...baseSpec, capabilities: [...baseSpec.capabilities] },
      {
        onSuccess: (w) => setSelectedId(w.id),
        onError: (e) => setErr(e instanceof Error ? e.message : t('Workload submission failed')),
      },
    );
  };

  const workloads = workloadsQ.data ?? [];
  const batches = batchesQ.data ?? [];
  const nodes = poolQ.data?.nodes ?? [];
  const selected = detailQ.data ?? workloads.find((w) => w.id === selectedId) ?? null;

  return (
    <section className="lg:col-start-2 lg:col-span-2 lg:row-start-1 flex min-h-0 flex-col gap-[0.9rem] overflow-y-auto pt-[0.35rem] pb-[1rem]">
      <ComputeHeader
        title={t('Cooperative Workloads')}
        subtitle={t('Submit, monitor, cancel, and inspect isolated general-purpose workloads and batch tasks across authorized servers.')}
      />

      {canSubmit && (
        <div className="rounded-card border border-line bg-panel p-[1rem]">
          <div className="flex flex-wrap items-center justify-between gap-[0.5rem]">
            <h2 className="text-[0.95rem] font-semibold text-white">{t('Submit Isolated Workload or Batch')}</h2>
            <button
              type="button"
              onClick={() => rebalanceMut.mutate()}
              disabled={rebalanceMut.isPending}
              className="rounded-[0.4rem] border border-line-strong bg-field px-[0.75rem] py-[0.35rem] text-[0.78rem] font-medium text-ink hover:border-brand/50 hover:text-white"
            >
              {t('Rebalance Queue')}
            </button>
          </div>
          <div className="mt-[0.7rem] grid grid-cols-1 gap-[0.7rem] sm:grid-cols-2 lg:grid-cols-4">
            <label className="block text-[0.78rem] text-ink-2">
              {t('Workload Name')}
              <input value={name} onChange={(e) => setName(e.target.value)} placeholder={t('e.g. Data Transform')} className="mt-[0.25rem] h-[2.2rem] w-full rounded-[0.4rem] border border-line-strong bg-field px-[0.6rem] text-[0.82rem] text-white" />
            </label>
            <label className="block text-[0.78rem] text-ink-2">
              {t('Category')}
              <select value={category} onChange={(e) => setCategory(e.target.value as ComputeWorkloadCategory)} className="mt-[0.25rem] h-[2.2rem] w-full rounded-[0.4rem] border border-line-strong bg-field px-[0.6rem] text-[0.82rem] text-white">
                {CATEGORIES.map((c) => <option key={c.id} value={c.id}>{t(c.labelKey)}</option>)}
              </select>
            </label>
            <label className="block text-[0.78rem] text-ink-2">
              {t('Pinned Image')}
              <input value={image} onChange={(e) => setImage(e.target.value)} placeholder="alpine" className="mt-[0.25rem] h-[2.2rem] w-full rounded-[0.4rem] border border-line-strong bg-field px-[0.6rem] text-[0.82rem] text-white" />
            </label>
            <label className="block text-[0.78rem] text-ink-2">
              {t('Image Digest (sha256:...)')}
              <input value={imageDigest} onChange={(e) => setImageDigest(e.target.value)} placeholder="sha256:..." className="mt-[0.25rem] h-[2.2rem] w-full rounded-[0.4rem] border border-line-strong bg-field px-[0.6rem] text-[0.82rem] font-mono text-white" />
            </label>
            <label className="block text-[0.78rem] text-ink-2 sm:col-span-2">
              {t('Shell Command (sh -c)')}
              <input value={cmdText} onChange={(e) => setCmdText(e.target.value)} className="mt-[0.25rem] h-[2.2rem] w-full rounded-[0.4rem] border border-line-strong bg-field px-[0.6rem] text-[0.82rem] font-mono text-white" />
            </label>
            <label className="block text-[0.78rem] text-ink-2">
              {t('Destination Placement')}
              <select value={targetInstall} onChange={(e) => setTargetInstall(e.target.value)} className="mt-[0.25rem] h-[2.2rem] w-full rounded-[0.4rem] border border-line-strong bg-field px-[0.6rem] text-[0.82rem] text-white">
                <option value="">{t('Automatic (Scheduler)')}</option>
                {nodes.map((n) => (
                  <option key={n.installationId} value={n.installationId}>
                    {n.serverName} ({n.isLocal ? t('Local') : t('Peer')})
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-[0.78rem] text-ink-2">
              {t('Batch Task Count')}
              <input type="number" min={1} max={100} value={batchCount} onChange={(e) => setBatchCount(Math.max(1, Number(e.target.value)))} className="mt-[0.25rem] h-[2.2rem] w-full rounded-[0.4rem] border border-line-strong bg-field px-[0.6rem] text-[0.82rem] text-white" />
            </label>
            <label className="block text-[0.78rem] text-ink-2">
              {t('CPU (millicores)')}
              <input type="number" min={50} max={16000} value={cpuMillicores} onChange={(e) => setCpuMillicores(Number(e.target.value))} className="mt-[0.25rem] h-[2.2rem] w-full rounded-[0.4rem] border border-line-strong bg-field px-[0.6rem] text-[0.82rem] text-white" />
            </label>
            <label className="block text-[0.78rem] text-ink-2">
              {t('Memory (MiB)')}
              <input type="number" min={16} max={32768} value={memoryMib} onChange={(e) => setMemoryMib(Number(e.target.value))} className="mt-[0.25rem] h-[2.2rem] w-full rounded-[0.4rem] border border-line-strong bg-field px-[0.6rem] text-[0.82rem] text-white" />
            </label>
            <label className="block text-[0.78rem] text-ink-2">
              {t('Storage (MiB)')}
              <input type="number" min={1} max={1024} value={storageMib} onChange={(e) => setStorageMib(Number(e.target.value))} className="mt-[0.25rem] h-[2.2rem] w-full rounded-[0.4rem] border border-line-strong bg-field px-[0.6rem] text-[0.82rem] text-white" />
            </label>
            <label className="block text-[0.78rem] text-ink-2">
              {t('Max Duration (sec)')}
              <input type="number" min={2} max={3600} value={maxDurationSec} onChange={(e) => setMaxDurationSec(Number(e.target.value))} className="mt-[0.25rem] h-[2.2rem] w-full rounded-[0.4rem] border border-line-strong bg-field px-[0.6rem] text-[0.82rem] text-white" />
            </label>
          </div>
          {err && <p className="mt-[0.5rem] text-[0.8rem] text-red">{err}</p>}
          <div className="mt-[0.8rem] flex justify-end">
            <button
              type="button"
              onClick={handleSubmit}
              disabled={!image.trim() || !imageDigest.trim() || submitMut.isPending || submitBatchMut.isPending}
              className="rounded-[0.45rem] bg-brand px-[1rem] py-[0.45rem] text-[0.82rem] font-semibold text-white hover:bg-brand/90 disabled:opacity-50"
            >
              {batchCount > 1 ? t('Submit Batch') : t('Submit Workload')}
            </button>
          </div>
        </div>
      )}

      {batches.length > 0 && (
        <div className="rounded-card border border-line bg-panel p-[1rem]">
          <h2 className="text-[0.95rem] font-semibold text-white">{t('Batch Executions')}</h2>
          <div className="mt-[0.6rem] grid grid-cols-1 gap-[0.6rem] sm:grid-cols-2 lg:grid-cols-3">
            {batches.map((b) => (
              <div key={b.id} className="rounded-[0.5rem] border border-line bg-[#061325] p-[0.75rem]">
                <div className="flex items-center justify-between">
                  <span className="font-medium text-white">{b.name}</span>
                  <span className="rounded px-[0.4rem] py-[0.1rem] text-[0.72rem] uppercase bg-field text-ink">{b.status}</span>
                </div>
                <p className="mt-[0.35rem] text-[0.76rem] text-ink-2">
                  {t('Total')}: {b.totalTasks} · {t('Completed')}: {b.completedTasks} · {t('Local')}: {b.localTasks} · {t('Remote')}: {b.remoteTasks}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-[0.9rem] lg:grid-cols-3">
        <div className="rounded-card border border-line bg-panel p-[1rem] lg:col-span-2">
          <h2 className="text-[0.95rem] font-semibold text-white">{t('Workload Queue & History')}</h2>
          <div className="mt-[0.6rem] overflow-x-auto">
            <table className="w-full text-left text-[0.8rem]">
              <thead>
                <tr className="border-b border-line text-ink-3">
                  <th className="py-[0.45rem] pr-[0.6rem]">{t('Name')}</th>
                  <th className="py-[0.45rem] pr-[0.6rem]">{t('Category')}</th>
                  <th className="py-[0.45rem] pr-[0.6rem]">{t('Execution Node')}</th>
                  <th className="py-[0.45rem] pr-[0.6rem]">{t('Resources')}</th>
                  <th className="py-[0.45rem] pr-[0.6rem]">{t('State')}</th>
                  <th className="py-[0.45rem]">{t('Actions')}</th>
                </tr>
              </thead>
              <tbody>
                {workloads.map((w: ComputeWorkloadView) => (
                  <tr
                    key={w.id}
                    onClick={() => setSelectedId(w.id)}
                    className={`cursor-pointer border-b border-line/50 hover:bg-field/40 ${selectedId === w.id ? 'bg-field/60' : ''}`}
                  >
                    <td className="py-[0.5rem] pr-[0.6rem] font-medium text-white">{w.name}</td>
                    <td className="py-[0.5rem] pr-[0.6rem] text-ink-2">{w.category}</td>
                    <td className="py-[0.5rem] pr-[0.6rem] text-ink-2">{w.executionServerName ?? t('Pending')}</td>
                    <td className="py-[0.5rem] pr-[0.6rem] text-ink-2">{formatMillicores(w.cpuMillicores)} · {formatBytes(w.memoryBytes)}</td>
                    <td className="py-[0.5rem] pr-[0.6rem] font-mono text-[0.76rem] text-brand-2">{w.state}</td>
                    <td className="py-[0.5rem]">
                      {canCancel && !['completed', 'failed', 'cancelled'].includes(w.state) && (
                        <button
                          type="button"
                          onClick={(e) => { e.stopPropagation(); cancelMut.mutate(w.id); }}
                          className="rounded border border-red/40 px-[0.45rem] py-[0.15rem] text-[0.72rem] text-red hover:bg-red/15"
                        >
                          {t('Cancel')}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
                {!workloads.length && (
                  <tr><td colSpan={6} className="py-[1rem] text-center text-ink-3">{t('No cooperative workloads recorded yet.')}</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="rounded-card border border-line bg-panel p-[1rem]">
          <h2 className="text-[0.95rem] font-semibold text-white">{t('Workload Details')}</h2>
          {selected ? (
            <div className="mt-[0.6rem] space-y-[0.5rem] text-[0.78rem]">
              <div><span className="text-ink-3">{t('Origin')}:</span> <span className="text-white">{selected.originServerName ?? selected.originInstallationId}</span></div>
              <div><span className="text-ink-3">{t('Destination')}:</span> <span className="text-white">{selected.executionServerName ?? selected.executionInstallationId ?? t('Unassigned')}</span></div>
              <div><span className="text-ink-3">{t('Digest')}:</span> <span className="font-mono text-ink-2 break-all">{selected.imageDigest}</span></div>
              <div><span className="text-ink-3">{t('Retries')}:</span> <span className="text-white">{selected.retryCount} / {selected.maxRetries}</span></div>
              {selected.failureReason && <div className="text-red">{selected.failureReason}</div>}
              <div>
                <div className="font-medium text-ink-2">{t('Output Manifest')} ({selected.outputManifest.length})</div>
                {selected.outputManifest.map((o) => (
                  <div key={o.relativePath} className="mt-[0.2rem] font-mono text-[0.72rem] text-ink-3">
                    {o.relativePath} ({formatBytes(o.sizeBytes)}) · {o.sha256.slice(0, 12)}…
                  </div>
                ))}
              </div>
              {selected.logsTail && (
                <div>
                  <div className="font-medium text-ink-2">{t('Logs')}</div>
                  <pre className="mt-[0.25rem] max-h-[12rem] overflow-auto rounded bg-[#050d1a] p-[0.5rem] font-mono text-[0.72rem] text-ink-2">{selected.logsTail}</pre>
                </div>
              )}
            </div>
          ) : (
            <p className="mt-[0.6rem] text-[0.8rem] text-ink-3">{t('Select a workload to inspect execution attempts, cleanup status, outputs, and logs.')}</p>
          )}
        </div>
      </div>
    </section>
  );
}
