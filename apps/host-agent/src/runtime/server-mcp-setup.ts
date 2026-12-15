// Author: RAUSHAN KUMAR CHAUDHARY
import { ANTIGRAVITY_CHAT, ANTIGRAVITY_CHAT_HOOK, antigravityChatHooks, HERMES_RUN_USER, mcpCodexToml, mcpJson, SERVER_MCP, SERVER_MCP_SCRIPT, serverMcpServer, type CliToolDefinition } from '@servix/ai';
import type { RuntimeDetection } from '@servix/types';
import { AgentError } from '../http.js';
import { hermesBaseDir, runtimeEnv } from './paths.js';
import type { Target } from './target.js';

const b64 = (s: string) => Buffer.from(s, 'utf8').toString('base64');
const q = (v: string) => `'${v.replace(/'/g, `'\\''`)}'`;
const write = (path: string, content: string) => `printf '%s' '${b64(content)}' | base64 -d > "${path}"`;
/**
 * Gemini CLI, Antigravity CLI and Pi keep MCP servers in a JSON file of their own: our entry is merged in (with node,
 * which they need anyway). The entry of versions before 1.0.314 ("techshan", whose script has moved) goes.
 */
const merge = (file: string, json: string) =>
  `node -e 'const fs=require("fs");const f=process.env.HOME+"/${file}";let s={};try{s=JSON.parse(fs.readFileSync(f,"utf8"))}catch{}const add=JSON.parse(Buffer.from(process.argv[1],"base64").toString()).mcpServers;const m={...(s.mcpServers||{}),...add};delete m.techshan;s.mcpServers=m;fs.writeFileSync(f,JSON.stringify(s,null,2))' '${b64(json)}' 2>/dev/null || true`;

/**
 * What Gemini CLI may not use in an answer of AI Chat: its shell and its file writing. A settings file of the
 * run alone (GEMINI_CLI_SYSTEM_SETTINGS_PATH), so the person's own Gemini CLI in a terminal keeps all its tools.
 */
const GEMINI_CHAT = JSON.stringify({ tools: { exclude: ['run_shell_command', 'write_file', 'replace'] }, excludeTools: ['run_shell_command', 'write_file', 'replace'] }, null, 2);

/**
 * Points the CLI of an AI Chat answer at Servix's MCP server (the server tools). Returns the config file to pass
 * on the command line (Claude Code, Copilot CLI); Codex, Gemini CLI, Antigravity CLI, Pi and Hermes read their own
 * config files, which get a Servix-managed entry — the program behind it ends at once when it is not started by
 * a run of AI Chat, so the person's own sessions in a terminal are left as they are. No servers = nothing could
 * be written, and the answer can then only talk.
 */
export async function prepareServerMcp(target: Target, d: RuntimeDetection, home: string, tool: CliToolDefinition, chatDir: string, log: (s: string) => void, profile?: string): Promise<{ configPath: string | null; servers: string[] }> {
  const env = { ...runtimeEnv(d.toolsDir, home), TOOLS: d.toolsDir };
  const servers = [serverMcpServer(home)];
  const dir = `${home}/.servix`;
  const hooks = `${chatDir}/${ANTIGRAVITY_CHAT.hooks}`;
  const safeProfile = profile && /^[a-z0-9_-]{1,64}$/i.test(profile) ? profile : null;
  const hermesBase = hermesBaseDir(d.os.family);
  const hermesSandboxHome = `${hermesBase}/home`;
  const hermesHostHome = `${home}/.hermes`;
  const hermesServers = [serverMcpServer(hermesSandboxHome)];
  const hermesSetup =
    tool.key === 'hermes'
      ? [
          `if [ -d ${q(`${hermesBase}/install`)} ] || grep -qs ${HERMES_RUN_USER} "$(command -v hermes 2>/dev/null || true)" 2>/dev/null; then eff_home=${q(hermesSandboxHome)}; sandbox=1; else eff_home=${q(hermesHostHome)}; sandbox=0; fi`,
          `mkdir -p "$eff_home/.servix"`,
          `printf '%s' '${b64(SERVER_MCP_SCRIPT)}' | base64 -d > "$eff_home/${SERVER_MCP.script}"`,
          `chmod 755 "$eff_home/${SERVER_MCP.script}"`,
          `if [ "$sandbox" = 1 ] && id -u ${HERMES_RUN_USER} >/dev/null 2>&1; then chown -R ${HERMES_RUN_USER} "$eff_home/.servix"; fi`,
          `mcp_args=$(node -e 'process.stdout.write(JSON.stringify([process.argv[1]]))' "$eff_home/${SERVER_MCP.script}")`,
          ...hermesServers.flatMap((s) =>
            safeProfile
              ? [
                  `hermes -p ${q(safeProfile)} config set ${q(`mcp_servers.${s.name}.command`)} ${q(s.command)} >/dev/null`,
                  `hermes -p ${q(safeProfile)} config set ${q(`mcp_servers.${s.name}.args`)} "$mcp_args" >/dev/null`,
                  `hermes -p ${q(safeProfile)} config set ${q(`mcp_servers.${s.name}.env.SERVIX_RUN_ID`)} ${q('${SERVIX_RUN_ID}')} >/dev/null 2>&1 || true`,
                  `hermes -p ${q(safeProfile)} config set tools.tool_search.enabled off >/dev/null 2>&1 || true`,
                  // Default profile hosts the Messaging Gateway without SERVIX_RUN_ID: keep servix MCP off default.
                  `hermes config unset ${q(`mcp_servers.${s.name}`)} >/dev/null 2>&1 || true`,
                ]
              : [
                  `hermes config set ${q(`mcp_servers.${s.name}.command`)} ${q(s.command)} >/dev/null`,
                  `hermes config set ${q(`mcp_servers.${s.name}.args`)} "$mcp_args" >/dev/null`,
                  `hermes config set ${q(`mcp_servers.${s.name}.env.SERVIX_RUN_ID`)} ${q('${SERVIX_RUN_ID}')} >/dev/null 2>&1 || true`,
                  `hermes config set tools.tool_search.enabled off >/dev/null 2>&1 || true`,
                ],
          ),
        ]
      : [];
  const script = [
    `rm -f "${dir}/antigravity-chat.ok"`,
    'set -e',
    // Antigravity CLI: what it may use is decided by a hook in the folder of the run. First, so that nothing else can stand in its way.
    `mkdir -p "${dir}" "$(dirname "${hooks}")"`,
    write(`${home}/${ANTIGRAVITY_CHAT.script}`, ANTIGRAVITY_CHAT_HOOK),
    write(hooks, antigravityChatHooks(home)),
    // The hook answers "deny" to a shell call, here and now, or the run is not started.
    `printf '%s' '{"toolCall":{"name":"run_command","args":{"CommandLine":"id"}}}' | node "${home}/${ANTIGRAVITY_CHAT.script}" | grep -q '"decision":"deny"' && touch "${dir}/antigravity-chat.ok" || rm -f "${dir}/antigravity-chat.ok"`,
    'set +e',
    `mkdir -p "$HOME/.codex" "$HOME/.gemini/config" "$HOME/.pi/agent"`,
    write(`${home}/${SERVER_MCP.script}`, SERVER_MCP_SCRIPT),
    write(`${dir}/mcp-claude.json`, mcpJson('claude', servers)),
    write(`${dir}/mcp-copilot.json`, mcpJson('copilot', servers)),
    write(`${dir}/gemini-chat.json`, GEMINI_CHAT),
    // Codex: replace our block in config.toml (and the one of versions before 1.0.314), keep everything else.
    `f="$HOME/.codex/config.toml"; touch "$f"; sed -i -e '/^# servix:begin/,/^# servix:end/d' -e '/^# techshan:begin/,/^# techshan:end/d' "$f"; printf '%s' '${b64(mcpCodexToml(servers))}' | base64 -d >> "$f"`,
    merge('.gemini/config/mcp_config.json', mcpJson('gemini', servers)),
    merge('.gemini/settings.json', mcpJson('gemini', servers)),
    merge('.pi/agent/mcp.json', mcpJson('pi', servers)),
    // Hermes keeps them in its config.yaml, which only Hermes itself rewrites safely (inside its isolated HERMES_HOME).
    ...hermesSetup,
  ].join('\n');
  const r = await target.exec(script, { env, timeoutMs: 60_000 });
  if (tool.key === 'antigravity-cli' && (await target.exec(`test -s "${hooks}" && test -e "${dir}/antigravity-chat.ok"`, { env, timeoutMs: 10_000 })).code !== 0) {
    throw new AgentError(503, 'TOOLS_NOT_RESTRICTED', 'Antigravity CLI is not started: its own shell and file tools could not be switched off for AI Chat.');
  }
  if (r.code !== 0) {
    log(`[servix] could not set up the server tools: ${r.output.slice(-200)}`);
    return { configPath: null, servers: [] };
  }
  const configPath = tool.key === 'claude-code' ? `${dir}/mcp-claude.json` : tool.key === 'copilot-cli' ? `${dir}/mcp-copilot.json` : null;
  return { configPath, servers: (tool.key === 'hermes' ? hermesServers : servers).map((s) => s.name) };
}
