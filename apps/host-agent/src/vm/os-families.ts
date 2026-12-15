// Author: RAUSHAN KUMAR CHAUDHARY
import type { VmOsFamily } from '@servix/types';

/**
 * The systems a VM can show the mark of — the same list as VM_OS_FAMILIES in
 * @servix/types, kept here as well because the installed agent has no
 * @servix/types to load: that package is here for its types only, and a
 * value imported from it stops the agent from starting (v1.0.272 did).
 * test/vm-create.test.ts checks the two lists are the same.
 */
export const OS_FAMILIES = [
  'ubuntu', 'debian', 'windows', 'kali', 'centos', 'fedora', 'linux', 'other',
  'almalinux', 'alpine', 'arch', 'cachyos', 'chromeos', 'coreos', 'deepin', 'devuan', 'elementary', 'endeavouros',
  'freebsd', 'garuda', 'gentoo', 'manjaro', 'mint', 'mxlinux', 'netbsd', 'nixos', 'openbsd', 'opensuse', 'oracle',
  'parrot', 'popos', 'redhat', 'rocky', 'scientific', 'slackware', 'steamos', 'tails', 'void', 'vyos', 'zorin',
] as const satisfies readonly VmOsFamily[];
