// Author: RAUSHAN KUMAR CHAUDHARY
import type { HostOverview } from '@servix/types';
import { Dialog } from '@/components/form/dialog';
import { bytes, ramGb, rate, uptimeLong } from '../server-format';
import { t } from '@/lib/i18n';

function Section({ title, rows }: { title: string; rows: [string, string | number | null | undefined][] }) {
  return (
    <section>
      <h3 className="mb-[0.35rem] text-[0.72rem] font-semibold tracking-[0.06em] text-muted uppercase">{title}</h3>
      <dl className="divide-y divide-line-soft rounded-[0.45rem] border border-line bg-panel-2/40 px-[0.7rem]">
        {rows.map(([k, v]) => (
          <div key={k} className="grid grid-cols-1 lg:grid-cols-[10rem_minmax(0,1fr)] py-[0.35rem] text-[0.8rem]">
            <dt className="text-ink-2">{k}</dt>
            <dd className="break-words text-ink">{v ?? '—'}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/** Everything the host agent detected, in one place. */
export function SystemDetailsDialog({ o, onClose }: { o: HostOverview; onClose: () => void }) {
  const { system: s, cpu, memory: m, board: b, network: n } = o;
  return (
    <Dialog title={t('System Details')} subtitle={t('Detected by the host agent {agentVersion} · {v2}', { agentVersion: o.agentVersion, v2: new Date(o.collectedAt).toLocaleString() })} width="46rem" onClose={onClose}>
      <div className="grid grid-cols-2 gap-[1rem]">
        <Section
          title={t('Operating system')}
          rows={[
            ['Name', s.osName],
            ['Family', s.osFamily],
            ['Platform', s.platform],
            ['Kernel', s.kernel],
            ['Kernel build', s.kernelBuild],
            ['Architecture', s.arch],
            ['Hostname', s.hostname],
            ['Domain', s.domain],
            ['Booted', new Date(s.bootedAt).toLocaleString()],
            ['Uptime', uptimeLong(s.uptimeSeconds)],
          ]}
        />
        <Section
          title={t('Processor & memory')}
          rows={[
            ['CPU', cpu.model],
            ['Cores / threads', `${cpu.cores} / ${cpu.threads}`],
            ['Frequency', cpu.frequencyMhz ? `${cpu.frequencyMhz} MHz (max ${cpu.maxFrequencyMhz ?? '?'} MHz)` : null],
            ['Load average', cpu.load.join(' · ')],
            ['Temperature', cpu.temperatureC == null ? null : `${cpu.temperatureC}°C`],
            ['RAM', `${ramGb(m.total)} ${m.type ?? ''}`],
            ['Available', ramGb(m.available)],
            ['Swap', `${ramGb(m.swapUsed)} / ${ramGb(m.swapTotal)}`],
            ['Memory pressure', m.pressurePct == null ? m.pressure : `${m.pressure} (${m.pressurePct}%)`],
          ]}
        />
        <Section
          title={t('Board & firmware')}
          rows={[
            ['Manufacturer', b.manufacturer],
            ['System', b.product],
            ['Board', b.model],
            ['BIOS', `${b.biosVersion ?? '?'} (${b.biosDate ?? '?'})`],
            ['Chipset', b.chipset],
            ['UUID (masked)', b.uuid],
          ]}
        />
        <Section
          title={t('Network')}
          rows={[
            ['Interface', n.iface],
            ['Link', `${n.state}${n.speedMbps ? ` · ${n.speedMbps} Mbps ${n.duplex ?? ''}` : ''}`],
            ['IPv4', n.ipv4],
            ['Gateway', n.gateway],
            ['DNS', n.dns.join(', ')],
            ['Throughput', `↓ ${rate(n.rxRate)} · ↑ ${rate(n.txRate)}`],
          ]}
        />
      </div>
      <div className="mt-[1rem]">
        <Section
          title={t('GPU')}
          rows={
            o.gpus && o.gpus.length > 0
              ? o.gpus.map((g) => [
                  `${g.vendor} GPU #${g.index}`,
                  [
                    g.model,
                    g.utilizationPct != null ? `${g.utilizationPct}%` : t('Utilization unavailable'),
                    g.memoryTotalBytes != null
                      ? `${bytes(g.memoryUsedBytes ?? 0)} / ${bytes(g.memoryTotalBytes)}`
                      : t('VRAM unavailable'),
                    g.temperatureC != null ? `${g.temperatureC}°C` : null,
                  ]
                    .filter(Boolean)
                    .join(' · '),
                ])
              : [[t('GPU Availability'), t('No GPU detected or metrics unavailable')]]
          }
        />
      </div>
      <div className="mt-[1rem]">
        <Section
          title={t('Disks')}
          rows={o.disks.map((d) => [`/dev/${d.name}`, `${d.model ?? ''} · ${bytes(d.size)} ${d.interface} ${d.kind.toUpperCase()} · ${d.healthText}${d.temperatureC != null ? ` · ${d.temperatureC}°C` : ''} · ${d.mountPoint ?? 'not mounted'} (${d.filesystem ?? '-'})`])}
        />
      </div>
    </Dialog>
  );
}
