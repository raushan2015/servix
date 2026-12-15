<!-- Author: RAUSHAN KUMAR CHAUDHARY -->
# @servix/ai

The vendors' agent CLIs Servix works with, one file each in `src/cli-tools`: how a CLI is installed, updated,
signed in, and run for one answer of AI Chat — with its own shell and file writing switched off — and how its
output is read. Also the MCP server that gives a run Servix's `run_command` tool (`src/server-mcp.ts`) and the
hook that restricts Antigravity CLI (`src/antigravity-chat.ts`). Servix calls no model itself.
