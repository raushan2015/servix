// Author: RAUSHAN KUMAR CHAUDHARY
import type { HostSystem } from '@servix/types';
import { siAlpinelinux, siArchlinux, siDebian, siFedora, siLinux, siProxmox, siRedhat, siTruenas, siUbuntu, siUnraid, type SimpleIcon } from 'simple-icons';

const LOGO: Record<HostSystem['osFamily'], SimpleIcon> = {
  unraid: siUnraid,
  proxmox: siProxmox,
  truenas: siTruenas,
  ubuntu: siUbuntu,
  debian: siDebian,
  fedora: siFedora,
  rhel: siRedhat,
  alpine: siAlpinelinux,
  arch: siArchlinux,
  linux: siLinux,
};

/** Logo of the detected OS family. */
export function OsLogo({ family, size = '4rem' }: { family: HostSystem['osFamily']; size?: string }) {
  const icon = LOGO[family];
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} role="img" aria-label={icon.title}>
      <path d={icon.path} fill={`#${icon.hex}`} />
    </svg>
  );
}
