// Author: RAUSHAN KUMAR CHAUDHARY
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PassThrough } from 'node:stream';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  chatFilesDir,
  claimChatAttachments,
  cleanupChatAttachments,
  collectModifiedChatAttachments,
  downloadChatAttachment,
  getChatAttachmentMeta,
  prepareChatWorkspace,
  sanitizeAttachmentName,
  stageServerFileAttachment,
  uploadChatAttachment,
  type ChatFilesOptions,
} from '../src/runtime/chat-files.js';
import type { Target } from '../src/runtime/target.js';

const dummyTarget: Target = {
  kind: 'host',
  label: 'test',
  exec: async () => ({ code: 0, output: '' }),
};

function streamReq(body: Buffer | string): IncomingMessage {
  const s = new PassThrough();
  const buf = typeof body === 'string' ? Buffer.from(body, 'utf8') : body;
  queueMicrotask(() => {
    s.end(buf);
  });
  return s as unknown as IncomingMessage;
}

describe('chat attachments in host-agent', () => {
  let root: string;
  let stateDir: string;
  let home: string;
  let opts: ChatFilesOptions;

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'servix-chat-files-'));
    stateDir = join(root, 'state');
    home = join(root, 'home');
    mkdirSync(stateDir, { recursive: true });
    mkdirSync(home, { recursive: true });
    opts = { stateDir, hostRoot: '/' };
  });

  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
  });

  it('sanitizes filenames against path traversal and preserves safe extensions', () => {
    expect(sanitizeAttachmentName('../../etc/passwd')).toBe('passwd');
    expect(sanitizeAttachmentName('C:\\Users\\alice\\diagram.png')).toBe('diagram.png');
    expect(sanitizeAttachmentName('..')).toBe('attachment');
    expect(sanitizeAttachmentName('')).toBe('attachment');
    const veryLong = `${'a'.repeat(220)}.png`;
    const sanitized = sanitizeAttachmentName(veryLong);
    expect(sanitized.length).toBeLessThanOrEqual(180);
    expect(sanitized.endsWith('.png')).toBe(true);
  });

  it('uploads, deduplicates, claims, detects modified & created files, and cleans up', async () => {
    const chatId = randomUUID();
    await prepareChatWorkspace(dummyTarget, home, chatId, opts);
    const workDir = chatFilesDir(home, chatId);
    expect(existsSync(workDir)).toBe(true);

    const pngHeader = Buffer.from('89504e470d0a1a0a', 'hex');
    const a1 = await uploadChatAttachment(streamReq(pngHeader), dummyTarget, home, chatId, 'photo.png', 'image/png', opts);
    const a2 = await uploadChatAttachment(streamReq('server { listen 80; }'), dummyTarget, home, chatId, '../../nginx.conf', 'text/plain', opts);
    const a3 = await uploadChatAttachment(streamReq(pngHeader), dummyTarget, home, chatId, 'photo.png', 'image/png', opts);

    expect(a1.name).toBe('photo.png');
    expect(a1.origin).toBe('uploaded');
    expect(a2.name).toBe('nginx.conf');
    expect(a3.name).toBe('photo-2.png');

    expect(readFileSync(join(workDir, 'nginx.conf'), 'utf8')).toBe('server { listen 80; }');

    const claimed = await claimChatAttachments(chatId, [a1.id, a2.id, a3.id], home, opts);
    expect(claimed.dir).toBe(workDir);
    expect(claimed.attachments.map((a) => a.relPath)).toEqual(['photo.png', 'nginx.conf', 'photo-2.png']);
    await expect(claimChatAttachments(chatId, [a1.id], home, opts)).rejects.toThrow(/already been sent/i);

    // No changes yet -> nothing collected.
    expect(await collectModifiedChatAttachments(dummyTarget, home, chatId, opts)).toEqual([]);

    // Agent edits nginx.conf in place and creates a new output chart + skips symlinks & hidden noise.
    writeFileSync(join(workDir, 'nginx.conf'), 'server { listen 443 ssl; }', 'utf8');
    mkdirSync(join(workDir, 'out'), { recursive: true });
    writeFileSync(join(workDir, 'out/report.pdf'), '%PDF-1.4\n', 'utf8');
    writeFileSync(join(workDir, '.hidden-scratch'), 'ignore me', 'utf8');
    symlinkSync('/etc/passwd', join(workDir, 'leak.txt'));

    const collected = await collectModifiedChatAttachments(dummyTarget, home, chatId, opts);
    expect(collected).toHaveLength(2);
    const mod = collected.find((x) => x.relPath === 'nginx.conf');
    const created = collected.find((x) => x.relPath === 'out/report.pdf');
    expect(mod).toMatchObject({ origin: 'modified', name: 'nginx.conf' });
    expect(created).toMatchObject({ origin: 'created', name: 'report.pdf', mimeType: 'application/pdf' });

    // Second collect with no new changes returns empty.
    expect(await collectModifiedChatAttachments(dummyTarget, home, chatId, opts)).toEqual([]);

    // Original uploaded blob for a2 still contains the unedited text even though workspace file changed!
    const meta2 = await getChatAttachmentMeta(chatId, a2.id, opts);
    expect(meta2.origin).toBe('uploaded');

    await cleanupChatAttachments(dummyTarget, home, chatId, opts);
    expect(existsSync(workDir)).toBe(false);
    await expect(getChatAttachmentMeta(chatId, a2.id, opts)).rejects.toThrow(/not found/i);
  });

  it('enforces max size limit on upload', async () => {
    const chatId = randomUUID();
    await expect(
      uploadChatAttachment(streamReq(Buffer.alloc(200)), dummyTarget, home, chatId, 'big.bin', undefined, { ...opts, maxBytes: 100 }),
    ).rejects.toThrow(/up to/i);
  });

  it('stages a file from server storage and serves safe Content-Disposition headers on download', async () => {
    const chatId = randomUUID();
    const srvFile = join(root, 'vector.svg');
    writeFileSync(srvFile, '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>', 'utf8');
    const srvPng = join(root, 'snap.png');
    writeFileSync(srvPng, Buffer.from('89504e470d0a1a0a', 'hex'));

    const attSvg = await stageServerFileAttachment(dummyTarget, home, chatId, '/srv/vector.svg', {
      ...opts,
      resolveHostFile: async () => ({ path: '/srv/vector.svg', real: srvFile }),
    });
    const attPng = await stageServerFileAttachment(dummyTarget, home, chatId, '/srv/snap.png', {
      ...opts,
      resolveHostFile: async () => ({ path: '/srv/snap.png', real: srvPng }),
    });

    const srv = createServer((req, res: ServerResponse) => {
      const id = (req.url ?? '').slice(1).split('?')[0]!;
      const inline = (req.url ?? '').includes('inline=1');
      void downloadChatAttachment(chatId, id, inline, res, opts).catch(() => {
        if (!res.headersSent) res.writeHead(404).end();
      });
    });
    await new Promise<void>((r) => srv.listen(0, '127.0.0.1', () => r()));
    const addr = srv.address();
    const port = typeof addr === 'object' && addr ? addr.port : 0;

    try {
      const rSvg = await fetch(`http://127.0.0.1:${port}/${attSvg.id}?inline=1`);
      expect(rSvg.status).toBe(200);
      // SVG must never be served inline even when inline=1!
      expect(rSvg.headers.get('content-disposition')).toMatch(/^attachment;/);
      expect(rSvg.headers.get('x-content-type-options')).toBe('nosniff');

      const rPng = await fetch(`http://127.0.0.1:${port}/${attPng.id}?inline=1`);
      expect(rPng.status).toBe(200);
      expect(rPng.headers.get('content-disposition')).toMatch(/^inline;/);
    } finally {
      await new Promise<void>((r) => srv.close(() => r()));
    }
  });
});
