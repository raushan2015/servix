// Author: RAUSHAN KUMAR CHAUDHARY
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { HistoryWindow } from '@servix/types';
import { collectActivity } from './collectors/activity.js';
import { readUptime } from './collectors/system.js';
import { env } from './env.js';
import type { ContainerExtras } from './docker/container-extras.js';
import { dockerCreateOptions } from './docker/create-options.js';
import { containerSettings, recreateContainer } from './docker/recreate.js';
import { containerAction, containerDetail, containerLogs, createContainer, execInContainer, inspectRedacted, listContainers, pullImage, removeContainer, updateContainer } from './docker/containers.js';
import { engineSettings, restartEngine, saveEngineSettings } from './docker/daemon-config.js';
import { prune } from './docker/prune.js';
import { listRegistries, registryLogin, registryLogout } from './docker/registry.js';
import { createNetwork, createVolume, invalidateDf, listImages, listNetworks, listVolumes, removeImage, removeNetwork, removeVolume } from './docker/resources.js';
import { deployStack, listStacks, stackAction, stackFile, updateStack, type DeployInput } from './docker/stacks.js';
import type { ContainerStats } from './docker/stats.js';
import { dockerSummary } from './docker/summary.js';
import { templateList } from './docker/templates.js';
import * as files from './files/ops.js';
import { resolve } from './files/paths.js';
import { listVersions, versionFile } from './files/versions.js';
import type { History } from './history.js';
import { AgentError, bad, STREAMED, str, type Routes } from './http.js';
import type { Overview } from './overview.js';
import { bootRoutes } from './settings/boot/routes.js';
import { systemRoutes } from './settings/system/routes.js';
import { networkRoutes } from './settings/network/routes.js';
import { dnsRoutes } from './settings/dns/routes.js';
import { backupRoutes } from "./settings/backup/routes.js";
import { monitoringRoutes } from "./settings/monitoring/routes.js";
import { certificatesRoutes } from "./settings/certificates/routes.js";
import { timeRoutes } from './settings/time/routes.js';
import { sshRoutes } from './settings/ssh/routes.js';
import { accountRoutes } from './settings/accounts/routes.js';
import { securityRoutes } from './settings/security/routes.js';
import { serviceRoutes } from './settings/services/routes.js';
import { packageRoutes } from './settings/packages/routes.js';
import { jobRoutes } from './settings/jobs/routes.js';
import { automationRoutes } from './settings/automations/routes.js';
import { terminalRoutes } from './settings/terminal/routes.js';
import { logRoutes } from './settings/logs/routes.js';
import { processRoutes } from './settings/processes/routes.js';
import { diagnosticsRoutes } from "./settings/diagnostics/routes.js";
import { advancedRoutes } from './settings/advanced/routes.js';
import { toolRoutes } from './settings/tools/routes.js';
import { upsRoutes } from './settings/ups/routes.js';
import { runtimeRoutes } from './runtime/routes.js';
import { databaseCopies, startDatabaseCopy } from './panel/panel-backup.js';
import { panelUpdate, startPanelUpdate } from './panel/panel-update.js';
import { checkImageUpdates, imageUpdates, startImageUpdate } from './docker/image-updates.js';
import type { Sampler } from './sampler.js';
import { hostExec } from './shell.js';
import * as storage from './storage/ops.js';
import { findDrive, overview as storageOverview, setAlias } from './storage/inventory.js';
import * as encryption from './storage/encryption.js';
import * as netDrives from './storage/network-drives.js';
import * as nfs from './storage/nfs-exports.js';
import { smartReport } from './storage/smart.js';
import { addSwapFile, removeSwap, setSwappiness, swapOverview } from './storage/swap.js';
import * as smbAccounts from './smb/accounts.js';
import { installSamba, requireSamba, serviceAction } from './smb/service.js';
import * as smbShares from './smb/shares.js';
import * as smbStatus from './smb/status.js';
import { accessSummary, sharesWithConnections, summary as smbSummary, usersWithAccess } from './smb/summary.js';
import { vmActivity } from './vm/activity.js';
import { screenshot, vmLog } from './vm/console.js';
import { createVm, type CreateVmInput } from './vm/create.js';
import { editVm, vmConfig, type EditVmInput } from './vm/edit.js';
import { createOptions as vmCreateOptions } from './vm/create-options.js';
import { forgetXml, listVms, undefineVm, vmAction, vmDetail, vmLogin } from './vm/domains.js';
import * as vmh from './vm/hardware.js';
import * as nics from './vm/network-cards.js';
import { downloadIso } from './vm/iso.js';
import * as vmr from './vm/resources.js';
import type { VmStats } from './vm/stats.js';
import { vmSummary } from './vm/summary.js';
import { listTasks } from './vm/tasks.js';
import { templateList as vmTemplates } from './vm/templates.js';
import { libvirtStatus, resetLibvirtStatus } from './vm/virsh.js';
import { computeRoutes } from './compute/routes.js';
import type { ComputeCgroupManager } from './compute/cgroups/cgroup-manager.js';
import type { ComputeDiagnosticExecutor } from './compute/diagnostics/executor.js';
import type { ComputeInventoryCollector } from './compute/inventory/collect.js';
import type { ComputeProtectionEngine } from './compute/protection/engine.js';

const bool = (v: unknown) => v === true || v === 'true' || v === '1';
/** The extra settings of a container as they arrive; extrasFor checks every one of them. */
const containerExtras = (b: Record<string, unknown>): ContainerExtras => ({
  gpu: b.gpu === 'dri' || b.gpu === 'nvidia' ? b.gpu : undefined,
  nvidiaIds: list(b.nvidiaIds),
  devices: list(b.devices),
  privileged: b.privileged === true,
  capAdd: list(b.capAdd),
  hostname: typeof b.hostname === 'string' && b.hostname ? b.hostname : undefined,
  user: typeof b.user === 'string' && b.user ? b.user : undefined,
  workdir: typeof b.workdir === 'string' && b.workdir ? b.workdir : undefined,
  shmMb: typeof b.shmMb === 'number' ? b.shmMb : undefined,
  extraHosts: list(b.extraHosts),
  labels: list(b.labels),
  webUi: typeof b.webUi === 'string' && b.webUi.trim() ? b.webUi.trim() : undefined,
});
const list = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && x.trim() !== '').map((x) => x.trim()) : []);

export function routes(deps: {
  overview: Overview;
  history: History;
  sampler: Sampler;
  containers: ContainerStats;
  vms: VmStats;
  computeInventory: ComputeInventoryCollector;
  computeCgroups: ComputeCgroupManager;
  computeExecutor: ComputeDiagnosticExecutor;
  computeProtection: ComputeProtectionEngine;
}): Routes {
  const { overview, history, sampler, containers, vms, computeInventory, computeCgroups, computeExecutor, computeProtection } = deps;
  const booted = async () => new Date((await readUptime()).bootedAt);
  /** VM endpoints other than the summary need libvirt. */
  const libvirt = async () => {
    const s = await libvirtStatus();
    if (!s.available)
      throw new AgentError(503, 'LIBVIRT_UNAVAILABLE', 'libvirt is not running on this server');
  };
  const ok = async (p: Promise<unknown>) => {
    await p;
    return { ok: true };
  };
  const tmpXml = async (xml: string) => {
    const dir = await mkdtemp(join(tmpdir(), 'net-'));
    const file = join(dir, 'def.xml');
    await writeFile(file, xml);
    setTimeout(() => void rm(dir, { recursive: true, force: true }), 60_000);
    return file;
  };
  return {
    ...bootRoutes(),
    ...systemRoutes(),
    ...networkRoutes(),
    ...dnsRoutes(),
    ...timeRoutes(),
    ...certificatesRoutes(),
    ...backupRoutes(),
    ...monitoringRoutes(history, sampler, containers, vms),
    ...sshRoutes(),
    ...accountRoutes(),
    ...diagnosticsRoutes(overview, history),
    ...advancedRoutes(),
    ...toolRoutes(),
    ...securityRoutes(),
    ...serviceRoutes(),
    ...packageRoutes(),
    ...processRoutes(),
    ...logRoutes(),
    ...jobRoutes(),
    ...automationRoutes(),
    ...upsRoutes(),
    ...terminalRoutes(),
    ...runtimeRoutes(),
    ...computeRoutes({
      inventory: computeInventory,
      cgroups: computeCgroups,
      executor: computeExecutor,
      protection: computeProtection,
    }),

    // ── Panel ──
    'GET /v1/panel-update': () => panelUpdate(),
    'POST /v1/panel-update': () => startPanelUpdate(),
    'GET /v1/panel-backup': () => databaseCopies(),
    'POST /v1/panel-backup': () => startDatabaseCopy(),

    // ── Dashboard ──
    'GET /v1/health': async () => ({ ok: true, version: env.version, startedAt: new Date(Date.now() - process.uptime() * 1000).toISOString(), rssMb: Math.round(process.memoryUsage().rss / 1_048_576) }),
    'GET /v1/overview': () => overview.build(),
    'GET /v1/history': async ({ url }) => {
      const w = url.searchParams.get('window') as HistoryWindow;
      return history.window(['1h', '6h', '1d', '7d'].includes(w) ? w : '1h');
    },
    'GET /v1/activity': async ({ url }) => collectActivity(await booted(), Math.min(50, Math.max(1, Number(url.searchParams.get('limit') ?? 6)))),
    'POST /v1/refresh': async () => {
      await overview.refresh();
      await sampler.tick();
      return overview.build();
    },

    // ── Docker ──
    'GET /v1/docker/summary': async () => dockerSummary(await booted()),
    'GET /v1/docker/engine': async () => engineSettings(await booted()),
    'POST /v1/docker/engine': async ({ body }) => saveEngineSettings(body, await booted()),
    'POST /v1/docker/engine/restart': () => restartEngine(),
    'GET /v1/docker/containers': () => listContainers(containers),
    'GET /v1/docker/updates': () => imageUpdates(),
    'POST /v1/docker/updates/check': () => checkImageUpdates(),
    'POST /v1/docker/container/update-image': ({ body }) => startImageUpdate(str(body.id, 'id')),
    'GET /v1/docker/container': ({ url }) => containerDetail(str(url.searchParams.get('id'), 'id'), containers),
    'GET /v1/docker/container/logs': async ({ url }) => ({ logs: await containerLogs(str(url.searchParams.get('id'), 'id'), Number(url.searchParams.get('tail') ?? 200)) }),
    'GET /v1/docker/container/inspect': ({ url }) => inspectRedacted(str(url.searchParams.get('id'), 'id')),
    'POST /v1/docker/container/action': async ({ body }) => {
      await containerAction(str(body.id, 'id'), str(body.action, 'action'));
      await containers.sample();
      return { ok: true };
    },
    'POST /v1/docker/container/remove': async ({ body }) => {
      await removeContainer(str(body.id, 'id'), bool(body.force), bool(body.volumes));
      invalidateDf();
      return { ok: true };
    },
    'GET /v1/docker/create-options': () => dockerCreateOptions(),
    'POST /v1/docker/container/create': async ({ body }) => {
      const r = await createContainer({ name: str(body.name, 'name', 128), image: str(body.image, 'image', 255), ports: list(body.ports), env: list(body.env), volumes: list(body.volumes), restart: typeof body.restart === 'string' ? body.restart : 'unless-stopped', command: typeof body.command === 'string' && body.command.trim() ? body.command : undefined, network: typeof body.network === 'string' && body.network ? body.network : undefined, memoryMb: typeof body.memoryMb === 'number' ? body.memoryMb : undefined, cpus: typeof body.cpus === 'number' ? body.cpus : undefined, ...containerExtras(body) });
      invalidateDf();
      return r;
    },
    'POST /v1/docker/container/update': async ({ body }) => {
      await updateContainer(str(body.id, 'id'), { name: typeof body.name === 'string' ? body.name : undefined, restart: typeof body.restart === 'string' ? body.restart : undefined, memoryMb: typeof body.memoryMb === 'number' ? body.memoryMb : undefined, cpus: typeof body.cpus === 'number' ? body.cpus : undefined });
      return { ok: true };
    },
    'GET /v1/docker/container/settings': ({ url }) => containerSettings(str(url.searchParams.get('id'), 'id')),
    'POST /v1/docker/container/recreate': async ({ body }) => {
      const r = await recreateContainer(str(body.id, 'id'), { name: str(body.name, 'name', 128), image: str(body.image, 'image', 255), ports: list(body.ports), env: list(body.env), volumes: list(body.volumes), restart: str(body.restart, 'restart'), command: typeof body.command === 'string' ? body.command : '', network: typeof body.network === 'string' ? body.network : '', memoryMb: typeof body.memoryMb === 'number' ? body.memoryMb : 0, cpus: typeof body.cpus === 'number' ? body.cpus : 0, ...containerExtras(body) });
      await containers.sample();
      invalidateDf();
      return r;
    },
    'POST /v1/docker/prune': async ({ body }) => {
      const r = await prune(str(body.kind, 'kind'), typeof body.label === 'string' && body.label ? body.label : undefined);
      invalidateDf();
      return r;
    },
    'POST /v1/docker/registries/login': async ({ body }) => {
      await registryLogin(body.host, str(body.username, 'username', 255), str(body.password, 'password', 4096));
      return { ok: true };
    },
    'POST /v1/docker/registries/logout': async ({ body }) => {
      await registryLogout(body.host);
      return { ok: true };
    },
    'GET /v1/docker/stacks/file': ({ url }) => stackFile(str(url.searchParams.get('name'), 'name', 64)),
    'POST /v1/docker/stacks/update': async ({ body }) => {
      const r = await updateStack(str(body.name, 'name', 64), str(body.content, 'content', 200_000));
      invalidateDf();
      return r;
    },
    'POST /v1/docker/container/exec': ({ body }) => execInContainer(str(body.id, 'id'), str(body.command, 'command', 4000)),
    'GET /v1/docker/images': () => listImages(),
    'POST /v1/docker/images/pull': async ({ body }) => {
      await pullImage(str(body.image, 'image', 255));
      invalidateDf();
      return { ok: true };
    },
    'POST /v1/docker/images/remove': async ({ body }) => {
      await removeImage(str(body.id, 'id', 255), bool(body.force));
      return { ok: true };
    },
    'GET /v1/docker/volumes': () => listVolumes(),
    'POST /v1/docker/volumes/create': async ({ body }) => {
      await createVolume(str(body.name, 'name', 128));
      return { ok: true };
    },
    'POST /v1/docker/volumes/remove': async ({ body }) => {
      await removeVolume(str(body.name, 'name', 128));
      return { ok: true };
    },
    'GET /v1/docker/networks': () => listNetworks(),
    'POST /v1/docker/networks/create': async ({ body }) => {
      await createNetwork(str(body.name, 'name', 128), typeof body.driver === 'string' ? body.driver : 'bridge');
      return { ok: true };
    },
    'POST /v1/docker/networks/remove': async ({ body }) => {
      await removeNetwork(str(body.name, 'name', 128));
      return { ok: true };
    },
    'GET /v1/docker/stacks': () => listStacks(),
    'GET /v1/docker/templates': async () => templateList(),
    'GET /v1/docker/registries': () => listRegistries(),
    'POST /v1/docker/stacks/deploy': async ({ body }) => {
      const r = await deployStack(body as unknown as DeployInput);
      invalidateDf();
      return r;
    },
    'POST /v1/docker/stacks/action': async ({ body }) => {
      await stackAction(str(body.name, 'name', 64), str(body.action, 'action'));
      return { ok: true };
    },

    // ── Files ──
    'GET /v1/files/roots': () => files.roots(),
    'GET /v1/files/list': ({ url }) => files.list(url.searchParams.get('path')),
    'GET /v1/files/stat': ({ url }) => files.fileStat(url.searchParams.get('path')),
    'GET /v1/files/read': ({ url }) => files.readText(url.searchParams.get('path')),
    'GET /v1/files/storage': ({ url }) => files.storageOf(url.searchParams.get('path')),
    'GET /v1/files/search': ({ url }) => files.search(url.searchParams.get('path'), url.searchParams.get('q')),
    'GET /v1/files/download': async ({ req, url, res }) => {
      await files.download(url.searchParams.get('path'), res, bool(url.searchParams.get('inline')), req.headers.range);
      return STREAMED;
    },
    'PUT /v1/files/upload': ({ req, url }) => files.upload(req, url.searchParams.get('dir'), url.searchParams.get('name'), bool(url.searchParams.get('overwrite'))),
    'POST /v1/files/write': ({ body }) => files.writeText(body.path, body.content, body.expectedModifiedAt),
    'POST /v1/files/mkdir': async ({ body }) => {
      await files.makeDir(body.path);
      return { ok: true };
    },
    'POST /v1/files/create': async ({ body }) => {
      await files.createFile(body.path);
      return { ok: true };
    },
    'POST /v1/files/rename': async ({ body }) => ({ path: await files.renameEntry(body.path, body.name) }),
    'POST /v1/files/move': async ({ body }) => ({ path: await files.moveEntry(body.path, body.to, false) }),
    'POST /v1/files/copy': async ({ body }) => ({ path: await files.moveEntry(body.path, body.to, true) }),
    'POST /v1/files/delete': async ({ body }) => {
      await files.remove(body.path);
      return { ok: true };
    },
    'GET /v1/files/versions': async ({ url }) => {
      const f = await resolve(url.searchParams.get('path'), { mustExist: false });
      return listVersions(f.path);
    },
    'POST /v1/files/restore': async ({ body }) => {
      const f = await resolve(body.path, { write: true, mustExist: false });
      const file = await versionFile(f.path, str(body.version, 'version', 20));
      if (!file) throw bad('NOT_FOUND', 'Version not found');
      await files.restoreVersion(f.path, file);
      return { ok: true };
    },
    'POST /v1/shell/exec': async ({ body }) => {
      const { recordShellCommand } = await import('./settings/terminal/routes.js');
      await recordShellCommand(String(body.command ?? ''), String(body.cwd ?? '/')).catch(() => undefined);
      return hostExec(body.command, body.cwd);
    },

    // ── Virtual machines (libvirt) ──
    'GET /v1/vms/summary': async () => {
      resetLibvirtStatus();
      return vmSummary(overview);
    },
    'GET /v1/vms/list': async () => {
      await libvirt();
      return listVms(vms, await booted());
    },
    'GET /v1/vms/detail': async ({ url }) => {
      await libvirt();
      return vmDetail(url.searchParams.get('name'), vms, await booted());
    },
    'GET /v1/vms/login': async ({ url }) => {
      await libvirt();
      return { login: await vmLogin(url.searchParams.get('name')) };
    },
    'GET /v1/vms/logs': async ({ url }) => ({
      logs: await vmLog(url.searchParams.get('name'), Number(url.searchParams.get('tail') ?? 200)),
    }),
    'GET /v1/vms/screenshot': async ({ url, res }) => {
      await libvirt();
      const png = await screenshot(url.searchParams.get('name'));
      res.writeHead(200, {
        'content-type': 'image/png',
        'content-length': png.length,
        'cache-control': 'no-store',
      });
      res.end(png);
      return STREAMED;
    },
    'POST /v1/vms/action': async ({ body }) => {
      await libvirt();
      await vmAction(body.name, body.action);
      // Starting or stopping changes which definition is the current one (disks waiting for the next start).
      forgetXml(String(body.name));
      await vms.sample().catch(() => undefined);
      return { ok: true };
    },
    'GET /v1/vms/config': async ({ url }) => {
      await libvirt();
      return vmConfig(url.searchParams.get('name'));
    },
    'POST /v1/vms/edit': async ({ body }) => {
      await libvirt();
      return { ok: true, ...(await editVm(body as unknown as EditVmInput)) };
    },
    'POST /v1/vms/undefine': async ({ body }) => {
      await libvirt();
      return ok(undefineVm(body.name, bool(body.removeStorage)));
    },
    'POST /v1/vms/create': async ({ body }) => {
      await libvirt();
      return createVm(body as unknown as CreateVmInput);
    },
    'POST /v1/vms/disks/add': async ({ body }) => {
      await libvirt();
      return vmh.addDisk(body.name, body.sizeGb, body.pool);
    },
    'POST /v1/vms/disks/resize': async ({ body }) => {
      await libvirt();
      return vmh.resizeDisk(body.name, body.target, body.sizeGb);
    },
    'POST /v1/vms/disks/remove': async ({ body }) => {
      await libvirt();
      return vmh.removeDisk(body.name, body.target, bool(body.deleteFile));
    },
    'POST /v1/vms/media': async ({ body }) => {
      await libvirt();
      return vmh.setMedia(body.name, body.isoPath);
    },
    'GET /v1/vms/nics/sources': async () => {
      await libvirt();
      return nics.nicSources();
    },
    'POST /v1/vms/nics/add': async ({ body }) => {
      await libvirt();
      return nics.addNic(body.name, body);
    },
    'POST /v1/vms/nics/update': async ({ body }) => {
      await libvirt();
      return nics.updateNic(body.name, body.mac, body);
    },
    'POST /v1/vms/nics/remove': async ({ body }) => {
      await libvirt();
      return nics.removeNic(body.name, body.mac);
    },
    'POST /v1/vms/boot': async ({ body }) => {
      await libvirt();
      return nics.setBoot(body.name, body.order, body.menu);
    },
    'POST /v1/vms/clone': async ({ body }) => {
      await libvirt();
      return vmh.cloneVm(body.name, body.newName);
    },
    'GET /v1/vms/tasks': async () => listTasks(),
    'GET /v1/vms/templates': async () => vmTemplates(),
    'GET /v1/vms/create-options': async () => vmCreateOptions(),
    'GET /v1/vms/activity': async ({ url }) =>
      (await libvirtStatus()).available
        ? vmActivity(Math.min(50, Math.max(1, Number(url.searchParams.get('limit') ?? 10))))
        : [],
    'GET /v1/vms/snapshots': async ({ url }) => {
      await libvirt();
      return vmr.listSnapshots(url.searchParams.get('name') ?? undefined);
    },
    'POST /v1/vms/snapshots/create': async ({ body }) => {
      await libvirt();
      return ok(vmr.createSnapshot(body.name, body.snapshot, body.description));
    },
    'POST /v1/vms/snapshots/revert': async ({ body }) => {
      await libvirt();
      return ok(vmr.revertSnapshot(body.name, body.snapshot));
    },
    'POST /v1/vms/snapshots/delete': async ({ body }) => {
      await libvirt();
      return ok(vmr.deleteSnapshot(body.name, body.snapshot));
    },
    'GET /v1/vms/networks': async () => {
      await libvirt();
      return vmr.listNetworks();
    },
    'POST /v1/vms/networks/create': async ({ body }) => {
      await libvirt();
      return ok(vmr.createNetwork(body.name, body.subnet, tmpXml));
    },
    'POST /v1/vms/networks/action': async ({ body }) => {
      await libvirt();
      return ok(vmr.networkAction(body.name, body.action));
    },
    'POST /v1/vms/networks/remove': async ({ body }) => {
      await libvirt();
      return ok(vmr.removeNetwork(body.name));
    },
    'GET /v1/vms/pools': async () => {
      await libvirt();
      return vmr.listPools();
    },
    'POST /v1/vms/pools/create': async ({ body }) => {
      await libvirt();
      return ok(vmr.createPool(body.name, body.path));
    },
    'POST /v1/vms/pools/action': async ({ body }) => {
      await libvirt();
      return ok(vmr.poolAction(body.name, body.action));
    },
    'GET /v1/vms/isos': async () => {
      await libvirt();
      return vmr.listIsos();
    },
    'GET /v1/vms/volumes': async () => {
      await libvirt();
      return vmr.listVolumes();
    },
    'POST /v1/vms/isos/download': async ({ body }) => {
      await libvirt();
      return downloadIso({ url: body.url, template: body.template, pool: body.pool });
    },
    'POST /v1/vms/volumes/delete': async ({ body }) => {
      await libvirt();
      return ok(vmr.deleteVolume(body.pool, body.name));
    },

    // ── Storage ──
    'GET /v1/storage': () => storageOverview(),
    'GET /v1/storage/drive': async ({ url }) => {
      const d = await findDrive(url.searchParams.get('name'));
      return { ...d, smart: await smartReport(d.name, bool(url.searchParams.get('fresh'))) };
    },
    'GET /v1/storage/fs': ({ url }) => storage.fsInfo(url.searchParams.get('device')),
    'GET /v1/storage/contents': ({ url }) => storage.mountContents(url.searchParams.get('mountPoint'), url.searchParams.get('path')),
    'POST /v1/storage/rescan': async () => {
      await storage.rescan();
      return storageOverview();
    },
    'GET /v1/storage/network-drives': () => netDrives.networkDrives(),
    'POST /v1/storage/network-drives/install': ({ body }) => netDrives.installNetworkDriveTools(body),
    'POST /v1/storage/network-drives/add': ({ body }) => netDrives.addNetworkDrive(body),
    'POST /v1/storage/network-drives/mount': ({ body }) => netDrives.mountNetworkDrive(body),
    'POST /v1/storage/network-drives/unmount': ({ body }) => netDrives.unmountNetworkDrive(body),
    'POST /v1/storage/network-drives/remove': ({ body }) => netDrives.removeNetworkDrive(body),
    'GET /v1/storage/nfs-exports': () => nfs.nfsExports(),
    'POST /v1/storage/nfs-exports/install': () => nfs.installNfsServer(),
    'POST /v1/storage/nfs-exports/save': ({ body }) => nfs.saveNfsExport(body),
    'POST /v1/storage/nfs-exports/remove': ({ body }) => nfs.removeNfsExport(body),
    'POST /v1/storage/nfs-exports/server': ({ body }) => nfs.setNfsServer(body),
    'GET /v1/storage/encrypted': () => encryption.encryptionOverview(),
    'POST /v1/storage/encrypted/install': () => encryption.installEncryption(),
    'POST /v1/storage/encrypted/create': ({ body }) => encryption.encryptDrive(body),
    'POST /v1/storage/encrypted/unlock': ({ body }) => encryption.unlockDrive(body),
    'POST /v1/storage/encrypted/lock': ({ body }) => encryption.lockDrive(body),
    'POST /v1/storage/encrypted/auto-unlock': ({ body }) => encryption.setAutoUnlock(body),
    'POST /v1/storage/encrypted/passphrase': ({ body }) => encryption.changePassphrase(body),
    'POST /v1/storage/encrypted/erase': ({ body }) => encryption.eraseEncryptedDrive(body),
    'GET /v1/storage/swap': () => swapOverview(),
    'POST /v1/storage/swap/add': ({ body }) => addSwapFile(body),
    'POST /v1/storage/swap/remove': ({ body }) => removeSwap(body),
    'POST /v1/storage/swap/swappiness': ({ body }) => setSwappiness(body),
    'POST /v1/storage/mount': ({ body }) => storage.mount(body),
    'POST /v1/storage/unmount': ({ body }) => storage.unmount(body),
    'POST /v1/storage/partitions/create': ({ body }) => storage.createPartition(body),
    'POST /v1/storage/partitions/delete': ({ body }) => storage.deletePartition(body),
    'POST /v1/storage/format': ({ body }) => storage.format(body),
    'POST /v1/storage/wipe': ({ body }) => storage.wipe(body),
    'POST /v1/storage/label': ({ body }) => storage.setLabel(body),
    'POST /v1/storage/check': ({ body }) => storage.checkDisk(body),
    'POST /v1/storage/benchmark': ({ body }) => storage.benchmark(body),
    'POST /v1/storage/smart-test': ({ body }) => storage.smartSelfTest(body),
    'POST /v1/storage/alias': async ({ body }) => {
      const d = await findDrive(body.name);
      await setAlias(d.serial ?? d.name, typeof body.alias === 'string' ? body.alias.trim() : '');
      return { ok: true };
    },

    // ── SMB (Samba) ──
    'GET /v1/smb/summary': () => smbSummary(),
    'POST /v1/smb/install': () => installSamba(),
    'POST /v1/smb/service': ({ body }) => serviceAction(body.action),
    'GET /v1/smb/shares': async () => {
      await requireSamba();
      return sharesWithConnections();
    },
    'GET /v1/smb/share/access': async ({ url }) => accessSummary(await smbShares.findShare(url.searchParams.get('name'))),
    'GET /v1/smb/share/storage': ({ url }) => smbShares.shareStorage(url.searchParams.get('name')),
    'POST /v1/smb/shares/create': ({ body }) => smbShares.createShare(body),
    'POST /v1/smb/shares/update': ({ body }) => smbShares.updateShare(body),
    'POST /v1/smb/shares/enable': ({ body }) => smbShares.setShareEnabled(body),
    'POST /v1/smb/shares/delete': ({ body }) => smbShares.deleteShare(body),
    'POST /v1/smb/shares/permissions': ({ body }) => smbShares.fixPermissions(body),
    'GET /v1/smb/connections': async () => {
      await requireSamba();
      return smbStatus.connections();
    },
    'POST /v1/smb/connections/disconnect': ({ body }) => smbStatus.disconnect(body),
    'GET /v1/smb/users': async () => {
      await requireSamba();
      return usersWithAccess();
    },
    'POST /v1/smb/users/create': ({ body }) => smbAccounts.createUser(body),
    'POST /v1/smb/users/update': ({ body }) => smbAccounts.updateUser(body),
    'POST /v1/smb/users/delete': ({ body }) => smbAccounts.deleteUser(body),
    'GET /v1/smb/groups': async () => {
      await requireSamba();
      return smbAccounts.listGroups();
    },
    'POST /v1/smb/groups/create': ({ body }) => smbAccounts.createGroup(body),
    'POST /v1/smb/groups/members': ({ body }) => smbAccounts.setGroupMembers(body),
    'POST /v1/smb/groups/delete': ({ body }) => smbAccounts.deleteGroup(body),
    'GET /v1/smb/activity': async ({ url }) => {
      await requireSamba();
      return smbStatus.activity(Math.min(200, Math.max(1, Number(url.searchParams.get('limit') ?? 20))), url.searchParams.get('share') ?? undefined);
    },
    'GET /v1/smb/logs': async ({ url }) => smbStatus.logs(Number(url.searchParams.get('tail') ?? 200)),
    'GET /v1/smb/settings': () => smbStatus.globalSettings(),
    'POST /v1/smb/settings': ({ body }) => smbStatus.updateGlobalSettings(body),
    'GET /v1/smb/config': () => smbStatus.exportConf(),
    'POST /v1/smb/config': ({ body }) => smbStatus.importConf(body),
  };
}
