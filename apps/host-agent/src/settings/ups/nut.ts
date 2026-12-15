// Author: RAUSHAN KUMAR CHAUDHARY
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import type {
  UpsActionResult,
  UpsDiscoveryResult,
  UpsChartPoint,
  UpsDeviceConfig,
  UpsDeviceSummary,
  UpsEvent,
  UpsGlobalSettings,
  UpsOverviewData,
  UpsQuickActionPayload,
} from '@servix/types';
import { upsGlobalSettingsSchema, upsSaveDeviceSchema } from '@servix/validation';
import { env } from '../../env.js';
import { hostCmdOk } from '../../host-cmd.js';
import { AgentError } from '../../http.js';
import { scanUsbUps } from './discovery.js';
import { listUps, readUps, sendCommand } from './protocol.js';
import {
  measurements,
  number,
  shutdownRequired,
  ShutdownCountdown,
  status,
  type Variables,
} from './telemetry.js';

type Saved = ReturnType<typeof upsSaveDeviceSchema.parse> & { id: string };
interface State {
  version: 2;
  devices: Saved[];
  globalSettings: UpsGlobalSettings;
  events: UpsEvent[];
  history: Record<string, UpsChartPoint[]>;
}
const defaults: UpsGlobalSettings = {
  host: '127.0.0.1',
  port: 3493,
  pollInterval: 5,
  shutdownDelay: 30,
};
let state: State | undefined;
let chain: Promise<unknown> = Promise.resolve();
function locked<T>(run: () => Promise<T>): Promise<T> {
  const result = chain.then(run);
  chain = result.catch(() => undefined);
  return result;
}
const path = () => join(env.stateDir, 'ups', 'monitor-v2.json');
async function load(): Promise<State> {
  if (state) return state;
  try {
    const value = JSON.parse(await readFile(path(), 'utf8')) as State;
    if (
      value.version !== 2 ||
      !Array.isArray(value.devices) ||
      !Array.isArray(value.events) ||
      !value.history
    )
      throw new Error('Invalid UPS state');
    value.globalSettings = upsGlobalSettingsSchema.parse(value.globalSettings);
    value.devices = value.devices.map((d) => ({ ...upsSaveDeviceSchema.parse(d), id: d.id }));
    state = value;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    state = { version: 2, devices: [], events: [], history: {}, globalSettings: { ...defaults } };
  }
  return state;
}
async function persist(next: State) {
  await mkdir(join(env.stateDir, 'ups'), { recursive: true, mode: 0o700 });
  const temp = `${path()}.${randomUUID()}.tmp`;
  await writeFile(temp, JSON.stringify(next), { mode: 0o600 });
  await rename(temp, path());
  state = next;
}
export const deviceId = (c: { upsName: string; host: string; port: number }) =>
  `${c.upsName}@${c.host.toLowerCase()}:${c.port}`;
function publicConfig(c: Saved): UpsDeviceConfig {
  const { password, ...rest } = c;
  return { ...rest, hasPassword: !!password };
}
function event(
  s: State,
  id: string,
  title: string,
  description: string,
  severity: UpsEvent['severity'] = 'info',
) {
  s.events.unshift({
    id: randomUUID(),
    deviceId: id,
    title,
    description,
    severity,
    timestamp: new Date().toISOString(),
    timeAgo: 'Just now',
  });
  s.events = s.events.slice(0, 200);
}
const countdown = new ShutdownCountdown();
const previous = new Map<string, string>();
let discovered: Saved[] = [];
let snapshot: UpsOverviewData | undefined;
let details = new Map<string, NonNullable<UpsOverviewData['selectedDevice']>>();
let shutdownSent = false;
let monitorRunning = false;

async function collect(background = false): Promise<UpsOverviewData> {
  const s = await load();
  let connectionError: string | null = null;
  try {
    const found = await listUps(s.globalSettings);
    discovered = found.slice(0, 16).map((d) => {
      const c = upsSaveDeviceSchema.parse({
        name: d.description.slice(0, 64),
        upsName: d.upsName,
        host: s.globalSettings.host,
        port: s.globalSettings.port,
      });
      return { ...c, id: deviceId(c) };
    });
  } catch (error) {
    connectionError = (error as Error).message;
  }
  const configs = new Map(discovered.map((c) => [c.id, c]));
  for (const c of s.devices) configs.set(c.id, c);
  const rows = await Promise.all(
    [...configs.values()].map(async (config) => {
      try {
        return { config, ...(await readUps(config)), error: undefined };
      } catch (error) {
        return {
          config,
          variables: {} as Variables,
          commands: [] as string[],
          error: (error as Error).message,
        };
      }
    }),
  );
  const now = Date.now();
  const devices: UpsDeviceSummary[] = [];
  const nextDetails = new Map<string, NonNullable<UpsOverviewData['selectedDevice']>>();
  let dirty = false;
  for (const { config: c, variables: v, commands, error } of rows) {
    const m = measurements(v);
    const st = status(v);
    const old = previous.get(c.id);
    if (old !== st) {
      event(
        s,
        c.id,
        st,
        old ? `${c.name}: ${old} → ${st}` : `${c.name}: ${st}`,
        st === 'Low Battery' ? 'critical' : st === 'Online' ? 'success' : 'warning',
      );
      previous.set(c.id, st);
      dirty = true;
    }
    const history = s.history[c.id] ?? [];
    if (!history.length || now - Date.parse(history.at(-1)!.time) >= 60_000) {
      history.push({
        time: new Date(now).toISOString(),
        batteryPercent: m.batteryChargePercent,
        runtimeMinutes: m.estimatedRuntimeMinutes,
      });
      s.history[c.id] = history
        .filter((p) => Date.parse(p.time) >= now - 7 * 86400_000)
        .slice(-10081);
      dirty = true;
    }
    const wasPending = countdown.since(c.id);
    // Only the background monitor can initiate automatic shutdown, never a GET request.
    // Even a read-only refresh can cancel a countdown on recovery or stale data.
    if (error || !shutdownRequired(c, v)) countdown.update(c.id, false, now, 0);
    const due =
      background &&
      countdown.update(
        c.id,
        monitorRunning && !error && shutdownRequired(c, v),
        now,
        s.globalSettings.shutdownDelay,
        (s.globalSettings.pollInterval + 20) * 1000,
      );
    if (!wasPending && countdown.since(c.id)) {
      event(
        s,
        c.id,
        'Shutdown countdown started',
        `${c.name}: battery threshold reached`,
        'critical',
      );
      dirty = true;
    }
    if (wasPending && !countdown.since(c.id)) {
      event(
        s,
        c.id,
        'Shutdown countdown cancelled',
        `${c.name}: power recovered, readings unavailable, or protection disabled`,
      );
      dirty = true;
    }
    if (due && !shutdownSent) {
      // Persist the intent first; no successful shutdown is reported until the OS accepts it.
      event(
        s,
        c.id,
        'Automatic shutdown requested',
        `${c.name}: threshold remained exceeded for ${s.globalSettings.shutdownDelay}s`,
        'critical',
      );
      await persist(s);
      try {
        await hostCmdOk(['/sbin/shutdown', '-h', 'now'], 5000);
        shutdownSent = true;
        event(
          s,
          c.id,
          'Host shutdown accepted',
          'The operating system accepted the shutdown request.',
          'critical',
        );
      } catch (error) {
        event(s, c.id, 'Host shutdown failed', (error as Error).message, 'critical');
        countdown.update(c.id, false, now, 0);
      }
      dirty = true;
    }
    const recent = s.events.find((e) => e.deviceId === c.id);
    const summary: UpsDeviceSummary = {
      id: c.id,
      name: c.name,
      manufacturer: v['device.mfr'] ?? v['ups.mfr'] ?? '—',
      model: v['device.model'] ?? v['ups.model'] ?? '—',
      connection: `${c.upsName}@${c.host}:${c.port}`,
      batteryPercent: m.batteryChargePercent,
      runtimeMinutes: m.estimatedRuntimeMinutes,
      loadPercent: m.loadPercent,
      status: st,
      error,
      config: publicConfig(c),
      saved: s.devices.some((d) => d.id === c.id),
      lastEvent: { description: recent?.title ?? 'No events', timeAgo: recent?.timestamp ?? '' },
    };
    devices.push(summary);
    nextDetails.set(c.id, {
      id: c.id,
      name: c.name,
      status: st,
      subtitle: summary.connection,
      config: publicConfig(c),
      specs: {
        manufacturer: summary.manufacturer,
        model: summary.model,
        serialNumber: v['device.serial'] ?? v['ups.serial'] ?? '—',
        firmware: v['ups.firmware'] ?? '—',
        topology: v['ups.type'] ?? '—',
        ratedCapacity: `${v['ups.power.nominal'] ?? '—'} VA / ${v['ups.realpower.nominal'] ?? '—'} W`,
        connection: summary.connection,
        driver: v['driver.name'] ?? '—',
        location: c.location || '—',
        lastSeen: st === 'Offline' ? 'Unavailable' : new Date(now).toISOString(),
      },
      measurements: m,
      charts: { timeRange: '24h', history: s.history[c.id] ?? [] },
      commands: error ? [] : commands,
      variables: v,
      shutdownPendingSince: countdown.since(c.id),
    });
  }
  if (dirty) await persist(s);
  details = nextDetails;
  const knownSum = (values: Array<number | null>) =>
    values.length && values.every((v) => v !== null)
      ? values.reduce<number>((a, b) => a + (b ?? 0), 0)
      : null;
  const watts = knownSum(rows.map((r) => number(r.variables, 'ups.realpower')));
  const capacity = knownSum(rows.map((r) => number(r.variables, 'ups.realpower.nominal')));
  const critical = devices.filter((d) => d.status === 'Low Battery').length;
  const warning = devices.filter((d) =>
    ['On Battery', 'Offline', 'Standby'].includes(d.status),
  ).length;
  const runtimes = devices.map((d) => d.runtimeMinutes);
  return (snapshot = {
    summary: {
      totalDevices: devices.length,
      onlineDevices: devices.filter((d) => d.status === 'Online').length,
      standbyDevices: devices.filter((d) => d.status === 'Standby').length,
      onBattery: devices.filter((d) => ['On Battery', 'Low Battery'].includes(d.status)).length,
      onUtility: devices.filter((d) => d.status === 'Online').length,
      totalLoadPercent: watts !== null && capacity ? Math.round((watts / capacity) * 100) : null,
      totalLoadWatts: watts,
      totalCapacityWatts: capacity,
      estimatedRuntimeMinutes:
        runtimes.length && runtimes.every((v) => v !== null)
          ? Math.min(...(runtimes as number[]))
          : null,
      activeAlertsCount: critical + warning,
      warningAlertsCount: warning,
      criticalAlertsCount: critical,
      serviceStatus: connectionError ? 'Stopped' : warning || critical ? 'Degraded' : 'Running',
      serviceVersion: 'Network UPS Tools',
    },
    devices,
    selectedDevice: details.values().next().value ?? null,
    currentMeasurements: devices.length ? details.get(devices[0]!.id)!.measurements : null,
    recentEvents: s.events,
    globalSettings: s.globalSettings,
    connectionError,
    sampledAt: new Date(now).toISOString(),
  });
}
export function getUpsOverview(
  targetDeviceId?: string,
  timeRange = '24h',
): Promise<UpsOverviewData> {
  return locked(async () => {
    const s = await load();
    const data =
      snapshot && Date.now() - Date.parse(snapshot.sampledAt) < s.globalSettings.pollInterval * 1000
        ? snapshot
        : await collect();
    const selected = targetDeviceId ? (details.get(targetDeviceId) ?? null) : data.selectedDevice;
    const cutoff =
      Date.now() -
      ({ '1h': 3600_000, '6h': 21600_000, '24h': 86400_000, '7d': 604800_000 }[timeRange] ??
        86400_000);
    return {
      ...data,
      selectedDevice: selected
        ? {
            ...selected,
            charts: {
              timeRange,
              history: selected.charts.history.filter((p) => Date.parse(p.time) >= cutoff),
            },
          }
        : null,
      currentMeasurements: selected?.measurements ?? null,
      recentEvents: data.recentEvents.filter((e) => !selected || e.deviceId === selected.id),
    };
  });
}
export function discoverDevices(): Promise<UpsDiscoveryResult> {
  return locked(async () => {
    const { globalSettings: g } = await load();
    const [network, usb] = await Promise.allSettled([listUps(g), scanUsbUps()]);
    return {
      devices:
        network.status === 'fulfilled'
          ? network.value.map((d) => ({
              id: deviceId({ ...g, upsName: d.upsName }),
              name: d.description,
              upsName: d.upsName,
              host: g.host,
              port: g.port,
            }))
          : [],
      usbDevices: usb.status === 'fulfilled' ? usb.value.devices : [],
      warnings: [
        network.status === 'rejected' ? 'The configured NUT server could not be reached.' : '',
        usb.status === 'rejected'
          ? 'USB discovery failed on the managed host.'
          : (usb.value.warning ?? ''),
      ].filter(Boolean),
    };
  });
}

export function saveUpsDevice(input: ReturnType<typeof upsSaveDeviceSchema.parse>) {
  return locked(async () => {
    const s = await load();
    const id = deviceId(input);
    if (input.id && input.id !== id)
      throw new AgentError(
        400,
        'UPS_ID_CHANGED',
        'Remove this connection and add a new one to change its NUT address.',
      );
    const existing = s.devices.find((d) => d.id === id);
    if (!existing && s.devices.length >= 16)
      throw new AgentError(400, 'UPS_LIMIT', 'At most 16 saved UPS connections are supported.');
    if (input.shutdownEnabled) {
      const live = await readUps(input);
      if (status(live.variables) !== 'Online')
        throw new AgentError(
          409,
          'UPS_NOT_ONLINE',
          'Enable shutdown protection only while the UPS is online on utility power.',
        );
    }
    const saved: Saved = { ...input, id, password: input.password ?? existing?.password };
    const next = { ...s, devices: [...s.devices.filter((d) => d.id !== id), saved] };
    await persist(next);
    snapshot = undefined;
    countdown.update(id, false, Date.now(), 0);
    return publicConfig(saved);
  });
}
export function removeUpsDevice(id: string) {
  return locked(async () => {
    const s = await load();
    if (!s.devices.some((d) => d.id === id))
      throw new AgentError(404, 'UPS_NOT_FOUND', 'Saved UPS connection not found.');
    await persist({ ...s, devices: s.devices.filter((d) => d.id !== id) });
    countdown.update(id, false, Date.now(), 0);
    snapshot = undefined;
    return { success: true };
  });
}
export function saveGlobalSettings(input: UpsGlobalSettings) {
  return locked(async () => {
    const s = await load();
    await persist({ ...s, globalSettings: input });
    snapshot = undefined;
    discovered = [];
    countdown.clear();
    return input;
  });
}
export function executeUpsAction(payload: UpsQuickActionPayload): Promise<UpsActionResult> {
  return locked(async () => {
    const s = await load();
    const config =
      s.devices.find((d) => d.id === payload.deviceId) ??
      discovered.find((d) => d.id === payload.deviceId);
    if (!config)
      throw new AgentError(404, 'UPS_NOT_FOUND', 'UPS connection not found. Refresh the page.');
    if (payload.action === 'view_logs') {
      const output = s.events
        .filter((e) => e.deviceId === config.id)
        .map((e) => `${e.timestamp} [${e.severity}] ${e.title}: ${e.description}`)
        .join('\n');
      return {
        success: true,
        message: 'Recorded UPS monitor events',
        output: output || 'No events have been recorded.',
        timestamp: new Date().toISOString(),
      };
    }
    if (payload.action === 'graceful_shutdown') {
      if (shutdownSent)
        throw new AgentError(
          409,
          'UPS_SHUTDOWN_PENDING',
          'Host shutdown has already been requested.',
        );
      await hostCmdOk(['/sbin/shutdown', '-h', 'now'], 5000);
      shutdownSent = true;
    } else {
      const live = await readUps(config);
      if (!payload.command || !live.commands.includes(payload.command))
        throw new AgentError(
          400,
          'UPS_UNSUPPORTED_COMMAND',
          'This UPS does not advertise that command.',
        );
      if (!config.username || !config.password)
        throw new AgentError(
          400,
          'UPS_CREDENTIALS_REQUIRED',
          'Configure a NUT username and password with permission for this command.',
        );
      await sendCommand(config, config.username, config.password, payload.command);
    }
    const message =
      payload.action === 'graceful_shutdown'
        ? 'The operating system accepted the host shutdown request.'
        : `NUT accepted ${payload.command}. Check device readings and events for completion.`;
    event(s, config.id, 'Command accepted', message, 'warning');
    await persist(s);
    snapshot = undefined;
    return { success: true, message, timestamp: new Date().toISOString() };
  });
}
export function startUpsMonitor() {
  monitorRunning = true;
  let stopped = false;
  let timer: ReturnType<typeof setTimeout>;
  const tick = async () => {
    try {
      await locked(() => collect(true));
    } catch (error) {
      countdown.clear();
      console.error(
        'UPS monitor failed:',
        error instanceof Error ? error.message : 'Unknown error',
      );
    }
    if (!stopped) {
      timer = setTimeout(() => void tick(), (state?.globalSettings.pollInterval ?? 5) * 1000);
      timer.unref();
    }
  };
  void tick();
  return () => {
    stopped = true;
    monitorRunning = false;
    clearTimeout(timer);
    countdown.clear();
  };
}
