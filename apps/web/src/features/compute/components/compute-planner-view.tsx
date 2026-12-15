// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { ComputeWorkloadPlanView } from '@servix/types';
import { useState } from 'react';
import { useServerApi } from '@/lib/use-server-api';
import { useMe } from '@/features/profile/api/queries';
import { t } from '@/lib/i18n';
import {
  useCancelLogicalPlan,
  useDryRunLogicalPlan,
  useReplanLogicalPlan,
  useRunComputeBenchmark,
  useSubmitLogicalPlan,
} from '../api/actions/use-phase5-actions';
import {
  useComputeAdapters,
  useComputeComparison,
  useComputePlans,
  useComputeStragglers,
} from '../api/queries';
import { formatBytes } from '../compute-format';
import { ComputeHeader } from './compute-header';

export function ComputePlannerView() {
  const { can } = useServerApi();
  const me = useMe().data;
  const canPlan = me?.permissions.includes('compute:plans:manage') && can('compute:plans:manage');
  const adaptersQ = useComputeAdapters();
  const plansQ = useComputePlans(20);
  const compQ = useComputeComparison();
  const stragglersQ = useComputeStragglers();

  const dryRunMut = useDryRunLogicalPlan();
  const submitMut = useSubmitLogicalPlan();
  const replanMut = useReplanLogicalPlan();
  const cancelMut = useCancelLogicalPlan();
  const benchMut = useRunComputeBenchmark();

  const [name, setName] = useState('Dataset Associative Sum');
  const [adapterId, setAdapterId] = useState<'dataset_processing' | 'image_processing' | 'media_processing' | 'scientific_processing' | 'file_processing'>('dataset_processing');
  const [itemCount, setItemCount] = useState(24);
  const [preview, setPreview] = useState<ComputeWorkloadPlanView | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const buildPayload = (executeSynchronously: boolean) => {
    if (adapterId === 'dataset_processing') {
      const data = Array.from({ length: itemCount }, (_, i) => JSON.stringify({ id: i, value: i + 1 })).join('\n');
      return {
        name,
        adapterId,
        category: 'data_processing' as const,
        operation: 'sum',
        input: { format: 'ndjson', field: 'value', schema: ['id', 'value'], data },
        capabilities: ['remotely_executable', 'independently_executable', 'partitionable', 'parallelizable', 'stateless', 'restartable'] as const,
        distributionStrategy: 'parallel_batch' as const,
        sideEffects: 'none' as const,
        idempotent: true,
        duplicateExecutionTolerant: true,
        stateOwnership: 'shared_stateless' as const,
        checkpointSupport: 'none' as const,
        preemptionBehavior: 'none' as const,
        dataLocality: 'any' as const,
        networkSensitivity: 'low' as const,
        cpuMillicores: 500,
        memoryBytes: 64 * 1024 * 1024,
        storageBytes: 16 * 1024 * 1024,
        maxDurationSec: 60,
        image: 'node:24-alpine',
        imageDigest: 'sha256:' + '0'.repeat(64),
        executeSynchronously,
      };
    }
    if (adapterId === 'scientific_processing') {
      return {
        name,
        adapterId,
        category: 'scientific_computing' as const,
        operation: 'monte_carlo_pi',
        input: { samples: Math.max(1000, itemCount * 10000), seed: 42 },
        capabilities: ['remotely_executable', 'independently_executable', 'partitionable', 'parallelizable', 'stateless', 'restartable'] as const,
        distributionStrategy: 'parallel_batch' as const,
        sideEffects: 'none' as const,
        idempotent: true,
        duplicateExecutionTolerant: true,
        stateOwnership: 'shared_stateless' as const,
        checkpointSupport: 'none' as const,
        preemptionBehavior: 'none' as const,
        dataLocality: 'any' as const,
        networkSensitivity: 'low' as const,
        cpuMillicores: 500,
        memoryBytes: 64 * 1024 * 1024,
        storageBytes: 16 * 1024 * 1024,
        maxDurationSec: 60,
        image: 'servix/compute-runner:v1',
        imageDigest: 'sha256:' + '0'.repeat(64),
        executeSynchronously,
      };
    }
    if (adapterId === 'file_processing') {
      const files = Array.from({ length: itemCount }, (_, i) => ({
        name: `chunk-${i}.txt`,
        content: `servix-compute-file-processing-record-${i}\n`.repeat(12),
      }));
      return {
        name,
        adapterId,
        category: 'data_processing' as const,
        operation: 'compress_gzip',
        input: { files },
        capabilities: ['remotely_executable', 'independently_executable', 'partitionable', 'parallelizable', 'stateless', 'restartable'] as const,
        distributionStrategy: 'parallel_batch' as const,
        sideEffects: 'none' as const,
        idempotent: true,
        duplicateExecutionTolerant: true,
        stateOwnership: 'shared_stateless' as const,
        checkpointSupport: 'none' as const,
        preemptionBehavior: 'none' as const,
        dataLocality: 'any' as const,
        networkSensitivity: 'low' as const,
        cpuMillicores: 500,
        memoryBytes: 64 * 1024 * 1024,
        storageBytes: 16 * 1024 * 1024,
        maxDurationSec: 60,
        image: 'servix/compute-runner:v1',
        imageDigest: 'sha256:' + '0'.repeat(64),
        executeSynchronously,
      };
    }
    const items = Array.from({ length: itemCount }, (_, i) => ({
      id: `item-${i}`,
      sha256: `${i}`.padStart(64, '0'),
      bytes: 16384,
      format: adapterId === 'image_processing' ? 'ppm' : 'mp4',
      codec: 'h264',
      sampleRate: 48000,
      keyframeAligned: true,
      width: 640,
      height: 480,
    }));
    return {
      name,
      adapterId,
      category: adapterId === 'image_processing' ? ('image_processing' as const) : ('video_encoding' as const),
      operation: adapterId === 'image_processing' ? 'resize' : 'transcode_segments',
      input: adapterId === 'image_processing' ? { items, width: 320, height: 240 } : { segments: items, targetCodec: 'h264' },
      capabilities: ['remotely_executable', 'independently_executable', 'partitionable', 'parallelizable', 'stateless', 'restartable'] as const,
      distributionStrategy: 'parallel_batch' as const,
      sideEffects: 'none' as const,
      idempotent: true,
      duplicateExecutionTolerant: true,
      stateOwnership: 'shared_stateless' as const,
      checkpointSupport: 'none' as const,
      preemptionBehavior: 'none' as const,
      dataLocality: 'any' as const,
      networkSensitivity: 'low' as const,
      cpuMillicores: 500,
      memoryBytes: 64 * 1024 * 1024,
      storageBytes: 16 * 1024 * 1024,
      maxDurationSec: 120,
      image: 'node:24-alpine',
      imageDigest: 'sha256:' + '0'.repeat(64),
      executeSynchronously,
    };
  };

  const runDry = () => {
    setErr(null);
    dryRunMut.mutate(buildPayload(false) as never, {
      onSuccess: (d) => setPreview(d),
      onError: (e) => setErr(e instanceof Error ? e.message : t('Failed to preview workload plan')),
    });
  };

  const runPlan = () => {
    setErr(null);
    submitMut.mutate(buildPayload(true) as never, {
      onSuccess: (d) => setPreview(d),
      onError: (e) => setErr(e instanceof Error ? e.message : t('Failed to execute planned workload')),
    });
  };

  const comp = compQ.data;

  return (
    <section className="lg:col-start-2 lg:col-span-2 lg:row-start-1 flex min-h-0 flex-col gap-[0.9rem] overflow-y-auto pt-[0.35rem] pb-[1rem]">
      <ComputeHeader
        title={t('Workload Planner & Performance Comparison')}
        subtitle={t('Inspect workload capabilities, preview whole-workload splitting across authorized peers vs local-only execution, monitor distributed partitions & aggregation checksums, and verify measured benchmark speedups.')}
      />

      {adaptersQ.data && (
        <div className="rounded-card border border-line bg-panel p-[1rem]">
          <h2 className="text-[0.95rem] font-semibold text-white">{t('Registered Workload Adapters')}</h2>
          <div className="mt-[0.65rem] grid grid-cols-1 gap-[0.6rem] md:grid-cols-3">
            {adaptersQ.data.map((a) => (
              <div key={a.adapterId} className="rounded-[0.45rem] border border-line bg-[#061325] p-[0.75rem]">
                <div className="flex items-center justify-between">
                  <strong className="font-mono text-[0.82rem] text-brand-2">{a.adapterId}</strong>
                  <span className="text-[0.72rem] text-ink-3">v{a.version}</span>
                </div>
                <p className="mt-[0.25rem] text-[0.74rem] text-ink-2">
                  {t('Operations')}: {a.supportedOperations.join(', ')}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="rounded-card border border-line bg-panel p-[1rem]">
        <h2 className="text-[0.95rem] font-semibold text-white">{t('Dry-Run Planner & Adaptive Splitting')}</h2>
        <div className="mt-[0.7rem] grid grid-cols-1 gap-[0.65rem] sm:grid-cols-3">
          <label className="block text-[0.78rem] text-ink-2">
            {t('Plan Name')}
            <input value={name} onChange={(e) => setName(e.target.value)} className="mt-[0.25rem] h-[2.2rem] w-full rounded-[0.4rem] border border-line-strong bg-field px-[0.6rem] text-[0.82rem] text-white" />
          </label>
          <label className="block text-[0.78rem] text-ink-2">
            {t('Adapter')}
            <select value={adapterId} onChange={(e) => setAdapterId(e.target.value as never)} className="mt-[0.25rem] h-[2.2rem] w-full rounded-[0.4rem] border border-line-strong bg-field px-[0.6rem] text-[0.82rem] text-white">
              <option value="dataset_processing">{t('Dataset Processing')}</option>
              <option value="scientific_processing">{t('Scientific Computation')}</option>
              <option value="file_processing">{t('File Processing & Compression')}</option>
              <option value="image_processing">{t('Image Processing')}</option>
              <option value="media_processing">{t('Media Processing')}</option>
            </select>
          </label>
          <label className="block text-[0.78rem] text-ink-2">
            {t('Work Items / Records')}
            <input type="number" min={2} max={5000} value={itemCount} onChange={(e) => setItemCount(Number(e.target.value))} className="mt-[0.25rem] h-[2.2rem] w-full rounded-[0.4rem] border border-line-strong bg-field px-[0.6rem] text-[0.82rem] text-white" />
          </label>
        </div>
        {err && <p className="mt-[0.5rem] text-[0.8rem] text-red">{err}</p>}
        <div className="mt-[0.75rem] flex flex-wrap gap-[0.55rem]">
          <button type="button" onClick={runDry} disabled={dryRunMut.isPending} className="rounded-[0.4rem] border border-brand/50 bg-brand/15 px-[0.85rem] py-[0.4rem] text-[0.8rem] font-semibold text-brand-2 hover:bg-brand/25">
            {t('Dry-Run Plan Preview')}
          </button>
          {canPlan && (
            <>
              <button type="button" onClick={runPlan} disabled={submitMut.isPending} className="rounded-[0.4rem] bg-brand px-[0.9rem] py-[0.4rem] text-[0.8rem] font-semibold text-white hover:bg-brand/90">
                {t('Execute & Aggregate')}
              </button>
              <button type="button" onClick={() => benchMut.mutate({ suiteName: 'web-standard', adapterId: 'dataset_processing', operation: 'sum', itemCount: Math.max(8, itemCount), compareMode: 'both' })} disabled={benchMut.isPending} className="rounded-[0.4rem] border border-line-strong bg-field px-[0.85rem] py-[0.4rem] text-[0.8rem] text-ink hover:text-white">
                {t('Run Identical-Workload Benchmark')}
              </button>
            </>
          )}
        </div>

        {preview && (
          <div className="mt-[0.85rem] rounded-[0.45rem] border border-line bg-[#061325] p-[0.8rem] text-[0.8rem]">
            <div className="flex flex-wrap items-center justify-between gap-[0.5rem]">
              <strong className="text-white">{preview.name} · {preview.chosenPlan}</strong>
              <span className="font-mono text-[0.74rem] text-brand-2">
                {t('Confidence')}: {preview.predictionConfidence} · {t('Partitions')}: {preview.partitionCount}
              </span>
            </div>
            <p className="mt-[0.25rem] text-ink-2">{preview.reason}</p>
            <div className="mt-[0.5rem] grid grid-cols-2 gap-[0.5rem] sm:grid-cols-4 text-[0.76rem]">
              <div><span className="text-ink-3">{t('Est. Local')}: </span><strong className="text-white">{preview.estimatedLocalMs ?? '—'} ms</strong></div>
              <div><span className="text-ink-3">{t('Est. Distributed')}: </span><strong className="text-white">{preview.estimatedDistributedMs ?? '—'} ms</strong></div>
              <div><span className="text-ink-3">{t('Est. Transfer')}: </span><strong className="text-white">{preview.estimatedTransferMs} ms</strong></div>
              <div><span className="text-ink-3">{t('Est. Gain')}: </span><strong className="text-white">{preview.estimatedImprovementPct ?? '—'}%</strong></div>
            </div>
          </div>
        )}
      </div>

      {comp && (
        <div className="rounded-card border border-line bg-panel p-[1rem]">
          <h2 className="text-[0.95rem] font-semibold text-white">{t('Performance Comparison & Overhead Ledger')}</h2>
          <p className="mt-[0.2rem] text-[0.75rem] text-ink-3">
            {t('Measured timings are strictly separated from estimated counterfactual local baselines.')}
          </p>
          <div className="mt-[0.7rem] grid grid-cols-2 gap-[0.6rem] sm:grid-cols-4">
            <div className="rounded border border-line bg-[#061325] p-[0.6rem]">
              <div className="text-[0.72rem] text-ink-3">{t('Measured Local (avg)')}</div>
              <div className="text-[0.95rem] font-semibold text-white">{comp.avgMeasuredLocalMs ?? '—'} ms</div>
            </div>
            <div className="rounded border border-line bg-[#061325] p-[0.6rem]">
              <div className="text-[0.72rem] text-ink-3">{t('Measured Distributed (avg)')}</div>
              <div className="text-[0.95rem] font-semibold text-white">{comp.avgMeasuredDistributedMs ?? '—'} ms</div>
            </div>
            <div className="rounded border border-line bg-[#061325] p-[0.6rem]">
              <div className="text-[0.72rem] text-ink-3">{t('Est. Counterfactual Local')}</div>
              <div className="text-[0.95rem] font-semibold text-ink-2">{comp.avgEstimatedLocalBaselineMs ?? '—'} ms</div>
            </div>
            <div className="rounded border border-line bg-[#061325] p-[0.6rem]">
              <div className="text-[0.72rem] text-ink-3">{t('Retained Local (Inefficient)')}</div>
              <div className="text-[0.95rem] font-semibold text-white">{comp.retainedLocalInefficientCount}</div>
            </div>
          </div>
          <div className="mt-[0.55rem] flex flex-wrap gap-[1rem] text-[0.76rem] text-ink-2">
            <span>{t('Transferred')}: <strong className="text-white">{formatBytes(comp.totalTransferredBytes)}</strong></span>
            <span>{t('Avg Partitioning')}: <strong className="text-white">{comp.avgPartitioningMs ?? '—'} ms</strong></span>
            <span>{t('Avg Aggregation')}: <strong className="text-white">{comp.avgAggregationMs ?? '—'} ms</strong></span>
            <span>{t('Reclamations')}: <strong className="text-white">{comp.reclamationEventsCount}</strong></span>
          </div>

          {comp.benchmarks.length > 0 && (
            <div className="mt-[0.75rem] overflow-x-auto">
              <table className="w-full text-left text-[0.78rem]">
                <thead>
                  <tr className="border-b border-line text-ink-3">
                    <th className="py-[0.4rem] pr-[0.5rem]">{t('Suite')}</th>
                    <th className="py-[0.4rem] pr-[0.5rem]">{t('Local (ms)')}</th>
                    <th className="py-[0.4rem] pr-[0.5rem]">{t('Distributed (ms)')}</th>
                    <th className="py-[0.4rem] pr-[0.5rem]">{t('Speedup')}</th>
                    <th className="py-[0.4rem]">{t('Status')}</th>
                  </tr>
                </thead>
                <tbody>
                  {comp.benchmarks.map((b) => (
                    <tr key={b.id} className="border-b border-line/50">
                      <td className="py-[0.4rem] pr-[0.5rem] text-white">{b.suiteName} ({b.itemCount})</td>
                      <td className="py-[0.4rem] pr-[0.5rem] text-ink-2">{b.localDurationMs}</td>
                      <td className="py-[0.4rem] pr-[0.5rem] text-ink-2">{b.distributedDurationMs ?? '—'}</td>
                      <td className="py-[0.4rem] pr-[0.5rem] text-brand-2">{b.speedupRatio ? `${b.speedupRatio}x` : '—'}</td>
                      <td className="py-[0.4rem] text-ink-2">{b.retainedLocalReason ? t('Retained locally') : b.outputVerified ? t('Verified') : t('Unverified')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {(plansQ.data?.length ?? 0) > 0 && (
        <div className="rounded-card border border-line bg-panel p-[1rem]">
          <h2 className="text-[0.95rem] font-semibold text-white">{t('Distributed Workload Plans & Partitions')}</h2>
          <div className="mt-[0.65rem] space-y-[0.55rem]">
            {plansQ.data!.map((p) => (
              <div key={p.id} className="rounded-[0.45rem] border border-line bg-[#061325] p-[0.75rem] text-[0.78rem]">
                <div className="flex flex-wrap items-center justify-between gap-[0.4rem]">
                  <strong className="text-white">{p.name} ({p.adapterId ?? 'custom'})</strong>
                  <div className="flex items-center gap-[0.45rem]">
                    <span className="font-mono text-[0.72rem] text-brand-2">{p.chosenPlan} · {p.state}</span>
                    {canPlan && (p.state === 'running' || p.state === 'planned' || p.state === 'aggregating') && (
                      <>
                        {p.state === 'running' && (
                          <button type="button" onClick={() => replanMut.mutate(p.id)} className="rounded border border-line px-[0.45rem] py-[0.12rem] text-[0.72rem] text-ink hover:text-white">
                            {t('Re-evaluate Pending')}
                          </button>
                        )}
                        <button type="button" onClick={() => cancelMut.mutate(p.id)} disabled={cancelMut.isPending} className="rounded border border-red/40 bg-red/10 px-[0.45rem] py-[0.12rem] text-[0.72rem] text-red hover:bg-red/20">
                          {t('Cancel')}
                        </button>
                      </>
                    )}
                  </div>
                </div>
                <p className="mt-[0.2rem] text-ink-3">
                  {p.executionMode === 'local_isolated' ? t('Local') : p.executionMode === 'distributed_isolated' ? t('Remote') : p.executionMode ?? '—'} · {t('Partitions')}: {p.partitionCount} · {t('Duration')}: {p.actualDurationMs ?? '—'} ms · {t('Transferred')}: {formatBytes(p.totalTransferredBytes)} · {t('Checksum')}: {p.outputChecksumSha256?.slice(0, 12) ?? '—'}
                </p>
                {(p.partitions?.length ?? 0) > 0 && (
                  <div className="mt-[0.4rem] space-y-[0.15rem] border-t border-line/60 pt-[0.35rem] font-mono text-[0.7rem] text-ink-3">
                    {(p.partitions ?? []).map((part) => (
                      <div key={part.partitionId} className="flex flex-wrap justify-between gap-[0.4rem]">
                        <span>
                          {part.partitionId} [{part.rangeStart}..{part.rangeEnd}) · {part.state}
                        </span>
                        <span>
                          {t('Planned')}: {(part.plannedInstallationId ?? part.assignedInstallationId).slice(0, 8)} → {t('Actual')}:{' '}
                          {part.actualInstallationId ? `${part.actualInstallationId.slice(0, 8)} (${part.executionOrigin ?? 'actual'})` : t('Pending')} ·{' '}
                          {formatBytes(part.actualTransferredBytes ?? 0)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {(stragglersQ.data?.length ?? 0) > 0 && (
        <div className="rounded-card border border-amber/40 bg-panel p-[1rem]">
          <h2 className="text-[0.95rem] font-semibold text-amber">{t('Straggler Detections')}</h2>
          <ul className="mt-[0.5rem] space-y-[0.35rem] text-[0.78rem] text-ink-2">
            {stragglersQ.data!.map((s) => (
              <li key={`${s.planId}-${s.partitionId}`}>
                {s.partitionId} @ {s.serverName ?? s.installationId}: {s.slowdownRatio}x ({s.elapsedMs}ms / {s.expectedMs}ms) — {s.actionTaken}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
