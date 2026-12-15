// Author: RAUSHAN KUMAR CHAUDHARY
import type { ChatCommandPolicy, ChatCommandRisk } from '@servix/types';

/**
 * How a shell command of AI Chat is judged before it runs — by the look of the command, which is all there is
 * to go by. Three answers: it only looks at the server (read), it changes something that can be put back
 * (change), or it cannot be undone or may cut the server off (irreversible). A command that cannot be read
 * with confidence counts as the more serious of what it might be: asking once too often costs a click,
 * the other mistake costs data.
 */

/** Cannot be undone, or takes the server (or the way to it) away. Looked for anywhere in the command, so what is wrapped in `sh -c "…"` or follows a `;` is seen too. */
const IRREVERSIBLE: RegExp[] = [
  // Deleting files.
  /(^|[\s;&|(`"'])(rm|rmdir|unlink|shred|truncate)\s/,
  /\bfind\b[^|;&]*\s-(delete|exec\s+rm)\b/,
  /\bgit\s+(clean\s+-\w*f|reset\s+--hard|push\s+[^|;&]*(--force|-f\b)|branch\s+-D)\b/,
  // Disks, partitions, filesystems, volumes.
  /\b(mkfs(\.\w+)?|wipefs|blkdiscard|mkswap|sgdisk|sfdisk|cfdisk)\b/,
  /\b(fdisk|parted)\b(?![^|;&]*\s(-l|--list|print)\b)/,
  /\bdd\b[^|;&]*\bof=/,
  /\bcryptsetup\s+(luksFormat|erase|luksRemoveKey|luksKillSlot|reencrypt)\b/i,
  /\b(lvremove|vgremove|pvremove|lvreduce)\b/,
  /\b(zfs|zpool)\s+(destroy|labelclear|rollback)\b/,
  /\bbtrfs\s+(subvolume\s+delete|device\s+(remove|delete)|check\s+--repair)\b/,
  /\bmdadm\b[^|;&]*(--stop|--remove|--zero-superblock|--fail)\b/,
  />\s*\/dev\/(sd|nvme|vd|hd|mmcblk|md|dm-|mapper\/)/,
  // Containers, images, volumes and virtual machines that are gone afterwards.
  /\b(docker|podman)\s+(rm|rmi)\b/,
  /\b(docker|podman)\s+(system|volume|image|container|network|builder|buildx)\s+(rm|remove|prune)\b/,
  /\b(docker|podman)[\s-]compose\b[^|;&]*\s(down\b[^|;&]*(\s-v\b|--volumes|--rmi)|rm\b)/,
  /\b(docker|podman)\s+(stack\s+rm|swarm\s+leave)\b/,
  /\bvirsh\s+(undefine|vol-delete|vol-wipe|pool-delete|pool-undefine|snapshot-delete|net-undefine)\b/,
  /\bqemu-img\s+(commit|rebase)\b/,
  // Turning the server off, or closing the door to it.
  /(^|[\s;&|(`"'])(shutdown|reboot|poweroff|halt)(\s|$|["'])/,
  /\binit\s+[06]\b/,
  /\bsystemctl\s+(reboot|poweroff|halt|kexec|suspend|hibernate|isolate)\b/,
  /\bsystemctl\s+(stop|disable|mask)\s+[^|;&]*\b(ssh|sshd|networking|network|NetworkManager|systemd-networkd|wg-quick|tailscaled|cloudflared|servix[\w-]*)\b/,
  /\b(iptables|ip6tables)\s+[^|;&]*(-F|--flush|-X|-P\s)/,
  /\bnft\s+(flush|delete)\b/,
  /\bufw\s+(reset|disable|deny|delete|default)\b/,
  /\bfirewall-cmd\b[^|;&]*--(remove|panic-on)/,
  /\bip\s+(link\s+(set\s+\S+\s+down|del(ete)?)|addr(ess)?\s+(del|flush)|route\s+(del|flush))\b/,
  /\b(ifdown|nmcli\s+(con(nection)?\s+(down|delete)|networking\s+off))\b/,
  // People, passwords, keys.
  // As a program, not as a word in a path (/etc/passwd).
  /(^|[\s;&|(`"'])(userdel|deluser|groupdel|delgroup|passwd|chpasswd)(\s|$|["'])/,
  /\busermod\b[^|;&]*\s(-L|--lock|-e|--expiredate)\b/,
  />\s*\S*\/(authorized_keys|sudoers|shadow|passwd|fstab)\b/,
  // Software taken off the server.
  /\b(apt|apt-get|aptitude)\s+[^|;&]*\b(remove|purge|autoremove)\b/,
  /\b(dnf|yum|zypper)\s+[^|;&]*\b(remove|erase|autoremove|rm)\b/,
  /\bpacman\s+-R/,
  /\bapk\s+del\b/,
  /\bsnap\s+remove\b/,
  // Data in databases.
  /\b(drop\s+(database|table|schema|user|role)|truncate\s+table|delete\s+from)\b/i,
  /\b(dropdb|dropuser)\b/,
  /\bredis-cli\b[^|;&]*\b(flushall|flushdb)\b/i,
  /\bdropDatabase\b/,
  // Whole trees re-owned or re-permissioned from the top.
  /\bch(mod|own|grp)\s+(-\w*R\w*|--recursive)\s+\S+\s+\/(etc|usr|var|bin|sbin|lib\w*|boot|root|home|mnt|opt|srv)?(\s|$)/,
  /\bcrontab\s+-r\b/,
  /\bkill(all)?\s+[^|;&]*(-9|-KILL|-SIGKILL)\s+(1|-1)(\s|$)/,
  // What it does cannot be read here: a script from the internet, or something decoded on the way to a shell.
  /\b(curl|wget)\b[^;&]*\|\s*(sudo\s+)?(ba|z|da)?sh\b/,
  /\bbase64\s+(-d|--decode)\b[^;&]*\|\s*(sudo\s+)?(ba|z|da)?sh\b/,
];

/** Programs that only look, whatever they are given. */
const LOOKS = new Set(
  'ls cat tac head wc stat file du df free uptime uname whoami id cal ps pgrep pidof lsblk lscpu lsmem lsusb lspci lsmod lsof blkid findmnt nproc arch printenv which whereis type echo printf true false test cut tr column jq nl last lastlog w who ss netstat traceroute tracepath dig nslookup host getent sensors zcat zgrep bzcat xzcat md5sum sha1sum sha256sum sha512sum realpath readlink basename dirname seq expr locale grep egrep fgrep rg'.split(' '),
);

/** An address on this server or its own network: asking it for a page tells nobody outside anything. */
const LOCAL_URL = /^(https?:\/\/)?(localhost|127(\.\d+){3}|10(\.\d+){3}|192\.168(\.\d+){2}|172\.(1[6-9]|2\d|3[01])(\.\d+){2}|\[::1\])(:\d+)?(\/\S*)?$/i;
/** curl only looks when it fetches from here with options that neither write a file nor send anything along. */
const curlLooks = (rest: string): boolean => {
  const words = rest.trim().split(/\s+/).filter(Boolean);
  let urls = 0;
  for (let i = 0; i < words.length; i++) {
    const w = words[i]!.replace(/^['"]|['"]$/g, '');
    if (/^-[sSfLIikv46]+$/.test(w) || /^--(silent|show-error|fail|location|head|include|insecure|verbose|ipv4|ipv6|compressed)$/.test(w)) continue;
    if (/^(-m|--max-time|--connect-timeout)$/.test(w) && /^\d+(\.\d+)?$/.test(words[i + 1] ?? '')) {
      i++;
      continue;
    }
    if (w.startsWith('-') || !LOCAL_URL.test(w)) return false;
    urls++;
  }
  return urls > 0;
};

/** Programs that look only with some of their sub-commands: the first word after the program (and its options) must be one of these. */
const LOOKS_WITH: Record<string, RegExp> = {
  // Looking only: these also set, clear or wait forever with other options.
  date: /^(?!.*(\s-s\b|--set\b))/,
  hostname: /^(-[fisIAdy]+\s*)*$/,
  dmesg: /^(?!.*(\s-\w*[CcDEnw]|--(clear|read-clear|console-\w+|follow)))/,
  journalctl: /^(?!.*(--(vacuum-\w+|rotate|flush|sync|relinquish-var|smart-relinquish-var|setup-keys|update-catalog|follow)|\s-\w*f))/,
  sort: /^(?!.*(\s-\w*o|--output))/,
  // One file to read: a second name would be the file uniq writes.
  uniq: /^(\S+)?\s*$/,
  tree: /^(?!.*(\s-o\b|--output))/,
  yq: /^(?!.*(\s-\w*i|--inplace))/,
  tail: /^(?!.*(\s-\w*[fF]|--follow))/,
  ping: /^(?=.*\s-c\s*\d)/,
  ping6: /^(?=.*\s-c\s*\d)/,
  mtr: /^(?=.*(\s-\w*r|--report))/,
  top: /^(?=.*\s-\w*b)(?=.*\s-\w*n\s*\d)/,
  vmstat: /^(?!.*\s\d+\s*$)|.*\s\d+\s+\d+\s*$/,
  iostat: /^(?!.*\s\d+\s*$)|.*\s\d+\s+\d+\s*$/,
  mpstat: /^(?!.*\s\d+\s*$)|.*\s\d+\s+\d+\s*$/,
  sar: /^(?!.*\s\d+\s*$)|.*\s\d+\s+\d+\s*$/,
  docker: /^(ps|images|image\s+(ls|inspect|history)|logs|inspect|stats|top|port|version|info|diff|events|history|search|df|system\s+(df|info)|container\s+(ls|inspect|logs|top|stats|port)|network\s+(ls|inspect)|volume\s+(ls|inspect)|compose\s+(ps|logs|config|ls|top|images|version)|context\s+(ls|show))\b/,
  podman: /^(ps|images|logs|inspect|stats|top|port|version|info)\b/,
  systemctl: /^(status|is-active|is-enabled|is-failed|list-units|list-unit-files|list-timers|list-sockets|list-dependencies|show|cat|get-default)\b/,
  virsh: /^(list|dominfo|domstate|domblklist|domiflist|domifaddr|dumpxml|nodeinfo|net-list|net-info|pool-list|pool-info|vol-list|vol-info|snapshot-list|version|capabilities|vcpuinfo|domstats)\b/,
  git: /^(?!.*--output)(status|log|diff|show|branch(\s+(-a|-r|-v|-vv|--list))?\s*$|remote(\s+-v)?\s*$|rev-parse|describe|ls-files|tag(\s+(-l|--list))?\s*$|config\s+(--get|-l|--list))/,
  ip: /^(-\S+\s+)*(a|addr|address|l|link|r|route|n|neigh|rule|-br)(\s+(show|list|ls|get)\b.*)?\s*$/,
  apt: /^(list|show|search|policy|depends|rdepends)\b/,
  'apt-cache': /^/,
  dpkg: /^(-l|-L|-s|-S|--list|--status|--listfiles|--get-selections)\b/,
  rpm: /^-q/,
  dnf: /^(list|info|search|repolist|history|check-update)\b/,
  yum: /^(list|info|search|repolist|history|check-update)\b/,
  pacman: /^-Q/,
  apk: /^(info|list|search|version)\b/,
  snap: /^(list|info|find)\b/,
  timedatectl: /^(status|show|list-timezones)?\s*$/,
  hostnamectl: /^(status)?\s*$/,
  loginctl: /^((list-sessions|list-users|show-session|show-user)\b.*)?\s*$/,
  crontab: /^-l\b/,
  ufw: /^status\b/,
  iptables: /^(-\S+\s+)*(-L|-S|--list|--list-rules)\b/,
  ip6tables: /^(-\S+\s+)*(-L|-S|--list|--list-rules)\b/,
  nft: /^list\b/,
  zpool: /^(status|list|get|iostat|history)\b/,
  zfs: /^(list|get)\b/,
  btrfs: /^(filesystem\s+(show|df|usage)|subvolume\s+(list|show)|device\s+(stats|usage)|scrub\s+status)\b/,
  mdadm: /^(--detail|-D|--examine|-E|--query|-Q)\b/,
  smartctl: /^(-\w*[aAiHlxc]\w*\s|--(all|info|health|log|xall|capabilities|scan)\b)/,
  lvs: /^/,
  vgs: /^/,
  pvs: /^/,
  mount: /^\s*$/,
  find: /^(?!.*\s-(delete|exec|execdir|ok|okdir|fprint\w*|fls)\b)/,
  // No editing in place, and no script that writes a file (w) or runs a program (e).
  sed: /^(?!.*(\s-\w*i|--in-place|[\s;{}'"/\d$]w\s+\S|[\s;{}'"/\d$]e(\s|['"]|$)))/,
  awk: /^(?!.*(system\s*\(|\|\s*"|>\s*"|getline))/,
  openssl: /^(?!.*\s-(out|keyout|writerand)\b)(x509|s_client|version|verify|crl|req\s+[^|]*-noout)\b/,
  nc: /^(-\w*z)/,
  ncat: /^(-\w*z)/,
  'nvidia-smi': /^/,
  node: /^(-v|--version)\s*$/,
  python3: /^(-V|--version)\s*$/,
  python: /^(-V|--version)\s*$/,
  npm: /^(ls|list|view|outdated|-v|--version)\b/,
  kubectl: /^(get|describe|logs|top|version|config\s+(view|get-contexts|current-context)|api-resources|explain)\b/,
  claude: /^(--version|auth\s+status)\b/,
  codex: /^(--version|login\s+status)\b/,
};

/** Splits a command line where the shell would start another program: ; && || | and new lines — outside quotes. */
function programs(command: string): string[] | null {
  const out: string[] = [];
  let cur = '';
  let quote: '"' | "'" | null = null;
  for (let i = 0; i < command.length; i++) {
    const c = command[i]!;
    if (quote) {
      // Inside double quotes the shell still runs $( ) and backticks.
      if (quote === '"' && (c === '`' || (c === '$' && command[i + 1] === '('))) return null;
      if (c === quote) quote = null;
      else if (c === '\\' && quote === '"') cur += command[++i] ?? '';
      cur += c === quote ? '' : c;
      continue;
    }
    if (c === '"' || c === "'") {
      quote = c;
      continue;
    }
    if (c === '\\') {
      cur += command[++i] ?? '';
      continue;
    }
    // Another command inside this one: not read here.
    if (c === '`' || (c === '$' && command[i + 1] === '(') || (c === '<' && command[i + 1] === '(')) return null;
    if (c === ';' || c === '\n' || c === '|' || c === '&') {
      // "2>&1" and ">&2" are not separators.
      if (c === '&' && (command[i - 1] === '>' || command[i + 1] === '>')) {
        cur += c;
        continue;
      }
      out.push(cur);
      cur = '';
      if ((c === '|' || c === '&') && command[i + 1] === c) i++;
      continue;
    }
    cur += c;
  }
  if (quote) return null;
  out.push(cur);
  return out.map((p) => p.trim()).filter(Boolean);
}

/** Writing into a file. Sending output nowhere, or errors to where the output goes, is not. */
const WRITES = /(^|[^0-9&>])(>>?|&>>?)\s*(?!\/dev\/null\b|&)\S|[0-9]>>?\s*(?!\/dev\/null\b|&)\S/;

/** Programs whose rule reads all their words, options included (given with a blank in front, so an option at the start is seen like one further on). */
const RAW = new Set('find sed awk date dmesg journalctl sort tree yq tail ping ping6 mtr top vmstat iostat mpstat sar'.split(' '));

function looks(program: string): boolean {
  if (WRITES.test(program)) return false;
  // Leading "VAR=value" settings and sudo do not change what the program is.
  const words = program.replace(/^(\s*\w+=\S*\s+)+/, '').replace(/^sudo\s+(-\S+\s+)*/, '').trim();
  const m = /^(\S+)\s*(.*)$/s.exec(words);
  if (!m) return true;
  const name = m[1]!.replace(/^.*\//, '');
  if (LOOKS.has(name)) return true;
  if (name === 'curl') return curlLooks(m[2]!);
  const rule = LOOKS_WITH[name];
  if (!rule) return false;
  // Options before the sub-command ("docker --context x ps", "systemctl --no-pager status") are skipped.
  const rest = RAW.has(name) || name === 'ip' || name === 'iptables' || name === 'ip6tables' || name === 'smartctl' || name === 'mdadm' || name === 'dpkg' || name === 'rpm' || name === 'pacman' || name === 'nc' || name === 'ncat' || name === 'crontab' ? m[2]! : m[2]!.replace(/^(--?[\w-]+(=\S+)?\s+)*/, '');
  return rule.test(RAW.has(name) ? ` ${rest}` : rest);
}

export function commandRisk(command: string): ChatCommandRisk {
  if (IRREVERSIBLE.some((r) => r.test(command))) return 'irreversible';
  const list = programs(command);
  // A command inside the command ($( ), backticks) or an open quote: what runs cannot be listed, so it is not called harmless.
  if (!list) return 'change';
  return list.every(looks) ? 'read' : 'change';
}

/** Whether the person is asked before a command of this risk runs. */
export const needsApproval = (policy: ChatCommandPolicy, risk: ChatCommandRisk): boolean => policy !== 'never_ask' && risk !== 'read';
