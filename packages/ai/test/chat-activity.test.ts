// Author: RAUSHAN KUMAR CHAUDHARY
import { describe, expect, it } from 'vitest';
import { classifyActivityEvent, classifyShellActivity } from '../src/chat-activity.js';

describe('chat activity classification', () => {
  it('classifies native CLI tool events across reading, writing, editing, creating, searching, deleting, fetching, planning, and thinking', () => {
    expect(classifyActivityEvent({ kind: 'thinking', text: 'Inspecting nginx vhost files\nMore details' })).toEqual({
      action: 'thinking',
      target: 'Inspecting nginx vhost files',
      tool: null,
      isServixRunCommand: false,
    });

    expect(classifyActivityEvent({ kind: 'tool', text: 'Read: /etc/nginx/nginx.conf' })).toMatchObject({
      action: 'reading',
      target: '/etc/nginx/nginx.conf',
    });
    expect(classifyActivityEvent({ kind: 'tool', text: 'view_file: /workspaces/p/hello.txt' })).toMatchObject({
      action: 'reading',
      target: '/workspaces/p/hello.txt',
    });
    expect(classifyActivityEvent({ kind: 'tool', text: 'Grep: server_name' })).toMatchObject({
      action: 'searching',
      target: 'server_name',
    });
    expect(classifyActivityEvent({ kind: 'tool', text: 'write_to_file: /srv/app/config.yml' })).toMatchObject({
      action: 'writing',
      target: '/srv/app/config.yml',
    });
    expect(classifyActivityEvent({ kind: 'tool', text: 'replace_file_content: /etc/hosts' })).toMatchObject({
      action: 'editing',
      target: '/etc/hosts',
    });
    expect(classifyActivityEvent({ kind: 'tool', text: 'Edit: add src/new-file.ts' })).toMatchObject({
      action: 'creating',
      target: 'src/new-file.ts',
    });
    expect(classifyActivityEvent({ kind: 'tool', text: 'Edit: update src/a.ts' })).toMatchObject({
      action: 'editing',
      target: 'src/a.ts',
    });
    expect(classifyActivityEvent({ kind: 'tool', text: 'Edit: delete old.ts' })).toMatchObject({
      action: 'deleting',
      target: 'old.ts',
    });
    expect(classifyActivityEvent({ kind: 'tool', text: 'WebFetch: https://example.com/docs' })).toMatchObject({
      action: 'fetching',
      target: 'https://example.com/docs',
    });
    expect(classifyActivityEvent({ kind: 'tool', text: 'todo: Check disk usage' })).toMatchObject({
      action: 'planning',
      target: 'Check disk usage',
    });
    expect(classifyActivityEvent({ kind: 'text', text: 'Done.' })).toBeNull();
  });

  it('recognizes Servix MCP run_command wrappers and classifies underlying shell commands', () => {
    expect(classifyActivityEvent({ kind: 'tool', text: 'mcp__servix__run_command: cat /etc/os-release' })).toEqual({
      action: 'reading',
      target: '/etc/os-release',
      tool: 'run_command',
      isServixRunCommand: true,
    });
    expect(classifyActivityEvent({ kind: 'tool', text: 'call_mcp_tool: servix › run_command' })).toEqual({
      action: 'running',
      target: 'server command',
      tool: 'run_command',
      isServixRunCommand: true,
    });
  });

  it('classifies shell commands accurately for reading, searching, writing, editing, creating, deleting, fetching, and running', () => {
    expect(classifyShellActivity('cat /etc/nginx/nginx.conf 2>/dev/null')).toEqual({
      action: 'reading',
      target: '/etc/nginx/nginx.conf',
    });
    expect(classifyShellActivity('grep -rn "error" /var/log/syslog')).toEqual({
      action: 'searching',
      target: 'error',
    });
    expect(classifyShellActivity("cat <<'EOF' > /etc/caddy/Caddyfile\nexample.com")).toEqual({
      action: 'writing',
      target: '/etc/caddy/Caddyfile',
    });
    expect(classifyShellActivity('echo "127.0.0.1 app.local" | tee -a /etc/hosts')).toEqual({
      action: 'editing',
      target: '/etc/hosts',
    });
    expect(classifyShellActivity('sed -i "s/80/443/" /etc/nginx/sites-enabled/default')).toEqual({
      action: 'editing',
      target: '/etc/nginx/sites-enabled/default',
    });
    expect(classifyShellActivity('mkdir -p /srv/app/data')).toEqual({
      action: 'creating',
      target: '/srv/app/data',
    });
    expect(classifyShellActivity('rm -f /tmp/stale.pid')).toEqual({
      action: 'deleting',
      target: '/tmp/stale.pid',
    });
    expect(classifyShellActivity('curl -fsSL https://example.com/health')).toEqual({
      action: 'fetching',
      target: 'https://example.com/health',
    });
    expect(classifyShellActivity('docker ps -a', 'List containers')).toEqual({
      action: 'running',
      target: 'List containers',
    });
  });
});
