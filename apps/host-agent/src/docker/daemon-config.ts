// Author: RAUSHAN KUMAR CHAUDHARY
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { DockerEngineSettings, HostTask } from '@servix/types';
import { processStartedAt } from '../collectors/processes.js';
import { env } from '../env.js';
import { hostCmd, hostCmdOk } from '../host-cmd.js';
import { hostBackupOnce, hostRead, hostWhich, hostWrite } from '../host-fs.js';
import { AgentError } from '../http.js';
import { startHostTask } from '../settings/tasks.js';

/**
 * Docker engine settings: /etc/docker/daemon.json on the server. Every change
 * is checked by the engine itself (`dockerd --validate`) before it replaces
 * the file — a file the engine cannot read would keep Docker from starting.
 * Some settings the engine takes at once (a reload); the rest wait for a
 * restart of Docker, which is its own, separately confirmed action.
 */
const FILE = '/etc/docker/daemon.json';
const CHECK = `${FILE}.servix-check`;
type Json = Record<string, unknown>;

/** Keys the engine re-reads on a reload (SIGHUP); every other key needs a restart. */
const RELOADABLE = new Set(['debug', 'labels', 'live-restore', 'max-concurrent-downloads', 'max-concurrent-uploads', 'max-download-attempts', 'default-runtime', 'runtimes', 'authorization-plugins', 'insecure-registries', 'registry-mirrors', 'shutdown-timeout', 'features', 'allow-nondistributable-artifacts']);
const NAMES: Record<string, string> = { 'log-driver': 'Log driver', 'log-opts': 'Log size limits', dns: 'DNS servers', 'default-address-pools': 'Address pools', 'data-root': 'Data folder', ipv6: 'IPv6', 'storage-driver': 'Storage driver', bip: 'Bridge address', iptables: 'Firewall rules', 'userland-proxy': 'Port proxy' };
/** Log drivers whose files the engine keeps itself, and so can limit. */
const SIZED = ['json-file', 'local'];
const LOG_DRIVERS = ['json-file', 'local', 'journald', 'syslog', 'none'];

const bad = (message: string) => new AgentError(400, 'INVALID_INPUT', message);
const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);

/** The file's text as an object; null when it is not one. Pure (tested). */
export function parseDaemonJson(raw: string): Json | null {
  if (!raw.trim()) return {};
  try {
    const v: unknown = JSON.parse(raw);
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Json) : null;
  } catch {
    return null;
  }
}

type Form = Pick<DockerEngineSettings, 'logDriver' | 'logMaxSize' | 'logMaxFile' | 'registryMirrors' | 'insecureRegistries' | 'dns' | 'liveRestore' | 'debug'>;

/** The fields of the settings form, read from the file's object. Pure (tested). */
export function formOf(cfg: Json): Form {
  const opts = (cfg['log-opts'] && typeof cfg['log-opts'] === 'object' ? cfg['log-opts'] : {}) as Json;
  return {
    logDriver: typeof cfg['log-driver'] === 'string' ? cfg['log-driver'] : '',
    logMaxSize: typeof opts['max-size'] === 'string' ? opts['max-size'] : '',
    logMaxFile: opts['max-file'] == null ? '' : String(opts['max-file']),
    registryMirrors: strings(cfg['registry-mirrors']),
    insecureRegistries: strings(cfg['insecure-registries']),
    dns: strings(cfg.dns),
    liveRestore: cfg['live-restore'] === true,
    debug: cfg.debug === true,
  };
}

const list = (v: unknown, what: string, ok: RegExp, max = 16): string[] => {
  if (!Array.isArray(v)) throw bad(`${what}: a list is expected`);
  const out = [...new Set(v.map((x) => String(x).trim()).filter(Boolean))];
  if (out.length > max) throw bad(`${what}: at most ${max}`);
  for (const x of out) if (!ok.test(x)) throw bad(`${what}: "${x.slice(0, 60)}" is not valid`);
  return out;
};

/**
 * The file's object with the form's fields written into it. Everything the
 * form does not know (address pools, runtimes …) stays as it is; a field left
 * empty removes its key, so the engine's own default applies. Pure (tested).
 */
export function withForm(cfg: Json, f: Partial<Record<keyof Form, unknown>>): Json {
  const next: Json = structuredClone(cfg);
  const put = (key: string, value: unknown, keep: boolean) => (keep ? (next[key] = value) : delete next[key]);
  if (f.logDriver !== undefined) {
    const d = String(f.logDriver ?? '').trim();
    if (d && !/^[a-z][a-z0-9-]{1,30}$/.test(d)) throw bad('Log driver: not a valid name');
    put('log-driver', d, !!d);
  }
  if (f.logMaxSize !== undefined || f.logMaxFile !== undefined || f.logDriver !== undefined) {
    const opts = { ...((next['log-opts'] && typeof next['log-opts'] === 'object' ? next['log-opts'] : {}) as Json) };
    const sized = SIZED.includes((next['log-driver'] as string | undefined) ?? 'json-file');
    const size = String(f.logMaxSize ?? opts['max-size'] ?? '').trim().toLowerCase();
    const files = String(f.logMaxFile ?? opts['max-file'] ?? '').trim();
    if (size && !/^[1-9]\d{0,5}[kmg]?$/.test(size)) throw bad('Largest log file: a size such as 10m or 1g');
    if (files && !(Number.isInteger(Number(files)) && Number(files) >= 1 && Number(files) <= 100)) throw bad('Log files kept: a number from 1 to 100');
    // Other drivers refuse these two options, and the engine would then not start.
    if (sized && size) opts['max-size'] = size;
    else delete opts['max-size'];
    if (sized && files) opts['max-file'] = files;
    else delete opts['max-file'];
    put('log-opts', opts, Object.keys(opts).length > 0);
  }
  if (f.registryMirrors !== undefined) {
    const v = list(f.registryMirrors, 'Registry mirrors', /^https?:\/\/[A-Za-z0-9.-]+(:\d{1,5})?(\/[^\s]*)?$/);
    put('registry-mirrors', v, v.length > 0);
  }
  if (f.insecureRegistries !== undefined) {
    const v = list(f.insecureRegistries, 'Registries without TLS', /^[A-Za-z0-9.:[\]-]+(:\d{1,5})?(\/\d{1,3})?$/);
    put('insecure-registries', v, v.length > 0);
  }
  if (f.dns !== undefined) {
    const v = list(f.dns, 'DNS servers', /^(\d{1,3}(\.\d{1,3}){3}|[0-9a-fA-F:]{2,39})$/, 6);
    put('dns', v, v.length > 0);
  }
  if (f.liveRestore !== undefined) put('live-restore', true, f.liveRestore === true);
  if (f.debug !== undefined) put('debug', true, f.debug === true);
  return next;
}

/** Top-level keys whose value differs between two versions of the file. Pure (tested). */
export function changedKeys(a: Json, b: Json): string[] {
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => JSON.stringify(a[k]) !== JSON.stringify(b[k])).sort();
}

const stateFile = () => join(env.stateDir, process.env.HOST_TARGET_PID ? 'docker-engine.dev.json' : 'docker-engine.json');
/** What was saved but still waits for a restart of Docker. */
async function pending(bootedAt: Date): Promise<string[]> {
  const s = await readFile(stateFile(), 'utf8').then((t) => JSON.parse(t) as { keys?: string[]; savedAt?: string }, () => null);
  if (!s?.keys?.length || !s.savedAt) return [];
  const started = await processStartedAt('dockerd', bootedAt);
  // An engine started after the save has read the file.
  return started && started.getTime() > Date.parse(s.savedAt) ? [] : s.keys;
}
async function setPending(keys: string[], bootedAt: Date): Promise<void> {
  const all = [...new Set([...(await pending(bootedAt)), ...keys])];
  await mkdir(env.stateDir, { recursive: true });
  await writeFile(stateFile(), JSON.stringify({ keys: all, savedAt: new Date().toISOString() }));
}

const serviceManager = () => hostWhich('systemctl', 'rc-service', 'service');

export async function engineSettings(bootedAt: Date): Promise<DockerEngineSettings> {
  const text = await hostRead(FILE);
  const cfg = parseDaemonJson(text ?? '');
  return {
    file: FILE,
    exists: text != null,
    raw: text ?? '',
    readable: cfg != null,
    ...formOf(cfg ?? {}),
    logDrivers: LOG_DRIVERS,
    restartNeeded: (await pending(bootedAt)).map((k) => NAMES[k] ?? k),
    canRestart: (await serviceManager()) != null,
  };
}

/** Let the engine itself judge the new file; its words become the error. */
async function validate(text: string): Promise<void> {
  if (!(await hostWhich('dockerd'))) return;
  await hostCmdOk(['sh', '-c', 'mkdir -p /etc/docker && umask 077 && cat > "$1"', 'sh', CHECK], 15_000, text);
  const r = await hostCmd(['dockerd', '--validate', `--config-file=${CHECK}`], 30_000);
  await hostCmd(['rm', '-f', CHECK]);
  if (r.code === 0) return;
  const why = (r.err || r.out)
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .pop()
    ?.replace(new RegExp(CHECK.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g'), FILE);
  throw new AgentError(422, 'ENGINE_REFUSED', `Docker does not accept these settings${why ? `: ${why}` : ''}. Nothing was changed.`);
}

/**
 * Save the form (`settings`) or the whole file (`raw`). Answers what happened:
 * 'applied' (the engine took everything), 'restart' (saved; some of it waits
 * for a restart of Docker) or 'unchanged'.
 */
export async function saveEngineSettings(body: { settings?: unknown; raw?: unknown }, bootedAt: Date): Promise<{ result: 'applied' | 'restart' | 'unchanged'; restartNeeded: string[] }> {
  const text = (await hostRead(FILE)) ?? '';
  const old = parseDaemonJson(text);
  let next: Json;
  if (typeof body.raw === 'string') {
    if (body.raw.length > 200_000) throw bad('The file is too large');
    const parsed = parseDaemonJson(body.raw);
    if (!parsed) throw bad('This is not valid JSON: the file must be one { … } object');
    next = parsed;
  } else {
    if (!old) throw new AgentError(409, 'FILE_UNREADABLE', `${FILE} is not valid JSON. Repair it on the "File" tab first.`);
    if (!body.settings || typeof body.settings !== 'object') throw bad('Nothing to save');
    next = withForm(old, body.settings as Partial<Record<keyof Form, unknown>>);
  }
  const keys = changedKeys(old ?? {}, next);
  // A broken file is replaced even when its keys happen to compare equal.
  if (old && !keys.length) return { result: 'unchanged', restartNeeded: (await pending(bootedAt)).map((k) => NAMES[k] ?? k) };
  const out = `${JSON.stringify(next, null, 2)}\n`;
  await validate(out);
  if (text) {
    await hostBackupOnce(FILE, `${FILE}.servix-orig`);
    await hostCmd(['cp', '-p', FILE, `${FILE}.servix-bak`]);
  }
  await hostCmdOk(['mkdir', '-p', '/etc/docker']);
  await hostWrite(FILE, out);
  // A reload makes the engine take what it can take while running.
  await hostCmd(['sh', '-c', 'if [ -d /run/systemd/system ] && systemctl is-active --quiet docker; then systemctl reload docker; else p=$(pidof dockerd) && kill -HUP $p; fi'], 30_000);
  const wait = keys.filter((k) => !RELOADABLE.has(k));
  if (wait.length) await setPending(wait, bootedAt);
  const waiting = (await pending(bootedAt)).map((k) => NAMES[k] ?? k);
  return { result: waiting.length ? 'restart' : 'applied', restartNeeded: waiting };
}

/**
 * Restart Docker, detached from this agent (which may itself run in Docker).
 * Every container stops and the ones with a restart policy come back, unless
 * "keep containers running" (live-restore) is on.
 */
export async function restartEngine(): Promise<HostTask> {
  if (!(await serviceManager())) throw new AgentError(422, 'UNSUPPORTED', 'No service manager found on this server to restart Docker with');
  return startHostTask('Restart Docker', 'if [ -d /run/systemd/system ]; then systemctl restart docker; elif command -v rc-service >/dev/null 2>&1; then rc-service docker restart; else service docker restart; fi', 5 * 60_000);
}
