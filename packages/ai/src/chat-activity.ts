// Author: RAUSHAN KUMAR CHAUDHARY
import type { RunEvent } from './cli-types.js';
import { clip } from './cli-tools/parse-util.js';

export type ActivityAction =
  | 'thinking'
  | 'reading'
  | 'searching'
  | 'writing'
  | 'editing'
  | 'creating'
  | 'deleting'
  | 'fetching'
  | 'running'
  | 'planning';

export interface ClassifiedActivity {
  action: ActivityAction;
  target: string;
  tool: string | null;
  /** True when the event represents Servix's own `run_command` MCP tool (which already produces a dedicated step). */
  isServixRunCommand: boolean;
}

const firstLine = (s: string) => {
  const line = s.split('\n').map((l) => l.trim()).find(Boolean) ?? '';
  return clip(line, 140);
};

const SERVIX_RUN_CMD = /^(?:mcp__servix__run_command|servix[./› ]run_command)$/i;

const READ_TOOLS = new Set([
  'read',
  'read_file',
  'view_file',
  'view_file_outline',
  'view_code_item',
  'notebookread',
  'get_file',
]);
const SEARCH_TOOLS = new Set([
  'grep',
  'grep_search',
  'search_file_content',
  'glob',
  'find',
  'find_by_name',
  'ls',
  'list_dir',
  'list_directory',
  'ripgrep',
]);
const WRITE_TOOLS = new Set(['write', 'write_file', 'write_to_file']);
const CREATE_TOOLS = new Set(['create', 'create_file', 'mkdir']);
const EDIT_TOOLS = new Set([
  'edit',
  'multiedit',
  'notebookedit',
  'replace',
  'replace_file_content',
  'multi_replace_file_content',
]);
const DELETE_TOOLS = new Set(['delete', 'remove', 'delete_file', 'remove_file']);
const FETCH_TOOLS = new Set([
  'webfetch',
  'web_fetch',
  'websearch',
  'web_search',
  'google_web_search',
  'search_web',
  'read_url_content',
]);
const PLAN_TOOLS = new Set(['todo', 'todowrite', 'task', 'agent']);
const SHELL_TOOLS = new Set(['bash', 'shell', 'run_shell_command', 'run_command']);

function pickLastArg(rest: string): string {
  const tokens = rest.match(/(?:"[^"]*"|'[^']*'|[^\s|&;><]+)/g) ?? [];
  const args = tokens
    .filter((t) => !t.startsWith('-'))
    .map((t) => t.replace(/^["']|["']$/g, ''))
    .filter((t) => t && t !== '/dev/null');
  const picked = args.length > 1 ? args.at(-1)! : (args[0] ?? '');
  return picked ? clip(picked, 120) : '';
}
function pickArg(rest: string): string {
  const tokens = rest.match(/(?:"[^"]*"|'[^']*'|[^\s|&;><]+)/g) ?? [];
  for (const raw of tokens) {
    if (raw.startsWith('-')) continue;
    const unquoted = raw.replace(/^["']|["']$/g, '');
    if (!unquoted || unquoted === '/dev/null') continue;
    return clip(unquoted, 120);
  }
  return '';
}

/** Strips silent `/dev/null` and fd redirections so real file redirects (`> /etc/foo`) stand out cleanly. */
function stripBenignRedirects(cmd: string): string {
  return cmd
    .replace(/\d*>&\d+/g, '')
    .replace(/\d*>{1,2}\s*\/dev\/null/g, '')
    .trim();
}

/**
 * Classifies one shell command (from `run_command`, `Bash`, `Shell`, etc.) into a human-friendly activity
 * (`reading`, `searching`, `writing`, `editing`, `creating`, `deleting`, `fetching`, or `running`) and concise target.
 */
export function classifyShellActivity(command: string, reason?: string | null): { action: ActivityAction; target: string } {
  const headLine = firstLine(command);
  const cleaned = stripBenignRedirects(headLine);
  const note = reason?.trim() ? clip(reason.trim(), 140) : '';

  // Explicit tee / append / overwrite file redirection
  const teeMatch = /\btee\s+(-a\s+)?("[^"]+"|'[^']+'|[^\s|&;]+)/.exec(cleaned);
  if (teeMatch?.[2]) {
    return {
      action: teeMatch[1] ? 'editing' : 'writing',
      target: clip(teeMatch[2].replace(/^["']|["']$/g, ''), 120),
    };
  }
  const redirMatch = /(>>?)\s*("[^"]+"|'[^']+'|[^\s|&;>]+)/.exec(cleaned);
  if (redirMatch?.[2]) {
    const dest = redirMatch[2].replace(/^["']|["']$/g, '');
    if (dest && !dest.startsWith('&') && dest !== '/dev/null') {
      return {
        action: redirMatch[1] === '>>' ? 'editing' : 'writing',
        target: clip(dest, 120),
      };
    }
  }

  // Strip leading env / sudo wrappers from the primary command
  const primary = cleaned
    .replace(/^(?:(?:sudo|env\s+(?:[A-Za-z_][A-Za-z0-9_]*=\S+\s+)*)\s*)+/, '')
    .trim();
  const cmdName = (/^([^\s|&;]+)/.exec(primary)?.[1] ?? '').split('/').pop()?.toLowerCase() ?? '';
  const rest = primary.slice(primary.indexOf(cmdName) + cmdName.length).trim();

  if (cmdName === 'rm' || cmdName === 'rmdir' || cmdName === 'unlink') {
    return { action: 'deleting', target: pickArg(rest) || note || headLine };
  }
  if (cmdName === 'mkdir' || cmdName === 'touch' || cmdName === 'mktemp') {
    return { action: 'creating', target: pickArg(rest) || note || headLine };
  }
  if ((cmdName === 'sed' && /\s-[a-zA-Z]*i\b/.test(primary)) || (cmdName === 'perl' && /\s-[a-zA-Z]*i\b/.test(primary)) || cmdName === 'patch') {
    const target = pickLastArg(rest) || note || headLine;
    return { action: 'editing', target };
  }
  if (cmdName === 'mv' || cmdName === 'chmod' || cmdName === 'chown') {
    return { action: 'editing', target: pickArg(rest) || note || headLine };
  }
  if (cmdName === 'cp' || cmdName === 'ln') {
    return { action: 'creating', target: pickArg(rest) || note || headLine };
  }
  if (cmdName === 'curl' || cmdName === 'wget') {
    const url = /https?:\/\/[^\s'"]+/.exec(primary)?.[0];
    return { action: 'fetching', target: url ? clip(url, 120) : note || headLine };
  }
  if (cmdName === 'grep' || cmdName === 'rg' || cmdName === 'find' || cmdName === 'fd' || cmdName === 'locate' || cmdName === 'ls' || cmdName === 'which') {
    return { action: 'searching', target: pickArg(rest) || note || headLine };
  }
  if (cmdName === 'sed' || cmdName === 'awk') {
    return { action: 'reading', target: pickLastArg(rest) || note || headLine };
  }
  if (
    cmdName === 'cat' ||
    cmdName === 'head' ||
    cmdName === 'tail' ||
    cmdName === 'less' ||
    cmdName === 'more' ||
    cmdName === 'stat' ||
    cmdName === 'file' ||
    cmdName === 'wc' ||
    cmdName === 'readlink' ||
    cmdName === 'journalctl' ||
    cmdName === 'dmesg' ||
    cmdName === 'ps' ||
    cmdName === 'df' ||
    cmdName === 'du' ||
    cmdName === 'free' ||
    cmdName === 'uptime' ||
    cmdName === 'uname' ||
    cmdName === 'ss' ||
    cmdName === 'ip'
  ) {
    return { action: 'reading', target: pickArg(rest) || note || headLine };
  }

  return { action: 'running', target: note || headLine };
}

/** Converts a CLI stream `RunEvent` into a structured `ChatActivity` payload, or `null` for plain message text/noise. */
export function classifyActivityEvent(event: RunEvent): ClassifiedActivity | null {
  if (event.kind === 'thinking') {
    const target = firstLine(event.text);
    return target ? { action: 'thinking', target, tool: null, isServixRunCommand: false } : null;
  }
  if (event.kind !== 'tool') return null;

  const sep = event.text.indexOf(': ');
  const tool = (sep >= 0 ? event.text.slice(0, sep) : event.text).trim();
  const hint = (sep >= 0 ? event.text.slice(sep + 2) : '').trim();
  const key = tool.toLowerCase();

  const isServixRunCommand =
    SERVIX_RUN_CMD.test(tool) ||
    (key === 'call_mcp_tool' && /\bservix\s*›\s*run_command\b/i.test(hint));

  if (isServixRunCommand && hint && !/\bservix\s*›\s*run_command\b/i.test(hint)) {
    const shell = classifyShellActivity(hint);
    return { ...shell, tool: 'run_command', isServixRunCommand: true };
  }
  if (isServixRunCommand) {
    return { action: 'running', target: 'server command', tool: 'run_command', isServixRunCommand: true };
  }

  if (READ_TOOLS.has(key)) return { action: 'reading', target: hint || tool, tool, isServixRunCommand: false };
  if (SEARCH_TOOLS.has(key)) return { action: 'searching', target: hint || tool, tool, isServixRunCommand: false };
  if (WRITE_TOOLS.has(key)) return { action: 'writing', target: hint || tool, tool, isServixRunCommand: false };
  if (CREATE_TOOLS.has(key)) return { action: 'creating', target: hint || tool, tool, isServixRunCommand: false };
  if (DELETE_TOOLS.has(key)) return { action: 'deleting', target: hint || tool, tool, isServixRunCommand: false };
  if (EDIT_TOOLS.has(key)) {
    if (hint.startsWith('add ')) return { action: 'creating', target: hint.slice(4), tool, isServixRunCommand: false };
    if (hint.startsWith('delete ')) return { action: 'deleting', target: hint.slice(7), tool, isServixRunCommand: false };
    if (hint.startsWith('update ')) return { action: 'editing', target: hint.slice(7), tool, isServixRunCommand: false };
    return { action: 'editing', target: hint || tool, tool, isServixRunCommand: false };
  }
  if (FETCH_TOOLS.has(key)) return { action: 'fetching', target: hint || tool, tool, isServixRunCommand: false };
  if (PLAN_TOOLS.has(key)) return { action: 'planning', target: hint || tool, tool, isServixRunCommand: false };
  if (SHELL_TOOLS.has(key)) return { ...classifyShellActivity(hint || tool), tool, isServixRunCommand: false };

  return { action: 'running', target: hint || tool, tool, isServixRunCommand: false };
}
