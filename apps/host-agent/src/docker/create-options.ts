// Author: RAUSHAN KUMAR CHAUDHARY
import type { DockerCreateOptions } from '@servix/types';
import { hostCmd } from '../host-cmd.js';
import { engineJson } from './engine.js';

const LABELS: [RegExp, string][] = [
  [/^\/dev\/ttyUSB/, 'USB serial adapter'],
  [/^\/dev\/ttyACM/, 'USB modem / microcontroller'],
  [/^\/dev\/video/, 'Camera / video capture'],
  [/^\/dev\/snd$/, 'Sound cards'],
  [/^\/dev\/net\/tun$/, 'TUN/TAP (VPN)'],
  [/^\/dev\/kvm$/, 'KVM (virtual machines)'],
  [/^\/dev\/fuse$/, 'FUSE (file systems in user space)'],
  [/^\/dev\/zigbee|^\/dev\/serial\//, 'Serial device'],
];

/** One device per line of `find`, each with its label; a serial adapter is offered under the name that stays the same when it is plugged in elsewhere. Pure (tested). */
export function describeDevices(paths: string[]): { path: string; label: string }[] {
  return paths
    .map((path) => ({ path, label: path.startsWith('/dev/serial/by-id/') ? path.slice('/dev/serial/by-id/'.length).replace(/^usb-/, '').replace(/_/g, ' ') : (LABELS.find(([re]) => re.test(path))?.[1] ?? 'Device') }))
    .sort((a, b) => a.path.localeCompare(b.path));
}

export async function dockerCreateOptions(): Promise<DockerCreateOptions> {
  const [dri, found, info, smi] = await Promise.all([
    hostCmd(['sh', '-c', 'for n in /dev/dri/renderD* /dev/dri/card*; do [ -e "$n" ] || continue; d=$(readlink -f "/sys/class/drm/${n##*/}/device/driver" 2>/dev/null); echo "$n ${d##*/} $(stat -c %g "$n")"; done; true']),
    hostCmd(['sh', '-c', 'for p in /dev/ttyUSB* /dev/ttyACM* /dev/video* /dev/serial/by-id/* /dev/snd /dev/net/tun /dev/kvm /dev/fuse; do [ -e "$p" ] && echo "$p"; done; true']),
    engineJson<{ Runtimes?: Record<string, unknown> }>('GET', '/info').catch(() => ({ Runtimes: {} })),
    hostCmd(['nvidia-smi', '--query-gpu=index,name,uuid', '--format=csv,noheader'], 10_000),
  ]);
  const rows = dri.out.split('\n').filter(Boolean).map((l) => l.split(' '));
  return {
    dri: rows.filter(([n]) => n!.includes('renderD')).map(([node, driver]) => ({ node: node!, driver: driver || null })),
    driGroups: [...new Set(rows.map(([, , g]) => Number(g)).filter((g) => Number.isInteger(g) && g > 0))],
    nvidia: {
      runtime: 'nvidia' in (info.Runtimes ?? {}),
      cards: smi.code === 0 ? smi.out.split('\n').filter(Boolean).map((l) => l.split(',').map((s) => s.trim())).map(([index, name, uuid]) => ({ index: index!, name: name ?? '', uuid: uuid ?? '' })) : [],
    },
    devices: describeDevices(found.out.split('\n').filter(Boolean)),
  };
}
