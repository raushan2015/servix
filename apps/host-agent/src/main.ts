// Author: RAUSHAN KUMAR CHAUDHARY
import { CiManager } from './ci/manager.js';
import { timingSafeEqual } from 'node:crypto';
import { chmod, chown, mkdir, rm } from 'node:fs/promises';
import { createServer, type IncomingMessage } from 'node:http';
import { setDefaultAutoSelectFamilyAttemptTimeout } from 'node:net';
import { dirname } from 'node:path';
import { attachContainerShell } from './docker/shell.js';
import { ContainerStats } from './docker/stats.js';
import { env } from './env.js';
import { History } from './history.js';
import { AgentError, readJson, send, STREAMED } from './http.js';
import { ResourceManager } from './resources/manager.js';
import { routes } from './routes.js';
import { server as thisServer } from './runtime/detect.js';
import { stopOrphanedRuns } from './runtime/runs.js';
import { attachTerminal } from './runtime/terminal.js';
import { attachVmConsole } from './vm/console-relay.js';
import { Overview } from './overview.js';
import { Sampler } from './sampler.js';
import { VmStats } from './vm/stats.js';
import { startDatabaseCopyScheduler } from './panel/panel-backup.js';
import { startBackupScheduler } from './settings/backup/jobs.js';
import { startSnapshotScheduler } from './settings/backup/snapshot-schedules.js';
import { startImageUpdateChecks } from './docker/image-updates.js';
import { restoreHostTasks } from './settings/tasks.js';
import { restoreAutomations } from './settings/automations/supervisor.js';
import { migrateLegacyScheduledJobs } from './settings/automations/migrate.js';
import { startOneTimeTriggerScheduler } from './settings/automations/triggers.js';
import { bootAutostart } from './vm/autostart.js';
import { startUpsMonitor } from './settings/ups/nut.js';
import { vmAction } from './vm/domains.js';
import { ComputeWorkloadRegistry } from './compute/runtime/registry.js';
import { DockerWorkloadDriver } from './compute/runtime/docker-driver.js';
import { KvmWorkloadDriver } from './compute/runtime/kvm-driver.js';
import { DockerImagePreparer } from './compute/runtime/image-preparer.js';
import { ComputeCgroupManager } from './compute/cgroups/cgroup-manager.js';
import { ComputeDiagnosticExecutor } from './compute/diagnostics/executor.js';
import { ComputeInventoryCollector } from './compute/inventory/collect.js';
import { ComputeProtectionEngine } from './compute/protection/engine.js';

// Download servers with several addresses (IPv6 and IPv4) get time to answer on one before the next is tried:
// the default of a quarter second gave up on reachable ones (cdimage.debian.org).
setDefaultAutoSelectFamilyAttemptTimeout(3000);

/**
 * Servix host agent: the one program that touches the server. It reports on it and changes it — as root —
 * for the API, which decides who may ask. Reachable only on a Unix socket shared with the API,
 * and every request must carry HOST_AGENT_TOKEN.
 */
const log = (msg: string, extra: Record<string, unknown> = {}) => console.log(JSON.stringify({ t: new Date().toISOString(), service: 'host-agent', msg, ...extra }));

if (env.token.length < 24) {
  log('HOST_AGENT_TOKEN missing or shorter than 24 characters — refusing to start');
  process.exit(1);
}

const history = new History(env.sampleMs, env.stateDir);
await history.load();
const sampler = new Sampler(history);
const overview = new Overview(sampler);
await sampler.tick();
void overview.refresh().then(() => log('hardware detected'));

const tick = setInterval(() => void sampler.tick().catch((e: unknown) => log('sample failed', { err: String(e) })), env.sampleMs);

// Alert rules are evaluated against real samples every 30 s.
const { AlertEngine } = await import('./settings/monitoring/evaluate.js');
const alertEngine = new AlertEngine({ history });
const alertTick = setInterval(() => void alertEngine.tick().catch((e: unknown) => log('alert evaluation failed', { err: String(e) })), 30_000);
await alertEngine.tick().catch(() => undefined);
const persist = setInterval(() => void history.save().catch((e: unknown) => log('save failed', { err: String(e) })), 60_000);

const expected = Buffer.from(`Bearer ${env.token}`);
const authorized = (req: IncomingMessage) => {
  const got = Buffer.from(req.headers.authorization ?? '');
  return got.length === expected.length && timingSafeEqual(got, expected);
};

const containers = new ContainerStats();
const containerTick = setInterval(() => void containers.sample().catch(() => undefined), 10_000);
void containers.sample().catch(() => undefined);
const vms = new VmStats();
const vmTick = setInterval(() => void vms.sample().catch(() => undefined), 10_000);
void vms.sample().catch(() => undefined);
const computeCgroups = new ComputeCgroupManager();
const computeInventory = new ComputeInventoryCollector(overview, sampler);
const computeExecutor = new ComputeDiagnosticExecutor(computeCgroups);
const computeRegistry = new ComputeWorkloadRegistry([computeExecutor]);
const computeProtection = new ComputeProtectionEngine(sampler, computeInventory, computeCgroups, computeRegistry);
const computeImagePreparer = new DockerImagePreparer(env.stateDir);
await computeImagePreparer.init().catch(() => undefined);
computeRegistry.register(new DockerWorkloadDriver(
  computeCgroups,
  () => computeProtection.approvedStorageRoots(),
  spec => computeProtection.allowsWorkload(spec),
  computeImagePreparer,
  () => computeProtection.maxArtifactCacheBytes(),
));
computeRegistry.register(new KvmWorkloadDriver(
  () => computeProtection.approvedStorageRoots(),
  spec => computeProtection.allowsWorkload(spec),
  () => computeProtection.maxArtifactCacheBytes(),
));
await computeProtection.init().catch((e: unknown) => log('compute protection init failed', { err: String(e) }));
computeProtection.startLoop(5_000);
const resources = new ResourceManager(env.stateDir + '/resource-manager', sampler, containers);
await resources.start();
const table = routes({
  overview,
  history,
  sampler,
  containers,
  vms,
  computeInventory,
  computeCgroups,
  computeExecutor,
  computeProtection,
});
Object.assign(table, resources.routes());
const ci = new CiManager(env.stateDir + '/github-ci', computeProtection);
try { await ci.start(); Object.assign(table, ci.routes()); } catch { log('GitHub builds unavailable', {}); }

const server = createServer((req, res) => {
  void (async () => {
    if (!authorized(req)) return send(res, 401, { code: 'UNAUTHORIZED', message: 'unauthorized' });
    const url = new URL(req.url ?? '/', 'http://agent');
    const handler = table[`${req.method} ${url.pathname}`];
    if (!handler) return send(res, 404, { code: 'NOT_FOUND', message: 'Unknown endpoint' });
    try {
      // Uploads keep the raw stream; everything else is JSON.
      const body = req.method === 'POST' ? await readJson(req) : {};
      const result = await handler({ req, res, url, body });
      if (result !== STREAMED) send(res, 200, result ?? { ok: true });
    } catch (err) {
      if (err instanceof AgentError) return send(res, err.status, { code: err.code, message: err.message });
      const e = err as NodeJS.ErrnoException;
      const known: Record<string, [number, string]> = { EACCES: [403, 'Permission denied'], EPERM: [403, 'Operation not permitted'], ENOENT: [404, 'Not found'], ENOTEMPTY: [409, 'Folder is not empty'], EEXIST: [409, 'Already exists'], ENOSPC: [507, 'No space left on device'], EROFS: [403, 'Read-only filesystem'] };
      const k = e.code ? known[e.code] : undefined;
      if (k) return send(res, k[0], { code: e.code, message: k[1] });
      log('request failed', { path: url.pathname, err: String(err) });
      send(res, 500, { code: 'AGENT_ERROR', message: 'The host agent failed to complete the request' });
    }
  })();
});

attachTerminal(server, authorized);

attachVmConsole(server, authorized);

attachContainerShell(server, authorized);

await mkdir(dirname(env.socket), { recursive: true });
await rm(env.socket, { force: true });
const stopUpsMonitor = startUpsMonitor();
const stopAutomationTriggers = startOneTimeTriggerScheduler(undefined, name => resources.defer(name));
startBackupScheduler();
startDatabaseCopyScheduler();
startSnapshotScheduler();
startImageUpdateChecks();
void restoreHostTasks();
void migrateLegacyScheduledJobs()
  .then((m) => m.migrated && log('migrated legacy scheduled jobs', { migrated: m.migrated, activeCronCount: m.activeCronCount }))
  .catch((e: unknown) => log('legacy scheduled jobs migration skipped', { err: String(e) }));
void restoreAutomations()
  .then((r) => r.reconciled && log('reconciled interrupted automation runs', { reconciled: r.reconciled }))
  .catch((e: unknown) => log('automation recovery failed', { err: String(e) }));
// Answers of AI Chat the agent before this one was running: nobody reads them any more.
void thisServer()
  .then(({ target }) => stopOrphanedRuns(target))
  .then((n) => n && log('stopped runs left by the agent before', { runs: n }))
  .catch(() => undefined);
server.listen(env.socket, () => {
  // The socket directory is shared only with the API container; the token is the second lock.
  // Installed natively, other accounts of the server could reach it: there it opens for the API's group only.
  if (env.socketGid != null) void chown(env.socket, 0, env.socketGid).then(() => chmod(env.socket, 0o660));
  else void chmod(env.socket, 0o666);
  log('listening', { socket: env.socket, version: env.version });
  void bootAutostart((name) => vmAction(name, 'start'), log).catch(() => undefined);
});

async function shutdown(signal: string) {
  log('shutting down', { signal });
  computeProtection.stopLoop();
  stopUpsMonitor();
  stopAutomationTriggers();
  await resources.stop();
  clearInterval(tick);
  clearInterval(alertTick);
  clearInterval(persist);
  clearInterval(containerTick);
  clearInterval(vmTick);
  await history.save().catch(() => undefined);
  server.close(() => process.exit(0));
}
process.once('SIGTERM', () => void shutdown('SIGTERM'));
process.once('SIGINT', () => void shutdown('SIGINT'));
