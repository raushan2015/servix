// Author: RAUSHAN KUMAR CHAUDHARY
import type { CliToolDefinition } from '@servix/ai';
import { runtimeEnv } from './paths.js';
import type { Target } from './target.js';

/**
 * Signs a vendor CLI out with its own logout command. Tools without one
 * (Gemini CLI) are signed out by deleting their credential file — deleted,
 * never read.
 */
export async function logout(target: Target, toolsDir: string, tool: CliToolDefinition, home: string): Promise<{ ok: boolean; output: string }> {
  const env = runtimeEnv(toolsDir, home);
  const s = tool.commands.status;
  const script = tool.commands.logout
    ? `command -v ${tool.binary} >/dev/null 2>&1 || exit 0\n${tool.commands.logout.map((a) => `'${a}'`).join(' ')} 2>&1`
    : s.kind === 'file'
      ? `rm -f "$HOME/${s.path}" && echo "Signed out of ${tool.name}"`
      : 'true';
  const r = await target.exec(script, { env, timeoutMs: 30_000 });
  return { ok: r.code === 0, output: r.output.trim().slice(-500) };
}
