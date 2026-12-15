// Author: RAUSHAN KUMAR CHAUDHARY
import type { BluetoothAdapter, BluetoothDevice } from '@servix/types';

const clean = (text: string) => text.replace(/\x1b\[[0-9;]*m/g, '');
const field = (text: string, name: string) => new RegExp(`^\\s*${name}: (.*)$`, 'm').exec(text)?.[1]?.trim() ?? null;
const yes = (text: string, name: string) => field(text, name) === 'yes';
/** "0xffffffc4 (-60)" (older BlueZ) or "-60". */
const number = (v: string | null) => (v === null ? null : Number(/\((-?\d+)\)/.exec(v)?.[1] ?? v));

/** `bluetoothctl show` → the adapter, or null when the server has none ("No default controller available"). Pure (tested). */
export function parseBluetoothShow(raw: string): BluetoothAdapter | null {
  const text = clean(raw);
  const address = /^Controller ([0-9A-F:]{17})/m.exec(text)?.[1];
  if (!address) return null;
  return {
    address,
    name: field(text, 'Alias') ?? field(text, 'Name') ?? address,
    powered: yes(text, 'Powered'),
    discoverable: yes(text, 'Discoverable'),
    pairable: yes(text, 'Pairable'),
    discovering: yes(text, 'Discovering'),
  };
}

/** `bluetoothctl devices` → addresses, in the order BlueZ lists them. */
export function parseBluetoothDevices(raw: string): string[] {
  return [...clean(raw).matchAll(/^Device ([0-9A-F:]{17})/gm)].map((m) => m[1]!);
}

/** `bluetoothctl info <address>` → one device. Pure (tested). */
export function parseBluetoothInfo(raw: string): BluetoothDevice | null {
  const text = clean(raw);
  // "Device … not available": it left between the listing and this call.
  const address = /^Device ([0-9A-F:]{17})(?! not available)/m.exec(text)?.[1];
  if (!address) return null;
  const rssi = number(field(text, 'RSSI'));
  const battery = number(field(text, 'Battery Percentage'));
  return {
    address,
    // A device that sent no name yet is listed under its address with dashes.
    name: field(text, 'Alias') ?? field(text, 'Name') ?? address,
    icon: field(text, 'Icon'),
    paired: yes(text, 'Paired'),
    trusted: yes(text, 'Trusted'),
    blocked: yes(text, 'Blocked'),
    connected: yes(text, 'Connected'),
    rssi: rssi !== null && Number.isFinite(rssi) ? rssi : null,
    battery: battery !== null && Number.isFinite(battery) ? battery : null,
  };
}
