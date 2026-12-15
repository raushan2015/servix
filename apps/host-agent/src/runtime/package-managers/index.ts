// Author: RAUSHAN KUMAR CHAUDHARY
import type { PackageManagerKey } from '@servix/types';
import apk from './apk.js';
import apt from './apt.js';
import dnf from './dnf.js';
import emerge from './emerge.js';
import microdnf from './microdnf.js';
import nix from './nix.js';
import pacman from './pacman.js';
import slackpkg from './slackpkg.js';
import type { PackageManager } from './types.js';
import xbps from './xbps.js';
import yum from './yum.js';
import zypper from './zypper.js';

export type { PackageManager } from './types.js';

/** Every supported package manager. Add one = add a file + one line here. */
export const PACKAGE_MANAGERS: PackageManager[] = [apt, dnf, microdnf, yum, zypper, pacman, apk, slackpkg, emerge, xbps, nix];

export const packageManager = (key: PackageManagerKey | null) => PACKAGE_MANAGERS.find((p) => p.key === key) ?? null;
