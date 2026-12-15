// Author: RAUSHAN KUMAR CHAUDHARY
import type { ServerToolsOverview } from '@servix/types';
import { hostCmd } from '../../host-cmd.js';
import { hostPackageManager } from '../install-package.js';
import { carriedPackages } from './availability.js';
import { TOOLS, toolPackages } from './catalog.js';

/** One shell run for the whole list: prints the key of every tool whose programs are all present. */
const PROBE = 'have() { for b in "$@"; do command -v "$b" >/dev/null 2>&1 && return 0; done; return 1; }\n' + TOOLS.map((t) => `${t.check.map((c) => `have ${c.split('|').join(' ')}`).join(' && ')}${t.probe ? ` && { ${t.probe}; }` : ''} && echo ${t.key}`).join('\n') + '\ntrue';

export async function toolsOverview(): Promise<ServerToolsOverview> {
  const [pm, probe] = await Promise.all([hostPackageManager(), hostCmd(['sh', '-c', PROBE])]);
  const present = new Set(probe.out.split('\n').map((l) => l.trim()));
  const wanted = pm ? [...new Set(TOOLS.filter((t) => !present.has(t.key)).flatMap((t) => toolPackages(t, pm) ?? []))].sort() : [];
  const carried = pm && wanted.length ? await carriedPackages(pm, wanted) : null;
  return {
    packageManager: pm,
    tools: TOOLS.map((t) => {
      const pkgs = pm ? toolPackages(t, pm) : null;
      const installed = present.has(t.key);
      // Only missing tools were asked about; an installed one needs no answer.
      const available = installed || (pkgs !== null && (!carried || pkgs.every((p) => carried.has(p))));
      return { key: t.key, name: t.name, description: t.description, group: t.group, usedBy: t.usedBy, installed, packages: pkgs ?? [], available };
    }),
  };
}
