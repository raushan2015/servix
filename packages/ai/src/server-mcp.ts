// Author: RAUSHAN KUMAR CHAUDHARY
import type { McpServer } from './mcp-config.js';

/**
 * The server tools of AI Chat for the agent CLIs: an MCP server named "servix" that a CLI starts as a small
 * shell program. The program only carries messages: each line the CLI writes goes into the run's inbox file,
 * which the host agent reads, and the answer comes back as a file. No network and no secret are involved — the
 * run is found by its id.
 */
export const SERVER_MCP = {
  serverName: 'servix',
  /** Under the home folder the CLIs run in. */
  script: '.servix/server-mcp.sh',
  /** Files of one run: `<base>.mcp-in` (lines "key<TAB>message") and `<base>.mcp-out.<key>` (one answer each). */
  base: (runId: string) => `/tmp/servix-run-${runId}`,
  /** Seconds the program waits for one answer before it goes on to the next message. */
  answerSeconds: 600,
} as const;

export const serverMcpServer = (home: string): McpServer => ({ name: SERVER_MCP.serverName, command: 'sh', args: [`${home}/${SERVER_MCP.script}`] });

/**
 * POSIX sh. The run id comes from the environment, or — for CLIs that start
 * their MCP servers with a cleaned environment — from the nearest parent
 * process that has it. Without a run (someone started the CLI by hand in the
 * terminal) the program ends at once and the CLI goes on without these tools.
 */
export const SERVER_MCP_SCRIPT = `#!/bin/sh
# servix:managed — Servix, the server tools of AI Chat. Rewritten at every run.
id="\${SERVIX_RUN_ID:-}"
pid=$PPID
while [ -z "$id" ] && [ -n "$pid" ] && [ "$pid" -gt 1 ] 2>/dev/null; do
  id=$(tr '\\0' '\\n' < "/proc/$pid/environ" 2>/dev/null | sed -n 's/^SERVIX_RUN_ID=//p' | head -n 1)
  pid=$(sed 's/^.*) //' "/proc/$pid/stat" 2>/dev/null | cut -d ' ' -f 2)
done
case "$id" in *[!0-9a-f-]* | '') exit 0 ;; esac
base="${SERVER_MCP.base('$id')}"
[ -e "$base.mcp-in" ] || exit 0
n=0
while IFS= read -r line; do
  [ -n "$line" ] || continue
  n=$((n + 1))
  key="$$-$n"
  printf '%s\\t%s\\n' "$key" "$line" >> "$base.mcp-in"
  tries=0
  while [ ! -e "$base.mcp-out.$key" ] && [ "$tries" -lt ${SERVER_MCP.answerSeconds * 5} ]; do
    sleep 0.2
    tries=$((tries + 1))
  done
  if [ -e "$base.mcp-out.$key" ]; then
    cat "$base.mcp-out.$key"
    rm -f "$base.mcp-out.$key" 2>/dev/null || true
  fi
done
`;
