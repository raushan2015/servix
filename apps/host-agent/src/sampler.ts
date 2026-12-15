// Author: RAUSHAN KUMAR CHAUDHARY
import { statfs } from 'node:fs/promises';
import { CpuMeter } from './collectors/cpu.js';
import { host } from './fs-util.js';
import { readMeminfo } from './collectors/memory.js';
import { counters, defaultInterface } from './collectors/network.js';
import { diskIo } from './collectors/storage.js';
import { loadAverage } from './collectors/system.js';
import type { History } from './history.js';

/** Every few seconds: CPU %, memory %, primary-interface and disk throughput → history. */
export class Sampler {
  readonly cpu = new CpuMeter();
  rxRate = 0;
  txRate = 0;
  private prev: { at: number; rx: number; tx: number; read: number; write: number } | null = null;

  constructor(private readonly history: History) {}

  private async diskPercent(): Promise<number> {
    try {
      // The host's root filesystem, through the read-only /host mount.
      const s = await statfs(host('/'));
      const used = s.blocks - s.bfree;
      return s.blocks ? Math.round((used / s.blocks) * 1000) / 10 : 0;
    } catch {
      return 0;
    }
  }

  async tick() {
    const cpu = await this.cpu.sample();
    const mem = await readMeminfo();
    const disk = await this.diskPercent();
    const iface = await defaultInterface();
    const net = iface ? await counters(iface.name) : { rxBytes: 0, txBytes: 0 };
    const io = await diskIo();
    const [load1] = await loadAverage();
    const now = Date.now();
    if (this.prev) {
      const s = (now - this.prev.at) / 1000;
      const rate = (a: number, b: number) => Math.max(0, (a - b) / s);
      this.rxRate = rate(net.rxBytes, this.prev.rx);
      this.txRate = rate(net.txBytes, this.prev.tx);
      this.history.add({
        t: now,
        cpu,
        mem: mem.total ? ((mem.total - mem.available) / mem.total) * 100 : 0,
        rx: this.rxRate,
        tx: this.txRate,
        diskRead: rate(io.read, this.prev.read),
        diskWrite: rate(io.write, this.prev.write),
        swap: mem.swapTotal ? ((mem.swapTotal - mem.swapFree) / mem.swapTotal) * 100 : 0,
        load: load1,
        disk,
      });
    }
    this.prev = { at: now, rx: net.rxBytes, tx: net.txBytes, read: io.read, write: io.write };
  }
}
