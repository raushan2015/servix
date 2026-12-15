// Author: RAUSHAN KUMAR CHAUDHARY
/**
 * The MCP server Servix gives an agent CLI for AI Chat, written in each CLI's own config format.
 * A local program the CLI starts itself (stdio).
 */
export interface McpServer {
  name: string;
  command: string;
  args: string[];
}

/** Config file per CLI flavour: Claude Code and Copilot CLI take it on the command line, Gemini CLI and Pi merge it into their settings. */
export function mcpJson(flavour: 'claude' | 'copilot' | 'gemini' | 'pi', servers: McpServer[]): string {
  const entry = ({ command, args }: McpServer) =>
    flavour === 'claude'
      ? { type: 'stdio', command, args }
      : flavour === 'copilot'
        ? { type: 'local', command, args, tools: ['*'] }
        : flavour === 'pi'
          // Pi 1.8+ defaults MCP servers to `codemode` (hidden from direct tool declarations); `direct` keeps `run_command` callable directly.
          ? { command, args, exposure: 'direct', env: { SERVIX_RUN_ID: '${SERVIX_RUN_ID}' } }
          : { command, args };
  return JSON.stringify({ mcpServers: Object.fromEntries(servers.map((s) => [s.name, entry(s)])) }, null, 2) + '\n';
}

/** Codex: a managed block in $CODEX_HOME/config.toml. */
export function mcpCodexToml(servers: McpServer[]): string {
  const blocks = servers.map(
    (s) =>
      `[mcp_servers.${s.name}]\ncommand = ${JSON.stringify(s.command)}\nargs = [${s.args.map((a) => JSON.stringify(a)).join(', ')}]\ndefault_tools_approval_mode = "approve"\n`,
  );
  return `# servix:begin — managed by Servix (the server tools of AI Chat)\n${blocks.join('\n')}# servix:end\n`;
}
