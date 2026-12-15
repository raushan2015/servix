// Author: RAUSHAN KUMAR CHAUDHARY
import { createHash, randomBytes } from 'node:crypto';
import { posix } from 'node:path';
import type {
  AutomationCategory,
  AutomationLanguage,
  AutomationLifecycleState,
  AutomationPolicy,
  AutomationTrigger,
  AutomationVersion,
} from '@servix/types';
import { bad } from '../../http.js';
import { defaultHostOps, type AutomationHostOps } from './fs-ops.js';

export const MANIFEST_SCHEMA_VERSION = 1;

export interface StoredAutomationVersion extends Omit<AutomationVersion, 'source'> {
  sourcePath: string;
}

export interface StoredAutomation {
  id: string;
  name: string;
  description: string;
  category: AutomationCategory;
  tags: string[];
  language: AutomationLanguage;
  interpreter: string;
  state: Exclude<AutomationLifecycleState, 'draft'>;
  enabled: boolean;
  legacyJob: boolean;
  trigger: AutomationTrigger;
  policy: AutomationPolicy;
  currentVersionId: string;
  publishedVersion: number;
  versions: StoredAutomationVersion[];
  createdAt: string;
  updatedAt: string;
}

export interface AutomationManifest {
  schemaVersion: number;
  updatedAt: string;
  automations: StoredAutomation[];
}

const ID_RE = /^[a-z0-9][a-z0-9_-]{3,47}$/;
const VERSION_ID_RE = /^v[0-9]+-[a-f0-9]{6,16}$/;
const RUN_ID_RE = /^[a-z0-9][a-z0-9_-]{4,63}$/;
const OS_USER_RE = /^[a-z_][a-z0-9_-]{0,31}$/;

const LANGUAGE_EXT: Record<AutomationLanguage, string> = {
  sh: 'sh',
  bash: 'sh',
  python3: 'py',
  node: 'mjs',
};

export function newAutomationId(): string {
  return randomBytes(6).toString('hex');
}

export function newVersionId(version: number, sourceHash: string): string {
  return `v${version}-${sourceHash.slice(0, 8)}`;
}

export function sha256(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

export function assertSafeAutomationId(id: string): string {
  if (!ID_RE.test(id)) throw bad('INVALID_INPUT', 'Invalid automation identifier');
  return id;
}

export function assertSafeVersionId(versionId: string): string {
  if (!VERSION_ID_RE.test(versionId)) throw bad('INVALID_INPUT', 'Invalid version identifier');
  return versionId;
}

export function assertSafeRunId(runId: string): string {
  if (!RUN_ID_RE.test(runId)) throw bad('INVALID_INPUT', 'Invalid run identifier');
  return runId;
}

export function assertSafeOsUser(user: string): string {
  if (!OS_USER_RE.test(user)) throw bad('INVALID_INPUT', 'Invalid Linux user name');
  return user;
}

/**
 * Ensures a resolved target path stays strictly inside `baseDir` with no traversal.
 */
export function assertWithinBase(baseDir: string, targetPath: string): string {
  const base = posix.resolve(baseDir);
  const resolved = posix.resolve(base, targetPath);
  if (resolved !== base && !resolved.startsWith(`${base}/`)) {
    throw bad('INVALID_PATH', 'Path escapes the automation storage root');
  }
  return resolved;
}

export function manifestPath(ops: AutomationHostOps = defaultHostOps): string {
  return assertWithinBase(ops.baseDir, 'manifest.json');
}

export function versionFilePath(
  automationId: string,
  versionId: string,
  language: AutomationLanguage,
  ops: AutomationHostOps = defaultHostOps,
): string {
  const id = assertSafeAutomationId(automationId);
  const vid = assertSafeVersionId(versionId);
  const ext = LANGUAGE_EXT[language];
  return assertWithinBase(ops.baseDir, `scripts/${id}/versions/${vid}.${ext}`);
}

export function runDirPath(automationId: string, ops: AutomationHostOps = defaultHostOps): string {
  const id = assertSafeAutomationId(automationId);
  return assertWithinBase(ops.baseDir, `runs/${id}`);
}

export function runMetaPath(automationId: string, runId: string, ops: AutomationHostOps = defaultHostOps): string {
  const id = assertSafeAutomationId(automationId);
  const rid = assertSafeRunId(runId);
  return assertWithinBase(ops.baseDir, `runs/${id}/${rid}.json`);
}

export function runLogPath(automationId: string, runId: string, ops: AutomationHostOps = defaultHostOps): string {
  const id = assertSafeAutomationId(automationId);
  const rid = assertSafeRunId(runId);
  return assertWithinBase(ops.baseDir, `runs/${id}/${rid}.log`);
}

export function eventsDirPath(ops: AutomationHostOps = defaultHostOps): string {
  return assertWithinBase(ops.baseDir, 'events');
}

export function secretsDirPath(ops: AutomationHostOps = defaultHostOps): string {
  return assertWithinBase(ops.baseDir, 'secrets');
}

/**
 * Initializes the host storage layout with least-privilege permissions:
 * - Root + scripts dirs are `0711` (traverse-only for unprivileged run-as users; no directory listing).
 * - Sensitive dirs (`runs`, `locks`, `state`, `events`, `secrets`) are strictly `0700` root-only.
 */
export async function ensureAutomationLayout(ops: AutomationHostOps = defaultHostOps): Promise<void> {
  const script = [
    'set -e',
    'B="$1"',
    'mkdir -p "$B/scripts" "$B/runs" "$B/locks" "$B/state" "$B/events" "$B/secrets"',
    'chmod 711 "$B" "$B/scripts"',
    'chmod 700 "$B/runs" "$B/locks" "$B/state" "$B/events" "$B/secrets"',
  ].join('; ');
  await ops.cmdOk(['sh', '-c', script, 'sh', ops.baseDir]);
}

/**
 * Verifies a path under `baseDir` is not a symbolic link escaping `baseDir`.
 */
export async function assertNoSymlinkEscape(path: string, ops: AutomationHostOps = defaultHostOps): Promise<void> {
  assertWithinBase(ops.baseDir, path);
  const r = await ops.cmd([
    'sh',
    '-c',
    'if [ -L "$1" ]; then exit 2; fi; d=$(dirname "$1"); while [ "$d" != "/" ] && [ "$d" != "." ]; do if [ -L "$d" ]; then exit 2; fi; [ "$d" = "$2" ] && break; d=$(dirname "$d"); done; exit 0',
    'sh',
    path,
    posix.resolve(ops.baseDir),
  ]);
  if (r.code !== 0) throw bad('INVALID_PATH', 'Symbolic links are not allowed inside the automation store');
}

export async function readManifest(ops: AutomationHostOps = defaultHostOps): Promise<AutomationManifest> {
  const raw = await ops.read(manifestPath(ops));
  if (!raw) {
    return { schemaVersion: MANIFEST_SCHEMA_VERSION, updatedAt: new Date().toISOString(), automations: [] };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw bad('CORRUPT_MANIFEST', 'Automation manifest is corrupted and could not be parsed');
  }
  const m = parsed as Partial<AutomationManifest>;
  if (typeof m.schemaVersion === 'number' && m.schemaVersion > MANIFEST_SCHEMA_VERSION) {
    throw bad(
      'INCOMPATIBLE_MANIFEST',
      `Automation manifest schema v${m.schemaVersion} is newer than this Servix version (supports up to v${MANIFEST_SCHEMA_VERSION})`,
    );
  }
  const automations = Array.isArray(m.automations)
    ? m.automations.filter((a): a is StoredAutomation => Boolean(a && typeof a.id === 'string' && ID_RE.test(a.id)))
    : [];
  return {
    schemaVersion: MANIFEST_SCHEMA_VERSION,
    updatedAt: typeof m.updatedAt === 'string' ? m.updatedAt : new Date().toISOString(),
    automations,
  };
}

export async function writeManifest(manifest: AutomationManifest, ops: AutomationHostOps = defaultHostOps): Promise<void> {
  await ensureAutomationLayout(ops);
  const path = manifestPath(ops);
  await assertNoSymlinkEscape(path, ops);
  const payload: AutomationManifest = {
    schemaVersion: MANIFEST_SCHEMA_VERSION,
    updatedAt: new Date().toISOString(),
    automations: manifest.automations,
  };
  await ops.write(path, `${JSON.stringify(payload, null, 2)}\n`, '600');
}

/**
 * Stages an immutable script version on disk and returns its version descriptor.
 * Never overwrites an existing version with different content.
 */
export async function stageImmutableVersion(
  input: {
    automationId: string;
    version: number;
    language: AutomationLanguage;
    interpreter: string;
    source: string;
    runAs: string;
    authoredBy: string | null;
    authoredByName: string | null;
    note: string;
  },
  ops: AutomationHostOps = defaultHostOps,
): Promise<StoredAutomationVersion> {
  await ensureAutomationLayout(ops);
  const id = assertSafeAutomationId(input.automationId);
  const runAs = assertSafeOsUser(input.runAs);
  const sourceHash = sha256(input.source);
  const versionId = newVersionId(input.version, sourceHash);
  const target = versionFilePath(id, versionId, input.language, ops);
  const versionsDir = assertWithinBase(ops.baseDir, `scripts/${id}/versions`);
  const scriptDir = assertWithinBase(ops.baseDir, `scripts/${id}`);

  await ops.cmdOk([
    'sh',
    '-c',
    'set -e; mkdir -p "$1"; chmod 711 "$2" "$1"',
    'sh',
    versionsDir,
    scriptDir,
  ]);
  await assertNoSymlinkEscape(target, ops);

  const existing = await ops.read(target);
  if (existing !== null && sha256(existing) !== sourceHash) {
    throw bad('VERSION_CONFLICT', `Immutable version ${versionId} already exists with different content`);
  }
  if (existing === null) {
    const normalized = input.source.endsWith('\n') ? input.source : `${input.source}\n`;
    // Readable by root and the configured runAs group (or world-read under 0711 dirs if group lookup fails); never writable by runAs.
    await ops.write(target, normalized, runAs === 'root' ? '600' : '640');
    if (runAs !== 'root') {
      await ops.cmd([
        'sh',
        '-c',
        'g=$(id -gn "$1" 2>/dev/null || true); if [ -n "$g" ]; then chgrp "$g" "$2" 2>/dev/null && chmod 640 "$2" || chmod 644 "$2"; else chmod 644 "$2"; fi',
        'sh',
        runAs,
        target,
      ]);
    }
  }

  const descriptor: StoredAutomationVersion = {
    id: versionId,
    version: input.version,
    automationId: id,
    language: input.language,
    interpreter: input.interpreter,
    sourceHash,
    sourcePath: target,
    authoredBy: input.authoredBy,
    authoredByName: input.authoredByName,
    publishedAt: new Date().toISOString(),
    note: input.note,
  };

  // Write pointer for troubleshooting and crash-safe lookup.
  const currentPtr = assertWithinBase(ops.baseDir, `scripts/${id}/current.json`);
  await ops.write(currentPtr, `${JSON.stringify(descriptor, null, 2)}\n`, '600');
  return descriptor;
}

export async function readVersionSource(
  automationId: string,
  version: StoredAutomationVersion,
  ops: AutomationHostOps = defaultHostOps,
): Promise<string | null> {
  assertSafeAutomationId(automationId);
  assertSafeVersionId(version.id);
  const path = assertWithinBase(ops.baseDir, version.sourcePath);
  await assertNoSymlinkEscape(path, ops);
  return ops.read(path);
}

export async function deleteAutomationFiles(automationId: string, ops: AutomationHostOps = defaultHostOps): Promise<void> {
  const id = assertSafeAutomationId(automationId);
  const scriptDir = assertWithinBase(ops.baseDir, `scripts/${id}`);
  const runDir = assertWithinBase(ops.baseDir, `runs/${id}`);
  const lockFile = assertWithinBase(ops.baseDir, `locks/${id}.lock`);
  const lockDir = assertWithinBase(ops.baseDir, `locks/${id}.d`);
  await ops.cmd(['rm', '-rf', '--', scriptDir, runDir, lockFile, lockDir]);
}
