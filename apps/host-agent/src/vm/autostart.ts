// Author: RAUSHAN KUMAR CHAUDHARY
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { env } from '../env.js';
import { dumpxml, virsh } from './virsh.js';

/**
 * A VM given a USB device by its port starts with the server through the agent, not libvirt: libvirt would
 * start it with the device number saved last time, which after a restart may belong to the other device of
 * the same model. The agent puts the number the device has at its port now and then starts it. The mark that
 * the agent starts it is in the VM's definition (so it moves with it through Edit VM).
 */
export const AUTOSTART_URI = 'https://techshan.app/xmlns/autostart/1.0';
export const startsByAgent = (xml: string) => xml.includes(AUTOSTART_URI);
const holdsUsbPort = (xml: string) => xml.includes('ua-usbport-');

/** The mark, removed from a definition (a clone does not start with the server by itself). Pure (tested). */
export const withoutAgentStart = (xml: string) => xml.replace(/\s*<[\w-]+:autostart\b[^>]*xmlns:[\w-]+="https:\/\/techshan\.app\/xmlns\/autostart\/1\.0"[^>]*\/>/g, '');

/** Start the VM with the server, or not; through libvirt, or through the agent when it holds a USB device by its port. */
export async function setAutostart(name: string, on: boolean): Promise<void> {
  const xml = await dumpxml(['dumpxml', '--inactive', name]);
  const byAgent = on && holdsUsbPort(xml);
  await virsh(['autostart', name, ...(on && !byAgent ? [] : ['--disable'])]);
  if (byAgent === startsByAgent(xml)) return;
  // A paused VM runs from its live definition as well.
  const running = ['running', 'paused'].includes((await virsh(['domstate', name]).catch(() => '')).trim());
  const where = running ? ['--live', '--config'] : ['--config'];
  if (byAgent) await virsh(['metadata', name, '--uri', AUTOSTART_URI, '--key', 'servix-autostart', '--set', '<autostart/>', ...where]);
  else await virsh(['metadata', name, '--uri', AUTOSTART_URI, '--remove', ...where]);
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Once per start of the server: the VMs the agent starts with it. A USB device can come up a little after the
 * agent does, so a VM whose device is not at its port yet is tried again for a minute.
 * `start` is the VM start of the panel, which puts the device numbers first.
 */
export async function bootAutostart(start: (name: string) => Promise<void>, log: (msg: string, extra?: Record<string, unknown>) => void): Promise<void> {
  const boot = (await readFile('/proc/sys/kernel/random/boot_id', 'utf8').catch(() => '')).trim();
  const file = join(env.stateDir, 'vm-autostart-boot');
  if (!boot || (await readFile(file, 'utf8').catch(() => '')).trim() === boot) return;
  // libvirt may come up after the agent: two minutes for it (on a server without it, nothing is written and nothing started).
  let listed: string | null = null;
  for (let tries = 0; listed == null && tries < 12; tries++) {
    listed = await virsh(['list', '--all', '--name']).catch(() => null);
    if (listed == null) await sleep(10_000);
  }
  if (listed == null) return;
  // Written before the starts: an agent that restarts later in the same boot does not start VMs someone has shut down since.
  await writeFile(file, boot).catch(() => undefined);
  const names = listed.split('\n').map((l) => l.trim()).filter(Boolean);
  for (const name of names) {
    const xml = await dumpxml(['dumpxml', '--inactive', name]).catch(() => '');
    if (!startsByAgent(xml) || (await virsh(['domstate', name]).catch(() => '')).trim() !== 'shut off') continue;
    for (let tries = 1; ; tries++) {
      try {
        await start(name);
        log('VM started with the server', { name });
        break;
      } catch (e) {
        const notYet = /not plugged into USB port/.test((e as Error).message) && tries < 7;
        if (!notYet) {
          log('VM did not start with the server', { name, error: (e as Error).message });
          break;
        }
        await sleep(10_000);
      }
    }
  }
}
