// Author: RAUSHAN KUMAR CHAUDHARY
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { env } from '../../env.js';
import { hostCmd } from '../../host-cmd.js';
import { bad } from '../../http.js';

const DR_FILE = () => join(env.stateDir, 'backup-dr.json');

export interface DrConfig {
  offsiteTarget: string;
  offsiteEnabled: boolean;
  /** Mirror: the off-site folder is kept identical to the backup folder, deletions included. */
  replicationEnabled: boolean;
  plan: string;
}

const NONE: DrConfig = { offsiteTarget: '', offsiteEnabled: false, replicationEnabled: false, plan: '' };
/** No quotes, shell metacharacters or line breaks: targets travel inside a shell script. */
const SAFE = 'A-Za-z0-9_@%+=,./ -';
const LOCAL = new RegExp(`^/[${SAFE}]*$`);
const RSYNC = new RegExp(`^[A-Za-z0-9._-]+@[A-Za-z0-9.-]+:[${SAFE}]*$`);
const RCLONE = new RegExp(`^[A-Za-z0-9_-]+:[${SAFE}]*$`);

/** A folder on this server (a mounted disk or share), an rsync target over SSH, or an rclone remote. */
export function targetKind(target: string): 'local' | 'rsync' | 'rclone' | null {
  return LOCAL.test(target) ? 'local' : RSYNC.test(target) ? 'rsync' : RCLONE.test(target) ? 'rclone' : null;
}

export async function drConfig(): Promise<DrConfig> {
  try {
    return { ...NONE, ...(JSON.parse(await readFile(DR_FILE(), 'utf8')) as Partial<DrConfig>) };
  } catch {
    return NONE;
  }
}

export async function saveDrConfig(v: Partial<DrConfig>): Promise<DrConfig> {
  const next = { ...(await drConfig()), ...v };
  next.offsiteTarget = next.offsiteTarget.trim();
  if (next.offsiteTarget && !targetKind(next.offsiteTarget)) throw bad('INVALID_INPUT', 'Off-site target: a folder (/mnt/usb/backups), an rsync target (user@host:/path) or an rclone remote (remote:bucket/path)');
  if (next.offsiteTarget === '/') throw bad('INVALID_INPUT', 'Choose a folder for the off-site copies');
  if ((next.offsiteEnabled || next.replicationEnabled) && !next.offsiteTarget) throw bad('INVALID_INPUT', 'Enter the off-site target first');
  // Replication is a way of copying off-site, not a second destination.
  if (next.replicationEnabled) next.offsiteEnabled = true;
  await writeFile(DR_FILE(), JSON.stringify(next, null, 2));
  return next;
}

const sq = (s: string) => `'${s.replaceAll("'", `'\\''`)}'`;
const SSH = "ssh -o BatchMode=yes -o ConnectTimeout=15 -o StrictHostKeyChecking=accept-new";

/**
 * Shell lines that send a finished archive off-site, or '' when off-site is
 * off. Copy: the new archive only. Mirror (replication): the whole backup
 * folder, deletions included. A failure exits 3, after the local backup is safe.
 */
export async function offsiteScript(file: string, destination: string): Promise<string> {
  const dr = await drConfig();
  const kind = dr.offsiteEnabled ? targetKind(dr.offsiteTarget) : null;
  if (!kind || dr.offsiteTarget === destination) return '';
  const t = dr.offsiteTarget.replace(/\/+$/, '');
  const mirror = dr.replicationEnabled;
  const run =
    kind === 'local'
      ? mirror
        ? `mkdir -p ${sq(t)} && if command -v rsync >/dev/null 2>&1; then rsync -a --delete ${sq(`${destination}/`)} ${sq(`${t}/`)}; else rm -f ${sq(t)}/*.tar.gz && cp -pf ${sq(destination)}/*.tar.gz ${sq(`${t}/`)}; fi`
        : `mkdir -p ${sq(t)} && cp -pf ${sq(file)} ${sq(`${t}/`)}`
      : kind === 'rsync'
        ? `rsync -a ${mirror ? '--delete ' : ''}-e ${sq(SSH)} ${sq(mirror ? `${destination}/` : file)} ${sq(`${t}/`)}`
        : `rclone ${mirror ? 'sync' : 'copy'} ${sq(mirror ? destination : file)} ${sq(t)}`;
  return [
    `echo "Sending off-site to ${t}${mirror ? ' (mirror)' : ''}"`,
    kind === 'local' ? '' : `command -v ${kind} >/dev/null 2>&1 || { echo "Backup written here, but the off-site copy failed: ${kind} is not installed on this server"; exit 3; }`,
    `{ ${run}; } || { echo "Backup written here, but the off-site copy failed (see above)"; exit 3; }`,
    `echo "Off-site copy finished: ${t}"`,
  ].filter(Boolean).join('\n');
}

/** POST /v1/backup/dr/test — can this server reach and write to the off-site target right now? */
export async function testOffsiteTarget(target: unknown): Promise<{ ok: boolean; message: string }> {
  const t = typeof target === 'string' ? target.trim().replace(/\/+$/, '') : '';
  const kind = targetKind(t);
  if (!kind || !t) throw bad('INVALID_INPUT', 'Off-site target: a folder, an rsync target (user@host:/path) or an rclone remote (remote:path)');
  const last = (r: { err: string; out: string }) => (r.err || r.out).trim().split('\n').pop() ?? '';
  if (kind === 'local') {
    const r = await hostCmd(['sh', '-c', 'mkdir -p "$1" && f="$1/.servix-write-test" && : > "$f" && rm -f "$f" && df -h "$1" | tail -1', 'sh', t], 20_000);
    return r.code === 0 ? { ok: true, message: `${t} is writable (${r.out.trim().split(/\s+/)[3] ?? '?'} free).` } : { ok: false, message: `${t} cannot be written: ${last(r)}` };
  }
  if ((await hostCmd(['sh', '-c', `command -v ${kind}`])).code !== 0) return { ok: false, message: `${kind} is not installed on this server (Packages & Updates).` };
  if (kind === 'rsync') {
    const [login, path] = [t.slice(0, t.indexOf(':')), t.slice(t.indexOf(':') + 1) || '.'];
    const r = await hostCmd(['ssh', '-o', 'BatchMode=yes', '-o', 'ConnectTimeout=10', '-o', 'StrictHostKeyChecking=accept-new', login, `mkdir -p ${sq(path)} && test -w ${sq(path)}`], 30_000);
    return r.code === 0 ? { ok: true, message: `${login} answers and ${path} is writable.` } : { ok: false, message: `Could not reach ${login} as root without a password (add root's SSH key there): ${last(r)}` };
  }
  // Like the other kinds, the folder is made if it is not there yet (a copy would make it anyway).
  const flags = ['--contimeout', '10s', '--timeout', '20s', '--retries', '1'];
  let r = await hostCmd(['rclone', 'mkdir', t, ...flags], 45_000);
  if (r.code === 0) r = await hostCmd(['rclone', 'lsf', t, '--max-depth', '1', ...flags], 45_000);
  return r.code === 0 ? { ok: true, message: `rclone can open and write ${t}.` } : { ok: false, message: `rclone could not open ${t}: ${last(r).replace(/^\d{4}\/\d\d\/\d\d \d\d:\d\d:\d\d \w+\s*:\s*/, '')}` };
}
