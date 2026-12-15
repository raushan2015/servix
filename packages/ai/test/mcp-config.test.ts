// Author: RAUSHAN KUMAR CHAUDHARY
import { describe, expect, it } from 'vitest';
import { mcpCodexToml, mcpJson, SERVER_MCP_SCRIPT, serverMcpServer } from '../src/index.js';

const servers = [serverMcpServer('/root')];

describe('MCP servers for vendor CLIs', () => {
  it('writes each CLI its own format', () => {
    expect(JSON.parse(mcpJson('claude', servers)).mcpServers.servix).toEqual({ type: 'stdio', command: 'sh', args: ['/root/.servix/server-mcp.sh'] });
    expect(JSON.parse(mcpJson('copilot', servers)).mcpServers.servix).toEqual({ type: 'local', command: 'sh', args: ['/root/.servix/server-mcp.sh'], tools: ['*'] });
    expect(Object.keys(JSON.parse(mcpJson('gemini', servers)).mcpServers)).toEqual(['servix']);
    expect(JSON.parse(mcpJson('pi', servers)).mcpServers.servix).toEqual({
      command: 'sh',
      args: ['/root/.servix/server-mcp.sh'],
      exposure: 'direct',
      env: { SERVIX_RUN_ID: '${SERVIX_RUN_ID}' },
    });
    const toml = mcpCodexToml(servers);
    expect(toml.startsWith('# servix:begin')).toBe(true);
    expect(toml.trimEnd().endsWith('# servix:end')).toBe(true);
    expect(toml).toContain('[mcp_servers.servix]\ncommand = "sh"\nargs = ["/root/.servix/server-mcp.sh"]\ndefault_tools_approval_mode = "approve"');
  });

  it('the program finds its run and ends quietly without one', () => {
    expect(SERVER_MCP_SCRIPT).toContain('base="/tmp/servix-run-$id"');
    expect(SERVER_MCP_SCRIPT).toContain('[ -e "$base.mcp-in" ] || exit 0');
  });
});
