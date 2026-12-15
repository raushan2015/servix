// Author: RAUSHAN KUMAR CHAUDHARY
import { execFile } from 'node:child_process';
import { access, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';
import type { StackFile, StackItem } from '@servix/types';
import { env } from '../env.js';
import { bad, AgentError } from '../http.js';
import { read } from '../fs-util.js';
import { engine, engineError, engineJson } from './engine.js';
import { TEMPLATES } from './templates.js';

const exec = promisify(execFile);
const NAME = /^[a-z0-9][a-z0-9_-]{1,39}$/;
export const stackDir = (name: string) => join(env.stacksDir, name);

interface Labeled {
  Id: string;
  State: string;
  Labels: Record<string, string>;
}

/** Compose projects on this host, from container labels. */
export async function listStacks(): Promise<StackItem[]> {
  const all = await engineJson<Labeled[]>('GET', '/containers/json?all=1');
  const byProject = new Map<string, Labeled[]>();
  for (const c of all) {
    const p = c.Labels['com.docker.compose.project'];
    if (p) byProject.set(p, [...(byProject.get(p) ?? []), c]);
  }
  const managed = new Set((await readdir(env.stacksDir, { withFileTypes: true }).catch(() => [])).filter((d) => d.isDirectory()).map((d) => d.name));
  // A stack that was taken down has no containers left, but its files are still here: keep it in the list so it can be started again or deleted.
  for (const name of managed) if (!byProject.has(name)) byProject.set(name, []);
  return [...byProject.entries()]
    .map(([name, cs]) => ({
      name,
      services: new Set(cs.map((c) => c.Labels['com.docker.compose.service'])).size,
      running: cs.filter((c) => c.State === 'running').length,
      workingDir: cs[0]?.Labels['com.docker.compose.project.working_dir'] ?? stackDir(name),
      managed: managed.has(name),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** Host ports in LISTEN state (IPv4 + IPv6). */
async function listeningPorts(): Promise<Set<number>> {
  const ports = new Set<number>();
  for (const f of ['/proc/net/tcp', '/proc/net/tcp6']) {
    for (const line of ((await read(f)) ?? '').split('\n').slice(1)) {
      const cols = line.trim().split(/\s+/);
      if (cols[3] === '0A') ports.add(parseInt(cols[1]!.split(':').pop()!, 16));
    }
  }
  return ports;
}

async function compose(name: string, args: string[], timeout = 15 * 60_000): Promise<string> {
  const dir = stackDir(name);
  try {
    const { stdout, stderr } = await exec('docker', ['compose', '--project-name', name, '--project-directory', dir, ...args], { cwd: dir, timeout, maxBuffer: 16 * 1024 * 1024 });
    return `${stdout}${stderr}`.slice(-20_000);
  } catch (e) {
    const err = e as { stderr?: string; stdout?: string; message: string };
    throw new AgentError(400, 'COMPOSE_FAILED', `${err.stderr ?? ''}${err.stdout ?? ''}`.trim().slice(-4000) || err.message);
  }
}

export interface DeployInput {
  name: string;
  source: 'template' | 'custom' | 'git';
  template?: string;
  basePort?: number;
  compose?: string;
  gitUrl?: string;
}

/**
 * Write the stack into the stacks directory (same path on host and in the
 * agent, so relative bind mounts resolve) and `docker compose up -d`.
 */
export async function deployStack(input: DeployInput): Promise<{ output: string; notes: string[] }> {
  if (!NAME.test(input.name)) throw bad('INVALID_INPUT', 'Stack name: 2–40 lowercase letters, digits, - or _');
  const dir = stackDir(input.name);
  if (await access(dir).then(() => true, () => false)) throw new AgentError(409, 'STACK_EXISTS', `A stack named "${input.name}" already exists`);
  let notes: string[] = [];
  await mkdir(env.stacksDir, { recursive: true });
  try {
    if (input.source === 'template') {
      const t = TEMPLATES.find((x) => x.key === input.template);
      if (!t) throw bad('INVALID_INPUT', 'Unknown template');
      const base = input.basePort ?? 0;
      if (!Number.isInteger(base) || base < 1024 || base + t.portCount > 65535) throw bad('INVALID_INPUT', 'Base port must be between 1024 and 65535');
      const busy = await listeningPorts();
      const clash = Array.from({ length: t.portCount }, (_, i) => base + i).filter((p) => busy.has(p));
      if (clash.length) throw new AgentError(409, 'PORT_IN_USE', `Port${clash.length > 1 ? 's' : ''} ${clash.join(', ')} already in use on this server`);
      const r = t.render(input.name, base);
      await mkdir(dir, { recursive: true });
      await writeFile(join(dir, 'compose.yml'), r.compose);
      for (const [file, content] of Object.entries(r.files)) {
        await mkdir(join(dir, file, '..'), { recursive: true });
        await writeFile(join(dir, file), content, { mode: file === '.env' ? 0o600 : 0o644 });
      }
      notes = r.notes;
    } else if (input.source === 'custom') {
      if (!input.compose || input.compose.length > 200_000) throw bad('INVALID_INPUT', 'Paste a docker-compose.yml');
      await mkdir(dir, { recursive: true });
      await writeFile(join(dir, 'compose.yml'), input.compose);
    } else {
      if (!input.gitUrl || !/^https:\/\/[\w.-]+\/[\w./-]+?(\.git)?$/.test(input.gitUrl)) throw bad('INVALID_INPUT', 'Use an https:// Git URL');
      await exec('git', ['clone', '--depth', '1', input.gitUrl, dir], { timeout: 5 * 60_000 }).catch((e: { stderr?: string }) => {
        throw bad('GIT_FAILED', e.stderr?.slice(-2000) ?? 'git clone failed');
      });
      const files = await readdir(dir);
      if (!files.some((f) => /^(docker-)?compose\.ya?ml$/.test(f))) throw bad('NO_COMPOSE', 'The repository has no compose.yml / docker-compose.yml at its root');
    }
    const output = await compose(input.name, ['up', '-d', '--remove-orphans']);
    return { output, notes };
  } catch (e) {
    // Leave no half-deployed files behind when nothing was started.
    const running = await engineJson<Labeled[]>('GET', `/containers/json?all=1&filters=${encodeURIComponent(JSON.stringify({ label: [`com.docker.compose.project=${input.name}`] }))}`).catch(() => []);
    if (!running.length) await rm(dir, { recursive: true, force: true });
    throw e;
  }
}

const projectContainers = (name: string) => engineJson<{ Id: string }[]>('GET', `/containers/json?all=1&filters=${encodeURIComponent(JSON.stringify({ label: [`com.docker.compose.project=${name}`] }))}`);

/**
 * start/stop/restart any project's containers (Docker API). For stacks deployed
 * here: `down` removes the containers and keeps the files; `down` again, with
 * no containers left, deletes the files; `start` brings a taken-down stack up.
 */
export async function stackAction(name: string, action: string): Promise<void> {
  if (!NAME.test(name) && !/^[a-z0-9][a-z0-9_.-]{0,62}$/.test(name)) throw bad('INVALID_INPUT', 'Invalid stack');
  const managed = await access(stackDir(name)).then(() => true, () => false);
  if (action === 'down') {
    if (!managed) throw bad('NOT_MANAGED', 'Only stacks deployed from Servix can be removed here');
    if ((await projectContainers(name)).length) await compose(name, ['down', '--remove-orphans'], 5 * 60_000);
    else await rm(stackDir(name), { recursive: true, force: true });
    return;
  }
  if (!['start', 'stop', 'restart'].includes(action)) throw bad('INVALID_INPUT', 'Unknown action');
  const cs = await projectContainers(name);
  if (!cs.length) {
    if (!managed) throw bad('NOT_FOUND', 'Stack not found');
    if (action !== 'stop') await compose(name, ['up', '-d', '--remove-orphans']);
    return;
  }
  for (const c of cs) {
    const r = await engine('POST', `/containers/${c.Id}/${action}`, undefined, 60_000);
    // 304 = already in that state
    if (r.status >= 300 && r.status !== 304) throw engineError(r);
  }
}

const COMPOSE_FILES = ['compose.yml', 'compose.yaml', 'docker-compose.yml', 'docker-compose.yaml'];

async function composeFile(name: string): Promise<string> {
  if (!NAME.test(name)) throw bad('INVALID_INPUT', 'Invalid stack');
  const files = await readdir(stackDir(name)).catch(() => null);
  if (!files) throw bad('NOT_MANAGED', 'Only stacks deployed from Servix can be edited here');
  const file = COMPOSE_FILES.find((f) => files.includes(f));
  if (!file) throw bad('NO_COMPOSE', 'This stack has no compose file');
  return file;
}

/** The compose file of a stack deployed here. */
export async function stackFile(name: string): Promise<StackFile> {
  const file = await composeFile(name);
  return { name, file, path: join(stackDir(name), file), content: await readFile(join(stackDir(name), file), 'utf8') };
}

/**
 * Save a changed compose file and apply it (`docker compose up -d`). A file
 * Compose cannot read is refused and the old one stays, so a typo never takes
 * a running stack down.
 */
export async function updateStack(name: string, content: string): Promise<{ output: string }> {
  const file = await composeFile(name);
  if (!content.trim() || content.length > 200_000) throw bad('INVALID_INPUT', 'The compose file is empty or too large');
  const path = join(stackDir(name), file);
  const draft = join(stackDir(name), `.servix-draft-${file}`);
  await writeFile(draft, content);
  try {
    await compose(name, ['-f', draft, 'config', '--quiet'], 60_000);
  } catch (e) {
    // Name the file people know, not the draft it was checked as.
    if (e instanceof AgentError) throw new AgentError(e.status, e.code, e.message.replaceAll(draft, file));
    throw e;
  } finally {
    await rm(draft, { force: true });
  }
  await writeFile(path, content);
  return { output: await compose(name, ['up', '-d', '--remove-orphans']) };
}
