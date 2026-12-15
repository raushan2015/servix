// Author: RAUSHAN KUMAR CHAUDHARY
import { mkdtemp, open, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { deflateSync } from 'node:zlib';
import { env } from '../env.js';
import { AgentError } from '../http.js';
import { virsh, vmName } from './virsh.js';

const CRC = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf: Buffer) => {
  let c = 0xffffffff;
  for (const b of buf) c = CRC[(c ^ b) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type: string, data: Buffer) => {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
};

/** Binary PPM (P6, maxval 255) → PNG. */
function ppmToPng(ppm: Buffer): Buffer {
  const header = /^P6\s+(\d+)\s+(\d+)\s+(\d+)\s/.exec(ppm.subarray(0, 64).toString('latin1'));
  if (!header) throw new AgentError(500, 'SCREENSHOT_FORMAT', 'Unexpected screenshot format');
  const [w, h] = [Number(header[1]), Number(header[2])];
  const pixels = ppm.subarray(header[0].length);
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) pixels.copy(raw, y * (w * 3 + 1) + 1, y * w * 3, (y + 1) * w * 3);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

/** Current screen of a running VM as PNG. */
export async function screenshot(nameRaw: unknown): Promise<Buffer> {
  const name = vmName(nameRaw);
  const dir = await mkdtemp(join(tmpdir(), 'shot-'));
  try {
    const file = join(dir, 'screen');
    await virsh(['screenshot', name, file], 20_000);
    const buf = await readFile(file);
    return buf.subarray(0, 4).toString('latin1') === '\x89PNG' ? buf : ppmToPng(buf);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

/** Last `bytes` of a file ('' when missing). */
export async function tailFile(path: string, bytes = 256 * 1024): Promise<string> {
  const fh = await open(path, 'r').catch(() => null);
  if (!fh) return '';
  try {
    const { size } = await fh.stat();
    const len = Math.min(size, bytes);
    const buf = Buffer.alloc(len);
    await fh.read(buf, 0, len, size - len);
    const text = buf.toString('utf8');
    return size > len ? text.slice(text.indexOf('\n') + 1) : text;
  } finally {
    await fh.close();
  }
}

export const qemuLogPath = (name: string) => `${env.hostRoot}/var/log/libvirt/qemu/${name}.log`;

/** Tail of the QEMU log libvirt keeps for the VM. */
export async function vmLog(nameRaw: unknown, lines = 200): Promise<string> {
  const text = await tailFile(qemuLogPath(vmName(nameRaw)));
  return text
    .trimEnd()
    .split('\n')
    .slice(-Math.min(2000, Math.max(10, lines)))
    .join('\n');
}
