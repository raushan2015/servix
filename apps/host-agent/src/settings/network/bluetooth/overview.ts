// Author: RAUSHAN KUMAR CHAUDHARY
import type { BluetoothDevice, BluetoothOverview } from '@servix/types';
import { hostCmd } from '../../../host-cmd.js';
import { hostWhich } from '../../../host-fs.js';
import { parseBluetoothDevices, parseBluetoothInfo, parseBluetoothShow } from './parse.js';

/** bluetoothctl waits for the service when it is not there: every call gets a short limit. */
export const btctl = (args: string[], timeout = 8000) => hostCmd(['bluetoothctl', ...args], timeout);

export async function listDevices(): Promise<BluetoothDevice[]> {
  const addresses = parseBluetoothDevices((await btctl(['devices'])).out).slice(0, 60);
  const devices = (await Promise.all(addresses.map(async (a) => parseBluetoothInfo((await btctl(['info', a])).out)))).filter((d): d is BluetoothDevice => !!d);
  // Connected first, then paired, then the strongest signal.
  return devices.sort((a, b) => Number(b.connected) - Number(a.connected) || Number(b.paired) - Number(a.paired) || (b.rssi ?? -999) - (a.rssi ?? -999) || a.name.localeCompare(b.name));
}

/** GET /v1/network/bluetooth */
export async function bluetoothOverview(): Promise<BluetoothOverview> {
  const none = { adapter: null, devices: [] };
  if (!(await hostWhich('bluetoothctl'))) return { ...none, available: false, reason: 'BlueZ, the Bluetooth software, is not installed on this server.' };
  const show = await btctl(['show']);
  const adapter = parseBluetoothShow(show.out);
  if (!adapter) {
    const down = show.code === null || /org\.bluez|Waiting to connect/.test(show.out + show.err);
    return { ...none, available: false, reason: down ? 'The Bluetooth service (bluetooth) is not running on this server. Start it on the Services page.' : 'This server has no Bluetooth adapter.' };
  }
  return { available: true, reason: null, adapter, devices: adapter.powered ? await listDevices() : [] };
}
