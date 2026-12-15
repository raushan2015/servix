// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { t } from '@/lib/i18n';
import { useComputePool } from '../api/queries';
import { formatBytes, formatMillicores } from '../compute-format';
import { ComputeHeader } from './compute-header';

export function ComputeNodesView() {
  const poolQ = useComputePool();
  const nodes = poolQ.data?.nodes ?? [];

  return (
    <section className="lg:col-start-2 lg:col-span-2 lg:row-start-1 flex min-h-0 flex-col gap-[0.9rem] overflow-y-auto pt-[0.35rem] pb-[1rem]">
      <ComputeHeader
        poolWide
        title={t('Computing Nodes')}
        subtitle={t('Detailed hardware inventory, OS kernel capabilities, storage pools, GPU detection, and unsupported enforcement checks.')}
      />

      <div className="grid grid-cols-1 gap-[0.9rem]">
        {nodes.map((node) => {
          const inv = node.inventory;
          const caps = inv?.capabilities;
          return (
            <div key={node.installationId} className="rounded-card border border-line bg-panel p-[1rem]">
              <div className="flex flex-wrap items-center justify-between gap-[0.5rem] border-b border-line pb-[0.7rem]">
                <div>
                  <h2 className="text-[1.05rem] font-semibold text-white">
                    {node.serverName} {node.isLocal ? `(${t('Local')})` : ''}
                  </h2>
                  <p className="text-[0.76rem] text-ink-2">
                    {inv ? `${inv.osName} · ${inv.kernelVersion} · ${inv.arch} · Servix ${inv.servixVersion}` : t('Inventory unavailable')}
                  </p>
                </div>
                <div className="text-right text-[0.74rem] text-muted">
                  <div>ID: {node.installationId}</div>
                  <div>{t('Policy Rev')}: {node.policyRevision} · {t('Seq')}: {node.snapshotSequence}</div>
                </div>
              </div>

              {inv && caps ? (
                <div className="mt-[0.85rem] grid grid-cols-1 gap-[0.85rem] lg:grid-cols-3">
                  <div className="rounded-[0.45rem] border border-line bg-[#061325] p-[0.75rem]">
                    <h3 className="text-[0.8rem] font-semibold text-white">{t('CPU & Memory')}</h3>
                    <dl className="mt-[0.45rem] space-y-[0.25rem] text-[0.76rem] text-ink-2">
                      <div className="flex justify-between gap-[0.5rem]">
                        <dt>{t('Model')}</dt>
                        <dd className="truncate text-white">{inv.cpu.model}</dd>
                      </div>
                      <div className="flex justify-between">
                        <dt>{t('Cores / Threads')}</dt>
                        <dd className="text-white">{inv.cpu.physicalCores} / {inv.cpu.logicalProcessors}</dd>
                      </div>
                      <div className="flex justify-between">
                        <dt>{t('Effective Capacity')}</dt>
                        <dd className="text-white">{formatMillicores(inv.cpu.effectiveMillicores)}</dd>
                      </div>
                      <div className="flex justify-between">
                        <dt>{t('Available RAM (MemAvailable)')}</dt>
                        <dd className="text-white">{formatBytes(inv.memory.availableBytes)} / {formatBytes(inv.memory.totalBytes)}</dd>
                      </div>
                      <div className="flex justify-between">
                        <dt>{t('Swap (excluded from RAM)')}</dt>
                        <dd className="text-white">{formatBytes(inv.memory.swapUsedBytes)} / {formatBytes(inv.memory.swapTotalBytes)}</dd>
                      </div>
                      <div className="flex justify-between">
                        <dt>{t('PSI (CPU / Mem / IO avg10)')}</dt>
                        <dd className="text-white">
                          {inv.cpu.psiSomeAvg10 ?? '—'}% / {inv.memory.psiSomeAvg10 ?? '—'}% / {inv.io?.psiSomeAvg10 == null ? '—' : `${inv.io.psiSomeAvg10}%`}
                        </dd>
                      </div>
                      <div className="flex justify-between">
                        <dt>{t('Disk Latency / Busy')}</dt>
                        <dd className="text-white">
                          {inv.io?.awaitMs == null ? '—' : `${inv.io.awaitMs} ms`} · {inv.io?.busyPct == null ? '—' : `${inv.io.busyPct}%`}
                        </dd>
                      </div>
                    </dl>
                  </div>

                  <div className="rounded-[0.45rem] border border-line bg-[#061325] p-[0.75rem]">
                    <h3 className="text-[0.8rem] font-semibold text-white">{t('OS Enforcement & Runtimes')}</h3>
                    <dl className="mt-[0.45rem] space-y-[0.25rem] text-[0.76rem] text-ink-2">
                      <div className="flex justify-between">
                        <dt>{t('cgroups / Hierarchy')}</dt>
                        <dd className="text-white">{caps.cgroupsVersion} ({caps.cgroupHierarchy})</dd>
                      </div>
                      <div className="flex justify-between">
                        <dt>{t('Controllers')}</dt>
                        <dd className="text-white">{caps.delegatedControllers.join(', ') || t('None')}</dd>
                      </div>
                      <div className="flex justify-between">
                        <dt>{t('systemd')}</dt>
                        <dd className="text-white">{caps.systemdAvailable ? `v${caps.systemdVersion}` : t('Not present')}</dd>
                      </div>
                      <div className="flex justify-between">
                        <dt>{t('Docker Isolation')}</dt>
                        <dd className="text-white">{caps.dockerIsolationSupported ? `${t('Ready')} (${caps.dockerCgroupDriver ?? 'cgroup'})` : t('Unavailable')}</dd>
                      </div>
                      <div className="flex justify-between">
                        <dt>{t('KVM / libvirt / Incus')}</dt>
                        <dd className="text-white">
                          {caps.kvmAvailable ? 'KVM' : 'No KVM'} · {caps.libvirtAvailable ? 'libvirt' : 'No libvirt'}{caps.incusAvailable ? ' · Incus' : ''}
                        </dd>
                      </div>
                      <div className="flex justify-between">
                        <dt>{t('Network Bandwidth Cap')}</dt>
                        <dd className="text-amber">{caps.networkBandwidthSupported ? t('Supported') : t('Unsupported (Phase 3)')}</dd>
                      </div>
                    </dl>
                    {caps.unsupportedReasons.length > 0 && (
                      <p className="mt-[0.4rem] text-[0.7rem] text-amber">
                        {t('Unsupported')}: {caps.unsupportedReasons.join(', ')}
                      </p>
                    )}
                  </div>

                  <div className="rounded-[0.45rem] border border-line bg-[#061325] p-[0.75rem]">
                    <h3 className="text-[0.8rem] font-semibold text-white">{t('Storage Pools & GPUs')}</h3>
                    <div className="mt-[0.45rem] space-y-[0.35rem] text-[0.75rem] text-ink-2">
                      {inv.storagePools.slice(0, 4).map((p) => (
                        <div key={p.id} className="flex items-center justify-between gap-[0.4rem]">
                          <span className="truncate text-white">{p.mountPoint} ({p.fsType})</span>
                          <span>
                            {formatBytes(p.availableBytes)} {p.approved ? t('[Approved]') : ''}
                          </span>
                        </div>
                      ))}
                      {inv.gpus.length > 0 ? (
                        inv.gpus.map((g) => (
                          <div key={g.deviceId} className="mt-[0.35rem] border-t border-line pt-[0.3rem]">
                            <div className="text-white">{g.vendor} {g.model}</div>
                            <div className="text-[0.7rem] text-muted">
                              {t('Detected VRAM: {tot} · Remote GPU execution & VRAM pooling unsupported', { tot: formatBytes(g.memoryTotalBytes) })}
                            </div>
                          </div>
                        ))
                      ) : (
                        <p className="mt-[0.35rem] border-t border-line pt-[0.3rem] text-muted">{t('No GPU detected')}</p>
                      )}
                    </div>
                  </div>
                </div>
              ) : (
                <p className="mt-[0.75rem] text-[0.82rem] text-muted">
                  {t('Waiting for authenticated hardware inventory from this node.')}
                </p>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
