// Author: RAUSHAN KUMAR CHAUDHARY
import { host, list, read } from '../fs-util.js';

/** A USB device plugged in at a port of the server (the port as sysfs names it: 1-3, 3-1.4). */
export interface UsbAtPort {
  vendor: string;
  product: string;
  bus: number;
  device: number;
  name: string;
}

/**
 * How a VM is given one of two USB devices of the same model: by the port it is plugged into, which stays
 * the same when it is plugged in again or the server restarts (its device number does not). libvirt knows a
 * device by bus and device number only, so the port rides along as the hostdev's alias.
 */
export const portAlias = (port: string) => `ua-usbport-${port.replace(/\./g, '_')}`;
export const aliasPort = (alias: string | undefined) => (alias?.startsWith('ua-usbport-') ? alias.slice(11).replace(/_/g, '.') : null);

/** USB devices plugged into the server by port (hubs and the controllers' own root ports left out). */
export async function usbPorts(): Promise<Record<string, UsbAtPort>> {
  const dir = host('/sys/bus/usb/devices');
  const out: Record<string, UsbAtPort> = {};
  for (const port of await list(dir)) {
    if (!/^\d+-\d+(\.\d+)*$/.test(port)) continue;
    const f = (name: string) => read(`${dir}/${port}/${name}`).then((v) => v?.trim() ?? '');
    const [vendor, product, cls] = [await f('idVendor'), await f('idProduct'), await f('bDeviceClass')];
    if (!vendor || !product || cls === '09') continue;
    const name = [await f('manufacturer'), await f('product')].filter(Boolean).join(' ');
    out[port] = { vendor, product, bus: Number(await f('busnum')), device: Number(await f('devnum')), name: name || 'USB device' };
  }
  return out;
}

const attr = (tag: string, name: string) => new RegExp(`\\b${name}=['"]([^'"]*)['"]`).exec(tag)?.[1];

/**
 * Point each USB device a VM is given by its port at the device number it has there now. `missing`: the
 * ones (not optional) that are not plugged into their port. Pure (tested).
 */
export function pinUsb(xml: string, ports: Record<string, UsbAtPort>): { xml: string; missing: string[] } {
  const missing: string[] = [];
  const next = xml.replace(/<hostdev\b[^>]*\btype=['"]usb['"][^>]*>[\s\S]*?<\/hostdev>/g, (dev) => {
    const port = aliasPort(attr(/<alias\b[^>]*>/.exec(dev)?.[0] ?? '', 'name'));
    const source = /<source\b[^>]*>[\s\S]*?<\/source>/.exec(dev)?.[0];
    if (!port || !source) return dev;
    const vendor = attr(/<vendor\b[^>]*>/.exec(source)?.[0] ?? '', 'id')?.replace(/^0x/, '').toLowerCase();
    const product = attr(/<product\b[^>]*>/.exec(source)?.[0] ?? '', 'id')?.replace(/^0x/, '').toLowerCase();
    const now = ports[port];
    if (!now || now.vendor !== vendor || now.product !== product) {
      if (!/startupPolicy=['"]optional['"]/.test(source)) missing.push(`${vendor}:${product}@${port}`);
      return dev;
    }
    const address = `<address bus="${now.bus}" device="${now.device}"/>`;
    const pinned = /<address\b[^>]*\/>/.test(source) ? source.replace(/<address\b[^>]*\/>/, address) : source.replace('</source>', `${address}</source>`);
    return dev.replace(source, pinned);
  });
  return { xml: next, missing };
}
