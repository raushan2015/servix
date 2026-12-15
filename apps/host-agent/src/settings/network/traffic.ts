// Author: RAUSHAN KUMAR CHAUDHARY
import type { NetTrafficPoint } from '@servix/types';
import { hostCmd } from '../../host-cmd.js';

const EVERY_MS = 10_000;
/** One hour at 10 s. */
const KEEP = 360;

interface Counter {
  at: number;
  rx: number;
  tx: number;
}

/**
 * Per-interface throughput for the "Live Traffic (Last 1 Hour)" chart and the
 * current rates: byte counters sampled every 10 s, turned into bytes/second.
 */
export class NetTraffic {
  private last = new Map<string, Counter>();
  private series = new Map<string, NetTrafficPoint[]>();
  private rates = new Map<string, { rx: number; tx: number }>();
  private timer: NodeJS.Timeout | null = null;

  start() {
    if (this.timer) return;
    void this.sample();
    this.timer = setInterval(() => void this.sample().catch(() => undefined), EVERY_MS);
    this.timer.unref();
  }

  private async sample() {
    const r = await hostCmd(['ip', '-j', '-s', 'link', 'show'], 10_000);
    let links: { ifname: string; stats64?: { rx: { bytes: number }; tx: { bytes: number } } }[];
    try {
      links = JSON.parse(r.out || '[]') as typeof links;
    } catch {
      return;
    }
    const now = Date.now();
    const seen = new Set<string>();
    for (const l of links) {
      if (!l.stats64) continue;
      seen.add(l.ifname);
      const cur = { at: now, rx: l.stats64.rx.bytes, tx: l.stats64.tx.bytes };
      const prev = this.last.get(l.ifname);
      this.last.set(l.ifname, cur);
      // Counter reset (interface re-created): skip one point rather than show a spike.
      if (!prev || cur.rx < prev.rx || cur.tx < prev.tx) continue;
      const secs = (cur.at - prev.at) / 1000;
      const rate = { rx: (cur.rx - prev.rx) / secs, tx: (cur.tx - prev.tx) / secs };
      this.rates.set(l.ifname, rate);
      const s = this.series.get(l.ifname) ?? [];
      s.push({ t: new Date(now).toISOString(), rx: Math.round(rate.rx), tx: Math.round(rate.tx) });
      if (s.length > KEEP) s.splice(0, s.length - KEEP);
      this.series.set(l.ifname, s);
    }
    for (const k of [...this.last.keys()]) if (!seen.has(k)) [this.last, this.series, this.rates].forEach((m) => m.delete(k));
  }

  rate(name: string) {
    return this.rates.get(name) ?? null;
  }

  history(name: string): NetTrafficPoint[] {
    return this.series.get(name) ?? [];
  }
}
