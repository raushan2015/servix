// Author: RAUSHAN KUMAR CHAUDHARY
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { HistoryWindow, HostHistory } from '@servix/types';

export interface Point {
  t: number;
  cpu: number;
  mem: number;
  rx: number;
  tx: number;
  diskRead: number;
  diskWrite: number;
  /** Swap used %, 1-minute load average, root-filesystem used % (older saved points lack them). */
  swap?: number;
  load?: number;
  disk?: number;
}

const KEYS = ['cpu', 'mem', 'rx', 'tx', 'diskRead', 'diskWrite', 'swap', 'load', 'disk'] as const;

/** Fixed-size buffer that also averages raw samples into buckets. */
class Tier {
  points: Point[] = [];
  private acc: Point[] = [];
  constructor(
    readonly stepMs: number,
    readonly keep: number,
  ) {}

  add(p: Point) {
    if (this.stepMs === 0) return this.push(p);
    const bucket = Math.floor(p.t / this.stepMs) * this.stepMs;
    if (this.acc.length && Math.floor(this.acc[0]!.t / this.stepMs) * this.stepMs !== bucket) this.flush();
    this.acc.push(p);
  }

  private flush() {
    const n = this.acc.length;
    const avg = { t: Math.floor(this.acc[0]!.t / this.stepMs) * this.stepMs } as Point;
    for (const k of KEYS) avg[k] = this.acc.reduce((a, p) => a + (p[k] ?? 0), 0) / n;
    this.push(avg);
    this.acc = [];
  }

  private push(p: Point) {
    this.points.push(p);
    if (this.points.length > this.keep) this.points.splice(0, this.points.length - this.keep);
  }
}

const WINDOWS: Record<HistoryWindow, { tier: 'raw' | 'minute' | 'tenMinute'; spanMs: number; maxPoints: number }> = {
  '1h': { tier: 'raw', spanMs: 3_600_000, maxPoints: 240 },
  '6h': { tier: 'minute', spanMs: 6 * 3_600_000, maxPoints: 360 },
  '1d': { tier: 'minute', spanMs: 86_400_000, maxPoints: 288 },
  '7d': { tier: 'tenMinute', spanMs: 7 * 86_400_000, maxPoints: 336 },
};

/** 5 s samples for an hour, 1-min for a day, 10-min for a week; all tiers survive restarts. */
export class History {
  private readonly tiers: Record<'raw' | 'minute' | 'tenMinute', Tier>;
  private readonly file: string;

  constructor(sampleMs: number, stateDir: string) {
    this.tiers = { raw: new Tier(0, Math.ceil(3_600_000 / sampleMs)), minute: new Tier(60_000, 1440), tenMinute: new Tier(600_000, 1008) };
    this.file = join(stateDir, 'history.json');
  }

  add(p: Point) {
    for (const t of Object.values(this.tiers)) t.add(p);
  }

  window(w: HistoryWindow): HostHistory {
    const spec = WINDOWS[w];
    const from = Date.now() - spec.spanMs;
    const pts = this.tiers[spec.tier].points.filter((p) => p.t >= from);
    const every = Math.max(1, Math.ceil(pts.length / spec.maxPoints));
    const out: HostHistory['points'] = [];
    for (let i = 0; i < pts.length; i += every) {
      const group = pts.slice(i, i + every);
      const avg = (k: (typeof KEYS)[number]) => group.reduce((a, p) => a + (p[k] ?? 0), 0) / group.length;
      out.push({ t: new Date(group[0]!.t).toISOString(), cpu: round(avg('cpu')), mem: round(avg('mem')), rx: Math.round(avg('rx')), tx: Math.round(avg('tx')), diskRead: Math.round(avg('diskRead')), diskWrite: Math.round(avg('diskWrite')), swap: round(avg('swap')), load: Math.round(avg('load') * 100) / 100 });
    }
    const stepSeconds = out.length > 1 ? Math.round((Date.parse(out[1]!.t) - Date.parse(out[0]!.t)) / 1000) : 0;
    return { window: w, stepSeconds, points: out };
  }

  async load() {
    try {
      const saved = JSON.parse(await readFile(this.file, 'utf8')) as { raw?: Point[]; minute: Point[]; tenMinute: Point[] };
      this.tiers.raw.points = saved.raw ?? [];
      this.tiers.minute.points = saved.minute ?? [];
      this.tiers.tenMinute.points = saved.tenMinute ?? [];
    } catch {
      /* first start */
    }
  }

  async save() {
    await mkdir(join(this.file, '..'), { recursive: true });
    const tmp = `${this.file}.tmp`;
    await writeFile(tmp, JSON.stringify({ raw: this.tiers.raw.points, minute: this.tiers.minute.points, tenMinute: this.tiers.tenMinute.points }));
    await rename(tmp, this.file);
  }
}

const round = (n: number) => Math.round(n * 10) / 10;
