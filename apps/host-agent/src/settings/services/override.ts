// Author: RAUSHAN KUMAR CHAUDHARY
import { hostCmd, hostCmdOk } from '../../host-cmd.js';
import { hostRead, hostWrite } from '../../host-fs.js';
import { AgentError, bad } from '../../http.js';
import { initSystem } from './init.js';
import { findService, forgetServices } from './list.js';

const pathOf = (unit: string) => `/etc/systemd/system/${unit}.d/override.conf`;

/** Lines a drop-in may hold: [Section], Key=value, comments, blanks (and "\" continuations). Pure (tested). */
export function checkOverride(text: string): string | null {
  let section = false;
  let cont = false;
  for (const [i, raw] of text.split('\n').entries()) {
    const l = raw.trim();
    const was = cont;
    cont = l.endsWith('\\');
    if (was || !l || l.startsWith('#') || l.startsWith(';')) continue;
    if (/^\[[A-Za-z][A-Za-z0-9-]*\]$/.test(l)) section = true;
    else if (!/^[A-Za-z][A-Za-z0-9]*\s*=/.test(l)) return `Line ${i + 1}: expected [Section] or Key=value`;
    else if (!section) return `Line ${i + 1}: settings must follow a [Section] header such as [Service]`;
  }
  return null;
}

async function systemdOnly() {
  if ((await initSystem()) !== 'systemd') throw new AgentError(422, 'UNSUPPORTED', 'Overrides are a systemd feature; edit the init script under Configuration Files instead');
}

/** The service's drop-in override (what `systemctl edit` writes). */
export async function readOverride(name: unknown): Promise<{ path: string; text: string }> {
  const s = await findService(name);
  await systemdOnly();
  const path = pathOf(s.unit);
  return { path, text: (await hostRead(path)) ?? '' };
}

/** Save (or, when empty, remove) the override, then daemon-reload. Restart applies it. */
export async function writeOverride(b: Record<string, unknown>): Promise<{ ok: true; path: string }> {
  const s = await findService(b.name);
  await systemdOnly();
  const text = typeof b.text === 'string' ? b.text.replace(/\r\n/g, '\n') : '';
  if (text.length > 64_000) throw bad('INVALID_INPUT', 'Override is too long');
  const path = pathOf(s.unit);
  if (!text.trim()) {
    await hostCmd(['rm', '-f', path]);
    await hostCmd(['rmdir', '--ignore-fail-on-non-empty', `/etc/systemd/system/${s.unit}.d`]);
  } else {
    const err = checkOverride(text);
    if (err) throw bad('INVALID_INPUT', err);
    await hostCmdOk(['mkdir', '-p', `/etc/systemd/system/${s.unit}.d`]);
    await hostWrite(path, text.endsWith('\n') ? text : `${text}\n`);
  }
  await hostCmdOk(['systemctl', 'daemon-reload'], 60_000);
  forgetServices();
  return { ok: true, path };
}
