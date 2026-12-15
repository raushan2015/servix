// Author: RAUSHAN KUMAR CHAUDHARY
import { mkdtemp, readFile, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'node:net';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { upsSaveDeviceSchema } from '@servix/validation';

const fixture = vi.hoisted(() => ({ stateDir: '', shutdown: vi.fn(), scan: vi.fn() }));
vi.mock('../src/env.js', () => ({ env: fixture }));
vi.mock('../src/host-cmd.js', () => ({ hostCmdOk: fixture.shutdown, hostCmd: fixture.scan }));
let monitor: typeof import('../src/settings/ups/nut.js');
let server: ReturnType<typeof createServer>;
let target: { host: string; port: number; upsName: string };
let vars: Record<string, string>;
let rejectCommand = false;
let stale = false;
let stop: (() => void) | undefined;
let clock = Date.now();
let requests: string[];
beforeEach(async () => {
  vi.resetModules();
  fixture.stateDir = await mkdtemp(join(tmpdir(), 'servix-ups-test-'));
  fixture.shutdown.mockReset().mockResolvedValue('');
  fixture.scan.mockReset().mockResolvedValue({
    code: 0,
    out: '[nutdev1]\n driver = "usbhid-ups"\n port = "auto"\n vendorid = "051d"\n productid = "0002"\n',
    err: '',
  });
  vars = {
    'ups.status': 'OL',
    'battery.charge': '95',
    'battery.runtime': '1800',
    'ups.model': 'Fixture UPS',
  };
  requests = [];
  rejectCommand = false;
  stale = false;
  server = createServer((socket) => {
    let buffer = '';
    socket.on('data', (chunk) => {
      buffer += chunk.toString();
      let end: number;
      while ((end = buffer.indexOf('\n')) >= 0) {
        const line = buffer.slice(0, end);
        buffer = buffer.slice(end + 1);
        requests.push(line);
        if (line === 'LIST UPS')
          socket.write('BEGIN LIST UPS\nUPS rack "Rack"\nUPS second "Second"\nEND LIST UPS\n');
        else if (line.startsWith('LIST VAR ')) {
          const name = line.slice(9);
          const values =
            name === 'second'
              ? { ...vars, 'battery.charge': '0', 'ups.model': 'Second UPS' }
              : vars;
          socket.write(
            stale
              ? 'ERR DATA-STALE\n'
              : `BEGIN ${line}\n${Object.entries(values)
                  .map(([k, v]) => `VAR ${name} ${k} "${v}"`)
                  .join('\n')}\nEND ${line}\n`,
          );
        } else if (line.startsWith('LIST CMD ')) {
          const name = line.slice(9);
          socket.write(`BEGIN ${line}\nCMD ${name} test.battery.start.quick\nEND ${line}\n`);
        } else
          socket.write(
            rejectCommand && line.startsWith('INSTCMD') ? 'ERR ACCESS-DENIED\n' : 'OK\n',
          );
      }
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  target = {
    host: '127.0.0.1',
    port: (server.address() as { port: number }).port,
    upsName: 'rack',
  };
  monitor = await import('../src/settings/ups/nut.js');
  await monitor.saveGlobalSettings({ ...target, pollInterval: 2, shutdownDelay: 0 });
  clock = Date.now();
  vi.spyOn(Date, 'now').mockImplementation(() => clock);
});
afterEach(async () => {
  stop?.();
  stop = undefined;
  await monitor.getUpsOverview().catch(() => undefined);
  vi.restoreAllMocks();
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await rm(fixture.stateDir, { recursive: true, force: true });
});
const config = (extra = {}) => upsSaveDeviceSchema.parse({ ...target, name: 'Rack', ...extra });
it('returns selected-device measurements without fabricated fallback values', async () => {
  const data = await monitor.getUpsOverview(`second@${target.host}:${target.port}`);
  expect(data.devices).toHaveLength(2);
  expect(data.selectedDevice?.specs.model).toBe('Second UPS');
  expect(data.currentMeasurements?.batteryChargePercent).toBe(0);
  expect(data.currentMeasurements?.inputVoltage).toBeNull();
  expect(data.selectedDevice?.charts.history).toHaveLength(1);
  expect((await monitor.getUpsOverview('missing')).selectedDevice).toBeNull();
});
it('persists private credentials and thresholds, survives reload, and removes saved policies', async () => {
  const saved = await monitor.saveUpsDevice(
    config({
      username: 'operator',
      password: 'test-secret',
      shutdownEnabled: true,
      shutdownBatteryThreshold: 25,
    }),
  );
  expect(saved.hasPassword).toBe(true);
  expect(JSON.stringify(saved)).not.toContain('test-secret');
  const data = await monitor.getUpsOverview(saved.id);
  expect(JSON.stringify(data)).not.toContain('test-secret');
  expect(data.selectedDevice?.config.shutdownEnabled).toBe(true);
  expect((await stat(join(fixture.stateDir, 'ups/monitor-v2.json'))).mode & 0o777).toBe(0o600);
  vi.resetModules();
  monitor = await import('../src/settings/ups/nut.js');
  expect(
    (await monitor.getUpsOverview(saved.id)).selectedDevice?.config.shutdownBatteryThreshold,
  ).toBe(25);
  await monitor.saveUpsDevice(config({ id: saved.id, username: 'operator' }));
  expect(
    JSON.parse(await readFile(join(fixture.stateDir, 'ups/monitor-v2.json'), 'utf8')).devices[0]
      .password,
  ).toBe('test-secret');
  await monitor.removeUpsDevice(saved.id);
  expect((await monitor.getUpsOverview(saved.id)).selectedDevice?.config.shutdownEnabled).toBe(
    false,
  );
});
it('rejects unsupported and refused commands and records only accepted ones', async () => {
  const saved = await monitor.saveUpsDevice(
    config({ username: 'operator', password: 'test-secret' }),
  );
  await expect(
    monitor.executeUpsAction({ action: 'command', deviceId: saved.id, command: 'load.off' }),
  ).rejects.toThrow('does not advertise');
  expect(requests.some((r) => r.startsWith('INSTCMD'))).toBe(false);
  rejectCommand = true;
  await expect(
    monitor.executeUpsAction({
      action: 'command',
      deviceId: saved.id,
      command: 'test.battery.start.quick',
    }),
  ).rejects.toThrow('ACCESS-DENIED');
  expect(
    (await monitor.getUpsOverview(saved.id)).recentEvents.some(
      (e) => e.title === 'Command accepted',
    ),
  ).toBe(false);
  rejectCommand = false;
  expect(
    (
      await monitor.executeUpsAction({
        action: 'command',
        deviceId: saved.id,
        command: 'test.battery.start.quick',
      })
    ).message,
  ).toContain('accepted');
});
it('does not shut down from reads and does shut down from the independent monitor', async () => {
  const saved = await monitor.saveUpsDevice(config({ shutdownEnabled: true }));
  vars = { 'ups.status': 'OB LB', 'battery.charge': '5' };
  await monitor.getUpsOverview(saved.id);
  expect(fixture.shutdown).not.toHaveBeenCalled();
  stop = monitor.startUpsMonitor();
  await vi.waitFor(() =>
    expect(fixture.shutdown).toHaveBeenCalledExactlyOnceWith(['/sbin/shutdown', '-h', 'now'], 5000),
  );
});
it('treats stale data as offline and refuses enabling protection during an outage', async () => {
  vars = { 'ups.status': 'OB', 'battery.charge': '2' };
  await expect(monitor.saveUpsDevice(config({ shutdownEnabled: true }))).rejects.toThrow(
    'utility power',
  );
  await monitor.saveUpsDevice(config());
  stale = true;
  const data = await monitor.getUpsOverview();
  expect(data.devices.every((d) => d.status === 'Offline' && d.batteryPercent === null)).toBe(true);
  expect(fixture.shutdown).not.toHaveBeenCalled();
});
it('keeps a failed state write from becoming a successful save', async () => {
  const oldDir = fixture.stateDir;
  fixture.stateDir = '/dev/null/ups-impossible';
  await expect(monitor.saveUpsDevice(config())).rejects.toThrow();
  fixture.stateDir = oldDir;
  expect((await monitor.getUpsOverview()).devices.every((d) => !d.saved)).toBe(true);
});

it('discovers actual USB hardware even when the configured NUT server is unavailable', async () => {
  await monitor.saveGlobalSettings({
    host: '127.0.0.1',
    port: 1,
    pollInterval: 2,
    shutdownDelay: 30,
  });
  const result = await monitor.discoverDevices();
  expect(result.devices).toEqual([]);
  expect(result.usbDevices).toHaveLength(1);
  expect(result.usbDevices[0]).toMatchObject({
    driver: 'usbhid-ups',
    vendorId: '051d',
    productId: '0002',
  });
  expect(result.warnings).toContain('The configured NUT server could not be reached.');
  expect(fixture.scan).toHaveBeenCalledWith(['nut-scanner', '-U', '-N'], 12_000);
});
it('reports a missing USB scanner without inventing hardware', async () => {
  fixture.scan.mockResolvedValue({ code: 127, out: '', err: 'not found' });
  const result = await monitor.discoverDevices();
  expect(result.devices).toHaveLength(2);
  expect(result.usbDevices).toEqual([]);
  expect(result.warnings.join(' ')).toContain('Install NUT');
});
