// Author: RAUSHAN KUMAR CHAUDHARY
import { access } from 'node:fs/promises';
import type { HealthState, HostDisk, HostHealthItem, HostOverview } from '@servix/types';
import { collectBoard } from './collectors/board.js';
import { cpuStatic, currentFrequency, type CpuStatic } from './collectors/cpu.js';
import { dockerStatus } from './collectors/docker.js';
import { collectGpus } from './collectors/gpu.js';
import { collectMemory, memoryModules } from './collectors/memory.js';
import { counters, defaultInterface, dnsServers, ipv4Of, link } from './collectors/network.js';
import { boardTemperature, cpuTemperature, readSensors } from './collectors/sensors.js';
import { collectDisks, smart, type SmartInfo } from './collectors/storage.js';
import { collectSystem, loadAverage } from './collectors/system.js';
import { env } from './env.js';
import { list } from './fs-util.js';
import type { Sampler } from './sampler.js';
import { backupHealth } from './settings/backup/jobs.js';

const exists = (p: string) => access(p).then(() => true, () => false);
const temp = (c: number | null, warn: number, crit: number): HealthState => (c == null ? 'unknown' : c >= crit ? 'critical' : c >= warn ? 'warning' : 'ok');

/** Builds the dashboard payload; hardware facts are detected once, SMART every 5 minutes. */
export class Overview {
  private cpuInfo: CpuStatic | null = null;
  private board: HostOverview['board'] | null = null;
  private memModules: { type: string | null; installed: number | null } = { type: null, installed: null };
  private readonly smartCache = new Map<string, SmartInfo>();
  private smartAt = 0;
  private inFlight?: Promise<HostOverview>;

  constructor(private readonly sampler: Sampler) {}

  /** Re-detect hardware and re-read SMART (Refresh Metrics). */
  async refresh() {
    await this.loadHardware();
    // An explicit refresh must not join a scan using the old hardware facts.
    this.inFlight = undefined;
  }

  private async loadHardware() {
    [this.cpuInfo, this.board, this.memModules] = await Promise.all([cpuStatic(), collectBoard(), memoryModules()]);
    await this.refreshSmart();
  }

  private async refreshSmart() {
    const blocks = (await list('/sys/block')).filter((b) => !/^(loop|ram|zram|dm-|sr|md|nbd|fd)/.test(b));
    for (const b of blocks) this.smartCache.set(b, await smart(b));
    this.smartAt = Date.now();
  }

  /** Concurrent dashboard and picker requests share one scan. Never reuse a completed sample. */
  build(): Promise<HostOverview> {
    if (this.inFlight) return this.inFlight;
    const scan = this.collect().finally(() => {
      if (this.inFlight === scan) this.inFlight = undefined;
    });
    this.inFlight = scan;
    return scan;
  }

  private async collect(): Promise<HostOverview> {
    if (!this.cpuInfo) await this.loadHardware();
    if (Date.now() - this.smartAt > 5 * 60_000) void this.refreshSmart();
    const [system, memory, sensors, freq, load, disks, docker, iface, dns, gpus] = await Promise.all([
      collectSystem(),
      collectMemory(this.memModules),
      readSensors(),
      currentFrequency(),
      loadAverage(),
      collectDisks(this.smartCache),
      dockerStatus(),
      defaultInterface(),
      dnsServers(),
      collectGpus().catch(() => []),
    ]);
    const [ipv4, linkInfo, c] = iface ? await Promise.all([ipv4Of(iface.name), link(iface.name), counters(iface.name)]) : [null, null, null];
    const cpuTemp = cpuTemperature(sensors.temps);
    const boardTemp = boardTemperature(sensors.temps);
    const fans = sensors.fans.filter((f) => f.value > 0);
    const kvm = await exists('/dev/kvm');
    const libvirt = (await exists('/var/run/libvirt/libvirt-sock')) || (await exists(`${env.hostRoot}/var/run/libvirt/libvirt-sock`));

    return {
      collectedAt: new Date().toISOString(),
      agentVersion: env.version,
      system,
      cpu: { ...this.cpuInfo!, usagePct: this.sampler.cpu.pct, frequencyMhz: freq, temperatureC: cpuTemp, load },
      memory,
      board: this.board!,
      gpus,
      health: health({ cpuTemp, boardTemp, fans, disks, netUp: linkInfo?.state === 'up', iface: iface?.name ?? null, docker, kvm, libvirt, backup: await backupHealth() }),
      network: {
        iface: iface?.name ?? null,
        state: linkInfo?.state ?? 'unknown',
        speedMbps: linkInfo?.speedMbps ?? null,
        duplex: linkInfo?.duplex ?? null,
        ipv4,
        gateway: iface?.gateway ?? null,
        dns,
        rxRate: this.sampler.rxRate,
        txRate: this.sampler.txRate,
        packetsIn: c?.rxPackets ?? 0,
        packetsOut: c?.txPackets ?? 0,
        errorsIn: c?.rxErrors ?? 0,
        errorsOut: c?.txErrors ?? 0,
      },
      disks,
    };
  }
}

function health(h: {
  cpuTemp: number | null;
  boardTemp: number | null;
  fans: { value: number }[];
  disks: HostDisk[];
  netUp: boolean;
  iface: string | null;
  docker: { running: boolean; running_containers: number };
  kvm: boolean;
  libvirt: boolean;
  backup: { state: HealthState; value: string };
}): HostHealthItem[] {
  const failing = h.disks.filter((d) => d.health === 'critical').length;
  const known = h.disks.filter((d) => d.health !== 'unknown').length;
  return [
    { key: 'cpu_temp', label: 'CPU Temperature', state: temp(h.cpuTemp, 75, 90), value: h.cpuTemp == null ? 'No sensor' : `${h.cpuTemp}°C` },
    { key: 'board_temp', label: 'Motherboard Temperature', state: temp(h.boardTemp, 60, 75), value: h.boardTemp == null ? 'No sensor' : `${h.boardTemp}°C` },
    { key: 'drives', label: 'Drive Health', state: failing ? 'critical' : known ? 'ok' : 'unknown', value: failing ? `${failing} failing` : known ? 'Healthy' : 'SMART Unavailable' },
    { key: 'fans', label: 'Fan Status', state: h.fans.length ? 'ok' : 'unknown', value: h.fans.length ? `Normal (${Math.max(...h.fans.map((f) => f.value))} RPM)` : 'No fan sensor' },
    { key: 'network', label: 'Network Status', state: h.netUp ? 'ok' : 'critical', value: h.netUp ? 'Connected' : h.iface ? 'Link down' : 'No default route' },
    { key: 'docker', label: 'Docker Daemon', state: h.docker.running ? 'ok' : 'not_configured', value: h.docker.running ? `Running (${h.docker.running_containers})` : 'Not running' },
    {
      key: 'virtualization',
      label: 'Virtualization (KVM)',
      state: h.libvirt && h.kvm ? 'ok' : h.libvirt ? 'warning' : h.kvm ? 'ok' : 'not_configured',
      value: h.libvirt && h.kvm ? 'Running' : h.libvirt ? 'libvirt only (No KVM)' : h.kvm ? 'Available' : 'Not available',
    },
    // The backup jobs of Settings › Backup & Recovery.
    { key: 'backup', label: 'Backup Status', ...h.backup },
  ];
}
