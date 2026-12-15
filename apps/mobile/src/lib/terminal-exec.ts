// Author: RAUSHAN KUMAR CHAUDHARY
import type { ExecResult, FileEntry } from '@servix/types';
import { Platform } from 'react-native';
import { buildPeerStreamSocketUrl, buildTicketedSocketUrl } from './socket-ticket';

const ANSI_CSI_RE = new RegExp(`${String.fromCharCode(27)}\\[[0-9;?]*[A-Za-z]`, 'g');
const ANSI_OSC_RE = new RegExp(
  `${String.fromCharCode(27)}\\][^${String.fromCharCode(7)}]*${String.fromCharCode(7)}`,
  'g',
);
const ANSI_CHARSET_RE = new RegExp(`${String.fromCharCode(27)}[()][A-Za-z0-9]`, 'g');

function stripAnsi(raw: string): string {
  return raw
    .replace(ANSI_CSI_RE, '')
    .replace(ANSI_OSC_RE, '')
    .replace(ANSI_CHARSET_RE, '')
    .replace(/\r/g, '');
}

function shellQuote(value: string): string {
  return `'${value.replace(/'/g, "'\\''")}'`;
}

function makeNonce(): string {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Commands that should still require explicit password step-up confirmation.
 * All read-only and routine commands run directly on the authenticated bash PTY
 * without nagging the user with "Confirm it's you".
 */
const DESTRUCTIVE_CMD_RE =
  /(?:^|[;&|]\s*)(?:sudo\b|su\b|reboot\b|shutdown\b|poweroff\b|halt\b|init\s+[06]\b|mkfs(?:\.[a-z0-9]+)?\b|wipefs\b|fdisk\b|sfdisk\b|parted\b|dd\s+if=|rm\s+-[a-z]*r[a-z]*f[a-z]*\s+\/(?:\s|$|\*))/i;

export function isDestructiveShellCommand(command: string): boolean {
  return DESTRUCTIVE_CMD_RE.test(command.trim());
}

function runDirectPtySocket(
  wsUrl: string,
  command: string,
  cwd: string,
  timeoutMs: number,
): Promise<ExecResult> {
  return new Promise((resolve, reject) => {
    if (typeof WebSocket === 'undefined') {
      reject(new Error('WebSocket unavailable'));
      return;
    }

    const nonce = makeNonce();
    const beginMarker = `__SX_B_${nonce}__`;
    const endMarker = `__SX_E_${nonce}__`;
    const endRe = new RegExp(`${endMarker}:(\\d+)`);

    const cmdLine =
      `stty -echo 2>/dev/null; ` +
      `printf '\\n__SX_B''_${nonce}__\\n'; ` +
      `(cd ${shellQuote(cwd || '/root')} 2>/dev/null || true; ${command}); ` +
      `__sx_rc=$?; ` +
      `printf '\\n__SX_E''_${nonce}__:%d\\n' "$__sx_rc"; ` +
      `exit 0\n`;

    let settled = false;
    let sent = false;
    let sendTimer: ReturnType<typeof setTimeout> | null = null;
    let rawBuf = '';
    const decoder = typeof TextDecoder !== 'undefined' ? new TextDecoder('utf-8') : null;
    let ws: WebSocket;

    const finish = (err: Error | null, res?: ExecResult) => {
      if (settled) return;
      settled = true;
      clearTimeout(overallTimer);
      if (sendTimer) clearTimeout(sendTimer);
      try {
        ws?.close();
      } catch {
        // ignore
      }
      if (err) reject(err);
      else if (res) resolve(res);
    };

    const overallTimer = setTimeout(() => {
      finish(new Error('Terminal command timed out'));
    }, timeoutMs);

    try {
      ws = new WebSocket(wsUrl);
      ws.binaryType = 'arraybuffer';
    } catch (err) {
      finish(err instanceof Error ? err : new Error('Failed to open WebSocket'));
      return;
    }

    const sendCmd = () => {
      if (sent || settled || ws.readyState !== WebSocket.OPEN) return;
      sent = true;
      if (sendTimer) {
        clearTimeout(sendTimer);
        sendTimer = null;
      }
      try {
        ws.send(JSON.stringify({ t: 'in', d: cmdLine }));
      } catch (err) {
        finish(err instanceof Error ? err : new Error('Failed to send command'));
      }
    };

    const extractCompleted = (): ExecResult | null => {
      const clean = stripAnsi(rawBuf);
      const bIdx = clean.indexOf(beginMarker);
      if (bIdx === -1) return null;
      const afterBegin = clean.slice(bIdx + beginMarker.length);
      const match = endRe.exec(afterBegin);
      if (!match) return null;
      let out = afterBegin.slice(0, match.index);
      if (out.startsWith('\n')) out = out.slice(1);
      if (out.endsWith('\n')) out = out.slice(0, -1);
      return {
        output: out,
        exitCode: Number(match[1]) || 0,
        truncated: false,
      };
    };

    ws.onopen = () => {
      sendTimer = setTimeout(sendCmd, 220);
    };

    ws.onmessage = async (event) => {
      if (settled) return;
      let chunk = '';
      if (typeof event.data === 'string') {
        try {
          const parsed = JSON.parse(event.data) as { t?: string; message?: string };
          if (parsed.t === 'error') {
            finish(new Error(parsed.message || 'Terminal session error'));
            return;
          }
          if (parsed.t === 'exit') {
            return;
          }
        } catch {
          chunk = event.data;
        }
      } else if (event.data instanceof ArrayBuffer) {
        chunk = decoder
          ? decoder.decode(new Uint8Array(event.data), { stream: true })
          : String.fromCharCode(...new Uint8Array(event.data));
      } else if (
        event.data &&
        typeof (event.data as Blob).arrayBuffer === 'function'
      ) {
        const ab = await (event.data as Blob).arrayBuffer();
        chunk = decoder
          ? decoder.decode(new Uint8Array(ab), { stream: true })
          : String.fromCharCode(...new Uint8Array(ab));
      }

      if (!sent && chunk.length > 0) {
        if (sendTimer) clearTimeout(sendTimer);
        sendTimer = setTimeout(sendCmd, 60);
      }

      if (!chunk) return;
      rawBuf += chunk;
      const done = extractCompleted();
      if (done) {
        finish(null, done);
      }
    };

    ws.onerror = () => {
      finish(new Error('Terminal WebSocket error'));
    };

    ws.onclose = () => {
      if (!settled) {
        const done = extractCompleted();
        if (done) {
          finish(null, done);
        } else {
          finish(new Error('Terminal WebSocket closed early'));
        }
      }
    };
  });
}

async function runViaWebProxy(
  wsUrl: string,
  command: string,
  cwd: string,
  timeoutMs: number,
): Promise<ExecResult> {
  if (typeof window === 'undefined') {
    throw new Error('Web proxy unavailable');
  }
  const sameOrigin = `${window.location.origin}/__servix_terminal_exec`;
  const candidates =
    window.location.protocol === 'https:'
      ? [sameOrigin]
      : [sameOrigin, `${window.location.protocol}//${window.location.hostname}:8089/__servix_terminal_exec`];

  let lastErr: Error = new Error('Terminal proxy unavailable');
  for (const url of candidates) {
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ wsUrl, command, cwd, timeoutMs }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { message?: string } | null;
        lastErr = new Error(body?.message || `Terminal proxy error (${res.status})`);
        continue;
      }
      const data = (await res.json()) as { output?: string; exitCode?: number };
      return {
        output: data.output ?? '',
        exitCode: data.exitCode ?? 0,
        truncated: false,
      };
    } catch (err) {
      lastErr = err instanceof Error ? err : new Error('Terminal proxy request failed');
    }
  }
  throw lastErr;
}

/**
 * Executes a shell command on the server via the authenticated `/api/v1/ai-agents/terminal?mode=shell`
 * PTY WebSocket (`exec bash -l`). Does NOT trigger password step-up.
 */
export async function runTicketedShellCommand(
  serverId: string,
  command: string,
  cwd = '/root',
  timeoutMs = 20_000,
  activePeerId: string | null = null,
): Promise<ExecResult> {
  const path = '/ai-agents/terminal?mode=shell&cols=160&rows=40';
  const openUrl = () =>
    activePeerId
      ? buildPeerStreamSocketUrl(serverId, activePeerId, 'terminal', { mode: 'shell' }, { cols: '160', rows: '40' })
      : buildTicketedSocketUrl(serverId, path);
  const wsUrl = await openUrl();

  const isHttpsToInsecureWs =
    Platform.OS === 'web' &&
    typeof window !== 'undefined' &&
    window.location.protocol === 'https:' &&
    wsUrl.startsWith('ws://');

  if (isHttpsToInsecureWs) {
    return runViaWebProxy(wsUrl, command, cwd, timeoutMs);
  }

  try {
    return await runDirectPtySocket(wsUrl, command, cwd, timeoutMs);
  } catch (directErr) {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      // Request a fresh one-time ticket (tickets are single-use) and retry through the Node proxy
      const freshWsUrl = await openUrl();
      return runViaWebProxy(freshWsUrl, command, cwd, timeoutMs);
    }
    throw directErr;
  }
}

function guessKind(name: string, isDir: boolean): string {
  if (isDir) return 'Folder';
  const lower = name.toLowerCase();
  if (lower.endsWith('.sh') || lower.endsWith('.bash')) return 'Shell';
  if (lower.endsWith('.json')) return 'JSON';
  if (lower.endsWith('.yml') || lower.endsWith('.yaml')) return 'YAML';
  if (lower.endsWith('.md')) return 'Markdown';
  if (lower.endsWith('.log')) return 'Log';
  if (lower.endsWith('.conf') || lower.endsWith('.cfg') || lower.endsWith('.ini')) return 'Config';
  if (lower.endsWith('.txt')) return 'Text';
  if (lower.endsWith('.gz') || lower.endsWith('.tar') || lower.endsWith('.zip')) return 'Archive';
  return 'File';
}

/**
 * Lists any host directory (including `/` with all 22 root entries and real mtimes)
 * using the authenticated terminal PTY when `/server/files/list` restricts paths to `allRoots()`.
 */
export async function listDirectoryViaShell(
  serverId: string,
  dirPath: string,
  activePeerId: string | null = null,
): Promise<FileEntry[]> {
  const normalized = dirPath.replace(/\/+$/, '') || '/';
  const quoted = shellQuote(normalized);
  const cmd =
    `cd ${quoted} && for f in *; do ` +
    `[ -e "$f" ] || [ -L "$f" ] || continue; ` +
    `if [ -d "$f" ]; then t=dir; elif [ -L "$f" ]; then t=symlink; else t=file; fi; ` +
    `sz=$(stat -L -c '%s' -- "$f" 2>/dev/null || stat -c '%s' -- "$f" 2>/dev/null || echo 0); ` +
    `mt=$(stat -c '%Y' -- "$f" 2>/dev/null || stat -L -c '%Y' -- "$f" 2>/dev/null || echo 0); ` +
    `printf '%s\\t%s\\t%s\\t%s\\n' "$t" "$sz" "$mt" "$f"; ` +
    `done`;

  const res = await runTicketedShellCommand(serverId, cmd, normalized, 12_000, activePeerId);
  if (res.exitCode !== 0 && !res.output.trim()) {
    throw new Error(`Could not list ${normalized}`);
  }

  const entries: FileEntry[] = [];
  for (const rawLine of res.output.split('\n')) {
    const line = rawLine.trimEnd();
    if (!line) continue;
    const parts = line.split('\t');
    if (parts.length < 4) continue;
    const [rawType, rawSize, rawEpoch, ...nameParts] = parts;
    const name = nameParts.join('\t').trim();
    if (!name || name === '.' || name === '..' || /^\.ssh$|^\.gnupg$/.test(name)) {
      continue;
    }
    const type: FileEntry['type'] =
      rawType === 'dir' ? 'dir' : rawType === 'symlink' ? 'symlink' : 'file';
    const isDir = type === 'dir';
    const sizeNum = Number(rawSize);
    const epochNum = Number(rawEpoch);
    const modifiedAt =
      Number.isFinite(epochNum) && epochNum > 0
        ? new Date(epochNum * 1000).toISOString()
        : '';
    const fullPath = normalized === '/' ? `/${name}` : `${normalized}/${name}`;
    entries.push({
      name,
      path: fullPath,
      type,
      size: isDir ? 0 : Number.isFinite(sizeNum) ? sizeNum : 0,
      modifiedAt,
      kind: guessKind(name, isDir),
    });
  }

  return entries.sort(
    (a, b) =>
      Number(b.type === 'dir') - Number(a.type === 'dir') ||
      a.name.localeCompare(b.name, undefined, { numeric: true }),
  );
}
