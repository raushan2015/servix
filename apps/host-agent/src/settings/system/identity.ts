// Author: RAUSHAN KUMAR CHAUDHARY
import { hostCmd, hostCmdOk } from '../../host-cmd.js';
import { hostHasSystemd, hostRead, hostStat, hostWrite } from '../../host-fs.js';
import { bad } from '../../http.js';
import { setIdent } from '../unraid.js';

const LABEL = /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/i;
const PROMPT_FILE = '/etc/profile.d/servix-prompt.sh';

export function checkHostname(v: unknown): string {
  if (typeof v !== 'string' || !LABEL.test(v.trim())) throw bad('INVALID_HOSTNAME', 'A hostname is 1–63 letters, digits and hyphens (not at the start or end)');
  return v.trim().toLowerCase();
}

export function checkDomain(v: unknown): string {
  if (v === '' || v == null) return '';
  const d = typeof v === 'string' ? v.trim().toLowerCase().replace(/^\.+|\.+$/g, '') : '';
  if (!d || d.length > 190 || !d.split('.').every((l) => LABEL.test(l))) throw bad('INVALID_DOMAIN', 'A domain is dot-separated labels of letters, digits and hyphens, e.g. home.lan');
  return d;
}

export async function currentIdentity(): Promise<{ hostname: string; domain: string | null; fqdn: string }> {
  const hostname = ((await hostRead('/etc/hostname')) ?? '').trim().split('.')[0] || (await hostCmd(['hostname'])).out.trim().split('.')[0] || 'localhost';
  const f = await hostCmd(['hostname', '-f'], 5000);
  let fqdn = f.code === 0 ? f.out.trim() : '';
  if (!fqdn.includes('.')) {
    // No resolver answer: take the name from /etc/hosts.
    const hosts = (await hostRead('/etc/hosts')) ?? '';
    fqdn = hosts
      .split('\n')
      .map((l) => l.replace(/#.*/, '').trim().split(/\s+/).slice(1))
      .find((names) => names.includes(hostname))
      ?.find((n) => n.startsWith(`${hostname}.`)) ?? hostname;
  }
  const domain = fqdn.startsWith(`${hostname}.`) ? fqdn.slice(hostname.length + 1) : null;
  return { hostname, domain, fqdn };
}

/**
 * /etc/hosts: every line naming the old host now names "<fqdn> <host>"; when
 * none does, Debian's 127.0.1.1 convention is added so the name resolves.
 */
export function rewriteHosts(text: string, oldHost: string, host: string, domain: string): string {
  const names = domain ? [`${host}.${domain}`, host] : [host];
  let found = false;
  const out = text.split('\n').map((line) => {
    const [body = '', comment] = line.split(/#(.*)/s);
    const parts = body.trim().split(/\s+/);
    if (parts.length < 2 || !parts.slice(1).some((n) => n === oldHost || n.startsWith(`${oldHost}.`))) return line;
    found = true;
    const rest = parts.slice(1).filter((n) => n !== oldHost && !n.startsWith(`${oldHost}.`) && !names.includes(n));
    return `${parts[0]}\t${[...names, ...rest].join(' ')}${comment != null ? ` #${comment}` : ''}`;
  });
  if (!found) {
    while (out.length && out[out.length - 1] === '') out.pop();
    out.push(`127.0.1.1\t${names.join(' ')}`, '');
  }
  return out.join('\n');
}

async function applyHosts(oldHost: string, host: string, domain: string) {
  const text = (await hostRead('/etc/hosts')) ?? '127.0.0.1\tlocalhost\n';
  const next = rewriteHosts(text, oldHost, host, domain);
  if (next !== text) await hostWrite('/etc/hosts', next);
}

export async function setHostname(v: unknown): Promise<{ ok: true }> {
  const host = checkHostname(v);
  const cur = await currentIdentity();
  if ((await hostHasSystemd()) && (await hostCmd(['hostnamectl', 'set-hostname', host])).code === 0) {
    // hostnamectl wrote /etc/hostname and set the running name.
  } else {
    await hostWrite('/etc/hostname', `${host}\n`);
    // Arch ships no `hostname` tool unless inetutils is installed: the kernel takes the name directly.
    if ((await hostCmd(['hostname', host])).code !== 0) await hostCmdOk(['sh', '-c', 'printf %s "$1" > /proc/sys/kernel/hostname', 'sh', host]);
  }
  // Alpine (OpenRC) and Gentoo keep it in conf.d too.
  if (await hostStat('/etc/conf.d/hostname')) await hostWrite('/etc/conf.d/hostname', `hostname="${host}"\n`);
  await applyHosts(cur.hostname, host, cur.domain ?? '');
  await setIdent({ NAME: host });
  return { ok: true };
}

export async function setDomain(v: unknown): Promise<{ ok: true }> {
  const domain = checkDomain(v);
  const cur = await currentIdentity();
  await applyHosts(cur.hostname, cur.hostname, domain);
  return { ok: true };
}

/**
 * "Show hostname in terminal prompt". Off: a hook for bash login shells takes "@host" out of whatever prompt
 * the user's own files set (it runs before each prompt, so after ~/.bashrc). On: no file — the distro's prompt.
 */
export async function promptShowsHostname(): Promise<boolean> {
  const t = await hostRead(PROMPT_FILE);
  return t == null || !t.includes('__servix_prompt');
}

export async function setPromptHostname(show: unknown): Promise<{ ok: true }> {
  if (show === true) await hostCmd(['rm', '-f', PROMPT_FILE]);
  else
    await hostWrite(
      PROMPT_FILE,
      [
        '# Servix (My Server › Settings › System): "Show hostname in terminal prompt" is off.',
        'if [ -n "$BASH_VERSION" ] && [ -n "$PS1" ]; then',
        "  __servix_prompt() { PS1=${PS1//@\\\\h/}; PS1=${PS1//@\\\\H/}; }",
        '  case "$(declare -p PROMPT_COMMAND 2>/dev/null)" in',
        '    "declare -a"*) PROMPT_COMMAND+=(__servix_prompt) ;;',
        '    *) PROMPT_COMMAND="__servix_prompt${PROMPT_COMMAND:+;$PROMPT_COMMAND}" ;;',
        '  esac',
        'fi',
        '',
      ].join('\n'),
    );
  return { ok: true };
}
