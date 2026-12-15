// Author: RAUSHAN KUMAR CHAUDHARY
import type { NetInterface, StaticRoute } from '@servix/types';
import { hostCmd } from '../../../host-cmd.js';
import { hostRead, hostStat, hostWrite } from '../../../host-fs.js';
import { AgentError } from '../../../http.js';
import { isV6, maskToPrefix, type ChangePlan, type IfaceSettings, type NetDriver, type NewGroup, type NewVlan, seq } from './types.js';

/**
 * ifupdown / ifupdown2 / ifupdown-ng / BusyBox (Debian, Alpine, Proxmox,
 * Devuan…): stanzas in /etc/network/interfaces and the files it sources.
 */
export const INTERFACES = '/etc/network/interfaces';
const TOP = /^\s*(iface|auto|allow-[\w-]+|mapping|source|source-directory|rename|template|no-auto-down|no-scripts)\b/;
const MANAGED = /^\s*(address|netmask|gateway|broadcast|network|dns-nameservers|mtu|(pre-|post-)?up\s+ip\s+(-[46]\s+)?(route|addr)\s+add|(pre-|post-)?down\s+ip\s+(-[46]\s+)?(route|addr)\s+del)\b/;

export interface Stanza {
  file: string;
  start: number;
  end: number;
  family: 'inet' | 'inet6';
  method: string;
  options: string[];
}

/** `iface <name> inet|inet6 <method>` stanzas in one file. Pure (tested). */
export function findStanzas(file: string, text: string, name: string): Stanza[] {
  const lines = text.split('\n');
  const out: Stanza[] = [];
  for (let i = 0; i < lines.length; i++) {
    const m = /^\s*iface\s+(\S+)\s+(inet6?)\s+(\S+)/.exec(lines[i]!);
    if (!m || m[1] !== name) continue;
    let end = i + 1;
    while (end < lines.length && !TOP.test(lines[end]!)) end++;
    // Blank lines and comments just before the next stanza belong to it.
    while (end > i + 1 && /^\s*(#.*)?$/.test(lines[end - 1]!)) end--;
    out.push({ file, start: i, end, family: m[2] as 'inet' | 'inet6', method: m[3]!, options: lines.slice(i + 1, end).map((l) => l.trim()).filter(Boolean) });
  }
  return out;
}

const opt = (s: Stanza | undefined, key: string) => (s?.options ?? []).filter((l) => new RegExp(`^${key}\\s`).test(l)).map((l) => l.slice(key.length).trim());

/** Settings from the interface's stanzas. Pure (tested). */
export function fromStanzas(inet: Stanza | undefined, inet6: Stanza | undefined): IfaceSettings {
  const mask = opt(inet, 'netmask')[0];
  // A stanza takes one `address`; further ones are added by "up ip addr add" lines.
  const extra = (s: Stanza | undefined) => (s?.options ?? []).map((l) => /^(?:post-)?up\s+ip\s+(?:-[46]\s+)?addr(?:ess)?\s+add\s+(\S+)/.exec(l)?.[1]).filter((a): a is string => !!a);
  const v4 = [...opt(inet, 'address').map((a) => (a.includes('/') ? a : `${a}/${mask ? maskToPrefix(mask) : 24}`)), ...extra(inet)];
  const mask6 = opt(inet6, 'netmask')[0];
  const v6 = [...opt(inet6, 'address'), ...opt(inet, 'address').filter(isV6)].map((a) => (a.includes('/') ? a : `${a}/${mask6 ?? 64}`)).concat(extra(inet6), extra(inet).filter(isV6));
  const routes = (inet?.options ?? [])
    .map((l) => /^(?:post-)?up\s+ip\s+(?:-4\s+)?route\s+add\s+(\S+)\s+via\s+(\S+)(?:.*\bmetric\s+(\d+))?/.exec(l))
    .filter((m): m is RegExpExecArray => !!m)
    .map((m): StaticRoute => ({ to: m[1]!, via: m[2]!, metric: m[3] ? Number(m[3]) : null }));
  const mtu = Number(opt(inet, 'mtu')[0]);
  const m6 = inet6?.method;
  return {
    ipv4: { method: inet?.method === 'dhcp' ? 'dhcp' : inet?.method === 'static' ? 'static' : inet ? 'disabled' : 'unknown', addresses: v4.filter((a) => !isV6(a)), gateway: opt(inet, 'gateway')[0] ?? null },
    ipv6: { method: m6 === 'dhcp' ? 'dhcp' : m6 === 'static' ? 'static' : m6 === 'manual' ? 'disabled' : 'auto', addresses: v6 },
    dns: opt(inet, 'dns-nameservers').flatMap((v) => v.split(/\s+/)),
    mtu: Number.isFinite(mtu) && mtu > 0 ? mtu : null,
    routes,
  };
}

/** New stanza lines for the settings, keeping options Servix doesn't manage. Pure (tested). */
export function renderStanzas(name: string, s: IfaceSettings, keep4: string[], keep6: string[] | null): string[] {
  const out = [`iface ${name} inet ${s.ipv4.method === 'dhcp' ? 'dhcp' : s.ipv4.method === 'static' ? 'static' : 'manual'}`];
  const add = (l: string) => out.push(`    ${l}`);
  keep4.filter((l) => !MANAGED.test(l)).forEach(add);
  // ifupdown uses one `address` per stanza (a second line replaces or is ignored): the others are added when the link comes up.
  const more = (list: string[], fam: string) =>
    list.slice(1).forEach((a) => {
      add(`up ip ${fam} addr add ${a} dev ${name}`);
      add(`down ip ${fam} addr del ${a} dev ${name}`);
    });
  if (s.ipv4.method === 'static') {
    add(`address ${s.ipv4.addresses[0]}`);
    if (s.ipv4.gateway) add(`gateway ${s.ipv4.gateway}`);
    more(s.ipv4.addresses, '-4');
  }
  if (s.dns.length) add(`dns-nameservers ${s.dns.join(' ')}`);
  if (s.mtu) add(`mtu ${s.mtu}`);
  for (const r of s.routes) {
    const spec = `${r.to} via ${r.via}${r.metric != null ? ` metric ${r.metric}` : ''} dev ${name}`;
    add(`up ip route add ${spec}`);
    add(`down ip route del ${spec}`);
  }
  const m6 = s.ipv6.method;
  // "disabled" has no inet6 stanza (the disable_ipv6 sysctl does the rest); "auto" keeps one only if there was one.
  if (m6 === 'static' || m6 === 'dhcp' || (m6 === 'auto' && keep6)) {
    out.push('', `iface ${name} inet6 ${m6}`);
    (keep6 ?? []).filter((l) => !MANAGED.test(l)).forEach(add);
    if (m6 === 'static') {
      add(`address ${s.ipv6.addresses[0]}`);
      more(s.ipv6.addresses, '-6');
    }
  }
  return out;
}

/** /etc/network/interfaces and every file it sources. */
async function interfaceFiles(): Promise<string[]> {
  const files = [INTERFACES];
  for (let i = 0; i < files.length && i < 64; i++) {
    const text = (await hostRead(files[i]!)) ?? '';
    for (const m of text.matchAll(/^\s*source(-directory)?\s+(\S+)/gm)) {
      const pat = m[2]!.startsWith('/') ? m[2]! : `/etc/network/${m[2]!}`;
      const script = m[1] ? 'for f in "$1"/*; do case "${f##*/}" in *[!A-Za-z0-9_-]*) ;; *) [ -f "$f" ] && echo "$f";; esac; done' : 'for f in $1; do [ -f "$f" ] && echo "$f"; done';
      const r = await hostCmd(['sh', '-c', script, 'sh', pat]);
      for (const f of r.out.split('\n').filter(Boolean)) if (!files.includes(f)) files.push(f);
    }
  }
  return files;
}

async function stanzasFor(name: string) {
  const all: { stanzas: Stanza[]; text: string; file: string }[] = [];
  for (const file of await interfaceFiles()) {
    const text = (await hostRead(file)) ?? '';
    all.push({ file, text, stanzas: findStanzas(file, text, name) });
  }
  const stanzas = all.flatMap((a) => a.stanzas);
  return { all, inet: stanzas.find((s) => s.family === 'inet'), inet6: stanzas.find((s) => s.family === 'inet6') };
}

/** Put `lines` where the stanzas were (or at the end), and make sure the interface comes up at boot. Pure (tested). */
export function replaceStanzas(text: string, name: string, stanzas: Stanza[], lines: string[]): string {
  const src = text.split('\n');
  const sorted = [...stanzas].sort((a, b) => b.start - a.start);
  const at = sorted.length ? sorted[sorted.length - 1]!.start : -1;
  for (const s of sorted) src.splice(s.start, s.end - s.start);
  const hasAuto = src.some((l) => new RegExp(`^\\s*(auto|allow-hotplug)\\s+(.*\\s)?${name.replace(/\./g, '\\.')}(\\s|$)`).test(l));
  const block = [...(hasAuto ? [] : [`auto ${name}`]), ...lines];
  if (at < 0) {
    while (src.length && src[src.length - 1] === '') src.pop();
    src.push('', ...block, '');
  } else src.splice(at, 0, ...block);
  return src.join('\n');
}

/**
 * Take the link down and up again, whatever the old method was (the new file no longer describes it).
 * The DHCP clients are matched as "[d]hclient": written plainly, the pattern would also match the shell
 * running this very line (its command line contains the pattern and the interface name) and kill it.
 */
const cycle = (name: string) => `ifdown -f ${name} 2>/dev/null; pkill -f "[d]hclient.* ${name}( |$)" 2>/dev/null; pkill -f "[u]dhcpc.* ${name}( |$)" 2>/dev/null; pkill -f "[d]hcpcd.* ${name}( |$)" 2>/dev/null; ip -4 addr flush dev ${name} 2>/dev/null; ip -6 addr flush dev ${name} scope global 2>/dev/null; ifup -f ${name}`;

export const ifupdownDriver: NetDriver = {
  name: 'ifupdown',
  async read(iface: NetInterface) {
    const { inet, inet6 } = await stanzasFor(iface.name);
    if (!inet && !inet6) return null;
    return { ...fromStanzas(inet, inet6), source: (inet ?? inet6)!.file };
  },
  async write(iface, s): Promise<ChangePlan> {
    const { all, inet, inet6 } = await stanzasFor(iface.name);
    const file = (inet ?? inet6)?.file ?? INTERFACES;
    const lines = renderStanzas(iface.name, s, inet?.options ?? [], inet6?.options ?? null);
    const touched = [...new Set([file, ...[inet, inet6].filter((x): x is Stanza => !!x).map((x) => x.file)])];
    return {
      files: touched,
      run: async () => {
        for (const f of touched) {
          const a = all.find((x) => x.file === f) ?? { text: '', stanzas: [] };
          const mine = a.stanzas.filter((x) => x === inet || x === inet6);
          if (f === file) await hostWrite(f, replaceStanzas(a.text, iface.name, mine, lines));
          else await hostWrite(f, replaceStanzas(a.text, iface.name, mine, []).replace(new RegExp(`^auto ${iface.name.replace(/\./g, '\\.')}\\n`, 'm'), ''));
        }
      },
      apply: cycle(iface.name),
    };
  },
  async addVlan(v: NewVlan): Promise<ChangePlan> {
    const lines = renderStanzas(v.name, v.settings, [`vlan-raw-device ${v.parent}`], null);
    return {
      files: [INTERFACES],
      run: async () => void (await hostWrite(INTERFACES, replaceStanzas((await hostRead(INTERFACES)) ?? '', v.name, [], lines))),
      apply: `ifup ${v.name}`,
      revert: `ip link delete ${v.name} 2>/dev/null || true`,
    };
  },
  async addGroup(g: NewGroup): Promise<ChangePlan> {
    // The hook scripts that build the link come with their own package.
    const hook = g.kind === 'bridge' ? 'bridge' : 'ifenslave';
    const ng = (await hostCmd(['sh', '-c', 'ifup --version 2>&1 | grep -qi ifupdown-ng || command -v ifquery >/dev/null && ifquery --version 2>&1 | grep -qiE "ifupdown2|ifupdown-ng"'])).code === 0;
    if (!ng && !(await hostStat(`/etc/network/if-pre-up.d/${hook}`))) throw new AgentError(422, 'TOOL_MISSING', g.kind === 'bridge' ? 'Bridges need the bridge-utils package (Alpine: bridge) on this server — install it on the Packages page first' : 'Bonds need the ifenslave package (Alpine: bonding) on this server — install it on the Packages page first');
    const own = g.kind === 'bridge' ? [`bridge-ports ${g.ports.join(' ') || 'none'}`, `bridge-stp ${g.stp ? 'on' : 'off'}`, ...(g.stp ? [] : ['bridge-fd 0'])] : [`bond-slaves ${g.ports.join(' ')}`, `bond-mode ${g.mode}`, 'bond-miimon 100'];
    const lines = renderStanzas(g.name, g.settings, own, null);
    const ports = await Promise.all(g.ports.map(async (name) => ({ name, ...(await stanzasFor(name)) })));
    const texts = new Map<string, string>();
    for (const p of ports) for (const a of p.all) texts.set(a.file, a.text);
    if (!texts.has(INTERFACES)) texts.set(INTERFACES, (await hostRead(INTERFACES)) ?? '');
    return {
      files: [...texts.keys()],
      run: async () => {
        // Each port becomes "manual": it is only brought up, its addresses now belong to the group.
        for (const p of ports) {
          const mine = [p.inet, p.inet6].filter((x): x is Stanza => !!x);
          const file = mine[0]?.file ?? INTERFACES;
          for (const f of new Set([file, ...mine.map((x) => x.file)])) {
            const text = texts.get(f) ?? '';
            // Stanzas are found again in the text as it is now: an earlier port may have moved the lines.
            texts.set(f, replaceStanzas(text, p.name, findStanzas(f, text, p.name), f === file ? [`iface ${p.name} inet manual`] : []));
          }
        }
        texts.set(INTERFACES, replaceStanzas(texts.get(INTERFACES)!, g.name, [], lines));
        for (const [f, text] of texts) await hostWrite(f, text);
      },
      apply: seq(g.ports.map((p) => `ifdown -f ${p} 2>/dev/null; pkill -f "[d]hclient.* ${p}( |$)" 2>/dev/null; pkill -f "[u]dhcpc.* ${p}( |$)" 2>/dev/null; ip addr flush dev ${p} scope global 2>/dev/null`), `ifup ${g.name}`),
      revert: seq(`ifdown -f ${g.name} 2>/dev/null`, `ip link delete ${g.name} 2>/dev/null`, g.ports.map((p) => `ifup -f ${p}`), 'true'),
    };
  },
  async remove(iface): Promise<ChangePlan> {
    const { all, inet, inet6 } = await stanzasFor(iface.name);
    const mine = [inet, inet6].filter((x): x is Stanza => !!x);
    if (!mine.length || !(iface.kind === 'vlan' || mine.some((s) => s.options.some((o) => /^(vlan-raw-device|vlan_raw_device|bridge[-_]ports|bond-slaves)\s/.test(o))))) throw new AgentError(422, 'UNSUPPORTED', `${iface.name} is not a VLAN, bridge or bond defined in ${INTERFACES}`);
    const files = [...new Set(mine.map((s) => s.file))];
    const ports = mine.flatMap((s) => s.options.filter((o) => /^(bridge[-_]ports|bond-slaves)\s/.test(o)).flatMap((o) => o.split(/\s+/).slice(1))).filter((p) => /^[A-Za-z0-9_.-]{1,15}$/.test(p) && p !== 'none');
    return {
      files,
      run: async () => {
        for (const f of files) {
          const a = all.find((x) => x.file === f)!;
          const text = replaceStanzas(a.text, iface.name, a.stanzas, []).replace(new RegExp(`^(auto|allow-hotplug) ${iface.name.replace(/\./g, '\\.')}\\s*\\n`, 'gm'), '');
          await hostWrite(f, text);
        }
      },
      // A bond takes its ports down with it; they stay in the file as "manual" and are brought up again.
      apply: seq(`ifdown -f ${iface.name} 2>/dev/null`, `ip link delete ${iface.name} 2>/dev/null`, ports.map((p) => `ip link set ${p} up 2>/dev/null`), 'true'),
      revert: `ifup ${iface.name}`,
    };
  },
};

export const ifupdownPresent = async () => !!(await hostStat(INTERFACES)) && (await hostCmd(['sh', '-c', 'command -v ifup'])).code === 0;
