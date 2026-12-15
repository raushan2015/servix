// Author: RAUSHAN KUMAR CHAUDHARY
import type { OsFamily, PackageManagerKey } from '@servix/types';

/** os-release ID / ID_LIKE → family. Order matters: the first match wins. */
const FAMILY: [RegExp, OsFamily][] = [
  [/\b(debian|ubuntu|raspbian|linuxmint|pop|kali|elementary|zorin|proxmox|deepin|devuan)\b/, 'debian'],
  [/\b(rhel|fedora|centos|rocky|almalinux|ol|amzn|nobara)\b/, 'rhel'],
  [/\b(suse|opensuse|opensuse-leap|opensuse-tumbleweed|sles|sled)\b/, 'suse'],
  [/\b(arch|manjaro|endeavouros|cachyos|garuda|artix)\b/, 'arch'],
  [/\balpine\b/, 'alpine'],
  [/\bslackware\b/, 'slackware'],
  [/\bgentoo\b/, 'gentoo'],
  [/\bvoid\b/, 'void'],
  [/\bnixos\b/, 'nixos'],
];

/** The package managers each family uses, preferred first. */
const MANAGERS: Record<OsFamily, PackageManagerKey[]> = {
  debian: ['apt'],
  rhel: ['dnf', 'microdnf', 'yum'],
  suse: ['zypper'],
  arch: ['pacman'],
  alpine: ['apk'],
  slackware: ['slackpkg'],
  gentoo: ['emerge'],
  void: ['xbps'],
  nixos: ['nix'],
  // Appliance OSes: the root filesystem is not ours to change.
  unraid: [],
  truenas: [],
  linux: ['apt', 'dnf', 'microdnf', 'yum', 'zypper', 'pacman', 'apk', 'slackpkg', 'emerge', 'xbps', 'nix'],
};

export function familyOf(id: string, idLike: string, marks: { unraid: boolean; truenas: boolean }): OsFamily {
  if (marks.unraid) return 'unraid';
  if (marks.truenas) return 'truenas';
  const ids = `${id} ${idLike}`.toLowerCase();
  return FAMILY.find(([re]) => re.test(ids))?.[1] ?? 'linux';
}

export const managersFor = (family: OsFamily) => MANAGERS[family];

export const isImmutable = (family: OsFamily) => family === 'unraid' || family === 'truenas' || family === 'nixos';
