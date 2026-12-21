// Author: RAUSHAN KUMAR CHAUDHARY
import { createReadStream, createWriteStream } from 'node:fs';
import { chown, cp, lstat, mkdir, open, readdir, rename, rm, stat, statfs, utimes } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { basename, dirname, extname, join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import type { FileContent, FileEntry, FileRoot, FileStat, HostDisk, StorageInfo } from '@servix/types';
import { collectDisks } from '../collectors/storage.js';
import { env } from '../env.js';
import { AgentError, bad } from '../http.js';
import { owner } from './owners.js';
import { allRoots, childPath, resolve, validName } from './paths.js';
import { snapshot } from './versions.js';

const KIND: Record<string, [string, string]> = {
  '.md': ['Markdown', 'text/markdown'],
  '.ts': ['TypeScript', 'text/plain'],
  '.tsx': ['TypeScript', 'text/plain'],
  '.js': ['JavaScript', 'text/javascript'],
  '.mjs': ['JavaScript', 'text/javascript'],
  '.cjs': ['JavaScript', 'text/javascript'],
  '.json': ['JSON', 'application/json'],
  '.yml': ['YAML', 'text/yaml'],
  '.yaml': ['YAML', 'text/yaml'],
  '.sh': ['Shell', 'text/x-shellscript'],
  '.py': ['Python', 'text/x-python'],
  '.css': ['CSS', 'text/css'],
  '.html': ['HTML', 'text/html'],
  '.txt': ['Text', 'text/plain'],
  '.log': ['Log', 'text/plain'],
  '.conf': ['Config', 'text/plain'],
  '.toml': ['TOML', 'text/plain'],
  '.xml': ['XML', 'application/xml'],
  '.sql': ['SQL', 'text/plain'],
  '.png': ['PNG Image', 'image/png'],
  '.jpg': ['JPEG Image', 'image/jpeg'],
  '.jpeg': ['JPEG Image', 'image/jpeg'],
  '.gif': ['GIF Image', 'image/gif'],
  '.webp': ['WebP Image', 'image/webp'],
  '.svg': ['SVG Image', 'image/svg+xml'],
  '.avif': ['AVIF Image', 'image/avif'],
  '.bmp': ['BMP Image', 'image/bmp'],
  '.ico': ['Icon Image', 'image/x-icon'],
  '.jfif': ['JPEG Image', 'image/jpeg'],
  '.heic': ['HEIC Image', 'image/heic'],
  '.heif': ['HEIF Image', 'image/heif'],
  '.tif': ['TIFF Image', 'image/tiff'],
  '.tiff': ['TIFF Image', 'image/tiff'],
  '.mp4': ['MP4 Video', 'video/mp4'],
  '.m4v': ['M4V Video', 'video/mp4'],
  '.webm': ['WebM Video', 'video/webm'],
  '.mov': ['QuickTime Video', 'video/quicktime'],
  '.ogv': ['Ogg Video', 'video/ogg'],
  '.mkv': ['Matroska Video', 'video/x-matroska'],
  '.avi': ['AVI Video', 'video/x-msvideo'],
  '.mpeg': ['MPEG Video', 'video/mpeg'],
  '.mpg': ['MPEG Video', 'video/mpeg'],
  '.3gp': ['3GP Video', 'video/3gpp'],
  '.pdf': ['PDF', 'application/pdf'],
  '.zip': ['Archive', 'application/zip'],
  '.gz': ['Archive', 'application/gzip'],
  '.tar': ['Archive', 'application/x-tar'],
};
export const kindOf = (name: string, dir: boolean) => (dir ? 'Folder' : (KIND[extname(name).toLowerCase()]?.[0] ?? (name.startsWith('.env') ? 'Environment' : name.startsWith('.') ? 'Config' : 'File')));
export const mimeOf = (name: string) => KIND[extname(name).toLowerCase()]?.[1] ?? 'application/octet-stream';

function modeString(mode: number, dir: boolean): string {
  const bits = 'rwxrwxrwx';
  return (dir ? 'd' : '-') + [...bits].map((c, i) => (mode & (1 << (8 - i)) ? c : '-')).join('');
}

/** The allowed top-level folders with their filesystem usage. */
export async function roots(): Promise<FileRoot[]> {
  const disks: HostDisk[] = await collectDisks(new Map()).catch(() => []);
  const rootDisk = disks.find((d) => d.mountPoint === '/');
  return Promise.all(
    allRoots().map(async (r) => {
      const s = await statfs(join(env.hostRw, r.path)).catch(() => null);
      const disk = disks.find((d) => d.mountPoint === r.path) ?? (r.path === '/' ? rootDisk : undefined);
      const used = s ? (s.blocks - s.bfree) * s.bsize : 0;
      const fsTotal = s ? s.blocks * s.bsize : 0;
      const total = fsTotal > 0 ? fsTotal : (disk?.capacity ?? disk?.size ?? 0);
      return { path: r.path, writable: r.writable, total: Math.max(total, used), used };
    }),
  );
}

export async function list(raw: unknown): Promise<FileEntry[]> {
  const dir = await resolve(raw);
  const names = await readdir(dir.real).catch(() => {
    throw bad('NOT_A_FOLDER', `${dir.path} is not a folder`);
  });
  const out = await Promise.all(
    names.slice(0, 5000).map(async (name): Promise<FileEntry | null> => {
      const l = await lstat(join(dir.real, name)).catch(() => null);
      if (!l) return null;
      const s = l.isSymbolicLink() ? await stat(join(dir.real, name)).catch(() => l) : l;
      const type = l.isSymbolicLink() ? 'symlink' : s.isDirectory() ? 'dir' : s.isFile() ? 'file' : 'other';
      const isDir = s.isDirectory();
      return { name, path: childPath(dir.path, name), type: isDir && type === 'symlink' ? 'symlink' : type, size: isDir ? 0 : s.size, modifiedAt: s.mtime.toISOString(), kind: kindOf(name, isDir) };
    }),
  );
  return out
    .filter((e): e is FileEntry => !!e && !/^\.ssh$|^\.gnupg$/.test(e.name))
    .sort((a, b) => Number(b.kind === 'Folder') - Number(a.kind === 'Folder') || a.name.localeCompare(b.name, undefined, { numeric: true }));
}

export async function fileStat(raw: unknown): Promise<FileStat> {
  const f = await resolve(raw);
  const s = await stat(f.real);
  const o = await owner(s.uid, s.gid);
  const name = basename(f.path);
  return {
    name,
    path: f.path,
    type: s.isDirectory() ? 'dir' : s.isFile() ? 'file' : 'other',
    size: s.size,
    modifiedAt: s.mtime.toISOString(),
    kind: kindOf(name, s.isDirectory()),
    mode: modeString(s.mode, s.isDirectory()),
    octal: (s.mode & 0o777).toString(8).padStart(3, '0'),
    ...o,
    writable: f.writable,
    mime: s.isDirectory() ? 'inode/directory' : mimeOf(name),
  };
}

const TEXT_LIMIT = 2 * 1024 * 1024;

export async function readText(raw: unknown): Promise<FileContent> {
  const f = await resolve(raw);
  const s = await stat(f.real);
  if (!s.isFile()) throw bad('NOT_A_FILE', `${f.path} is not a file`);
  const fh = await open(f.real, 'r');
  try {
    const buf = Buffer.alloc(Math.min(s.size, TEXT_LIMIT));
    await fh.read(buf, 0, buf.length, 0);
    const binary = buf.subarray(0, 8000).includes(0);
    return { path: f.path, content: binary ? '' : buf.toString('utf8'), binary, truncated: s.size > TEXT_LIMIT, size: s.size, modifiedAt: s.mtime.toISOString() };
  } finally {
    await fh.close();
  }
}

/** New files take the owner of their folder; overwritten files keep theirs. */
async function adoptOwner(real: string, from: string) {
  const s = await stat(from).catch(() => null);
  if (s) await chown(real, s.uid, s.gid).catch(() => undefined);
}

export async function writeText(raw: unknown, content: unknown, expectedModifiedAt?: unknown): Promise<FileContent> {
  if (typeof content !== 'string' || content.length > TEXT_LIMIT) throw bad('INVALID_INPUT', 'Content must be text up to 2 MB');
  const f = await resolve(raw, { write: true, mustExist: false });
  const before = await stat(f.real).catch(() => null);
  if (before && !before.isFile()) throw bad('NOT_A_FILE', `${f.path} is not a file`);
  if (before && typeof expectedModifiedAt === 'string' && before.mtime.toISOString() !== expectedModifiedAt) {
    throw new AgentError(409, 'FILE_CHANGED', 'The file changed on disk since you opened it — reload before saving');
  }
  if (before) await snapshot(f.path, f.real, 'edit');
  const tmp = `${f.real}.servix-${Date.now()}.tmp`;
  const fh = await open(tmp, 'w', before ? before.mode & 0o777 : 0o644);
  await fh.writeFile(content, 'utf8');
  await fh.close();
  await adoptOwner(tmp, before ? f.real : dirname(f.real));
  await rename(tmp, f.real);
  return readText(f.path);
}

/** Streamed upload into a folder; refuses to overwrite unless asked (then keeps a version). */
export async function upload(req: IncomingMessage, dirRaw: unknown, nameRaw: unknown, overwrite: boolean): Promise<FileEntry> {
  const dir = await resolve(dirRaw, { write: true });
  const name = validName(nameRaw);
  const target = await resolve(childPath(dir.path, name), { write: true, mustExist: false });
  const exists = await stat(target.real).catch(() => null);
  if (exists && !overwrite) throw new AgentError(409, 'FILE_EXISTS', `${name} already exists`);
  if (exists) await snapshot(target.path, target.real, 'upload');
  const tmp = `${target.real}.servix-${Date.now()}.upload`;
  await pipeline(req, createWriteStream(tmp, { mode: 0o644 }));
  await adoptOwner(tmp, exists ? target.real : dir.real);
  await rename(tmp, target.real);
  const s = await stat(target.real);
  return { name, path: target.path, type: 'file', size: s.size, modifiedAt: s.mtime.toISOString(), kind: kindOf(name, false) };
}

export async function download(raw: unknown, res: ServerResponse, inline: boolean, range?: string): Promise<void> {
  const f = await resolve(raw);
  const s = await stat(f.real);
  if (!s.isFile()) throw bad('NOT_A_FILE', 'Folders cannot be downloaded yet');
  // Native and browser players request single byte ranges for metadata and seeking.
  const match = range?.match(/^bytes=(\d*)-(\d*)$/i);
  const partial = match && (match[1] || match[2]);
  const start = !partial ? 0 : match[1] ? Number(match[1]) : Math.max(0, s.size - Number(match[2]));
  const end = partial && match[1] && match[2] ? Math.min(Number(match[2]), s.size - 1) : s.size - 1;
  if (partial && start > end) {
    res.writeHead(416, { 'content-range': `bytes */${s.size}`, 'content-length': 0 });
    res.end();
    return;
  }
  res.writeHead(partial ? 206 : 200, {
    'accept-ranges': 'bytes',
    ...(partial ? { 'content-range': `bytes ${start}-${end}/${s.size}` } : {}),
    'content-type': mimeOf(f.path),
    'content-length': end - start + 1,
    'content-disposition': `${inline ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(basename(f.path))}`,
  });
  await pipeline(createReadStream(f.real, partial ? { start, end } : {}), res);
}

export async function makeDir(raw: unknown): Promise<void> {
  const d = await resolve(raw, { write: true, mustExist: false });
  if (await stat(d.real).catch(() => null)) throw new AgentError(409, 'EXISTS', `${d.path} already exists`);
  await mkdir(d.real);
  await adoptOwner(d.real, dirname(d.real));
}

export async function createFile(raw: unknown): Promise<void> {
  const f = await resolve(raw, { write: true, mustExist: false });
  if (await stat(f.real).catch(() => null)) throw new AgentError(409, 'EXISTS', `${f.path} already exists`);
  const fh = await open(f.real, 'wx', 0o644);
  await fh.close();
  await adoptOwner(f.real, dirname(f.real));
}

export async function renameEntry(raw: unknown, nameRaw: unknown): Promise<string> {
  const f = await resolve(raw, { write: true });
  const to = await resolve(childPath(dirname(f.path), validName(nameRaw)), { write: true, mustExist: false });
  if (await stat(to.real).catch(() => null)) throw new AgentError(409, 'EXISTS', `${basename(to.path)} already exists`);
  await rename(f.real, to.real);
  return to.path;
}

export async function moveEntry(raw: unknown, toDirRaw: unknown, copy: boolean): Promise<string> {
  const f = await resolve(raw, { write: !copy });
  const dir = await resolve(toDirRaw, { write: true });
  if (dir.path === f.path || dir.path.startsWith(`${f.path}/`)) throw bad('INVALID_TARGET', 'Cannot move a folder into itself');
  const to = await resolve(childPath(dir.path, basename(f.path)), { write: true, mustExist: false });
  if (await stat(to.real).catch(() => null)) throw new AgentError(409, 'EXISTS', `${basename(to.path)} already exists in ${dir.path}`);
  if (copy) await cp(f.real, to.real, { recursive: true, preserveTimestamps: true, errorOnExist: true, force: false });
  else await rename(f.real, to.real).catch(async (e: NodeJS.ErrnoException) => {
    if (e.code !== 'EXDEV') throw e;
    await cp(f.real, to.real, { recursive: true, preserveTimestamps: true });
    await rm(f.real, { recursive: true });
  });
  return to.path;
}

/** Delete (files keep a restorable version). Root folders themselves are protected. */
export async function remove(raw: unknown): Promise<void> {
  const f = await resolve(raw, { write: true });
  if (allRoots().some((r) => r.path === f.path)) throw new AgentError(403, 'PROTECTED', 'Top-level folders cannot be deleted');
  const s = await lstat(f.real);
  if (s.isFile()) await snapshot(f.path, f.real, 'delete');
  await rm(f.real, { recursive: true });
}

export async function restoreVersion(raw: unknown, file: string): Promise<void> {
  const f = await resolve(raw, { write: true, mustExist: false });
  if (await stat(f.real).catch(() => null)) await snapshot(f.path, f.real, 'before restore');
  await cp(file, f.real);
  await utimes(f.real, new Date(), new Date());
}

/** Name search below a folder (depth 6, first 200 hits, skips heavy folders). */
export async function search(raw: unknown, q: unknown): Promise<FileEntry[]> {
  if (typeof q !== 'string' || q.trim().length < 2) throw bad('INVALID_INPUT', 'Type at least 2 characters');
  const needle = q.trim().toLowerCase();
  const start = await resolve(raw);
  const hits: FileEntry[] = [];
  const walk = async (dir: string, depth: number) => {
    if (hits.length >= 200 || depth > 6) return;
    const entries = await list(dir).catch(() => [] as FileEntry[]);
    for (const e of entries) {
      if (e.name.toLowerCase().includes(needle)) hits.push(e);
      if (hits.length >= 200) return;
      if (e.type === 'dir' && !['node_modules', '.git', '.next', 'dist', '.pnpm-store', 'proc'].includes(e.name)) await walk(e.path, depth + 1);
    }
  };
  await walk(start.path, 0);
  return hits;
}

export async function storageOf(raw: unknown): Promise<StorageInfo> {
  const f = await resolve(raw);
  const [s, mounts, disks] = await Promise.all([
    statfs(f.real),
    import('node:fs/promises').then((fs) => fs.readFile('/proc/1/mountinfo', 'utf8')).catch(() => ''),
    collectDisks(new Map()).catch((): HostDisk[] => []),
  ]);
  const points = mounts
    .split('\n')
    .map((l: string) => l.split(' ')[4] ?? '')
    .filter(Boolean)
    .sort((a: string, b: string) => b.length - a.length);
  const mount = points.find((m: string) => f.path === m || f.path.startsWith(m === '/' ? '/' : `${m}/`)) ?? '/';
  const disk = disks.find((d) => d.mountPoint === mount);
  const used = (s.blocks - s.bfree) * s.bsize;
  const fsTotal = s.blocks * s.bsize;
  const total = fsTotal > 0 ? Math.max(fsTotal, used) : (disk ? Math.max(disk.capacity ?? disk.size, used) : used);
  const free = fsTotal > 0 ? s.bavail * s.bsize : Math.max(0, total - used);
  return { path: f.path, mount, total, used, free };
}
