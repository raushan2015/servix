'use client';

import type { ComputeContributionMode, ComputeExecutionRuntime, ComputeProtectionMode } from '@servix/types';
import { useEffect, useState } from 'react';
import { useConnectPeers } from '@/features/connect/api/queries';
import { useActiveServer } from '@/features/connect/active-server-context';
import { useMe } from '@/features/profile/api/queries';
import { t } from '@/lib/i18n';
import { useUpdateComputePolicy } from '../api/actions/use-update-policy';
import { useUpsertComputePeerGrant } from '../api/actions/use-upsert-peer-grant';
import { useComputePeerGrants, useComputePolicy } from '../api/queries';
import { formatBytes, formatMillicores } from '../compute-format';
import { ComputeHeader } from './compute-header';

const GiB = 1024 * 1024 * 1024;
const MiB = 1024 * 1024;

export function ComputePoliciesView() {
  const { activeId, isRemote } = useActiveServer();
  const me = useMe().data;
  const canManage = me?.permissions.includes('compute:policy:manage') ?? false;
  const policyQ = useComputePolicy();
  const grantsQ = useComputePeerGrants(!isRemote || true);
  const peersQ = useConnectPeers(!isRemote);
  const updateMut = useUpdateComputePolicy();
  const grantMut = useUpsertComputePeerGrant();

  const p = policyQ.data?.policy;
  const cap = policyQ.data?.capacity;

  const [enabled, setEnabled] = useState(false);
  const [mode, setMode] = useState<ComputeContributionMode>('disabled');
  const [maxCpuMillicores, setMaxCpuMillicores] = useState(1000);
  const [maxMemGib, setMaxMemGib] = useState(1);
  const [maxStorageGib, setMaxStorageGib] = useState(2);
  const [maxPids, setMaxPids] = useState(64);
  const [minCpuHeadroomPct, setMinCpuHeadroomPct] = useState(25);
  const [minAvailMemMib, setMinAvailMemMib] = useState(1024);
  const [maxConcurrent, setMaxConcurrent] = useState(2);
  const [protectionMode, setProtectionMode] = useState<ComputeProtectionMode>('balanced');
  const [approvedStorage, setApprovedStorage] = useState('/var/lib/servix/compute');
  const [criticalServices, setCriticalServices] = useState('servix-api,servix-host-agent');
  const [scheduleTz, setScheduleTz] = useState('UTC');
  const [allowDocker, setAllowDocker] = useState(false);
  const [allowKvm, setAllowKvm] = useState(false);
  const [gpuEnabled, setGpuEnabled] = useState(false);
  const [maxGpuMemGib, setMaxGpuMemGib] = useState(0);
  const [approvedGpuIds, setApprovedGpuIds] = useState('');
  const [allowImagePull, setAllowImagePull] = useState(false);
  const [approvedRegistries, setApprovedRegistries] = useState('');
  const [approvedImagePatterns, setApprovedImagePatterns] = useState('');
  const [maxArtifactCacheGib, setMaxArtifactCacheGib] = useState(2);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!p) return;
    setEnabled(p.enabled);
    setMode(p.mode);
    setMaxCpuMillicores(p.maxCpuMillicores || 1000);
    setMaxMemGib(Math.max(0.25, Math.round((p.maxMemoryBytes / GiB) * 100) / 100) || 1);
    setMaxStorageGib(Math.max(0.25, Math.round((p.maxStorageBytes / GiB) * 100) / 100) || 2);
    setMaxPids(p.maxPids);
    setMinCpuHeadroomPct(p.minCpuHeadroomPct);
    setMinAvailMemMib(Math.round(p.minAvailableMemoryBytes / MiB));
    setMaxConcurrent(p.maxConcurrentWorkloads);
    setProtectionMode(p.protectionMode);
    setApprovedStorage(p.approvedStoragePaths.join(', '));
    setCriticalServices(p.criticalServices.join(', '));
    setScheduleTz(p.scheduleTimezone);
    setAllowDocker(p.allowedRuntimes.includes('docker'));
    setAllowKvm(p.allowedRuntimes.includes('kvm_libvirt'));
    setGpuEnabled(Boolean(p.gpuEnabled));
    setMaxGpuMemGib(Math.round(((p.maxGpuMemoryBytes ?? 0) / GiB) * 100) / 100);
    setApprovedGpuIds((p.approvedGpuIds ?? []).join(', '));
    setAllowImagePull(Boolean(p.allowImagePull));
    setApprovedRegistries((p.approvedRegistries ?? []).join(', '));
    setApprovedImagePatterns((p.approvedImagePatterns ?? []).join(', '));
    setMaxArtifactCacheGib(Math.max(0.25, Math.round(((p.maxArtifactCacheBytes ?? 2 * GiB) / GiB) * 100) / 100));
  }, [p, activeId]);

  const handleSave = () => {
    setMsg(null);
    const runtimes: ComputeExecutionRuntime[] = ['restricted_host'];
    if (allowDocker) runtimes.push('docker');
    if (allowKvm) runtimes.push('kvm_libvirt');
    const storagePaths = approvedStorage
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const services = criticalServices
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    updateMut.mutate(
      {
        enabled,
        mode: enabled && mode === 'disabled' ? 'dynamic' : mode,
        maxCpuMillicores,
        maxMemoryBytes: Math.round(maxMemGib * GiB),
        maxStorageBytes: Math.round(maxStorageGib * GiB),
        maxPids,
        minCpuHeadroomPct,
        minAvailableMemoryBytes: Math.round(minAvailMemMib * MiB),
        maxConcurrentWorkloads: maxConcurrent,
        protectionMode,
        allowedRuntimes: runtimes,
        approvedStoragePaths: storagePaths.length ? storagePaths : ['/var/lib/servix/compute'],
        criticalServices: services,
        scheduleTimezone: scheduleTz || 'UTC',
        gpuEnabled,
        maxGpuMemoryBytes: Math.max(0, Math.round(maxGpuMemGib * GiB)),
        approvedGpuIds: approvedGpuIds.split(',').map((s) => s.trim()).filter(Boolean),
        allowImagePull,
        approvedRegistries: approvedRegistries.split(',').map((s) => s.trim()).filter(Boolean),
        approvedImagePatterns: approvedImagePatterns.split(',').map((s) => s.trim()).filter(Boolean),
        maxArtifactCacheBytes: Math.max(64 * MiB, Math.round(maxArtifactCacheGib * GiB)),
      },
      {
        onSuccess: (updated) => {
          setMsg(
            updated.enforcementStatus.verified
              ? t('Policy saved (revision {rev}) and kernel limits verified.', { rev: updated.policyRevision })
              : t('Policy saved (revision {rev}), but kernel enforcement could not be verified: {err}', {
                  rev: updated.policyRevision,
                  err: updated.enforcementStatus.error ?? t('check host agent'),
                }),
          );
        },
        onError: (err) => setMsg(err instanceof Error ? err.message : t('Failed to update policy')),
      },
    );
  };

  const peers = peersQ.data ?? [];
  const grantsByPeer = new Map((grantsQ.data ?? []).map((g) => [g.peerId, g]));

  return (
    <section className="lg:col-start-2 lg:col-span-2 lg:row-start-1 flex min-h-0 flex-col gap-[0.9rem] overflow-y-auto pt-[0.35rem] pb-[1rem]">
      <ComputeHeader
        title={t('Contribution Policy')}
        subtitle={t('Configure explicit resource limits, production safety headroom, authorized peers, and verify applied kernel cgroups v2 controls.')}
      />

      {p && (
        <div className="grid grid-cols-1 gap-[0.9rem] xl:grid-cols-[1.5fr_1fr]">
          <div className="rounded-card border border-line bg-panel p-[1rem]">
            <div className="flex items-center justify-between border-b border-line pb-[0.65rem]">
              <div>
                <h2 className="text-[0.98rem] font-semibold text-white">{t('Resource Contribution Settings')}</h2>
                <p className="text-[0.75rem] text-ink-2">
                  {t('Policy revision: {rev} · Disabled by default on every server.', { rev: p.policyRevision })}
                </p>
              </div>
              <label className="flex items-center gap-[0.45rem] text-[0.84rem] font-medium text-white">
                <input
                  type="checkbox"
                  checked={enabled}
                  disabled={!canManage || p.emergencyStopActive}
                  onChange={(e) => setEnabled(e.target.checked)}
                  className="h-[1rem] w-[1rem] accent-brand"
                />
                {t('Enable Resource Contribution')}
              </label>
            </div>

            {p.emergencyStopActive && (
              <div className="mt-[0.7rem] rounded-[0.45rem] border border-red/50 bg-red/15 px-[0.75rem] py-[0.55rem] text-[0.8rem] text-red">
                {t('Emergency stop is active ({reason}). Clear Emergency Stop in the Protection tab before re-enabling contribution.', {
                  reason: p.emergencyStopReason ?? 'active',
                })}
              </div>
            )}

            <div className="mt-[0.85rem] grid grid-cols-1 gap-[0.75rem] sm:grid-cols-2">
              <label className="block text-[0.78rem] text-ink-2">
                {t('Contribution Mode')}
                <select
                  value={mode}
                  disabled={!canManage}
                  onChange={(e) => setMode(e.target.value as ComputeContributionMode)}
                  className="mt-[0.25rem] h-[2.2rem] w-full rounded-[0.4rem] border border-line-strong bg-field px-[0.6rem] text-[0.84rem] text-white"
                >
                  <option value="disabled">{t('Disabled')}</option>
                  <option value="fixed">{t('Fixed Budget')}</option>
                  <option value="dynamic">{t('Dynamic Idle Capacity')}</option>
                  <option value="scheduled">{t('Scheduled Window')}</option>
                </select>
              </label>

              <label className="block text-[0.78rem] text-ink-2">
                {t('Protection Mode')}
                <select
                  value={protectionMode}
                  disabled={!canManage}
                  onChange={(e) => setProtectionMode(e.target.value as ComputeProtectionMode)}
                  className="mt-[0.25rem] h-[2.2rem] w-full rounded-[0.4rem] border border-line-strong bg-field px-[0.6rem] text-[0.84rem] text-white"
                >
                  <option value="conservative">{t('Conservative')}</option>
                  <option value="balanced">{t('Balanced')}</option>
                  <option value="aggressive">{t('Aggressive')}</option>
                </select>
              </label>

              <label className="block text-[0.78rem] text-ink-2">
                {t('Max CPU Contribution (millicores)')}
                <input
                  type="number"
                  min={0}
                  step={100}
                  value={maxCpuMillicores}
                  disabled={!canManage}
                  onChange={(e) => setMaxCpuMillicores(Number(e.target.value))}
                  className="mt-[0.25rem] h-[2.2rem] w-full rounded-[0.4rem] border border-line-strong bg-field px-[0.6rem] text-[0.84rem] text-white"
                />
              </label>

              <label className="block text-[0.78rem] text-ink-2">
                {t('Max Memory Contribution (GiB)')}
                <input
                  type="number"
                  min={0}
                  step={0.25}
                  value={maxMemGib}
                  disabled={!canManage}
                  onChange={(e) => setMaxMemGib(Number(e.target.value))}
                  className="mt-[0.25rem] h-[2.2rem] w-full rounded-[0.4rem] border border-line-strong bg-field px-[0.6rem] text-[0.84rem] text-white"
                />
              </label>

              <label className="block text-[0.78rem] text-ink-2">
                {t('Max Temporary Storage (GiB)')}
                <input
                  type="number"
                  min={0}
                  step={0.5}
                  value={maxStorageGib}
                  disabled={!canManage}
                  onChange={(e) => setMaxStorageGib(Number(e.target.value))}
                  className="mt-[0.25rem] h-[2.2rem] w-full rounded-[0.4rem] border border-line-strong bg-field px-[0.6rem] text-[0.84rem] text-white"
                />
              </label>

              <label className="block text-[0.78rem] text-ink-2">
                {t('Max Process Limit (pids.max)')}
                <input
                  type="number"
                  min={4}
                  value={maxPids}
                  disabled={!canManage}
                  onChange={(e) => setMaxPids(Number(e.target.value))}
                  className="mt-[0.25rem] h-[2.2rem] w-full rounded-[0.4rem] border border-line-strong bg-field px-[0.6rem] text-[0.84rem] text-white"
                />
              </label>

              <label className="block text-[0.78rem] text-ink-2">
                {t('Min Production CPU Headroom (%)')}
                <input
                  type="number"
                  min={5}
                  max={95}
                  value={minCpuHeadroomPct}
                  disabled={!canManage}
                  onChange={(e) => setMinCpuHeadroomPct(Number(e.target.value))}
                  className="mt-[0.25rem] h-[2.2rem] w-full rounded-[0.4rem] border border-line-strong bg-field px-[0.6rem] text-[0.84rem] text-white"
                />
              </label>

              <label className="block text-[0.78rem] text-ink-2">
                {t('Min Available RAM Reserve (MiB)')}
                <input
                  type="number"
                  min={64}
                  step={128}
                  value={minAvailMemMib}
                  disabled={!canManage}
                  onChange={(e) => setMinAvailMemMib(Number(e.target.value))}
                  className="mt-[0.25rem] h-[2.2rem] w-full rounded-[0.4rem] border border-line-strong bg-field px-[0.6rem] text-[0.84rem] text-white"
                />
              </label>

              <label className="block text-[0.78rem] text-ink-2">
                {t('Max Concurrent Workloads')}
                <input
                  type="number"
                  min={1}
                  max={64}
                  value={maxConcurrent}
                  disabled={!canManage}
                  onChange={(e) => setMaxConcurrent(Number(e.target.value))}
                  className="mt-[0.25rem] h-[2.2rem] w-full rounded-[0.4rem] border border-line-strong bg-field px-[0.6rem] text-[0.84rem] text-white"
                />
              </label>

              <label className="block text-[0.78rem] text-ink-2">
                {t('Schedule Timezone (IANA)')}
                <input
                  type="text"
                  value={scheduleTz}
                  disabled={!canManage}
                  onChange={(e) => setScheduleTz(e.target.value)}
                  className="mt-[0.25rem] h-[2.2rem] w-full rounded-[0.4rem] border border-line-strong bg-field px-[0.6rem] text-[0.84rem] text-white"
                />
              </label>

              <label className="block text-[0.78rem] text-ink-2 sm:col-span-2">
                {t('Approved Workload Storage Paths (comma-separated)')}
                <input
                  type="text"
                  value={approvedStorage}
                  disabled={!canManage}
                  onChange={(e) => setApprovedStorage(e.target.value)}
                  className="mt-[0.25rem] h-[2.2rem] w-full rounded-[0.4rem] border border-line-strong bg-field px-[0.6rem] text-[0.84rem] text-white"
                />
              </label>

              <label className="block text-[0.78rem] text-ink-2 sm:col-span-2">
                {t('Critical Production Services (comma-separated systemd units)')}
                <input
                  type="text"
                  value={criticalServices}
                  disabled={!canManage}
                  onChange={(e) => setCriticalServices(e.target.value)}
                  className="mt-[0.25rem] h-[2.2rem] w-full rounded-[0.4rem] border border-line-strong bg-field px-[0.6rem] text-[0.84rem] text-white"
                />
              </label>

              <label className="flex items-center gap-[0.45rem] text-[0.8rem] text-ink sm:col-span-2">
                <input
                  type="checkbox"
                  checked={allowDocker}
                  disabled={!canManage}
                  onChange={(e) => setAllowDocker(e.target.checked)}
                  className="h-[0.95rem] w-[0.95rem] accent-brand"
                />
                {t('Allow hardened Docker workload runtime (non-root, --network=none, --cap-drop=ALL)')}
              </label>

              <label className="flex items-center gap-[0.45rem] text-[0.8rem] text-ink sm:col-span-2">
                <input
                  type="checkbox"
                  checked={allowKvm}
                  disabled={!canManage}
                  onChange={(e) => setAllowKvm(e.target.checked)}
                  className="h-[0.95rem] w-[0.95rem] accent-brand"
                />
                {t('Allow disposable KVM/libvirt VM workload runtime (isolated QEMU guest overlay)')}
              </label>

              <label className="flex items-center gap-[0.45rem] text-[0.8rem] text-ink sm:col-span-2">
                <input
                  type="checkbox"
                  checked={gpuEnabled}
                  disabled={!canManage}
                  onChange={(e) => setGpuEnabled(e.target.checked)}
                  className="h-[0.95rem] w-[0.95rem] accent-brand"
                />
                {t('Enable Opt-In GPU Contribution Accounting (Disabled by Default)')}
              </label>

              <label className="block text-[0.78rem] text-ink-2">
                {t('Max GPU Memory Cap (GiB)')}
                <input
                  type="number"
                  min={0}
                  step={0.5}
                  value={maxGpuMemGib}
                  disabled={!canManage || !gpuEnabled}
                  onChange={(e) => setMaxGpuMemGib(Number(e.target.value))}
                  className="mt-[0.25rem] h-[2.2rem] w-full rounded-[0.4rem] border border-line-strong bg-field px-[0.6rem] text-[0.84rem] text-white"
                />
              </label>

              <label className="block text-[0.78rem] text-ink-2 sm:col-span-2">
                {t('Approved GPU Device IDs (comma-separated)')}
                <input
                  type="text"
                  value={approvedGpuIds}
                  disabled={!canManage || !gpuEnabled}
                  placeholder="gpu-0, pci-0000:01:00.0"
                  onChange={(e) => setApprovedGpuIds(e.target.value)}
                  className="mt-[0.25rem] h-[2.2rem] w-full rounded-[0.4rem] border border-line-strong bg-field px-[0.6rem] text-[0.84rem] text-white"
                />
              </label>

              <label className="flex items-center gap-[0.45rem] text-[0.8rem] text-ink sm:col-span-2">
                <input
                  type="checkbox"
                  checked={allowImagePull}
                  disabled={!canManage}
                  onChange={(e) => setAllowImagePull(e.target.checked)}
                  className="h-[0.95rem] w-[0.95rem] accent-brand"
                />
                {t('Allow policy-controlled Docker image pulls for approved registries & patterns')}
              </label>

              <label className="block text-[0.78rem] text-ink-2">
                {t('Approved Container Registries (comma-separated)')}
                <input
                  type="text"
                  value={approvedRegistries}
                  disabled={!canManage}
                  placeholder="docker.io, ghcr.io"
                  onChange={(e) => setApprovedRegistries(e.target.value)}
                  className="mt-[0.25rem] h-[2.2rem] w-full rounded-[0.4rem] border border-line-strong bg-field px-[0.6rem] text-[0.84rem] text-white"
                />
              </label>

              <label className="block text-[0.78rem] text-ink-2">
                {t('Approved Image Patterns (comma-separated)')}
                <input
                  type="text"
                  value={approvedImagePatterns}
                  disabled={!canManage}
                  placeholder="library/alpine, myorg/*"
                  onChange={(e) => setApprovedImagePatterns(e.target.value)}
                  className="mt-[0.25rem] h-[2.2rem] w-full rounded-[0.4rem] border border-line-strong bg-field px-[0.6rem] text-[0.84rem] text-white"
                />
              </label>

              <label className="block text-[0.78rem] text-ink-2">
                {t('Max Artifact CAS Cache (GiB)')}
                <input
                  type="number"
                  min={0.25}
                  step={0.5}
                  value={maxArtifactCacheGib}
                  disabled={!canManage}
                  onChange={(e) => setMaxArtifactCacheGib(Number(e.target.value))}
                  className="mt-[0.25rem] h-[2.2rem] w-full rounded-[0.4rem] border border-line-strong bg-field px-[0.6rem] text-[0.84rem] text-white"
                />
              </label>
            </div>

            {msg && <p className="mt-[0.75rem] text-[0.8rem] text-brand-2">{msg}</p>}

            {canManage && (
              <div className="mt-[0.9rem] flex justify-end">
                <button
                  type="button"
                  onClick={handleSave}
                  disabled={updateMut.isPending}
                  className="h-[2.25rem] rounded-[0.45rem] bg-brand px-[1rem] text-[0.84rem] font-semibold text-white hover:bg-brand-2 disabled:opacity-50"
                >
                  {updateMut.isPending ? t('Applying & Verifying...') : t('Save & Verify Kernel Enforcement')}
                </button>
              </div>
            )}
          </div>

          <div className="space-y-[0.9rem]">
            <div className="rounded-card border border-line bg-panel p-[1rem]">
              <h2 className="text-[0.95rem] font-semibold text-white">{t('Applied Kernel Enforcement')}</h2>
              <p className="text-[0.74rem] text-ink-2">
                {t('Read back from Linux cgroups v2 / systemd after applying policy. Never marked enforced from saved config alone.')}
              </p>
              <dl className="mt-[0.65rem] space-y-[0.3rem] text-[0.78rem] text-ink-2">
                <div className="flex justify-between">
                  <dt>{t('Verification Status')}</dt>
                  <dd className={p.enforcementStatus.verified ? 'font-semibold text-green' : 'font-semibold text-amber'}>
                    {p.enforcementStatus.verified ? t('Verified Enforced') : t('Unverified / Inactive')}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt>{t('Applied Revision')}</dt>
                  <dd className="text-white">{p.lastAppliedRevision} / {p.policyRevision}</dd>
                </div>
                <div className="flex justify-between">
                  <dt>{t('Hierarchy')}</dt>
                  <dd className="text-white">{p.enforcementStatus.hierarchyPath ?? '—'}</dd>
                </div>
                <div className="flex justify-between">
                  <dt>{t('cpu.max / CPUQuota')}</dt>
                  <dd className="text-white">{formatMillicores(p.enforcementStatus.cpuQuotaMillicores)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt>{t('memory.max / memory.high')}</dt>
                  <dd className="text-white">
                    {formatBytes(p.enforcementStatus.memoryMaxBytes)} / {formatBytes(p.enforcementStatus.memoryHighBytes)}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt>{t('memory.swap.max')}</dt>
                  <dd className="text-white">{formatBytes(p.enforcementStatus.memorySwapMaxBytes)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt>{t('pids.max / TasksMax')}</dt>
                  <dd className="text-white">{p.enforcementStatus.pidsMax ?? '—'}</dd>
                </div>
              </dl>
              {p.enforcementStatus.error && (
                <p className="mt-[0.5rem] text-[0.74rem] text-red">{p.enforcementStatus.error}</p>
              )}
            </div>

            {cap && (
              <div className="rounded-card border border-line bg-panel p-[1rem]">
                <h2 className="text-[0.95rem] font-semibold text-white">{t('Live Eligible Capacity Preview')}</h2>
                <dl className="mt-[0.6rem] space-y-[0.28rem] text-[0.78rem] text-ink-2">
                  <div className="flex justify-between">
                    <dt>{t('Eligible CPU')}</dt>
                    <dd className="font-semibold text-white">{formatMillicores(cap.eligibleCpuMillicores)}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt>{t('Eligible Memory')}</dt>
                    <dd className="font-semibold text-white">{formatBytes(cap.eligibleMemoryBytes)}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt>{t('Eligible Storage')}</dt>
                    <dd className="font-semibold text-white">{formatBytes(cap.eligibleStorageBytes)}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt>{t('Reserved Headroom')}</dt>
                    <dd className="text-white">{formatMillicores(cap.reservedCpuHeadroomMillicores)} · {formatBytes(cap.minAvailableMemoryReserveBytes)}</dd>
                  </div>
                </dl>
                {cap.reasonCodes.length > 0 && (
                  <p className="mt-[0.45rem] text-[0.74rem] text-amber">
                    {t('Eligibility blocks')}: {cap.reasonCodes.join(', ')}
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {!isRemote && (
        <div className="rounded-card border border-line bg-panel p-[1rem]">
          <h2 className="text-[0.95rem] font-semibold text-white">{t('Authorized Requesting Peers')}</h2>
          <p className="text-[0.75rem] text-ink-2">
            {t('Connected peers receive zero Compute access by default. Explicitly authorize which peers may query capacity and submit bounded diagnostic reservations.')}
          </p>
          <div className="mt-[0.7rem] space-y-[0.45rem]">
            {peers.length === 0 ? (
              <p className="text-[0.8rem] text-muted">{t('No connected Servix Connect peers found.')}</p>
            ) : (
              peers.map((peer) => {
                const grant = grantsByPeer.get(peer.id);
                const authorized = Boolean(grant?.enabled);
                return (
                  <div
                    key={peer.id}
                    className="flex flex-wrap items-center justify-between gap-[0.6rem] rounded-[0.45rem] border border-line bg-[#061325] px-[0.85rem] py-[0.6rem]"
                  >
                    <div>
                      <div className="font-medium text-white">{peer.displayName}</div>
                      <div className="text-[0.72rem] text-muted">{peer.peerInstallationId}</div>
                    </div>
                    <button
                      type="button"
                      disabled={!canManage || grantMut.isPending}
                      onClick={() =>
                        grantMut.mutate({
                          peerId: peer.id,
                          body: {
                            enabled: !authorized,
                            allowedWorkloadCategories: ['diagnostic'],
                            allowedRuntimes: ['restricted_host'],
                          },
                        })
                      }
                      className={`h-[2rem] rounded-[0.4rem] border px-[0.75rem] text-[0.78rem] font-medium ${
                        authorized
                          ? 'border-green/45 bg-green/15 text-green hover:bg-green/25'
                          : 'border-line-strong bg-field text-ink hover:border-brand/60'
                      }`}
                    >
                      {authorized ? t('Authorized (Click to Revoke)') : t('Authorize Peer')}
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </section>
  );
}
