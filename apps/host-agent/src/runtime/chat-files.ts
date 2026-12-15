// Author: RAUSHAN KUMAR CHAUDHARY
import { createHash, randomUUID } from 'node:crypto';
import { createReadStream, createWriteStream } from 'node:fs';
import { copyFile, lstat, mkdir, readdir, readFile, rename, rm, stat, unlink, writeFile } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { basename, dirname, extname, join, posix } from 'node:path';
import { pipeline } from 'node:stream/promises';
import type { ChatAttachment, ChatAttachmentOrigin } from '@servix/types';
import { CHAT_MAX_ATTACHMENT_BYTES } from '@servix/validation';
import { env } from '../env.js';
import { AgentError, bad, notFound, STREAMED } from '../http.js';
import { chatDir } from './runs.js';
import type { Target } from './target.js';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SKIP_DIRS = new Set(['.git', 'node_modules', '__pycache__', '.venv']);
const MAX_COLLECT_DEPTH = 4;
const MAX_COLLECT_FILES = 20;

const EXT_MIME: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.bmp': 'image/bmp',
  '.svg': 'image/svg+xml',
  '.pdf': 'application/pdf',
  '.txt': 'text/plain',
  '.md': 'text/markdown',
  '.log': 'text/plain',
  '.csv': 'text/csv',
  '.tsv': 'text/tab-separated-values',
  '.json': 'application/json',
  '.yml': 'text/yaml',
  '.yaml': 'text/yaml',
  '.toml': 'text/plain',
  '.xml': 'application/xml',
  '.conf': 'text/plain',
  '.ini': 'text/plain',
  '.env': 'text/plain',
  '.sh': 'text/x-shellscript',
  '.bash': 'text/x-shellscript',
  '.py': 'text/x-python',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.cjs': 'text/javascript',
  '.ts': 'text/plain',
  '.tsx': 'text/plain',
  '.sql': 'text/plain',
  '.html': 'text/html',
  '.htm': 'text/html',
  '.css': 'text/css',
  '.zip': 'application/zip',
  '.gz': 'application/gzip',
  '.tgz': 'application/gzip',
  '.tar': 'application/x-tar',
  '.xz': 'application/x-xz',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
};

const SAFE_INLINE_MIMES = new Set([
  'image/png',
  'image/jpeg',
  'image/gif',
  'image/webp',
  'image/avif',
  'image/bmp',
  'application/pdf',
  'text/plain',
]);

interface StoredChatAttachment extends ChatAttachment {
  sha256: string;
  claimed: boolean;
}

interface ChatAttachmentManifest {
  items: Record<string, StoredChatAttachment>;
  files: Record<string, { sha256: string }>;
}

export interface ChatFilesOptions {
  stateDir?: string;
  hostRoot?: string;
  maxBytes?: number;
  writeWorkspaceFile?: (absHostPath: string, blobPath: string) => Promise<void>;
  ensureWorkspaceDir?: (absHostDir: string) => Promise<void>;
  removeWorkspaceDir?: (absHostDir: string) => Promise<void>;
  resolveHostFile?: (hostFilePath: string) => Promise<{ real: string; path: string }>;
}

const locks = new Map<string, Promise<unknown>>();
const q = (v: string) => `'${v.replace(/'/g, `'\\''`)}'`;

async function withChatLock<T>(chatId: string, fn: () => Promise<T>): Promise<T> {
  const prev = locks.get(chatId) ?? Promise.resolve();
  const next = prev.catch(() => undefined).then(fn);
  locks.set(chatId, next);
  try {
    return await next;
  } finally {
    if (locks.get(chatId) === next) locks.delete(chatId);
  }
}

export function assertChatId(v: unknown, label = 'chatId'): string {
  if (typeof v !== 'string' || !UUID_RE.test(v)) throw bad('INVALID_INPUT', `Invalid ${label}`);
  return v.toLowerCase();
}

export function sanitizeAttachmentName(raw: unknown): string {
  const str = typeof raw === 'string' ? raw : '';
  const tail = str.replace(/\\/g, '/').split('/').filter(Boolean).pop() ?? '';
  let clean = [...tail]
    .filter((ch) => {
      const code = ch.charCodeAt(0);
      return code >= 32 && code !== 127;
    })
    .join('')
    .replace(/\s+/g, ' ')
    .trim();
  if (!clean || clean === '.' || clean === '..') clean = 'attachment';
  if (clean.length > 180) {
    const ext = extname(clean);
    const keepExt = ext.length > 0 && ext.length <= 20 ? ext : '';
    clean = `${clean.slice(0, 180 - keepExt.length)}${keepExt}`;
  }
  return clean;
}

export function inferChatMime(name: string, provided?: unknown): string {
  const ext = extname(name).toLowerCase();
  if (ext && EXT_MIME[ext]) return EXT_MIME[ext];
  if (typeof provided === 'string') {
    const base = provided.split(';')[0]!.trim().toLowerCase();
    if (/^[a-z0-9.+-]+\/[a-z0-9.+-]+$/.test(base)) return base;
  }
  return 'application/octet-stream';
}

export function chatFilesDir(home: string, chatId: string): string {
  return `${chatDir(home)}/files/${chatId}`;
}

function storeDirFor(chatId: string, opts?: ChatFilesOptions): string {
  return join(opts?.stateDir ?? env.stateDir, 'chat-attachments', chatId);
}

function toHostViewPath(absHostPath: string, opts?: ChatFilesOptions): string {
  const root = opts?.hostRoot ?? env.hostRoot;
  return root === '/' ? absHostPath : join(root, absHostPath);
}

function publicAttachment(item: StoredChatAttachment): ChatAttachment {
  return { id: item.id, name: item.name, relPath: item.relPath, mimeType: item.mimeType, size: item.size, origin: item.origin };
}

async function readManifest(storeDir: string): Promise<ChatAttachmentManifest> {
  const raw = await readFile(join(storeDir, 'manifest.json'), 'utf8').catch(() => null);
  if (!raw) return { items: {}, files: {} };
  try {
    const parsed = JSON.parse(raw) as Partial<ChatAttachmentManifest>;
    return {
      items: parsed.items && typeof parsed.items === 'object' ? parsed.items : {},
      files: parsed.files && typeof parsed.files === 'object' ? parsed.files : {},
    };
  } catch {
    return { items: {}, files: {} };
  }
}

async function writeManifest(storeDir: string, manifest: ChatAttachmentManifest): Promise<void> {
  await mkdir(storeDir, { recursive: true });
  const tmp = join(storeDir, `manifest.${randomUUID()}.tmp`);
  await writeFile(tmp, JSON.stringify(manifest, null, 2), 'utf8');
  await rename(tmp, join(storeDir, 'manifest.json'));
}

function uniqueWorkspaceName(manifest: ChatAttachmentManifest, name: string): string {
  if (!manifest.files[name]) return name;
  const ext = extname(name);
  const stem = ext ? name.slice(0, -ext.length) : name;
  for (let i = 2; i < 10_000; i++) {
    const candidate = `${stem}-${i}${ext}`;
    if (!manifest.files[candidate]) return candidate;
  }
  return `${stem}-${Date.now()}${ext}`;
}

async function hashFileSha256(filePath: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const hash = createHash('sha256');
    const rs = createReadStream(filePath);
    rs.on('data', (chunk) => hash.update(chunk));
    rs.on('error', reject);
    rs.on('end', () => resolve(hash.digest('hex')));
  });
}

async function defaultEnsureWorkspaceDir(target: Target, absHostDir: string, opts?: ChatFilesOptions): Promise<void> {
  if (opts?.ensureWorkspaceDir) return opts.ensureWorkspaceDir(absHostDir);
  if ((opts?.hostRoot ?? env.hostRoot) === '/') {
    await mkdir(absHostDir, { recursive: true, mode: 0o755 });
    return;
  }
  const r = await target.exec(`mkdir -p ${q(absHostDir)} && chmod 755 ${q(absHostDir)}`, { timeoutMs: 15_000 });
  if (r.code !== 0) throw new AgentError(500, 'CHAT_DIR_ERROR', r.output.slice(-200) || 'Could not prepare chat files folder');
}

async function defaultWriteWorkspaceFile(target: Target, absHostPath: string, blobPath: string, opts?: ChatFilesOptions): Promise<void> {
  if (opts?.writeWorkspaceFile) return opts.writeWorkspaceFile(absHostPath, blobPath);
  if ((opts?.hostRoot ?? env.hostRoot) === '/') {
    await mkdir(dirname(absHostPath), { recursive: true, mode: 0o755 });
    await copyFile(blobPath, absHostPath);
    return;
  }
  const data = await readFile(blobPath);
  const r = await target.exec(`mkdir -p ${q(dirname(absHostPath))} && umask 022 && cat > ${q(absHostPath)}`, {
    input: data,
    timeoutMs: 60_000,
  });
  if (r.code !== 0) throw new AgentError(500, 'CHAT_WRITE_ERROR', r.output.slice(-200) || 'Could not stage file in chat workspace');
}

async function defaultRemoveWorkspaceDir(target: Target, absHostDir: string, opts?: ChatFilesOptions): Promise<void> {
  if (opts?.removeWorkspaceDir) return opts.removeWorkspaceDir(absHostDir);
  if ((opts?.hostRoot ?? env.hostRoot) === '/') {
    await rm(absHostDir, { recursive: true, force: true });
    return;
  }
  await target.exec(`rm -rf ${q(absHostDir)}`, { timeoutMs: 30_000 });
}

export async function prepareChatWorkspace(target: Target, home: string, chatIdRaw: unknown, opts?: ChatFilesOptions): Promise<{ dir: string }> {
  const chatId = assertChatId(chatIdRaw);
  const dir = chatFilesDir(home, chatId);
  await defaultEnsureWorkspaceDir(target, dir, opts);
  return { dir };
}

async function recordUploadedBlob(
  target: Target,
  home: string,
  chatId: string,
  id: string,
  tmpPath: string,
  rawName: unknown,
  rawMime: unknown,
  size: number,
  sha256: string,
  origin: ChatAttachmentOrigin,
  opts?: ChatFilesOptions,
): Promise<ChatAttachment> {
  const storeDir = storeDirFor(chatId, opts);
  const blobPath = join(storeDir, id);
  await rename(tmpPath, blobPath);

  return withChatLock(chatId, async () => {
    const manifest = await readManifest(storeDir);
    const cleanName = sanitizeAttachmentName(rawName);
    const relPath = uniqueWorkspaceName(manifest, cleanName);
    const workspaceFile = posix.join(chatFilesDir(home, chatId), relPath);
    await defaultWriteWorkspaceFile(target, workspaceFile, blobPath, opts);

    const item: StoredChatAttachment = {
      id,
      name: relPath,
      relPath,
      mimeType: inferChatMime(cleanName, rawMime),
      size,
      origin,
      sha256,
      claimed: false,
    };
    manifest.items[id] = item;
    manifest.files[relPath] = { sha256 };
    await writeManifest(storeDir, manifest);
    return publicAttachment(item);
  });
}

export async function uploadChatAttachment(
  req: IncomingMessage,
  target: Target,
  home: string,
  chatIdRaw: unknown,
  rawName: unknown,
  rawMime?: unknown,
  opts?: ChatFilesOptions,
): Promise<ChatAttachment> {
  const chatId = assertChatId(chatIdRaw);
  const maxBytes = opts?.maxBytes ?? CHAT_MAX_ATTACHMENT_BYTES;
  const storeDir = storeDirFor(chatId, opts);
  await mkdir(storeDir, { recursive: true });

  const id = randomUUID();
  const tmpPath = join(storeDir, `${id}.tmp`);
  let size = 0;
  const hash = createHash('sha256');

  try {
    await new Promise<void>((resolve, reject) => {
      const ws = createWriteStream(tmpPath, { mode: 0o600 });
      let done = false;
      const finish = (err?: unknown) => {
        if (done) return;
        done = true;
        if (err) {
          ws.destroy();
          reject(err instanceof Error ? err : new Error(String(err)));
        } else {
          resolve();
        }
      };

      req.on('data', (chunk: Buffer) => {
        size += chunk.length;
        if (size > maxBytes) {
          const tooBig = new AgentError(413, 'TOO_LARGE', `Attachments up to ${Math.round(maxBytes / (1024 * 1024))} MB are supported`);
          req.destroy(tooBig);
          finish(tooBig);
          return;
        }
        hash.update(chunk);
        if (!ws.write(chunk)) {
          req.pause();
          ws.once('drain', () => req.resume());
        }
      });
      req.on('end', () => ws.end());
      req.on('error', finish);
      ws.on('error', finish);
      ws.on('finish', () => finish());
    });

    return await recordUploadedBlob(target, home, chatId, id, tmpPath, rawName, rawMime, size, hash.digest('hex'), 'uploaded', opts);
  } catch (err) {
    await unlink(tmpPath).catch(() => undefined);
    throw err;
  }
}

export async function stageServerFileAttachment(
  target: Target,
  home: string,
  chatIdRaw: unknown,
  hostFilePath: unknown,
  opts?: ChatFilesOptions,
): Promise<ChatAttachment> {
  const chatId = assertChatId(chatIdRaw);
  if (typeof hostFilePath !== 'string' || !hostFilePath.startsWith('/')) throw bad('INVALID_PATH', 'Invalid path');
  const maxBytes = opts?.maxBytes ?? CHAT_MAX_ATTACHMENT_BYTES;
  const resolveFn = opts?.resolveHostFile ?? (await import('../files/paths.js')).resolve;
  const resolved = await resolveFn(hostFilePath);
  const st = await stat(resolved.real);
  if (!st.isFile()) throw bad('NOT_A_FILE', 'Only regular files can be attached');
  if (st.size > maxBytes) throw new AgentError(413, 'TOO_LARGE', `Attachments up to ${Math.round(maxBytes / (1024 * 1024))} MB are supported`);

  const storeDir = storeDirFor(chatId, opts);
  await mkdir(storeDir, { recursive: true });
  const id = randomUUID();
  const tmpPath = join(storeDir, `${id}.tmp`);
  try {
    await copyFile(resolved.real, tmpPath);
    const sha256 = await hashFileSha256(tmpPath);
    return await recordUploadedBlob(target, home, chatId, id, tmpPath, basename(resolved.path), undefined, st.size, sha256, 'uploaded', opts);
  } catch (err) {
    await unlink(tmpPath).catch(() => undefined);
    throw err;
  }
}

export async function claimChatAttachments(
  chatIdRaw: unknown,
  idsRaw: unknown,
  home: string,
  opts?: ChatFilesOptions,
): Promise<{ dir: string; attachments: ChatAttachment[] }> {
  const chatId = assertChatId(chatIdRaw);
  const ids = Array.isArray(idsRaw) ? idsRaw.map((id) => assertChatId(id, 'attachmentId')) : [];
  const storeDir = storeDirFor(chatId, opts);
  const dir = chatFilesDir(home, chatId);
  if (!ids.length) return { dir, attachments: [] };

  return withChatLock(chatId, async () => {
    const manifest = await readManifest(storeDir);
    const claimed: ChatAttachment[] = [];
    for (const id of ids) {
      const item = manifest.items[id];
      if (!item) throw notFound('Attachment');
      if (item.claimed) throw bad('ATTACHMENT_ALREADY_USED', 'Attachment has already been sent in a message');
      item.claimed = true;
      claimed.push(publicAttachment(item));
    }
    await writeManifest(storeDir, manifest);
    return { dir, attachments: claimed };
  });
}

async function walkWorkspaceFiles(
  baseViewDir: string,
  prefixRel: string,
  depth: number,
  tracked: Record<string, { sha256: string }>,
  out: { absViewPath: string; relPath: string; size: number }[],
): Promise<void> {
  if (depth > MAX_COLLECT_DEPTH) return;
  const entries = await readdir(baseViewDir, { withFileTypes: true }).catch(() => null);
  if (!entries) return;
  entries.sort((a, b) => a.name.localeCompare(b.name));

  for (const entry of entries) {
    if (entry.isSymbolicLink()) continue;
    const relPath = prefixRel ? `${prefixRel}/${entry.name}` : entry.name;
    const absViewPath = join(baseViewDir, entry.name);
    if (entry.isDirectory()) {
      if (SKIP_DIRS.has(entry.name)) continue;
      if (entry.name.startsWith('.') && !Object.keys(tracked).some((k) => k.startsWith(`${relPath}/`))) continue;
      await walkWorkspaceFiles(absViewPath, relPath, depth + 1, tracked, out);
      continue;
    }
    if (!entry.isFile()) continue;
    if (entry.name.startsWith('.servix')) continue;
    if (entry.name.startsWith('.') && !tracked[relPath]) continue;
    const st = await lstat(absViewPath).catch(() => null);
    if (!st || st.isSymbolicLink() || !st.isFile()) continue;
    out.push({ absViewPath, relPath, size: st.size });
  }
}

export async function collectModifiedChatAttachments(
  _target: Target,
  home: string,
  chatIdRaw: unknown,
  opts?: ChatFilesOptions,
): Promise<ChatAttachment[]> {
  const chatId = assertChatId(chatIdRaw);
  const maxBytes = opts?.maxBytes ?? CHAT_MAX_ATTACHMENT_BYTES;
  const storeDir = storeDirFor(chatId, opts);
  const workspaceView = toHostViewPath(chatFilesDir(home, chatId), opts);

  return withChatLock(chatId, async () => {
    const manifest = await readManifest(storeDir);
    const candidates: { absViewPath: string; relPath: string; size: number }[] = [];
    await walkWorkspaceFiles(workspaceView, '', 0, manifest.files, candidates);
    if (!candidates.length) return [];

    await mkdir(storeDir, { recursive: true });
    const collected: ChatAttachment[] = [];
    let dirty = false;

    for (const file of candidates) {
      if (collected.length >= MAX_COLLECT_FILES) break;
      if (file.size > maxBytes) continue;
      const sha256 = await hashFileSha256(file.absViewPath).catch(() => null);
      if (!sha256) continue;
      const prev = manifest.files[file.relPath];
      let origin: ChatAttachmentOrigin | null = null;
      if (!prev) origin = 'created';
      else if (prev.sha256 !== sha256) origin = 'modified';
      if (!origin) continue;

      const id = randomUUID();
      const blobPath = join(storeDir, id);
      try {
        await copyFile(file.absViewPath, blobPath);
      } catch {
        continue;
      }

      const name = basename(file.relPath);
      const item: StoredChatAttachment = {
        id,
        name,
        relPath: file.relPath,
        mimeType: inferChatMime(name),
        size: file.size,
        origin,
        sha256,
        claimed: true,
      };
      manifest.items[id] = item;
      manifest.files[file.relPath] = { sha256 };
      collected.push(publicAttachment(item));
      dirty = true;
    }

    if (dirty) await writeManifest(storeDir, manifest);
    return collected;
  });
}

export async function getChatAttachmentMeta(chatIdRaw: unknown, attachmentIdRaw: unknown, opts?: ChatFilesOptions): Promise<ChatAttachment> {
  const chatId = assertChatId(chatIdRaw);
  const attachmentId = assertChatId(attachmentIdRaw, 'attachmentId');
  const manifest = await readManifest(storeDirFor(chatId, opts));
  const item = manifest.items[attachmentId];
  if (!item) throw notFound('Attachment');
  return publicAttachment(item);
}

export async function downloadChatAttachment(
  chatIdRaw: unknown,
  attachmentIdRaw: unknown,
  inline: boolean,
  res: ServerResponse,
  opts?: ChatFilesOptions,
): Promise<typeof STREAMED> {
  const chatId = assertChatId(chatIdRaw);
  const attachmentId = assertChatId(attachmentIdRaw, 'attachmentId');
  const storeDir = storeDirFor(chatId, opts);
  const manifest = await readManifest(storeDir);
  const item = manifest.items[attachmentId];
  if (!item) throw notFound('Attachment');

  const blobPath = join(storeDir, attachmentId);
  const st = await stat(blobPath).catch(() => null);
  if (!st || !st.isFile()) throw notFound('Attachment');

  const disposition = inline && SAFE_INLINE_MIMES.has(item.mimeType) ? 'inline' : 'attachment';
  res.writeHead(200, {
    'content-type': item.mimeType,
    'content-length': st.size,
    'content-disposition': `${disposition}; filename*=UTF-8''${encodeURIComponent(item.name)}`,
    'x-content-type-options': 'nosniff',
    'content-security-policy': "default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'; sandbox",
  });

  await pipeline(createReadStream(blobPath), res);
  return STREAMED;
}

export async function cleanupChatAttachments(target: Target, home: string, chatIdRaw: unknown, opts?: ChatFilesOptions): Promise<void> {
  const chatId = assertChatId(chatIdRaw);
  await withChatLock(chatId, async () => {
    await rm(storeDirFor(chatId, opts), { recursive: true, force: true }).catch(() => undefined);
    await defaultRemoveWorkspaceDir(target, chatFilesDir(home, chatId), opts).catch(() => undefined);
  });
}
