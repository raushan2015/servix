// Author: RAUSHAN KUMAR CHAUDHARY
/**
 * A cpio archive ("newc") of a few text files, as the kernel unpacks it when it stands behind an initrd:
 * how an installer is handed its answer file without a network and without a second disk. Pure (tested).
 */
export function cpio(files: Record<string, string>): Buffer {
  const parts: Buffer[] = [];
  const entry = (name: string, mode: number, data: Buffer, ino: number) => {
    const hex = (n: number) => n.toString(16).padStart(8, '0');
    const nameBytes = Buffer.from(`${name}\0`);
    // magic, inode, mode, uid, gid, links, mtime, size, device (2), device of the file (2), length of the name, checksum
    const header = Buffer.from(`070701${[ino, mode, 0, 0, 1, 0, data.length, 0, 0, 0, 0, nameBytes.length, 0].map(hex).join('')}`);
    const pad = (n: number) => Buffer.alloc((4 - (n % 4)) % 4);
    parts.push(header, nameBytes, pad(header.length + nameBytes.length), data, pad(data.length));
  };
  let ino = 1;
  for (const [name, text] of Object.entries(files)) entry(name.replace(/^\/+/, ''), 0o100644, Buffer.from(text), ino++);
  entry('TRAILER!!!', 0, Buffer.alloc(0), 0);
  const all = Buffer.concat(parts);
  return Buffer.concat([all, Buffer.alloc((512 - (all.length % 512)) % 512)]);
}
