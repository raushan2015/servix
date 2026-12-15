// Author: RAUSHAN KUMAR CHAUDHARY
import type { UpsUsbDevice } from '@servix/types';
import { hostCmd } from '../../host-cmd.js';

/** nut-scanner -N emits ups.conf sections. Preserve only hardware identity fields. */
export function parseUsbScan(output: string): UpsUsbDevice[] {
  const sections: Record<string, string>[] = [];
  let current: Record<string, string> | undefined;
  for (const line of output.split(/\r?\n/)) {
    if (/^\s*\[[\w.-]+\]\s*$/.test(line)) {
      current = {};
      sections.push(current);
      continue;
    }
    const field =
      /^\s*(driver|port|vendorid|productid|serial|vendor|product)\s*=\s*(?:"((?:\\.|[^"\\])*)"|([^#\s]+))\s*(?:#.*)?$/.exec(
        line,
      );
    if (current && field)
      current[field[1]!] = (field[2] ?? field[3] ?? '').replace(/\\(["\\])/g, '$1');
  }
  return sections
    .filter((s) => /^[a-zA-Z0-9_-]+$/.test(s.driver ?? ''))
    .slice(0, 32)
    .map((s, i) => {
      const quote = (value: string) => `"${value.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
      const settings = ['driver', 'port', 'vendorid', 'productid', 'serial']
        .filter((key) => s[key])
        .map((key) => `  ${key} = ${quote(s[key]!)}`);
      return {
        id: `usb-${i + 1}`,
        manufacturer: s.vendor ?? 'Unknown manufacturer',
        product: s.product ?? 'USB UPS',
        driver: s.driver!,
        port: s.port ?? 'auto',
        vendorId: s.vendorid ?? '',
        productId: s.productid ?? '',
        serial: s.serial ?? '',
        configuration: `[servix-ups-${i + 1}]\n${settings.join('\n')}`,
      };
    });
}
export async function scanUsbUps(): Promise<{ devices: UpsUsbDevice[]; warning?: string }> {
  const result = await hostCmd(['nut-scanner', '-U', '-N'], 12_000);
  if (result.code !== 0)
    return {
      devices: [],
      warning:
        'USB discovery is unavailable. Install NUT with nut-scanner and USB support on the managed host, and check USB permissions.',
    };
  const devices = parseUsbScan(result.out);
  if (
    !devices.length &&
    result.err
      .split('\n')
      .some((line) => /usb/i.test(line) && /disabled|failed|cannot|error|not found/i.test(line))
  )
    return {
      devices,
      warning:
        'The USB scanner could not access USB devices. Check the NUT USB library and device permissions on the managed host.',
    };
  return { devices };
}
