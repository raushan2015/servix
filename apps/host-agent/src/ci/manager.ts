// Author: RAUSHAN KUMAR CHAUDHARY
import { randomUUID } from 'node:crypto';
import { availableParallelism } from 'node:os';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import type { CiDemand, CiSettings, CiView } from '@servix/types';
import { ciSettingsSchema, ciUpdateSchema } from '@servix/validation';
import { bad, type Routes } from '../http.js';
import type { ComputeProtectionEngine } from '../compute/protection/engine.js';
import * as github from './github.js';
import * as guest from './guest.js';

interface Config { orgId: string; settings: CiSettings; migrated: string[]; handover: boolean }
interface Registration { repo: string; name: string; id?: number }
type Mode = 'build' | 'check' | 'job';

export function guard(state: string, evaluatedAt: string, expires: number, paused: number, now = Date.now()) {
  if (expires <= now || state === 'emergency_stop' || state === 'disabled') return 'stop';
  if (['normal', 'throttling', 'recovering', 'restricted'].includes(state) && Date.parse(evaluatedAt) >= now - 30000) return 'run';
  return paused && now - paused >= 90000 ? 'stop' : 'pause';
}

export class CiManager {
  private config: Config = { orgId: '', settings: { enabled: false, revision: 0, repositories: [] }, migrated: [], handover: false };
  private issue: CiView['issue'] = null;
  private request?: CiDemand;
  private job?: github.Job;
  private mode?: Mode;
  private checked = false;
  private nextScan = 0;
  private lastChecked: string | null = null;
  private paused = 0;
  private launched = 0;
  private abort?: AbortController;
  private registration?: Registration;
  private busy = false;
  private saving = false;
  private switching = false;
  private stopping = false;
  private readonly cores = Math.min(64, availableParallelism());

  constructor(private dir: string, private protection: Pick<ComputeProtectionEngine, 'getSnapshot'>) {}

  private async persist(file: string, value: object) {
    await mkdir(this.dir, { recursive: true, mode: 0o700 });
    const path = this.dir + '/' + file;
    await writeFile(path + '.tmp', JSON.stringify(value), { mode: 0o600 });
    await rename(path + '.tmp', path);
  }

  async start() {
    const load = (file: string) => readFile(this.dir + '/' + file, 'utf8').then(s => JSON.parse(s)).catch(e => {
      if (e.code !== 'ENOENT') throw e;
    });
    const saved: Config | undefined = await load('settings');
    if (saved) {
      this.config = { ...saved, settings: ciSettingsSchema.parse(saved.settings) };
      this.registration = await load('registration');
      // The unit is bound to the daemon. Discard interrupted work on restart.
      if (guest.supported()) {
        if (await guest.active()) await guest.control('stop');
        await guest.clean();
      }
    }
    setInterval(() => void this.tick(), 5000).unref();
  }

  private async view(): Promise<CiView> {
    const { settings } = this.config;
    const legacy = await guest.legacy();
    const issue = !guest.supported() ? 'unsupported' : this.issue;
    const phase = this.request?.finished || (!settings.enabled && this.request?.leaseId) ? 'finishing'
      : !settings.enabled ? 'off' : this.paused ? 'paused' : this.mode ? (this.mode === 'job' ? 'running' : 'preparing')
      : issue && issue !== 'capacity' ? 'error' : this.request || issue === 'capacity' ? 'waiting' : !this.checked ? 'preparing' : 'ready';
    return { settings, legacy, issue, phase, cores: this.cores, repository: this.job?.repository ?? null,
      lastChecked: this.lastChecked, needsDefaults: false };
  }

  private async preflight(input: unknown) {
    const { repositories, replaceLegacy } = ciUpdateSchema.parse(input);
    if (!guest.supported() || this.cores < 2) throw bad('CI_UNSUPPORTED', 'This server needs Linux, KVM and the Ubuntu guest tools.');
    if (!await guest.enoughDisk()) throw bad('CI_DISK', 'Free up at least 63 GB on this server.');
    const list = await github.repositories();
    if (repositories.some(r => !list.some(p => p.name === r))) throw bad('CI_REPO', 'Check GitHub administrator access to these projects.');
    const handover = await guest.legacy();
    if (handover && !replaceLegacy) throw bad('CI_LEGACY', 'Confirm the switch from the existing runner.');
    return { list, handover };
  }

  private async save(body: Record<string, unknown>) {
    const parsed = ciUpdateSchema.safeParse(body.input);
    if (!parsed.success || typeof body.orgId !== 'string' || !body.orgId) throw bad('CI_INPUT', 'Choose valid projects.');
    const { enabled, revision, repositories } = parsed.data;
    if (this.saving || this.switching || revision !== this.config.settings.revision) throw bad('CI_CHANGED', 'Refresh and try again.');
    this.saving = true;
    try {
      let migrated = this.config.migrated;
      let handover = false;
      if (enabled) {
        const result = await this.preflight(parsed.data);
        const list = result.list;
        handover = result.handover;
        if (handover) migrated = list.filter(p => p.previous).map(p => p.name);
      }
      const next = { orgId: body.orgId, settings: { revision: revision + 1, enabled, repositories }, migrated, handover };
      await this.persist('settings', next);
      this.config = next;
      this.issue = null;
      this.nextScan = 0;
      if (!this.request?.leaseId) this.reset();
      if (!enabled || handover) this.checked = false;
      return this.view();
    } finally { this.saving = false; }
  }

  private reset() {
    this.request = undefined;
    this.job = undefined;
    this.paused = this.launched = 0;
    this.stopping = false;
    this.mode = undefined;
    this.abort = undefined;
  }

  private async plan() {
    const config = this.config;
    if (!config.settings.enabled || Date.now() < this.nextScan || this.saving) return;
    this.nextScan = Date.now() + 65000;
    if (!guest.supported()) { this.issue = 'unsupported'; return; }
    if (!await guest.enoughDisk()) { this.issue = 'disk'; return; }
    if (await guest.legacy() && (!config.handover || await guest.legacyBusy())) { this.issue = 'legacy'; return; }
    if (config !== this.config) return;
    this.issue = null;
    if (this.checked) {
      const result = await github.discover(config.settings.repositories, config.migrated);
      if (config !== this.config) return;
      this.lastChecked = new Date().toISOString();
      if (result.failed) this.issue = 'github';
      this.job = result.job;
      if (!this.job) return;
      this.nextScan = Date.now() + Math.max(65000, config.settings.repositories.length * 2000);
    }
    // Image preparation and preflight checks reserve locally without a GitHub job.
    const request = this.job ? randomUUID() : 'setup-' + randomUUID();
    this.request = { orgId: config.orgId, request, cores: this.cores };
  }

  private async launch(cores: number) {
    const repo = this.job?.repository ?? this.config.settings.repositories[0]!;
    const mode = this.mode = !guest.hasImage() ? 'build' : this.job ? 'job' : 'check';
    this.abort = new AbortController();
    const { signal } = this.abort;
    if (mode !== 'job' && await guest.legacyBusy()) throw new Error('Existing runner');
    if (mode !== 'job') return guest.boot(cores, repo, mode, '', signal);
    if (!this.job || await guest.legacy() || await guest.legacyBusy()) throw new Error('Existing runner');
    const name = 'servix-ci-' + randomUUID().replaceAll('-', '').slice(0, 20);
    this.registration = { repo, name };
    await this.persist('registration', this.registration);
    const jit = await github.register(this.job, name);
    if (!jit) { this.stopping = true; return; }
    this.registration.id = jit.runner.id;
    await this.persist('registration', this.registration);
    await guest.boot(cores, repo, this.job.labels.includes('privileged-compute') ? 'privileged' : 'jit', jit.encoded_jit_config, signal);
  }

  private async supervise(req: CiDemand) {
    const snap = this.protection.getSnapshot();
    const action = guard(snap.emergencyStopActive ? 'emergency_stop' : snap.state, snap.evaluatedAt, req.expires ?? 0, this.paused);
    if (this.stopping || action === 'stop') {
      if (action === 'stop') this.issue = 'policy';
      this.abort?.abort();
      if (this.launching) return;
      if (await guest.active()) await guest.control('stop');
    } else if (this.launching) return;
    else if (await guest.active()) {
      if (action === 'pause' && !this.paused) {
        await guest.control('freeze');
        this.paused = Date.now();
      } else if (action === 'run' && this.paused) {
        await guest.control('thaw');
        this.paused = 0;
      }
      if (this.mode === 'job' && this.registration && Date.now() - this.launched > 420000) {
        this.launched = Date.now();
        const { repo, name, id } = this.registration;
        // Only an unused runner is retired. GitHub can assign a different matching job.
        // A transient API failure must never interrupt a busy build.
        void github.retire(repo, name, id).then(retired => {
          if (retired && this.request === req) this.stopping = true;
        }).catch(() => { if (this.request === req) this.issue = 'github'; });
      }
      return;
    } else if (this.mode === 'build' || this.mode === 'check') {
      await guest.verify(this.mode === 'build');
      if (this.mode === 'check') {
        if (this.saving) return;
        if (this.config.handover && this.config.settings.enabled) {
          this.switching = true;
          try {
            await guest.handover();
            const next = { ...this.config, handover: false };
            try { await this.persist('settings', next); } catch (e) { await guest.restore(); throw e; }
            this.config = next;
          } catch {
            this.issue = 'legacy';
            throw new Error('Handover');
          } finally { this.switching = false; }
        }
        this.checked = this.config.settings.enabled;
      }
      this.nextScan = 0;
    }
    await guest.clean();
    req.finished = true;
  }

  private launching = false;
  private async tick() {
    if (this.busy) return;
    this.busy = true;
    try {
      if (this.request?.leaseId) {
        if (!this.request.finished) await this.supervise(this.request);
      } else if (this.registration) {
        const { repo, name, id } = this.registration;
        if (await github.retire(repo, name, id)) {
          await rm(this.dir + '/registration', { force: true });
          this.registration = undefined;
        }
      } else if (!this.request) await this.plan();
    } catch {
      if (this.request?.leaseId) this.stopping = true;
      this.issue ??= this.registration ? 'github' : 'guest';
    } finally { this.busy = false; }
  }

  private async lease(body: Record<string, unknown>) {
    const req = this.request;
    if (!req || req.request !== body.request || req.orgId !== body.orgId) return { accepted: false };
    if (req.leaseId && req.leaseId !== body.leaseId) return { accepted: false };
    if (!req.leaseId && this.saving) return { accepted: false };
    if (req.finished && body.release) this.reset();
    else if (body.stop) {
      if (req.leaseId) this.stopping = true;
      else { this.reset(); this.nextScan = Date.now() + 60000; }
      this.issue = 'policy';
    } else if (body.wait && !req.leaseId) {
      this.issue = 'capacity';
      this.reset();
      this.nextScan = Date.now() + 60000;
    } else if (!req.finished && typeof body.expires === 'number' && body.expires > Date.now() && body.expires <= Date.now() + 181000
      && typeof body.leaseId === 'string' && typeof body.cores === 'number' && Number.isInteger(body.cores) && body.cores >= 2 && body.cores <= this.cores) {
      req.expires = body.expires;
      if (!req.leaseId) {
        req.leaseId = body.leaseId;
        req.cores = body.cores;
        this.launching = true;
        this.issue = null;
        void this.launch(body.cores).catch(() => {
          this.stopping = true;
          this.issue = this.registration ? 'github' : 'guest';
        }).finally(() => { this.launching = false; this.launched = Date.now(); });
      }
    }
    return { accepted: true };
  }

  routes(): Routes {
    return {
      'GET /v1/ci': () => this.view(),
      'GET /v1/ci/repositories': () => github.repositories(),
      'POST /v1/ci/preflight': async ({ body }) => { await this.preflight(body.input); return { ok: true }; },
      'POST /v1/ci': ({ body }) => this.save(body),
      'GET /v1/ci/demand': async () => ({ demand: this.request ?? null }),
      'POST /v1/ci/lease': ({ body }) => this.lease(body),
    };
  }
}
