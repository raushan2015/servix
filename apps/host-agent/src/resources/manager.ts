// Author: RAUSHAN KUMAR CHAUDHARY
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { ResourceManagerView } from '@servix/types';
import { resourcePolicySchema } from '@servix/validation';
import type { ContainerStats } from '../docker/stats.js';
import type { Sampler } from '../sampler.js';
import { AgentError, bad, type Routes } from '../http.js';
import { Consumers } from './consumers.js';
import { BackgroundLimits } from './limits.js';
import { defaults, Pressure, sample } from './pressure.js';
import { persist } from './store.js';
import { discoverApps, WakeGateway, type WakeApp } from './wake.js';

type Action = ResourceManagerView['events'][number]['action'];

export class ResourceManager {
  private policy = defaults;
  private readonly limits: BackgroundLimits;
  private readonly pressure = new Pressure();
  private readonly processes = new Consumers();
  private readonly gateways = new Map<string, WakeGateway>();
  private readonly events: ResourceManagerView['events'] = [];
  private issues = new Set<string>();
  private last: ResourceManagerView['sample'] = null;
  private lastDispatch = 0;
  private chain = Promise.resolve();
  private timer?: NodeJS.Timeout;
  private ready = false;
  private stopping = false;
  private readonly file: string;

  constructor(private readonly dir: string, private readonly sampler: Sampler, private readonly stats: ContainerStats) {
    this.file = join(dir, 'policy.json');
    this.limits = new BackgroundLimits(join(dir, 'limits'));
  }

  private record(action: Action, target: string) {
    if (action === 'defer' && this.events.some(e => e.action === action && e.target === target && Date.now() - Date.parse(e.at) < 300000)) return;
    const event = { action, target, at: new Date().toISOString() };
    this.events.unshift(event);
    this.events.splice(30);
    console.log(JSON.stringify({ service: 'resource-manager', ...event }));
  }

  private serial<T>(fn: () => Promise<T>) {
    const next = this.chain.then(fn);
    this.chain = next.then(() => {}, () => {});
    return next;
  }

  async start() {
    try {
      await this.limits.load();
      const saved = await readFile(this.file, 'utf8').catch((e: NodeJS.ErrnoException) => {
        if (e.code !== 'ENOENT') throw e;
        return null;
      });
      this.policy = saved === null ? defaults : resourcePolicySchema.parse(JSON.parse(saved));
      this.ready = true;
    } catch {
      this.issues.add('policy');
      return;
    }
    const run = async () => {
      if (this.stopping) return;
      await this.serial(async () => {
        const underPressure = this.pressure.constrained;
        this.last = await sample(this.sampler.cpu.pct);
        this.pressure.observe(this.last, this.policy, this.sampler.rxRate + this.sampler.txRate);
        // Capture the leading consumers once on entry, without continuously scanning /proc.
        if (!underPressure && this.pressure.constrained) {
          void this.processes.list().then(processes => {
            console.log(JSON.stringify({ service: 'resource-manager', pressure: this.pressure.state, processes }));
          }).catch(() => this.issues.add('processes'));
        }
        await this.apply();
      }).catch(() => this.issues.add('sample'));
      if (!this.stopping) this.timer = setTimeout(() => void run(), 15000).unref();
    };
    void run();
  }

  defer(name: string) {
    if (!this.ready || this.stopping) return true;
    if (!this.policy.enabled || !this.policy.deferTagged) return false;
    const now = Date.now();
    if (this.pressure.quiet && this.last && now - Date.parse(this.last.sampledAt) < 45000 && now - this.lastDispatch >= 60000) {
      this.lastDispatch = now;
      return false;
    }
    this.record('defer', name);
    return true;
  }

  private async apply() {
    const issues = new Set<string>();
    if (!this.last) issues.add('sample');
    const p = this.policy;
    const limiting = !this.stopping && p.enabled && this.pressure.constrained;
    const wanted = limiting ? p.units : [];
    for (const unit of new Set([...this.limits.held.keys(), ...wanted])) {
      const was = this.limits.held.has(unit);
      try {
        await this.limits.reconcile(unit, wanted.includes(unit) ? p : null);
        if (was !== this.limits.held.has(unit)) this.record(was ? 'restore' : 'limit', unit);
      } catch { issues.add(unit); }
    }
    await Promise.all([...this.gateways].map(async ([id, gateway]) => {
      try {
        if (this.stopping || !p.enabled || !p.apps.includes(id)) {
          await gateway.close(!this.stopping);
          this.gateways.delete(id);
        } else {
          await gateway.tick(p.idleMinutes, this.stats);
          if (gateway.failed) issues.add(gateway.app.name);
        }
      } catch { issues.add(gateway.app.name); }
    }));
    if (!this.stopping && p.enabled && p.apps.some(id => !this.gateways.has(id))) {
      const available = await discoverApps().catch(() => [] as WakeApp[]);
      await Promise.all(p.apps.map(async id => {
        if (this.gateways.has(id)) return;
        const app = available.find(a => a.id === id);
        if (!app) { issues.add(id.slice(0, 12)); return; }
        try {
          const g = new WakeGateway(app, this.dir, action => this.record(action, app.name));
          await g.open();
          this.gateways.set(id, g);
        } catch { issues.add(app.name); }
      }));
    }
    this.issues = issues;
  }

  private async save(body: unknown) {
    if (!this.ready || this.stopping) throw new AgentError(503, 'POLICY_UNAVAILABLE', 'Resource policy unavailable');
    const parsed = resourcePolicySchema.safeParse(body);
    if (!parsed.success) throw bad('INVALID_INPUT', 'Invalid resource policy');
    const next = parsed.data;
    if (next.revision !== this.policy.revision) throw new AgentError(409, 'POLICY_CHANGED', 'Reload the updated policy before saving');
    next.revision++;
    next.apps = [...new Set(next.apps)];
    next.units = [...new Set(next.units)];
    const available = await this.limits.discover();
    if (next.units.some(u => !available.includes(u) && !this.policy.units.includes(u))) throw bad('UNIT_MISSING', 'Unknown background service');
    if (next.apps.length && (next.enabled || next.apps.some(id => !this.policy.apps.includes(id)))) {
      const apps = await discoverApps();
      const selected = apps.filter(a => next.apps.includes(a.id));
      if (new Set(selected.map(a => a.port)).size !== next.apps.length) throw bad('INVALID_APP', 'Select available development apps with unique wake ports');
    }
    await persist(this.file, next);
    this.policy = next;
    await this.apply();
    return next;
  }

  private async view(): Promise<ResourceManagerView> {
    const issues = new Set(this.issues);
    const [processes, names, apps] = await Promise.all([
      this.processes.list(), this.limits.discover(),
      discoverApps().catch(() => { issues.add('Docker'); return [] as WakeApp[]; }),
    ]);
    const units = [...new Set([...names, ...this.policy.units, ...this.limits.held.keys()])].map(name => ({
      name, limited: this.limits.held.has(name), available: names.includes(name),
    }));
    const ids = new Set([...apps.map(a => a.id), ...this.policy.apps]);
    return {
      policy: this.policy, sample: this.last, pressure: this.pressure.state, quiet: this.pressure.quiet,
      processes, units, issues: [...issues], events: this.events.slice(0, 8),
      apps: [...ids].map(id => {
        const g = this.gateways.get(id);
        const a = apps.find(x => x.id === id) ?? g?.app;
        return { id, name: a?.name ?? id.slice(0, 12), port: a?.port ?? 0, sleeping: !!g?.sleeping, listening: !!g?.listening };
      }),
    };
  }

  routes(): Routes {
    return {
      'GET /v1/resource-manager': () => this.view(),
      'POST /v1/resource-manager': ({ body }) => this.serial(() => this.save(body)),
    };
  }

  async stop() {
    this.stopping = true;
    clearTimeout(this.timer);
    await this.serial(() => this.apply());
  }
}
