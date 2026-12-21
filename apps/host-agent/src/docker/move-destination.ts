// Author: RAUSHAN KUMAR CHAUDHARY
import { execFile } from 'node:child_process';
import { createHash, type Hash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { appendFile, mkdtemp, rm } from 'node:fs/promises';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { setTimeout as sleep } from 'node:timers/promises';
import { promisify } from 'node:util';
import { containerTransferSchema, type ContainerInfo, type ContainerSettingsForMove } from '@servix/validation';
import { env } from '../env.js';
import { bad } from '../http.js';
import { engine, engineJson } from './engine.js';

interface Stage {
  info: ContainerInfo; directory: string; offset: number; hash: Hash;
  id?: string; verified?: boolean; timer?: NodeJS.Timeout;
}
const stages = new Map<string, Stage>();
const busy = new Set<string>();
const file = (stage: Stage) => join(stage.directory, 'image.tar');
const marker = 'servix.move.id';
const fail = (message: string) => bad('CONTAINER_MOVE_FAILED', message);

async function checkDestination(info: ContainerInfo) {
  const platform = await engineJson<{ Arch: string; Os: string }>('GET', '/version');
  if (platform.Os !== 'linux' || platform.Arch !== info.arch) throw fail('The destination needs a compatible Linux processor.');
  const existing = await engine('GET', '/containers/' + info.name + '/json');
  if (existing.status !== 404) throw fail('The container name is already in use or Docker is unavailable.');
  const containers = await engineJson<{ Ports: { PublicPort?: number; Type: string }[] }[]>('GET', '/containers/json');
  for (const [key, bindings] of Object.entries(info.ports)) {
    if (bindings.some(b => containers.some(c => c.Ports.some(p => p.PublicPort === Number(b.HostPort) && p.Type === key.split('/')[1])))) {
      throw fail('A port needed by this app is already in use.');
    }
  }
}

async function loadImage(stage: Stage) {
  // Refuse named archives. Reading only metadata avoids extracting peer files on the host.
  const readMetadata = async (name: string) => JSON.parse((await promisify(execFile)('tar', ['-xOf', file(stage), name],
    { timeout: 60000, maxBuffer: 1024 ** 2 })).stdout);
  const manifest = await readMetadata('manifest.json') as { Config: string; RepoTags?: string[] }[];
  if (manifest.length !== 1 || manifest[0]?.RepoTags?.length) throw fail('Expected one image without tags.');
  if (manifest[0]?.Config.startsWith('blobs/')) {
    const index = await readMetadata('index.json') as { manifests: { annotations?: Record<string, string> }[] };
    if (index.manifests.length !== 1 || index.manifests.some(m => m.annotations?.['org.opencontainers.image.ref.name'] ||
        m.annotations?.['io.containerd.image.name'])) throw fail('Named image imports are not allowed.');
  }
  const upload = request({ socketPath: env.dockerSocket, method: 'POST', path: '/images/load?quiet=1',
    headers: { 'content-length': stage.offset, 'content-type': 'application/x-tar' }, timeout: 120000 });
  upload.on('timeout', () => upload.destroy(new Error('Docker load timed out')));
  const result = new Promise<void>((resolve, reject) => {
    upload.on('error', reject);
    upload.on('response', res => {
      let text = '';
      res.setEncoding('utf8');
      res.on('data', part => { text = (text + part).slice(-65536); });
      res.on('error', reject);
      res.on('end', () => {
        if (res.statusCode !== 200 || /"error(Detail)?"\s*:/.test(text)) reject(fail('Docker rejected the image.'));
        else resolve();
      });
    });
  });
  await Promise.all([pipeline(createReadStream(file(stage)), upload), result]);
  const image = await engineJson<{ Id: string; Config?: { Volumes?: object } }>('GET', '/images/' + stage.info.image + '/json');
  if (image.Id !== stage.info.image || Object.keys(image.Config?.Volumes ?? {}).length) throw fail('Destination image verification failed.');
}

async function inspectOwned(id: string, key: string) {
  const response = await engine('GET', '/containers/' + id + '/json');
  if (response.status === 404) return null;
  if (response.status !== 200) throw fail('Could not verify the destination.');
  const container = JSON.parse(response.body.toString()) as {
    Id: string; Image: string; Config: { Labels: Record<string, string>; Env: string[] };
    State: { Status: string; Health?: { Status: string } }; RestartCount: number;
  };
  if (container.Id !== id || container.Config.Labels[marker] !== key) throw fail('Destination ownership changed.');
  return container;
}

async function launch(stage: Stage, key: string, settings: ContainerSettingsForMove) {
  const { info } = stage;
  await loadImage(stage);
  await checkDestination(info);
  const { RestartPolicy, CapDrop, ReadonlyRootfs, ...config } = settings;
  const created = await engineJson<{ Id: string }>('POST', '/containers/create?name=' + info.name, {
    ...config, Image: info.image, Labels: { [marker]: key },
    ExposedPorts: Object.fromEntries(Object.keys(info.ports).map(port => [port, {}])),
    HostConfig: {
      PortBindings: info.ports, RestartPolicy, CapDrop, ReadonlyRootfs,
      NanoCpus: info.cpuMillicores * 1e6, Memory: info.memoryBytes, PidsLimit: info.pidsLimit,
    },
  });
  stage.id = created.Id;
  const copy = await inspectOwned(stage.id, key);
  if (copy?.Image !== info.image || !settings.Env.every(value => copy.Config.Env.includes(value))) {
    throw fail('Image or environment verification failed.');
  }
  await engineJson('POST', '/containers/' + stage.id + '/start');
  for (let i = 0; i < 60; i++) {
    await sleep(1000);
    const current = await inspectOwned(stage.id, key);
    if (!current || current.State.Status !== 'running' || current.RestartCount || current.State.Health?.Status === 'unhealthy') break;
    if (current.State.Health ? current.State.Health.Status === 'healthy' : i >= 4) {
      stage.verified = true;
      return;
    }
  }
  throw fail('The new container did not stay running or pass its health check.');
}

async function cleanup(key: string, stage: Stage, remove: boolean) {
  if (remove && stage.id && await inspectOwned(stage.id, key)) {
    await engineJson('DELETE', '/containers/' + stage.id + '?force=1');
  }
  await rm(stage.directory, { recursive: true, force: true });
  stages.delete(key);
  clearTimeout(stage.timer);
}

function armExpiry(key: string, stage: Stage) {
  clearTimeout(stage.timer);
  stage.timer = setTimeout(() => {
    if (busy.has(key)) return armExpiry(key, stage);
    void receiveContainer(key, { action: 'abort' }).catch(() => armExpiry(key, stage));
  }, 180000).unref();
}

export async function receiveContainer(key: string, raw: unknown) {
  const parsed = containerTransferSchema.safeParse(raw);
  if (!/^[a-f0-9]{64}$/.test(key) || !parsed.success || busy.has(key)) throw fail('Invalid or busy container move.');
  const frame = parsed.data;
  busy.add(key);
  try {
    const stage = stages.get(key);
    if (frame.action === 'check' || frame.action === 'begin') {
      if (stage || stages.size >= 4) throw fail('Another move is in progress. Try again later.');
      await checkDestination(frame.info);
      if (frame.action === 'begin') {
        const directory = await mkdtemp(join(tmpdir(), 'servix-move-'));
        const next = { info: frame.info, directory, offset: 0, hash: createHash('sha256') };
        stages.set(key, next);
        armExpiry(key, next);
      }
    } else if (frame.action === 'abort') {
      if (stage) await cleanup(key, stage, true);
    } else {
      if (!stage) throw fail('Transfer expired. Check both servers before retrying.');
      armExpiry(key, stage);
      if (frame.action === 'chunk') {
        const bytes = Buffer.from(frame.data, 'base64');
        if (stage.id || stage.offset !== frame.offset || stage.offset + bytes.length > stage.info.imageBytes * 2 + 16777216) {
          throw fail('Unexpected image chunk.');
        }
        await appendFile(file(stage), bytes, { mode: 0o600 });
        stage.hash.update(bytes);
        stage.offset += bytes.length;
      } else if (frame.action === 'launch') {
        if (!stage.offset || stage.id || stage.hash.digest('hex') !== frame.digest) throw fail('Image transfer verification failed.');
        try {
          await launch(stage, key, frame.settings);
        } catch {
          await cleanup(key, stage, true);
          throw fail('Could not load, start or verify the destination container. Check its ports, image and health check.');
        }
      } else {
        if (!stage.verified || !stage.id) throw fail('Destination has not passed startup checks.');
        const c = await inspectOwned(stage.id, key);
        if (!c || c.State.Status !== 'running' || c.RestartCount || (c.State.Health && c.State.Health.Status !== 'healthy')) {
          throw fail('The app stopped before the move finished.');
        }
        await cleanup(key, stage, false);
      }
    }
    return { accepted: true, action: frame.action };
  } finally {
    busy.delete(key);
  }
}
