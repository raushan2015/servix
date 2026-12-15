// Author: RAUSHAN KUMAR CHAUDHARY
import { hostCmd } from '../../../host-cmd.js';
import { lines } from './types.js';

/** Installed rpm packages (dnf, yum, zypper hosts). */
export async function rpmInstalled(): Promise<{ name: string; version: string }[]> {
  const r = await hostCmd(['rpm', '-qa', '--qf', '%{NAME}\\t%{VERSION}-%{RELEASE}\\n'], 60_000);
  return lines(r.out)
    .filter((l) => !l.startsWith('gpg-pubkey\t'))
    .map((l) => {
      const [name, version] = l.split('\t');
      return { name: name!, version: version ?? '' };
    });
}

/** Installed kernels beyond the newest one (old ones the tool can remove). */
export async function oldKernels(names: string[]): Promise<{ count: number; bytes: number | null } | null> {
  const r = await hostCmd(['rpm', '-q', '--qf', '%{NAME} %{SIZE}\\n', ...names]);
  const k = lines(r.out).filter((l) => !/not installed/.test(l));
  if (!k.length) return null;
  const sizes = k.map((l) => Number(l.split(' ')[1]) || 0).sort((a, b) => b - a);
  return { count: Math.max(0, k.length - 1), bytes: sizes.slice(1).reduce((a, b) => a + b, 0) || null };
}

export const rpmChangelog = (n: string) => `rpm -q --changelog '${n}' 2>&1 | head -n 300`;
