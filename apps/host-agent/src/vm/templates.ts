// Author: RAUSHAN KUMAR CHAUDHARY
import type { VmDiskBus, VmTemplate } from '@servix/types';
import type { DomainSpec } from './domain-xml.js';
import { UNATTENDED } from './unattended.js';

/** A step towards the ISO: a path to add, or a pattern whose newest match on the page is followed. */
type Step = string | RegExp;

export interface TemplateSource extends Omit<VmTemplate, 'unattended'> {
  /** libosinfo id written into the domain metadata. */
  osinfo: string;
  /** How to reach the current ISO from isoUrl when its name changes with every release. */
  isoSteps?: Step[];
  /** The machine this system needs when nothing else is asked for (old Windows: no UEFI, IDE disk). */
  defaults?: Partial<Pick<DomainSpec, 'machine' | 'firmware' | 'video'>> & { diskBus?: VmDiskBus; nicModel?: string };
}

type Sizes = [vcpus: number, memoryMb: number, diskGb: number];
const make = (
  group: VmTemplate['group'],
  key: string,
  name: string,
  description: string,
  osFamily: VmTemplate['osFamily'],
  osinfo: string,
  [vcpus, memoryMb, diskGb]: Sizes,
  isoMatch: string,
  isoUrl: string | null = null,
  isoSteps?: Step[],
  defaults?: TemplateSource['defaults'],
): TemplateSource => ({ key, name, description, osFamily, group, osinfo, isoUrl, isoSteps, isoMatch, vcpus, memoryMb, diskGb, defaults });

const SMALL: Sizes = [1, 1024, 10];
const SERVER: Sizes = [2, 2048, 20];
const DESKTOP: Sizes = [2, 4096, 40];
/** No UEFI and no AHCI driver: an i440fx machine with an IDE disk. */
const WIN_XP = { machine: 'i440fx', firmware: 'bios', diskBus: 'ide', nicModel: 'rtl8139', video: 'cirrus' } as const;
/** Starts from a BIOS, has a SATA driver, knows the Intel e1000 card. */
const WIN_7 = { firmware: 'bios', nicModel: 'e1000', video: 'vga' } as const;
/** UEFI with Secure Boot; no TPM asked for. */
const WIN_UEFI = { firmware: 'uefi' } as const;
const MS = 'http://microsoft.com/win';
const FEDORA = 'https://dl.fedoraproject.org/pub/fedora/linux/releases/';

/** Starting points for "Create New Virtual Machine → From Template". */
export const TEMPLATES: TemplateSource[] = [
  // ── Linux ──
  make('linux', 'ubuntu-26.04', 'Ubuntu Server 26.04 LTS', 'The newest long-term Ubuntu', 'ubuntu', 'http://ubuntu.com/ubuntu/26.04', [2, 4096, 40], 'ubuntu-26\\.04.*server', 'https://releases.ubuntu.com/26.04/', [/ubuntu-26\.04(\.\d+)?-live-server-amd64\.iso/]),
  make('linux', 'ubuntu-24.04', 'Ubuntu Server 24.04 LTS', 'Popular Linux distribution', 'ubuntu', 'http://ubuntu.com/ubuntu/24.04', [2, 4096, 40], 'ubuntu-24\\.04.*server', 'https://releases.ubuntu.com/24.04/', [/ubuntu-24\.04(\.\d+)?-live-server-amd64\.iso/]),
  make('linux', 'ubuntu-desktop-24.04', 'Ubuntu Desktop 24.04 LTS', 'Ubuntu with a desktop', 'ubuntu', 'http://ubuntu.com/ubuntu/24.04/desktop', DESKTOP, 'ubuntu-24\\.04.*desktop', 'https://releases.ubuntu.com/24.04/', [/ubuntu-24\.04(\.\d+)?-desktop-amd64\.iso/]),
  make('linux', 'ubuntu-22.04', 'Ubuntu Server 22.04 LTS', 'The previous long-term Ubuntu', 'ubuntu', 'http://ubuntu.com/ubuntu/22.04', [2, 4096, 40], 'ubuntu-22\\.04', 'https://releases.ubuntu.com/22.04/', [/ubuntu-22\.04\.\d+-live-server-amd64\.iso/]),
  make('linux', 'debian-13', 'Debian 13', 'Stable and reliable', 'debian', 'http://debian.org/debian/13', SERVER, 'debian-13', 'https://cdimage.debian.org/debian-cd/current/amd64/iso-cd/', [/debian-13\.[\d.]+-amd64-netinst\.iso/]),
  make('linux', 'debian-12', 'Debian 12', 'The previous stable Debian', 'debian', 'http://debian.org/debian/12', SERVER, 'debian-12', 'https://cdimage.debian.org/cdimage/archive/latest-oldstable/amd64/iso-cd/', [/debian-12\.[\d.]+-amd64-netinst\.iso/]),
  make('linux', 'fedora-server', 'Fedora Server', 'Newest Linux technology, for servers', 'fedora', 'http://fedoraproject.org/fedora/server', SERVER, 'fedora-server', FEDORA, [/\d+\//, 'Server/x86_64/iso/', /Fedora-Server-netinst-x86_64-[\d.-]+\.iso/]),
  make('linux', 'fedora-workstation', 'Fedora Workstation', 'Fedora with the GNOME desktop', 'fedora', 'http://fedoraproject.org/fedora/workstation', DESKTOP, 'fedora-workstation', FEDORA, [/\d+\//, 'Workstation/x86_64/iso/', /Fedora-Workstation-Live-[\w.-]+\.iso/]),
  make('linux', 'centos-10', 'CentOS Stream 10', 'Enterprise Linux, one step ahead of RHEL', 'centos', 'http://centos.org/centos-stream/10', [2, 4096, 30], 'centos-stream-10', 'https://mirror.stream.centos.org/10-stream/BaseOS/x86_64/iso/CentOS-Stream-10-latest-x86_64-boot.iso'),
  make('linux', 'centos-9', 'CentOS Stream 9', 'Enterprise Linux', 'centos', 'http://centos.org/centos-stream/9', [2, 4096, 30], 'centos-stream-9', 'https://mirror.stream.centos.org/9-stream/BaseOS/x86_64/iso/CentOS-Stream-9-latest-x86_64-boot.iso'),
  make('linux', 'rocky-10', 'Rocky Linux 10', 'Enterprise Linux, compatible with RHEL', 'rocky', 'http://rockylinux.org/rocky/10', [2, 4096, 30], 'rocky-10', 'https://download.rockylinux.org/pub/rocky/10/isos/x86_64/Rocky-10-latest-x86_64-minimal.iso'),
  make('linux', 'rocky-9', 'Rocky Linux 9', 'Enterprise Linux, compatible with RHEL', 'rocky', 'http://rockylinux.org/rocky/9', [2, 4096, 30], 'rocky-9', 'https://download.rockylinux.org/pub/rocky/9/isos/x86_64/Rocky-9-latest-x86_64-minimal.iso'),
  make('linux', 'almalinux-10', 'AlmaLinux 10', 'Enterprise Linux, compatible with RHEL', 'almalinux', 'http://almalinux.org/almalinux/10', [2, 4096, 30], 'almalinux-10', 'https://repo.almalinux.org/almalinux/10/isos/x86_64/AlmaLinux-10-latest-x86_64-minimal.iso'),
  make('linux', 'almalinux-9', 'AlmaLinux 9', 'Enterprise Linux, compatible with RHEL', 'almalinux', 'http://almalinux.org/almalinux/9', [2, 4096, 30], 'almalinux-9', 'https://repo.almalinux.org/almalinux/9/isos/x86_64/AlmaLinux-9-latest-x86_64-minimal.iso'),
  make('linux', 'oracle-9', 'Oracle Linux 9', 'Enterprise Linux from Oracle', 'oracle', 'http://oracle.com/ol/9', [2, 4096, 30], 'oraclelinux-r9', 'https://yum.oracle.com/oracle-linux-isos.html', [/https:\/\/yum\.oracle\.com\/ISOS\/OracleLinux\/OL9\/u\d+\/x86_64\/OracleLinux-R9-U\d+-x86_64-boot\.iso/]),
  make('linux', 'rhel', 'Red Hat Enterprise Linux', 'Enterprise Linux (ISO from your Red Hat account)', 'redhat', 'http://redhat.com/rhel/10', [2, 4096, 30], 'rhel'),
  make('linux', 'opensuse-leap', 'openSUSE Leap 16.0', 'Stable openSUSE', 'opensuse', 'http://opensuse.org/opensuse/16.0', [2, 4096, 30], 'leap-16', 'https://download.opensuse.org/distribution/leap/16.0/offline/Leap-16.0-offline-installer-x86_64.install.iso'),
  make('linux', 'opensuse-leap-15.6', 'openSUSE Leap 15.6', 'The previous stable openSUSE', 'opensuse', 'http://opensuse.org/opensuse/15.6', [2, 4096, 30], 'leap-15\\.6', 'https://download.opensuse.org/distribution/leap/15.6/iso/openSUSE-Leap-15.6-NET-x86_64-Media.iso'),
  make('linux', 'opensuse-tumbleweed', 'openSUSE Tumbleweed', 'Rolling openSUSE', 'opensuse', 'http://opensuse.org/opensuse/tumbleweed', [2, 4096, 30], 'tumbleweed', 'https://download.opensuse.org/tumbleweed/iso/openSUSE-Tumbleweed-NET-x86_64-Current.iso'),
  make('linux', 'arch', 'Arch Linux', 'Rolling release, built by hand', 'arch', 'http://archlinux.org/archlinux/rolling', SERVER, 'archlinux', 'https://geo.mirror.pkgbuild.com/iso/latest/archlinux-x86_64.iso'),
  make('linux', 'alpine', 'Alpine Linux', 'Very small, for servers and containers', 'alpine', 'http://alpinelinux.org/alpinelinux/latest', SMALL, 'alpine', 'https://dl-cdn.alpinelinux.org/alpine/latest-stable/releases/x86_64/', [/alpine-virt-[\d.]+-x86_64\.iso/]),
  make('linux', 'kali', 'Kali Linux', 'Security testing and penetration testing', 'kali', 'http://kali.org/kali/rolling', [2, 4096, 30], 'kali', 'https://cdimage.kali.org/current/', [/kali-linux-[\d.]+[a-z]?-installer-netinst-amd64\.iso/]),
  make('linux', 'mint', 'Linux Mint', 'Friendly desktop, Cinnamon edition', 'mint', 'http://linuxmint.com/linuxmint/latest', DESKTOP, 'linuxmint', 'https://mirrors.kernel.org/linuxmint/stable/', [/\d+(\.\d+)?\//, /linuxmint-[\d.]+-cinnamon-64bit\.iso/]),
  make('linux', 'popos', 'Pop!_OS', 'Desktop Linux from System76', 'popos', 'http://system76.com/pop/24.04', DESKTOP, 'pop-os', 'https://api.pop-os.org/builds/24.04/generic', [/https:\/\/iso\.pop-os\.org\/[\w./-]+\.iso/]),
  make('linux', 'manjaro', 'Manjaro', 'Arch made easy (ISO from manjaro.org)', 'manjaro', 'http://manjaro.org/manjaro/latest', DESKTOP, 'manjaro'),
  make('linux', 'endeavouros', 'EndeavourOS', 'Arch with an installer (ISO from endeavouros.com)', 'endeavouros', 'http://endeavouros.com/endeavouros/latest', DESKTOP, 'endeavouros'),
  make('linux', 'gentoo', 'Gentoo', 'Built from source', 'gentoo', 'http://gentoo.org/gentoo/rolling', SERVER, 'install-amd64-minimal|gentoo', 'https://distfiles.gentoo.org/releases/amd64/autobuilds/current-install-amd64-minimal/', [/install-amd64-minimal-\d+T\d+Z\.iso/]),
  make('linux', 'nixos', 'NixOS', 'The whole system described in one file', 'nixos', 'http://nixos.org/nixos/unstable', SERVER, 'nixos', 'https://channels.nixos.org/nixos-unstable/latest-nixos-minimal-x86_64-linux.iso'),
  make('linux', 'void', 'Void Linux', 'Independent, with runit', 'void', 'http://voidlinux.org/void/rolling', SERVER, 'void-live', 'https://repo-default.voidlinux.org/live/current/', [/void-live-x86_64-\d+-base\.iso/]),
  make('linux', 'slackware', 'Slackware 15.0', 'The oldest distribution still maintained', 'slackware', 'http://slackware.com/slackware/15.0', SERVER, 'slackware', 'https://mirrors.slackware.com/slackware/slackware-iso/slackware64-15.0-iso/slackware64-15.0-install-dvd.iso'),
  make('linux', 'scientific-7', 'Scientific Linux 7', 'Enterprise Linux of the laboratories (no longer updated)', 'scientific', 'http://scientificlinux.org/sl/7', SERVER, 'SL-7', null, undefined, { firmware: 'bios' }),
  make('linux', 'coreos', 'Fedora CoreOS', 'For running containers, updates itself', 'coreos', 'http://fedoraproject.org/coreos/stable', SERVER, 'fedora-coreos', 'https://builds.coreos.fedoraproject.org/streams/stable.json', [/https:\/\/[\w./-]+-live(-iso)?\.x86_64\.iso/]),
  make('linux', 'vyos', 'VyOS', 'Router and firewall (rolling release)', 'vyos', 'http://vyos.io/vyos/rolling', [1, 1024, 10], 'vyos', 'https://api.github.com/repos/vyos/vyos-nightly-build/releases/latest', [/https:\/\/github\.com\/vyos\/vyos-nightly-build\/releases\/download\/[\w./-]+-generic-amd64\.iso/]),
  make('linux', 'steamos', 'SteamOS', 'Gaming system from Valve (image from Valve)', 'steamos', 'http://steampowered.com/steamos/3', [4, 8192, 80], 'steam', null, undefined, { firmware: 'uefi' }),
  make('linux', 'chromeos', 'ChromeOS Flex', 'The system of Chromebooks (image from Google)', 'chromeos', 'http://google.com/chromeos/flex', [2, 4096, 30], 'chrome', null, undefined, { firmware: 'uefi' }),
  make('linux', 'linux', 'Linux', 'Any other distribution, from your own ISO', 'linux', 'http://servix.local/linux/linux', SERVER, '$^'),
  // ── Windows (the ISO comes from Microsoft) ──
  make('windows', 'windows-11', 'Windows 11', 'Latest Windows', 'windows', `${MS}/11`, [4, 8192, 80], 'win(dows)?[ _-]?11'),
  make('windows', 'windows-10', 'Windows 10', 'Windows 10', 'windows', `${MS}/10`, [2, 4096, 60], 'win(dows)?[ _-]?10', null, undefined, WIN_UEFI),
  make('windows', 'windows-8', 'Windows 8.x', 'Windows 8 and 8.1', 'windows', `${MS}/8.1`, [2, 4096, 40], 'win(dows)?[ _-]?8', null, undefined, WIN_UEFI),
  make('windows', 'windows-7', 'Windows 7', 'Windows 7', 'windows', `${MS}/7`, [2, 2048, 40], 'win(dows)?[ _-]?7', null, undefined, WIN_7),
  make('windows', 'windows-xp', 'Windows XP', 'Windows XP', 'windows', `${MS}/xp`, [1, 1024, 20], 'win(dows)?[ _-]?xp', null, undefined, WIN_XP),
  make('windows', 'windows-server-2025', 'Windows Server 2025', 'Latest Windows Server', 'windows', `${MS}/2k25`, [4, 8192, 80], '(server|srv)[ _-]?2025', null, undefined, WIN_UEFI),
  make('windows', 'windows-server-2022', 'Windows Server 2022', 'Windows Server 2022', 'windows', `${MS}/2k22`, [4, 8192, 80], '(server|srv)[ _-]?2022', null, undefined, WIN_UEFI),
  make('windows', 'windows-server-2019', 'Windows Server 2019', 'Windows Server 2019', 'windows', `${MS}/2k19`, [2, 4096, 60], '(server|srv)[ _-]?2019', null, undefined, WIN_UEFI),
  make('windows', 'windows-server-2016', 'Windows Server 2016', 'Windows Server 2016', 'windows', `${MS}/2k16`, [2, 4096, 60], '(server|srv)[ _-]?2016', null, undefined, WIN_UEFI),
  make('windows', 'windows-server-2012', 'Windows Server 2012', 'Windows Server 2012 and 2012 R2', 'windows', `${MS}/2k12r2`, [2, 4096, 40], '(server|srv)[ _-]?2012', null, undefined, WIN_UEFI),
  make('windows', 'windows-server-2008', 'Windows Server 2008', 'Windows Server 2008 and 2008 R2', 'windows', `${MS}/2k8r2`, [2, 2048, 40], '(server|srv)[ _-]?2008', null, undefined, WIN_7),
  make('windows', 'windows-server-2003', 'Windows Server 2003', 'Windows Server 2003', 'windows', `${MS}/2k3`, [1, 1024, 20], '(server|srv)[ _-]?2003', null, undefined, WIN_XP),
  // ── Other systems ──
  make('other', 'freebsd', 'FreeBSD', 'The BSD for servers', 'freebsd', 'http://freebsd.org/freebsd/latest', SERVER, 'freebsd', 'https://download.freebsd.org/releases/amd64/amd64/ISO-IMAGES/', [/\d+\.\d+\//, /FreeBSD-[\d.]+-RELEASE-amd64-disc1\.iso/]),
];

export const templateList = (): VmTemplate[] =>
  TEMPLATES.map(({ osinfo: _o, isoSteps: _i, defaults: _d, ...t }) => ({ ...t, unattended: t.key in UNATTENDED }));
export const template = (key: string) => TEMPLATES.find((t) => t.key === key);

/** Numbers of a name, to tell the newer of two releases ("13.1.0" over "13.0.0", "42/" over "9/"). */
const version = (s: string) => (s.match(/\d+/g) ?? []).map(Number);
/** The newest of the matches of a pattern on a page. Pure (tested). */
export function newest(page: string, pattern: RegExp): string | null {
  const all = [...new Set([...page.matchAll(new RegExp(pattern.source, 'g'))].map((m) => m[0]))];
  const order = (a: string, b: string) => {
    const [x, y] = [version(a), version(b)];
    for (let i = 0; i < Math.max(x.length, y.length); i++)
      if ((x[i] ?? -1) !== (y[i] ?? -1)) return (x[i] ?? -1) - (y[i] ?? -1);
    return 0;
  };
  return all.sort(order).at(-1) ?? null;
}

/** Direct ISO URL for a template (follows its download pages to the current release). */
export async function resolveIsoUrl(t: TemplateSource): Promise<string | null> {
  if (!t.isoUrl) return null;
  let url = t.isoUrl;
  for (const step of t.isoSteps ?? []) {
    if (typeof step === 'string') {
      url = new URL(step, url).toString();
      continue;
    }
    const res = await fetch(url, { signal: AbortSignal.timeout(20_000), headers: { 'user-agent': 'servix-panel' } });
    if (!res.ok) return null;
    const found = newest(await res.text(), step);
    if (!found) return null;
    url = new URL(found, url).toString();
  }
  return url;
}
