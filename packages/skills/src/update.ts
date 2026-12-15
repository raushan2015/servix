// Author: RAUSHAN KUMAR CHAUDHARY
import { cpSync, createReadStream, createWriteStream, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import { createGunzip } from 'node:zlib';
import { extract } from 'tar-stream';
import { loadSource, skillsChanged, skillUpdatesDir, sourceRoot, SOURCES, type SkillEntry } from './catalog.js';

const MAX_ARCHIVE_ENTRIES = 100_000;
const MAX_UNCOMPRESSED_BYTES = 1024 * 1024 * 1024;

/**
 * Extracts a gzipped tar archive into `destDir` using Node streams so no external `tar` process is needed.
 * Enforces path containment, skips symlinks/special entries, and caps entry count and uncompressed bytes.
 */
export function extractTarGz(archivePath: string, destDir: string): Promise<void> {
  mkdirSync(destDir, { recursive: true });
  const root = resolve(destDir);
  const rootPrefix = root.endsWith(sep) ? root : root + sep;

  return new Promise((done, reject) => {
    let settled = false;
    let entries = 0;
    let totalBytes = 0;

    const readStream = createReadStream(archivePath);
    const gunzip = createGunzip();
    const extractor = extract();

    const fail = (err: unknown) => {
      if (settled) return;
      settled = true;
      readStream.destroy();
      gunzip.destroy();
      extractor.destroy();
      reject(err instanceof Error ? err : new Error(String(err)));
    };

    readStream.on('error', fail);
    gunzip.on('error', fail);
    // Persistent listener ensures late streamx teardown errors never go unhandled.
    extractor.on('error', fail);
    extractor.on('finish', () => {
      if (settled) return;
      settled = true;
      done();
    });

    extractor.on('entry', (header, stream, next) => {
      stream.on('error', fail);
      if (settled) {
        stream.resume();
        next();
        return;
      }

      entries += 1;
      if (entries > MAX_ARCHIVE_ENTRIES) {
        stream.resume();
        fail(new Error('Too many entries in archive'));
        next();
        return;
      }

      const rel = header.name.replace(/\\/g, '/').replace(/^(\.\/|\/)+/, '');
      if (!rel || rel === '.') {
        stream.resume();
        next();
        return;
      }
      if (rel.includes('\0') || rel.split('/').includes('..')) {
        stream.resume();
        fail(new Error('Unsafe path in archive'));
        next();
        return;
      }

      const fullPath = resolve(root, rel);
      if (fullPath !== root && !fullPath.startsWith(rootPrefix)) {
        stream.resume();
        fail(new Error('Unsafe path in archive'));
        next();
        return;
      }

      if (header.type === 'directory') {
        try {
          mkdirSync(fullPath, { recursive: true });
          stream.resume();
          next();
        } catch (err) {
          stream.resume();
          fail(err);
          next();
        }
        return;
      }

      if (header.type !== 'file' && header.type !== 'contiguous-file') {
        stream.resume();
        next();
        return;
      }

      try {
        mkdirSync(dirname(fullPath), { recursive: true });
      } catch (err) {
        stream.resume();
        fail(err);
        next();
        return;
      }

      const mode = header.mode && (header.mode & 0o111) !== 0 ? 0o755 : 0o644;
      const out = createWriteStream(fullPath, { mode });
      let entryDone = false;
      const completeEntry = (err?: unknown) => {
        if (entryDone) return;
        entryDone = true;
        if (err) {
          out.destroy();
          stream.resume();
          fail(err);
          next();
          return;
        }
        next();
      };

      stream.on('data', (chunk: unknown) => {
        totalBytes += Buffer.isBuffer(chunk) ? chunk.length : Buffer.byteLength(String(chunk));
        if (totalBytes > MAX_UNCOMPRESSED_BYTES) {
          completeEntry(new Error('Archive exceeds maximum uncompressed size'));
        }
      });
      out.on('error', completeEntry);
      out.on('finish', () => completeEntry());
      stream.pipe(out);
    });

    readStream.pipe(gunzip).pipe(extractor);
  });
}

/**
 * Updating a source of the library from the place it is published (Knowledge › Skills › Update).
 * The copy that ships with Servix stays as it is; the newer one is put beside the data, checked
 * before it is used, and read from then on by every process (catalog.ts sourceRoot).
 */
export interface SkillSourceRepo {
  id: SkillEntry['source'];
  /** owner/name on GitHub. */
  repo: string;
  branch: string;
}

export const SKILL_REPOS: SkillSourceRepo[] = [
  { id: 'hermes-agent', repo: 'NousResearch/hermes-agent', branch: 'main' },
  { id: 'archify', repo: 'tt-a1i/archify', branch: 'main' },
];

/** The commit a source's copy in use was taken from, as its SOURCE.md records it. */
export function sourceCommit(id: SkillEntry['source']): { commit: string; date: string | null; updated: boolean } {
  const root = sourceRoot(id);
  const about = readFileSync(join(root, 'SOURCE.md'), 'utf8');
  const m = /at commit `([0-9a-f]{7,40})`(?: \(([^)]+)\))?/.exec(about);
  return { commit: m?.[1] ?? '', date: m?.[2] ?? null, updated: root.startsWith(skillUpdatesDir()) };
}

const MAX_BYTES = 300 * 1024 * 1024;
const MAX_FILES = 20_000;

/** Every file under a folder; a symbolic link anywhere is refused (it could point out of the library). */
function files(dir: string, out: string[] = []): string[] {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isSymbolicLink()) throw new Error(`${p} is a symbolic link`);
    if (e.isDirectory()) files(p, out);
    else if (e.isFile()) out.push(p);
    if (out.length > MAX_FILES) throw new Error('too many files');
  }
  return out;
}

/** Not copied from a repository: what a published skill does not carry (tests, lock files, build tools). */
const LEFT_OUT = /(^|\/)(node_modules|test|tests|\.git|index-cache)(\/|$)|(^|\/)package-lock\.json$|(^|\/)scripts\/generate-[^/]+\.mjs$/;
const copy = (from: string, to: string) => cpSync(from, to, { recursive: true, filter: (src) => !LEFT_OUT.test(src.slice(from.length)) && !lstatSync(src).isSymbolicLink() });

/**
 * Builds a source's folder in `dest` from a checkout of its repository — the same parts the
 * import scripts take (scripts/import-*.mjs) — with a SOURCE.md that says where it came from.
 */
export function assembleSource(id: SkillEntry['source'], repoDir: string, dest: string, from: { repo: string; commit: string; date: string }): void {
  rmSync(dest, { recursive: true, force: true });
  mkdirSync(dest, { recursive: true });
  if (id === 'hermes-agent') {
    copy(join(repoDir, 'skills'), join(dest, 'skills'));
    copy(join(repoDir, 'optional-skills'), join(dest, 'optional-skills'));
    const meet = join(repoDir, 'plugins/google_meet/SKILL.md');
    if (existsSync(meet)) cpSync(meet, join(dest, 'plugins/google_meet/SKILL.md'));
  } else {
    // The skill's own folder of the repository, as its release zip holds it.
    copy(join(repoDir, 'archify'), join(dest, 'skills/creative/archify'));
  }
  cpSync(join(repoDir, 'LICENSE'), join(dest, 'LICENSE'));
  const name = SOURCES.find((s) => s.id === id)!.name;
  writeFileSync(
    join(dest, 'SOURCE.md'),
    `# ${name}\n\nImported from https://github.com/${from.repo} at commit \`${from.commit}\` (${from.date}).\n\nUpdated from Knowledge › Skills on this server; the copy that ships with Servix is unchanged.\nLicensed as the LICENSE file beside this one says; individual skills state their own license in SKILL.md.\nTECHSHAN changes nothing in these files.\n`,
  );
}

/** Whether a built folder is a library the catalog can read: how many skills it holds; throws when it is not one. */
export function checkSource(id: SkillEntry['source'], dir: string): { skills: number; broken: string[] } {
  const all = files(dir);
  const bytes = all.reduce((n, f) => n + lstatSync(f).size, 0);
  if (bytes > MAX_BYTES) throw new Error(`it is ${Math.round(bytes / 1024 / 1024)} MB, more than a skill library can be`);
  const out = new Map<string, SkillEntry & { dir: string }>();
  const broken = loadSource(SOURCES.find((s) => s.id === id)!, out, dir);
  if (!out.size) throw new Error('no skill was found in it');
  // A source that suddenly lost most of its skills is a broken download or a repository that moved, not an update.
  const before = new Map<string, SkillEntry & { dir: string }>();
  loadSource(SOURCES.find((s) => s.id === id)!, before);
  if (out.size < before.size / 2) throw new Error(`it holds ${out.size} skills where there were ${before.size}`);
  return { skills: out.size, broken };
}

/** Puts a checked folder in place as the source's copy in use; the one before it is kept until the new one is there. */
export function installSource(id: SkillEntry['source'], built: string): void {
  const dir = skillUpdatesDir();
  mkdirSync(dir, { recursive: true });
  const target = join(dir, id);
  const old = `${target}.old`;
  rmSync(old, { recursive: true, force: true });
  if (existsSync(target)) renameSync(target, old);
  try {
    // Same disk: a rename. Another disk (a temp folder elsewhere): a copy.
    try {
      renameSync(built, target);
    } catch {
      cpSync(built, target, { recursive: true });
    }
  } catch (e) {
    rmSync(target, { recursive: true, force: true });
    if (existsSync(old)) renameSync(old, target);
    throw e;
  }
  rmSync(old, { recursive: true, force: true });
  skillsChanged((path) => writeFileSync(path, `${new Date().toISOString()}\n`));
}

/** Back to the copy that ships with Servix. */
export function removeSourceUpdate(id: SkillEntry['source']): void {
  rmSync(join(skillUpdatesDir(), id), { recursive: true, force: true });
  if (existsSync(skillUpdatesDir())) skillsChanged((path) => writeFileSync(path, `${new Date().toISOString()}\n`));
}
