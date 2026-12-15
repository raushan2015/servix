// Author: RAUSHAN KUMAR CHAUDHARY
import { createServer } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { listUps, readUps, sendCommand } from '../src/settings/ups/protocol.js';
import { measurements, status, shutdownRequired } from '../src/settings/ups/telemetry.js';

const servers: ReturnType<typeof createServer>[] = [];
afterEach(async () => {
  await Promise.all(
    servers.splice(0).map((s) => new Promise<void>((resolve) => s.close(() => resolve()))),
  );
});
async function nut(reply: (line: string) => string) {
  const server = createServer((socket) => {
    let input = '';
    socket.on('data', (data) => {
      input += data.toString();
      let index: number;
      while ((index = input.indexOf('\n')) >= 0) {
        const line = input.slice(0, index);
        input = input.slice(index + 1);
        socket.write(reply(line));
      }
    });
  });
  servers.push(server);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  return { host: '127.0.0.1', port: (server.address() as { port: number }).port, upsName: 'rack' };
}
describe('NUT protocol', () => {
  it('discovers only devices returned by the server', async () => {
    const target = await nut(() => 'BEGIN LIST UPS\nUPS rack "Rack UPS"\nEND LIST UPS\n');
    expect(await listUps(target)).toEqual([{ upsName: 'rack', description: 'Rack UPS' }]);
  });
  it('reads escaped values and real command capabilities', async () => {
    const target = await nut((line) =>
      line.includes('VAR')
        ? 'BEGIN LIST VAR rack\nVAR rack ups.model "Smart \\"UPS\\""\nVAR rack battery.charge "0"\nEND LIST VAR rack\n'
        : 'BEGIN LIST CMD rack\nCMD rack test.battery.start.quick\nEND LIST CMD rack\n',
    );
    const data = await readUps(target);
    expect(data.variables['ups.model']).toBe('Smart "UPS"');
    expect(data.variables['battery.charge']).toBe('0');
    expect(data.commands).toEqual(['test.battery.start.quick']);
  });
  it('propagates stale data and authentication failures instead of claiming success', async () => {
    const target = await nut(() => 'ERR DATA-STALE\n');
    await expect(readUps(target)).rejects.toThrow('DATA-STALE');
    await expect(sendCommand(target, 'user', 'secret', 'load.off')).rejects.toThrow('DATA-STALE');
  });
  it('does not echo malicious server text in errors', async () => {
    const target = await nut(() => 'ERR "secret user password"\n');
    await expect(listUps(target)).rejects.toThrow('Unable to communicate');
  });
});
describe('UPS telemetry and shutdown eligibility', () => {
  it('preserves zero and treats absent readings as unknown', () => {
    const m = measurements({
      'battery.charge': '0',
      'battery.runtime': '120',
      'ups.status': 'OB LB',
    });
    expect(m.batteryChargePercent).toBe(0);
    expect(m.estimatedRuntimeMinutes).toBe(2);
    expect(m.inputVoltage).toBeNull();
    expect(status({ 'ups.status': 'OB LB' })).toBe('Low Battery');
    expect(status({})).toBe('Offline');
  });
  const policy = {
    shutdownEnabled: true,
    shutdownBatteryThreshold: 20,
    shutdownRuntimeThreshold: 5,
  };
  it('requires enabled protection and fresh on-battery data', () => {
    expect(shutdownRequired(policy, { 'ups.status': 'OL', 'battery.charge': '1' })).toBe(false);
    expect(shutdownRequired(policy, {})).toBe(false);
    expect(shutdownRequired(policy, { 'ups.status': 'OB' })).toBe(false);
    expect(shutdownRequired({ ...policy, shutdownEnabled: false }, { 'ups.status': 'OB LB' })).toBe(
      false,
    );
    expect(shutdownRequired(policy, { 'ups.status': 'OB', 'battery.runtime': '300' })).toBe(true);
    expect(shutdownRequired(policy, { 'ups.status': 'OB LB' })).toBe(true);
  });
});

describe('shutdown countdown', () => {
  it('requires a full delay and cancels on recovery, disabled policy or missing data', async () => {
    const { ShutdownCountdown } = await import('../src/settings/ups/telemetry.js');
    const timer = new ShutdownCountdown();
    expect(timer.update('a', true, 1000, 30)).toBe(false);
    expect(timer.update('a', true, 30_000, 30)).toBe(false);
    expect(timer.update('a', false, 31_000, 30)).toBe(false);
    expect(timer.since('a')).toBeNull();
    expect(timer.update('a', true, 40_000, 30)).toBe(false);
    expect(timer.update('a', true, 70_000, 30)).toBe(true);
    expect(timer.update('b', true, 70_000, 30)).toBe(false);
  });
  it('restarts the delay after a monitor stall', async () => {
    const { ShutdownCountdown } = await import('../src/settings/ups/telemetry.js');
    const timer = new ShutdownCountdown();
    expect(timer.update('a', true, 1000, 30, 25_000)).toBe(false);
    expect(timer.update('a', true, 100_000, 30, 25_000)).toBe(false);
    expect(timer.since('a')).toBe(new Date(100_000).toISOString());
  });
});

describe('USB discovery parsing', () => {
  it('keeps driver identities and escaped serial numbers from nut-scanner output', async () => {
    const { parseUsbScan } = await import('../src/settings/ups/discovery.js');
    const devices = parseUsbScan(`[nutdev1]
 driver = "usbhid-ups"
 port = "auto"
 vendorid = "051d"
 productid = "0002"
 vendor = "American Power Conversion"
 product = "Back-UPS"
 serial = "AB123"

[nutdev2]
 driver = "nutdrv_qx"
 port = "auto"
 # Unavailable vendor metadata
`);
    expect(devices).toHaveLength(2);
    expect(devices[0]).toMatchObject({
      manufacturer: 'American Power Conversion',
      product: 'Back-UPS',
      serial: 'AB123',
    });
    expect(devices[0]?.configuration).toContain('vendorid = "051d"');
    expect(devices[1]?.manufacturer).toBe('Unknown manufacturer');
    expect(parseUsbScan('Scanning USB bus.\nNo devices found.')).toEqual([]);
  });
});
