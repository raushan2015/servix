// Author: RAUSHAN KUMAR CHAUDHARY
import type { BluetoothDevice, HostTask } from '@servix/types';
import { AgentError, bad, notFound } from '../../../http.js';
import { bluetoothOverview, btctl, listDevices } from './overview.js';
import { installTool } from '../../tools/actions.js';

const conflict = (message: string) => new AgentError(409, 'BLUETOOTH_CONFLICT', message);
const ok = { ok: true } as const;

export const installBluetooth = (): Promise<HostTask> =>
  installTool('bluetooth');

async function adapter(needPower = true) {
  const o = await bluetoothOverview();
  if (!o.adapter) throw new AgentError(422, 'UNAVAILABLE', o.reason ?? 'Bluetooth is not available on this server');
  if (needPower && !o.adapter.powered) throw conflict('Bluetooth is switched off — switch it on first');
  return o.adapter;
}

async function device(address: unknown): Promise<BluetoothDevice> {
  if (typeof address !== 'string' || !/^[0-9A-F]{2}(:[0-9A-F]{2}){5}$/.test(address)) throw bad('INVALID_INPUT', 'address: a Bluetooth address');
  await adapter();
  const d = (await listDevices()).find((x) => x.address === address);
  if (!d) throw notFound('Bluetooth device');
  return d;
}

/** bluetoothctl's failure, in words for the page. */
function why(out: string, fallback: string): string {
  const text = out.replace(/\x1b\[[0-9;]*m/g, '');
  if (/AuthenticationFailed|AuthenticationRejected|AuthenticationCanceled/.test(text)) return 'The device refused to pair. Put it in pairing mode and try again; a device that shows a code to type cannot be paired from this page.';
  if (/ConnectionAttemptFailed|Host is down|page-timeout|not available|br-connection-/.test(text)) return 'The device did not answer — it may be off, out of range, or not in pairing mode.';
  if (/AlreadyExists/.test(text)) return 'The device is already paired.';
  if (/InProgress/.test(text)) return 'The device is busy with another request — try again in a moment.';
  return /Failed to \w+: (.+)/.exec(text)?.[1]?.trim() ?? fallback;
}

/** Run one bluetoothctl command and require its success word in the output (its exit code says little). */
async function run(args: string[], success: RegExp, fallback: string, timeout = 15_000) {
  const r = await btctl(args, timeout);
  const out = r.out + r.err;
  if (!success.test(out)) throw new AgentError(422, 'BLUETOOTH_FAILED', why(out, fallback));
}

export async function setPower(body: Record<string, unknown>): Promise<typeof ok> {
  await adapter(false);
  const on = body.on === true;
  await run(['power', on ? 'on' : 'off'], /succeeded/, on ? 'Bluetooth could not be switched on — the adapter may be blocked by a hardware switch (rfkill).' : 'Bluetooth could not be switched off');
  return ok;
}

/** Let other devices find and pair with this server (for three minutes, BlueZ's own limit), or stop that. */
export async function setDiscoverable(body: Record<string, unknown>): Promise<typeof ok> {
  await adapter();
  const on = body.on === true;
  // Being found is only of use when pairing is accepted too; both go off together.
  await btctl(['pairable', on ? 'on' : 'off']);
  await run(['discoverable', on ? 'on' : 'off'], /succeeded/, 'The visibility could not be changed');
  return ok;
}

/** The name other devices see. */
export async function rename(body: Record<string, unknown>): Promise<typeof ok> {
  await adapter(false);
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  if (!name || name.length > 60 || /[\x00-\x1f]/.test(name)) throw bad('INVALID_INPUT', 'name: 1 to 60 characters');
  await run(['system-alias', name], /succeeded/, 'The name could not be changed');
  return ok;
}

/** Look for devices nearby for a while; the list fills as they answer. Returns at once. */
export async function search(body: Record<string, unknown>): Promise<{ seconds: number }> {
  const a = await adapter();
  const seconds = Math.min(60, Math.max(5, Number(body.seconds) || 15));
  if (!a.discovering) void btctl(['--timeout', String(seconds), 'scan', 'on'], (seconds + 5) * 1000);
  return { seconds };
}

/** Pair with a device that is in pairing mode, trust it (so it may reconnect by itself) and connect. */
export async function pair(body: Record<string, unknown>): Promise<typeof ok> {
  const d = await device(body.address);
  if (!d.paired) await run(['--agent', 'NoInputNoOutput', '--timeout', '40', 'pair', d.address], /Pairing successful|AlreadyExists/, 'The device could not be paired', 50_000);
  await btctl(['trust', d.address]);
  // Not every device stays connected after pairing (a phone has nothing to connect to): pairing is what counts.
  await btctl(['--timeout', '15', 'connect', d.address], 20_000);
  return ok;
}

export async function connect(body: Record<string, unknown>): Promise<typeof ok> {
  const d = await device(body.address);
  if (!d.paired) throw conflict(`${d.name} is not paired yet — pair it first`);
  await run(['--timeout', '20', 'connect', d.address], /Connection successful/, 'The device could not be connected', 28_000);
  return ok;
}

export async function disconnect(body: Record<string, unknown>): Promise<typeof ok> {
  const d = await device(body.address);
  await run(['--timeout', '15', 'disconnect', d.address], /Successful disconnected|Disconnection successful/i, 'The device could not be disconnected', 20_000);
  return ok;
}

/** A trusted device may connect to the server without being asked. */
export async function trust(body: Record<string, unknown>): Promise<typeof ok> {
  const d = await device(body.address);
  await run([body.on === true ? 'trust' : 'untrust', d.address], /succeeded/, 'The setting could not be changed');
  return ok;
}

/** Forget a device: its pairing is deleted on the server. */
export async function remove(body: Record<string, unknown>): Promise<typeof ok> {
  const d = await device(body.address);
  await run(['remove', d.address], /Device has been removed/, 'The device could not be removed');
  return ok;
}
