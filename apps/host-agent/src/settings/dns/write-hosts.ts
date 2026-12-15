// Author: RAUSHAN KUMAR CHAUDHARY
import { isIP } from 'node:net';
import type { HostFileEntry } from '@servix/types';
import { hostRead, hostWrite } from '../../host-fs.js';
import { bad, notFound } from '../../http.js';

const HOSTS = '/etc/hosts';
const NAME = /^(?=.{1,253}$)[A-Za-z0-9_]([A-Za-z0-9_.-]*[A-Za-z0-9])?$/;

/** One /etc/hosts line: "ip name alias… # comment". Null for blank and comment-only lines. Pure (tested). */
export function parseHostsLine(line: string): HostFileEntry | null {
  const hash = line.indexOf('#');
  const body = (hash >= 0 ? line.slice(0, hash) : line).trim();
  if (!body) return null;
  const [ip, hostname, ...aliases] = body.split(/\s+/);
  if (!ip || !hostname) return null;
  return { ip, hostname, aliases, comment: hash >= 0 ? line.slice(hash + 1).trim() : '' };
}

export function formatHostsLine(e: HostFileEntry): string {
  return `${e.ip}\t${[e.hostname, ...e.aliases].join(' ')}${e.comment ? `\t# ${e.comment}` : ''}`;
}

function checkEntry(body: Record<string, unknown>): HostFileEntry {
  const ip = typeof body.ip === 'string' ? body.ip.trim() : '';
  const hostname = typeof body.hostname === 'string' ? body.hostname.trim() : '';
  const aliases = Array.isArray(body.aliases) ? body.aliases.map((a) => (typeof a === 'string' ? a.trim() : '')).filter(Boolean) : [];
  const comment = typeof body.comment === 'string' ? body.comment.trim() : '';
  if (!isIP(ip)) throw bad('INVALID_INPUT', 'Enter a valid IPv4 or IPv6 address');
  if (!NAME.test(hostname)) throw bad('INVALID_INPUT', 'Enter a valid host name');
  if (aliases.length > 16) throw bad('INVALID_INPUT', 'Too many aliases');
  const badAlias = aliases.find((a) => !NAME.test(a));
  if (badAlias) throw bad('INVALID_INPUT', `"${badAlias}" is not a valid alias`);
  // A comment stays on its own line: no line breaks, no control characters.
  if (comment.length > 200 || /[\x00-\x1f\x7f]/.test(comment)) throw bad('INVALID_INPUT', 'The comment must be one short line');
  return { ip, hostname, aliases, comment };
}

const same = (line: string, ip: string, hostname: string) => {
  const e = parseHostsLine(line);
  return !!e && e.ip === ip && e.hostname === hostname;
};

async function readLines(): Promise<string[]> {
  const text = (await hostRead(HOSTS)) ?? '';
  const lines = text.split('\n');
  if (lines[lines.length - 1] === '') lines.pop();
  return lines;
}

const write = (lines: string[]) => hostWrite(HOSTS, `${lines.join('\n')}\n`);

/** POST /v1/dns/hosts/add — append one mapping to /etc/hosts. */
export async function addHostEntry(body: Record<string, unknown>): Promise<{ ok: true }> {
  const e = checkEntry(body);
  const lines = await readLines();
  if (lines.some((l) => same(l, e.ip, e.hostname))) throw bad('ALREADY_EXISTS', `${e.hostname} already maps to ${e.ip}`);
  await write([...lines, formatHostsLine(e)]);
  return { ok: true };
}

/** POST /v1/dns/hosts/update — rewrite one mapping in place (other lines and comments are untouched). */
export async function updateHostEntry(body: Record<string, unknown>): Promise<{ ok: true }> {
  const oldIp = typeof body.oldIp === 'string' ? body.oldIp : '';
  const oldHostname = typeof body.oldHostname === 'string' ? body.oldHostname : '';
  const e = checkEntry(body);
  const lines = await readLines();
  const at = lines.findIndex((l) => same(l, oldIp, oldHostname));
  if (at < 0) throw notFound('Host entry');
  if (lines.some((l, i) => i !== at && same(l, e.ip, e.hostname))) throw bad('ALREADY_EXISTS', `${e.hostname} already maps to ${e.ip}`);
  lines[at] = formatHostsLine(e);
  await write(lines);
  return { ok: true };
}

/** POST /v1/dns/hosts/delete — remove one mapping. */
export async function deleteHostEntry(body: Record<string, unknown>): Promise<{ ok: true }> {
  const ip = typeof body.ip === 'string' ? body.ip : '';
  const hostname = typeof body.hostname === 'string' ? body.hostname : '';
  const lines = await readLines();
  const at = lines.findIndex((l) => same(l, ip, hostname));
  if (at < 0) throw notFound('Host entry');
  lines.splice(at, 1);
  await write(lines);
  return { ok: true };
}
