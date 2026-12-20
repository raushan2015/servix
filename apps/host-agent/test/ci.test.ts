// Author: RAUSHAN KUMAR CHAUDHARY
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Ctx } from '../src/http.js';
import { CiManager, guard } from '../src/ci/manager.js';
import * as github from '../src/ci/github.js';
import * as guest from '../src/ci/guest.js';

afterEach(() => { vi.restoreAllMocks(); vi.useRealTimers(); });

describe('GitHub workload admission', () => {
  const repo = 'owner/project';
  const run = { head_repository: { full_name: repo, private: true }, event: 'push', path: '', id: 123 };
  it('rejects forks, public PRs, unknown custom targets and hosted jobs', () => {
    for (const labels of [[], ['self-hosted'], ['ubuntu-latest'], ['servix-compute', 'arm64'], ['privileged-compute']]) {
      expect(github.eligible(repo, run, labels, false)).toBe(false);
    }
    expect(github.eligible(repo, run, ['linux', 'x64', 'servix-compute'], false)).toBe(true);
    expect(github.eligible(repo, { ...run, event: 'pull_request_target' }, ['servix-compute'], false)).toBe(false);
    expect(github.eligible(repo, { ...run, head_repository: { full_name: 'fork/project', private: true } }, ['servix-compute'], false)).toBe(false);
    expect(github.eligible(repo, { ...run, event: 'pull_request', head_repository: { full_name: repo, private: false } }, ['servix-compute'], false)).toBe(false);
  });
  it('limits the privileged guest to the migrated manual workflow', () => {
    const manual = { ...run, event: 'workflow_dispatch', path: '.github/workflows/compute-privileged.yml',
      head_repository: { full_name: 'owner/servix', private: false } };
    const labels = ['servix', 'privileged-compute'];
    expect(github.eligible('owner/servix', manual, labels, false)).toBe(false);
    expect(github.eligible('owner/servix', { ...manual, event: 'push' }, labels, true)).toBe(false);
    expect(github.eligible('owner/servix', manual, labels, true)).toBe(true);
  });
  it('stops expired guests and freezes on stale or critical telemetry', () => {
    const now = Date.now();
    const fresh = new Date(now).toISOString();
    expect(guard('critical', fresh, now + 1, 0, now)).toBe('pause');
    expect(guard('normal', '', now + 1, 0, now)).toBe('pause');
    expect(guard('critical', fresh, now + 1, now - 90000, now)).toBe('stop');
    expect(guard('recovering', fresh, now + 1, now - 1000, now)).toBe('run');
    expect(guard('normal', fresh, now, 0, now)).toBe('stop');
    expect(guard('emergency_stop', fresh, now + 1, 0, now)).toBe('stop');
  });
  it('keeps the guest unprivileged and inside the Compute slice with no shared host directories', () => {
    const args = guest.guestArgs(4, false, false).join(' ');
    for (const item of ['User=servix-ci', 'Slice=servix-compute.slice', 'CPUQuota=400%', '-smp 4',
      'BindsTo=servix-agent.service', 'MemoryMax=8G', 'TasksMax=32', '192.168.0.0/16', 'readonly=on']) expect(args).toContain(item);
    expect(args).not.toMatch(/virtfs|hostfwd|jitconfig|--privileged/);
  });

  it('tests the image before takeover, runs one leased job and drains it before retiring the runner', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'ci-test-'));
    try {
      vi.useFakeTimers({ toFake: ['setInterval', 'Date'] });
      let active = false;
      let old = true;
      vi.spyOn(guest, 'active').mockImplementation(async () => active);
      vi.spyOn(guest, 'legacy').mockImplementation(async () => old);
      vi.spyOn(guest, 'legacyBusy').mockResolvedValue(false);
      vi.spyOn(guest, 'handover').mockImplementation(async () => { old = false; });
      vi.spyOn(guest, 'hasImage').mockReturnValue(true);
      vi.spyOn(guest, 'supported').mockReturnValue(true);
      vi.spyOn(guest, 'enoughDisk').mockResolvedValue(true);
      vi.spyOn(guest, 'clean').mockResolvedValue(undefined);
      vi.spyOn(guest, 'control').mockResolvedValue('');
      vi.spyOn(guest, 'verify').mockResolvedValue(undefined);
      vi.spyOn(guest, 'boot').mockImplementation(async () => { active = true; });
      vi.spyOn(github, 'repositories').mockResolvedValue([{ name: repo, previous: true, private: true }]);
      vi.spyOn(github, 'discover').mockResolvedValue({ job: { repository: repo, id: 1, labels: ['servix-compute'], created_at: '' }, failed: false });
      vi.spyOn(github, 'register').mockResolvedValue({ runner: { id: 11, name: '', busy: false }, encoded_jit_config: 'private-input' });
      vi.spyOn(github, 'retire').mockResolvedValue(true);
      const manager = new CiManager(dir, { getSnapshot: () => ({ state: 'normal', evaluatedAt: new Date().toISOString() }) } as never);
      await manager.start();
      const routes = manager.routes();
      const call = (path: string, body = {}) => routes[path]!({ body } as Ctx) as Promise<any>;
      const tick = () => (manager as any).tick();
      const demand = async () => (await call('GET /v1/ci/demand')).demand;
      const lease = (req: object) => call('POST /v1/ci/lease', { ...req, leaseId: 'lease', expires: Date.now() + 180000 });
      const input = { revision: 0, enabled: true, repositories: [repo], replaceLegacy: false, configureDefaults: false };
      await expect(call('POST /v1/ci', { orgId: 'owner', input })).rejects.toThrow(/Confirm/);
      input.replaceLegacy = true;
      await call('POST /v1/ci', { orgId: 'owner', input });
      await tick();
      expect(guest.boot).not.toHaveBeenCalled();
      expect((await demand()).request).toMatch(/^setup-/);
      await lease(await demand());
      await vi.waitFor(() => expect(active && !(manager as any).launching).toBe(true));
      expect(old).toBe(true);
      active = false;
      await tick();
      expect(old).toBe(false);
      await call('POST /v1/ci/lease', { ...await demand(), release: true });
      await tick();
      expect((await demand()).request).not.toMatch(/^setup-/);
      await lease(await demand());
      await vi.waitFor(() => expect(active && !(manager as any).launching).toBe(true));
      expect(github.register).toHaveBeenCalledOnce();
      expect(await readFile(dir + '/registration', 'utf8')).not.toContain('private-input');
      await call('POST /v1/ci', { orgId: 'owner', input: { ...input, revision: 1, enabled: false } });
      await tick();
      expect(guest.control).not.toHaveBeenCalled();
      expect((await call('GET /v1/ci')).phase).toBe('finishing');
      active = false;
      await tick();
      expect((await demand()).finished).toBe(true);
      await call('POST /v1/ci/lease', { ...await demand(), release: true });
      await tick();
      expect(github.retire).toHaveBeenCalledOnce();
      expect(await demand()).toBeNull();
    } finally { await rm(dir, { recursive: true, force: true }); }
  });
});
