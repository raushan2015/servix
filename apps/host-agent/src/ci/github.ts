// Author: RAUSHAN KUMAR CHAUDHARY
import { execFile } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import type { CiRepository } from '@servix/types';
import { ciRepository } from '@servix/validation';
import { bad } from '../http.js';

export interface Job { id: number; repository: string; labels: string[]; created_at: string }
interface Run { id: number; event: string; path: string; head_repository?: { full_name: string; private: boolean } }
interface Runner { id: number; name: string; busy: boolean }
interface Repo { full_name: string; private: boolean; archived: boolean; permissions?: { admin: boolean } }

function api<T>(route: string, method = 'GET', body?: object): Promise<T> {
  return new Promise((resolve, reject) => {
    const failure = bad('CI_GITHUB', 'Check GitHub access on this server.');
    const child = execFile('/usr/bin/gh', ['api', '--hostname', 'github.com', '-X', method, route, ...(body ? ['--input', '-'] : [])],
      { timeout: 20000, maxBuffer: 12 << 20, env: { HOME: '/root', GH_PROMPT_DISABLED: '1', GH_NO_UPDATE_NOTIFIER: '1', PATH: '/usr/bin:/bin' } },
      (error, stdout) => {
        if (error) return reject(failure);
        try { resolve(stdout ? JSON.parse(stdout) : null); } catch { reject(failure); }
      });
    child.stdin?.on('error', () => reject(failure));
    child.stdin?.end(body ? JSON.stringify(body) : '');
  });
}

export async function repositories(): Promise<CiRepository[]> {
  const { login } = await api<{ login: string }>('user');
  const previous = await readFile('/var/lib/servix-ci/enabled.json', 'utf8').then(s => JSON.parse(s)).catch(() => []);
  const result: CiRepository[] = [];
  for (let page = 1; ; page++) {
    const rows = await api<Repo[]>('user/repos?sort=full_name&per_page=100&page=' + page);
    for (const r of rows) {
      if (!r.archived && r.permissions?.admin && ciRepository.safeParse(r.full_name).success) {
        const [owner, name] = r.full_name.split('/');
        result.push({ name: r.full_name, private: r.private, previous: owner === login && Array.isArray(previous) && previous.includes(name) });
      }
    }
    if (rows.length < 100) return result;
  }
}

const events = new Set(['push', 'workflow_dispatch', 'schedule', 'release', 'repository_dispatch', 'workflow_run']);
export function eligible(repo: string, run: Run, labels: string[], legacy: boolean): boolean {
  if (run.head_repository?.full_name !== repo) return false;
  if (!events.has(run.event) && !(run.event === 'pull_request' && run.head_repository.private)) return false;
  const targets = ['servix-compute'];
  if (repo.endsWith('/servix')) {
    targets.push('servix');
    if (legacy && run.event === 'workflow_dispatch' && run.path === '.github/workflows/compute-privileged.yml') targets.push('privileged-compute');
  }
  if (legacy && repo.endsWith('/servix-old')) targets.push('ai-office');
  const allowed = [...targets, 'self-hosted', 'linux', 'x64'];
  return labels.some(l => targets.includes(l)) && labels.every(l => allowed.includes(l));
}

function actions<T>(repo: string, path: string, method?: string, body?: object) {
  return api<T>('repos/' + ciRepository.parse(repo) + '/actions/' + path, method, body);
}

async function queued(repository: string, legacy: boolean): Promise<Job[]> {
  const jobs: Job[] = [];
  for (const status of ['queued', 'in_progress']) {
    for (let page = 1; ; page++) {
      const { workflow_runs: runs } = await actions<{ workflow_runs: Run[] }>(repository, 'runs?status=' + status + '&per_page=100&page=' + page);
      for (const run of runs) {
        if (!eligible(repository, run, ['servix-compute'], legacy)) continue;
        for (let n = 1; ; n++) {
          const batch = await actions<{ jobs: (Job & { status: string })[] }>(repository, 'runs/' + run.id + '/jobs?per_page=100&page=' + n);
          for (const job of batch.jobs) {
            const labels = job.labels.map(l => l.toLowerCase());
            if (job.status === 'queued' && eligible(repository, run, labels, legacy)) {
              jobs.push({ id: job.id, repository, labels, created_at: job.created_at });
            }
          }
          if (batch.jobs.length < 100) break;
        }
      }
      if (runs.length < 100) break;
    }
  }
  return jobs;
}

export async function discover(names: string[], migrated: string[]) {
  const pending = [...names];
  const jobs: Job[] = [];
  let failed = false;
  await Promise.all(Array.from({ length: 4 }, async () => {
    while (pending.length) {
      const repo = pending.shift()!;
      try { jobs.push(...await queued(repo, migrated.includes(repo))); } catch { failed = true; }
    }
  }));
  return { job: jobs.sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id - b.id)[0], failed };
}

export async function register(job: Job, name: string) {
  const check = await actions<{ status: string }>(job.repository, 'jobs/' + job.id);
  if (check.status !== 'queued') return null;
  return actions<{ runner: Runner; encoded_jit_config: string }>(job.repository, 'runners/generate-jitconfig', 'POST',
    { name, runner_group_id: 1, labels: job.labels, work_folder: '_work' });
}

// Recover a registration even if the agent stopped before the POST response arrived.
export async function retire(repo: string, name: string, id?: number) {
  if (!/^servix-ci-[a-f0-9]{20}$/.test(name)) throw new Error('Invalid runner');
  for (let page = 1; ; page++) {
    const { runners } = await actions<{ runners: Runner[] }>(repo, 'runners?per_page=100&page=' + page);
    const row = runners.find(r => r.name === name && (id === undefined || id === r.id));
    if (row) {
      if (row.busy) return false;
      await actions(repo, 'runners/' + row.id, 'DELETE');
      return true;
    }
    if (runners.length < 100) return true;
  }
}

export async function runnerDownload(repo: string) {
  const files = await actions<{ os: string; architecture: string; download_url: string; sha256_checksum: string }[]>(repo, 'runners/downloads');
  const file = files.find(f => f.os === 'linux' && f.architecture === 'x64');
  if (!file || !/^https:\/\/github\.com\/actions\/runner\/releases\/download\/v[\d.]+\/actions-runner-linux-x64-[\d.]+\.tar\.gz$/.test(file.download_url)
    || !/^[a-f0-9]{64}$/.test(file.sha256_checksum)) throw bad('CI_GITHUB', 'Runner download unavailable');
  return file;
}
