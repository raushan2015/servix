// Author: RAUSHAN KUMAR CHAUDHARY
import type { CliToolDefinition } from '@servix/ai';
import type { RuntimeDetection, RuntimeToolLimit, RuntimeToolStatus } from '@servix/types';
import { latestRelease, newer } from './latest.js';
import { runtimeEnv } from './paths.js';
import type { Target } from './target.js';
import { toolLimits } from './tool-limits.js';

/** Fields the vendor CLIs report about the signed-in account (read from their status output, never from credential files). */
function accountFrom(output: string): string | null {
  try {
    const j = JSON.parse(output.slice(output.indexOf('{'))) as Record<string, unknown>;
    const pick = (k: string) => (typeof j[k] === 'string' ? (j[k] as string) : null);
    const who = pick('email') ?? pick('account') ?? pick('orgName');
    const plan = pick('subscriptionType') ?? pick('plan');
    return [who, plan].filter(Boolean).join(' · ') || null;
  } catch {
    const m = /(?:logged in|signed in)[^\n]*?(?:as|using)\s+([^\n]+)/i.exec(output);
    return m?.[1]?.trim().slice(0, 120) ?? null;
  }
}

/** Installed? Which version, and is a newer one out? Signed in? — for each tool, in one pass per tool. */
export async function toolStatus(target: Target, d: RuntimeDetection, tools: CliToolDefinition[], home: string): Promise<RuntimeToolStatus[]> {
  const env = runtimeEnv(d.toolsDir, home);
  return Promise.all(
    tools.map(async (t) => {
      // Exit 3: not there. Exit 4: there, but it does not start (a starter left behind whose program is gone) — what it prints then is the shell's complaint, not a version.
      const v = await target.exec(`command -v ${t.binary} >/dev/null 2>&1 || exit 3\nout=$(${t.commands.version.join(' ')} 2>&1) || exit 4\nprintf '%s\\n' "$out" | head -n1`, { env, timeoutMs: 30_000 });
      const broken = v.code === 4;
      const installed = v.code === 0 || broken;
      let signedIn: boolean | null = null;
      let account: string | null = null;
      if (installed && !broken) {
        const s = t.commands.status;
        if (s.kind === 'file') {
          // Existence only — the file's content is the vendor's credential and is never read.
          signedIn = (await target.exec(`test -s "$HOME/${s.path}"`, { env, timeoutMs: 10_000 })).code === 0;
        } else {
          const r = await target.exec(s.argv.map((a) => `'${a}'`).join(' ') + ' 2>&1', { env, timeoutMs: 30_000 });
          signedIn = r.code === 0;
          if (signedIn) account = accountFrom(r.output);
        }
      }
      const version = installed && !broken ? v.output.trim().split('\n')[0]!.slice(0, 80) : null;
      const [latest, limits] = await Promise.all([
        latestRelease(t),
        installed && !broken && signedIn ? toolLimits(target, t, env) : Promise.resolve<RuntimeToolLimit[]>([]),
      ]);
      return { key: t.key, name: t.name, installed, broken, version, latest, updateAvailable: !!version && !!latest && newer(latest, version), signedIn, account, limits };
    }),
  );
}
