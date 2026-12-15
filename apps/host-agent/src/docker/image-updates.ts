// Author: RAUSHAN KUMAR CHAUDHARY
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import type { DockerUpdates, HostTask } from '@servix/types';
import { env } from '../env.js';
import { bad } from '../http.js';
import { startAgentTask } from '../settings/tasks.js';
import { splitTag } from './containers.js';
import { engine, engineJson, engineStream, imageRef, ref } from './engine.js';
import { currentInput, recreateContainer } from './recreate.js';
import { registryAuthHeader } from './registry.js';

/**
 * Whether a newer image is out for each container: the digest the registry gives for the container's image and tag,
 * against the digests of the image here. A container that still runs an older image than the one its tag points to
 * here (pulled since, not made again) has one waiting as well. Checked a few minutes after the agent starts, every
 * twelve hours and when someone asks; the answers are kept in the agent's folder.
 */

interface Found {
  /** The image the container was made from, as written ("nginx:1.27"). */
  ref: string;
  state: 'available' | 'current' | 'unknown';
  error?: string;
}
interface Store {
  checkedAt: string | null;
  containers: Record<string, Found>;
}

const FILE = () => join(env.stateDir, 'image-updates.json');
const agentLog = (msg: string, extra: Record<string, unknown> = {}) => console.log(JSON.stringify({ t: new Date().toISOString(), service: 'host-agent', msg, ...extra }));
const EVERY_MS = 12 * 3600_000;
let store: Store = { checkedAt: null, containers: {} };
let loaded = false;
let checking: Promise<void> | null = null;

async function load(): Promise<void> {
  if (loaded) return;
  loaded = true;
  try {
    store = JSON.parse(await readFile(FILE(), 'utf8')) as Store;
  } catch {
    /* none yet */
  }
}
async function save(): Promise<void> {
  await mkdir(env.stateDir, { recursive: true });
  await writeFile(FILE(), JSON.stringify(store));
}

/** For the container list: 'available' when a newer image is out for this container. */
export function updateOf(containerId: string): 'available' | null {
  return store.containers[containerId]?.state === 'available' ? 'available' : null;
}

export async function imageUpdates(): Promise<DockerUpdates> {
  await load();
  return summary();
}
function summary(): DockerUpdates {
  const found = Object.values(store.containers);
  return { checkedAt: store.checkedAt, checking: !!checking, available: found.filter((f) => f.state === 'available').length, unknown: found.filter((f) => f.state === 'unknown').length };
}

interface Inspected {
  Id: string;
  Image: string;
  Config: { Image: string };
}

/** The digest the registry has for the image as named (the manifest list's, as `docker pull` records it). */
async function remoteDigest(image: string): Promise<string> {
  const r = await engine('GET', `/distribution/${encodeURIComponent(image)}/json`, undefined, 30_000, await registryAuthHeader(image));
  const text = r.body.toString('utf8');
  if (r.status >= 300) {
    let message = text;
    try {
      message = (JSON.parse(text) as { message?: string }).message ?? text;
    } catch {
      /* plain text */
    }
    throw new Error(message.trim() || `The registry answered ${r.status}`);
  }
  const digest = (JSON.parse(text) as { Descriptor?: { digest?: string } }).Descriptor?.digest;
  if (!digest) throw new Error('The registry gave no digest');
  return digest;
}

async function check(): Promise<void> {
  await load();
  const list = await engineJson<{ Id: string }[]>('GET', '/containers/json?all=1');
  const inspected = (await Promise.all(list.map((c) => engineJson<Inspected>('GET', `/containers/${c.Id}/json`).catch(() => null)))).filter((i): i is Inspected => !!i);
  const byRef = new Map<string, { localId: string | null; digests: string[]; remote?: string; error?: string }>();
  for (const name of new Set(inspected.map((i) => i.Config.Image))) {
    // Pinned to a digest or named by its id: there is nothing newer to look for.
    if (name.includes('@') || /^(sha256:)?[0-9a-f]{12,64}$/.test(name)) continue;
    const local = await engineJson<{ Id: string; RepoDigests?: string[] | null }>('GET', `/images/${encodeURIComponent(name)}/json`).catch(() => null);
    const entry: { localId: string | null; digests: string[]; remote?: string; error?: string } = { localId: local?.Id ?? null, digests: (local?.RepoDigests ?? []).map((d) => d.slice(d.indexOf('@') + 1)) };
    try {
      entry.remote = await remoteDigest(name);
    } catch (e) {
      entry.error = e instanceof Error ? e.message : String(e);
    }
    byRef.set(name, entry);
  }
  const next: Store = { checkedAt: new Date().toISOString(), containers: {} };
  for (const i of inspected) {
    const r = byRef.get(i.Config.Image);
    if (!r) continue;
    // Pulled here since the container was made: the newer image is already on the server. Only for an image a registry
    // knows: one built here (a registry refuses it) has newer builds no update can fetch.
    if (r.remote && r.localId && r.localId !== i.Image) next.containers[i.Id] = { ref: i.Config.Image, state: 'available' };
    else if (r.remote && r.digests.length) next.containers[i.Id] = { ref: i.Config.Image, state: r.digests.includes(r.remote) ? 'current' : 'available' };
    // Built on this server (no digest of a registry), or the registry could not be asked.
    else next.containers[i.Id] = { ref: i.Config.Image, state: 'unknown', ...(r.error ? { error: r.error } : {}) };
  }
  store = next;
  await save();
}

/** POST /v1/docker/updates/check — ask the registries now (one check at a time; a second caller waits for it). */
export function checkImageUpdates(): Promise<DockerUpdates> {
  checking ??= check().finally(() => {
    checking = null;
  });
  return checking.then(() => summary());
}

/** A few minutes after the agent starts, then every twelve hours: only where Docker answers. */
export function startImageUpdateChecks(): void {
  const run = () =>
    void engine('GET', '/_ping', undefined, 5_000)
      .then((r) => (r.status === 200 ? checkImageUpdates() : null))
      .catch((e: unknown) => agentLog('image update check failed', { error: e instanceof Error ? e.message : String(e) }));
  setTimeout(run, 3 * 60_000).unref();
  setInterval(run, EVERY_MS).unref();
}

/**
 * Pull an image and tell how it goes: one line per layer and step (Pulling fs layer, Downloading 40%, Pull complete),
 * not every progress frame.
 */
async function pullWithProgress(image: string, log: (line: string) => void): Promise<void> {
  const [name, tag] = splitTag(imageRef(image));
  const said = new Map<string, string>();
  let rest = '';
  let failure: string | null = null;
  const status = await engineStream(
    'POST',
    `/images/create?fromImage=${encodeURIComponent(name)}&tag=${encodeURIComponent(tag)}`,
    (chunk) => {
      const lines = (rest + chunk.toString('utf8')).split('\n');
      rest = lines.pop() ?? '';
      for (const line of lines) {
        if (!line.trim()) continue;
        let m: { id?: string; status?: string; error?: string; message?: string; progressDetail?: { current?: number; total?: number } };
        try {
          m = JSON.parse(line) as typeof m;
        } catch {
          continue;
        }
        if (m.error || m.message) failure = m.error ?? m.message ?? null;
        if (!m.status) continue;
        const { current, total } = m.progressDetail ?? {};
        // Downloading / Extracting: in quarters, so a layer says 25%, 50%, 75% and not a line per frame.
        const step = current && total ? `${m.status} ${Math.min(100, Math.floor((current / total) * 4) * 25)}%` : m.status;
        const key = m.id ?? '';
        if (said.get(key) === step) continue;
        said.set(key, step);
        log(m.id ? `${m.id}: ${step}` : step);
      }
    },
    30 * 60_000,
    await registryAuthHeader(name),
  );
  if (status >= 300 || failure) throw bad('PULL_FAILED', failure ?? `The registry answered ${status}`);
}

/**
 * POST /v1/docker/container/update-image — the newest image for one container, as a task the page follows: pull it,
 * make the container again with all its settings on it (recreateContainer: the old one is back when the new one
 * does not start), then delete the image it ran before when no other container uses it.
 */
export async function startImageUpdate(id: string): Promise<HostTask> {
  await load();
  const before = await engineJson<Inspected & { Name: string }>('GET', `/containers/${ref(id)}/json`);
  const name = before.Name.replace(/^\//, '');
  const image = before.Config.Image;
  if (image.includes('@')) throw bad('PINNED_IMAGE', `${name} runs an image pinned to one digest (${image}): there is no newer one to take`);
  const input = await currentInput(before.Id);
  return startAgentTask(`Update ${name}`, async (log) => {
    log(`Pulling ${image}`);
    await pullWithProgress(image, log);
    const pulled = await engineJson<{ Id: string }>('GET', `/images/${encodeURIComponent(image)}/json`);
    if (pulled.Id === before.Image) {
      log(`${name} already runs the newest ${image}. Nothing to change.`);
      store.containers[before.Id] = { ref: image, state: 'current' };
      await save();
      return;
    }
    log(`Making ${name} again on the new image (its ports, volumes, environment and limits stay)`);
    const made = await recreateContainer(before.Id, input);
    delete store.containers[before.Id];
    store.containers[made.id] = { ref: image, state: 'current' };
    await save();
    log(`${name} runs the new image.`);
    const users = await engineJson<{ ImageID: string }[]>('GET', '/containers/json?all=1');
    if (users.some((c) => c.ImageID === before.Image)) {
      log(`The old image (${before.Image.slice(7, 19)}) is kept: another container still uses it.`);
      return;
    }
    const r = await engine('DELETE', `/images/${encodeURIComponent(before.Image)}`);
    log(r.status < 300 ? `Deleted the old image (${before.Image.slice(7, 19)}).` : `The old image (${before.Image.slice(7, 19)}) is kept: ${r.body.toString('utf8').replace(/^\{"message":"|"\}\s*$/g, '').trim()}`);
  });
}
