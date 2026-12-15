// Author: RAUSHAN KUMAR CHAUDHARY
import type { VmOsFamily } from '@servix/types';
import {
  siAlmalinux,
  siAlpinelinux,
  siArchlinux,
  siCachyos,
  siCentos,
  siDebian,
  siDeepin,
  siDevuan,
  siElementary,
  siEndeavouros,
  siFedora,
  siFreebsd,
  siGarudalinux,
  siGentoo,
  siGooglechrome,
  siKalilinux,
  siLinux,
  siLinuxmint,
  siManjaro,
  siMxlinux,
  siNetbsd,
  siNixos,
  siOpenbsd,
  siOpensuse,
  siParrotsecurity,
  siPopos,
  siRedhat,
  siRockylinux,
  siSlackware,
  siSteam,
  siTails,
  siUbuntu,
  siVoidlinux,
  siZorin,
} from 'simple-icons';

type Family = VmOsFamily;
type Mark = { path: string };

/** Four-pane Windows mark (not in simple-icons). */
const WINDOWS: Mark = {
  path: 'M0 3.4 9.8 2v9.4H0zm11-1.6L24 0v11.3H11zM0 12.6h9.8V22L0 20.6zm11 0h13V24l-13-1.8z',
};
/** [name as its makers write it, mark, colour of the tile behind the white mark]. Systems without a mark of their own show the penguin. */
const LOOK: Record<Family, [name: string, mark: Mark, tile: string]> = {
  ubuntu: ['Ubuntu', siUbuntu, '#E95420'],
  debian: ['Debian', siDebian, '#D70A53'],
  windows: ['Windows', WINDOWS, '#0A7CF5'],
  kali: ['Kali Linux', siKalilinux, '#1566C0'],
  centos: ['CentOS', siCentos, '#7C4DBA'],
  fedora: ['Fedora', siFedora, '#294172'],
  linux: ['Linux', siLinux, '#1F9D6A'],
  other: ['Other', siLinux, '#2A3B55'],
  almalinux: ['AlmaLinux', siAlmalinux, '#0F4266'],
  alpine: ['Alpine Linux', siAlpinelinux, '#0D597F'],
  arch: ['Arch Linux', siArchlinux, '#1793D1'],
  cachyos: ['CachyOS', siCachyos, '#008066'],
  chromeos: ['ChromeOS', siGooglechrome, '#3367D6'],
  coreos: ['Fedora CoreOS', siFedora, '#3C6EB4'],
  deepin: ['deepin', siDeepin, '#0062CC'],
  devuan: ['Devuan', siDevuan, '#004489'],
  elementary: ['elementary OS', siElementary, '#3689E6'],
  endeavouros: ['EndeavourOS', siEndeavouros, '#5E5CC7'],
  freebsd: ['FreeBSD', siFreebsd, '#AB2B28'],
  garuda: ['Garuda Linux', siGarudalinux, '#8839EF'],
  gentoo: ['Gentoo', siGentoo, '#54487A'],
  manjaro: ['Manjaro', siManjaro, '#239A84'],
  mint: ['Linux Mint', siLinuxmint, '#5E9B2B'],
  mxlinux: ['MX Linux', siMxlinux, '#33414F'],
  netbsd: ['NetBSD', siNetbsd, '#D95700'],
  nixos: ['NixOS', siNixos, '#4466B0'],
  openbsd: ['OpenBSD', siOpenbsd, '#B8960B'],
  opensuse: ['openSUSE', siOpensuse, '#4E8A12'],
  oracle: ['Oracle Linux', siLinux, '#C74634'],
  parrot: ['Parrot OS', siParrotsecurity, '#0E9FAA'],
  popos: ['Pop!_OS', siPopos, '#2F97A5'],
  redhat: ['Red Hat Enterprise Linux', siRedhat, '#CC0000'],
  rocky: ['Rocky Linux', siRockylinux, '#0C8F65'],
  scientific: ['Scientific Linux', siLinux, '#2E5C99'],
  slackware: ['Slackware', siSlackware, '#3B4A8C'],
  steamos: ['SteamOS', siSteam, '#1B2838'],
  tails: ['Tails', siTails, '#56347C'],
  void: ['Void Linux', siVoidlinux, '#478061'],
  vyos: ['VyOS', siLinux, '#D9661F'],
  zorin: ['Zorin OS', siZorin, '#1288C9'],
};
/** A lighter tone of some tiles, so the bare mark reads on the dark page. */
const BRIGHT: Partial<Record<Family, string>> = {
  kali: '#2F8CF5',
  other: '#8FA3BF',
  fedora: '#51A2DA',
  centos: '#A77BDD',
  almalinux: '#4FA3D9',
  steamos: '#8FA3BF',
  mxlinux: '#8FA3BF',
  gentoo: '#9B8BD0',
  slackware: '#7C8CE0',
  tails: '#9A6FD0',
  devuan: '#4F8FD9',
};

/** The system's name as its makers write it (a brand name: the same in every language). */
export const OS_NAME = Object.fromEntries(
  Object.entries(LOOK).map(([family, [name]]) => [family, name]),
) as Record<Family, string>;

/** OS logo in its brand colour (OS column, inspector header). */
export function OsMark({ family, size = '1.5rem' }: { family: Family; size?: string }) {
  const [name, mark, tile] = LOOK[family] ?? LOOK.other;
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      role="img"
      aria-label={name}
      className="shrink-0"
    >
      <path d={mark.path} fill={BRIGHT[family] ?? tile} />
    </svg>
  );
}

/** White OS logo on a rounded brand-coloured tile (Name column, templates). */
export function OsTile({ family, size = '1.8rem' }: { family: Family; size?: string }) {
  const [name, mark, tile] = LOOK[family] ?? LOOK.other;
  return (
    <span
      className="flex shrink-0 items-center justify-center rounded-[0.35rem]"
      style={{ width: size, height: size, background: tile }}
    >
      <svg viewBox="0 0 24 24" width="62%" height="62%" role="img" aria-label={name}>
        <path d={mark.path} fill="#fff" />
      </svg>
    </span>
  );
}
