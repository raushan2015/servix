// Author: RAUSHAN KUMAR CHAUDHARY
import type { FileEntry } from '@servix/types';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Check,
  ClipboardPaste,
  Code2,
  Copy,
  Eraser,
  Folder,
  History,
  Keyboard as KeyboardIcon,
  Layers,
  Lock,
  MoreHorizontal,
  Play,
  Plus,
  RotateCw,
  Send,
  Sparkles,
  Terminal,
  Trash2,
  X,
  Zap,
} from 'lucide-react-native';
import { useRouter } from 'expo-router';
import { AppHeader } from '@/components/app-header';
import { Button } from '@/components/button';
import { EmptyState } from '@/components/empty-state';
import { ListRow } from '@/components/list-row';
import { Sheet } from '@/components/sheet';
import { StatusPill } from '@/components/status-pill';
import { TextField } from '@/components/text-field';
import { hasPermission, useMe } from '@/features/profile/api/queries';
import { useServerOverview } from '@/features/server/api/queries';
import { RemotePeerBanner } from '@/features/connect/components/remote-peer-banner';
import { useCurrentServer } from '@/features/servers/server-context';
import { peerAwareServerApi } from '@/lib/server-aware-api';
import {
  clearClipboardHistory,
  copyToClipboard,
  getClipboardHistory,
  readFromClipboard,
  recordClipboardEntry,
} from '@/lib/clipboard';
import { isDemoServer } from '@/lib/demo-mode';
import { bytes, dateTime } from '@/lib/format';
import { t, tk } from '@/lib/i18n';
import { qs } from '@/lib/query-keys';
import { buildPeerStreamSocketUrl, buildTicketedSocketUrl } from '@/lib/socket-ticket';
import { listDirectoryViaShell } from '@/lib/terminal-exec';
import { colors, radii, spacing } from '@/lib/theme';
import {
  useClearTerminalHistory,
  useCreateTerminalSession,
  useDeleteTerminalSnippet,
  useExecCommand,
  useInstallTmux,
  useKillTerminalSession,
  useSaveTerminalSnippet,
} from './api/actions/use-terminal-actions';
import {
  useTerminalHistory,
  useTerminalSessions,
  useTerminalSnippets,
} from './api/queries';
import { QuickCommandsSheet } from './components/quick-commands-sheet';

const BUILTIN_SNIPPETS = [
  { name: tk('Disk usage by filesystem'), command: 'df -h' },
  { name: tk('Memory and swap summary'), command: 'free -h' },
  { name: tk('System uptime & load average'), command: 'uptime' },
  { name: tk('Running Docker containers'), command: 'docker ps --format "table {{.Names}}\\t{{.Status}}\\t{{.Ports}}"' },
  { name: tk('Docker container resource stats'), command: 'docker stats --no-stream' },
  { name: tk('Failed systemd services'), command: 'systemctl --failed' },
  { name: tk('Last 50 system log lines'), command: 'journalctl -n 50 --no-pager' },
  { name: tk('Listening TCP/UDP ports'), command: 'ss -tulnp' },
  { name: tk('Top 10 CPU processes'), command: 'ps aux --sort=-%cpu | head -n 11' },
  { name: tk('Check upgradable packages'), command: 'apt list --upgradable 2>/dev/null | head -n 30' },
  { name: tk('Uptime'), command: 'uptime -p' },
  { name: tk('OS Info'), command: 'cat /etc/os-release && uname -a' },
  { name: tk('CPU Info'), command: 'lscpu | head -20' },
  { name: tk('Top Memory Processes'), command: 'ps aux --sort=-%mem | head -10' },
  { name: tk('Logged In Users'), command: 'w' },
  { name: tk('Last Logins'), command: 'last -n 10' },
  { name: tk('Date and Timezone'), command: 'timedatectl' },
  { name: tk('Temperature'), command: 'sensors' },
  { name: tk('Reboot Required'), command: '[ -f /var/run/reboot-required ] && echo Yes || echo No' },
  { name: tk('Block Devices'), command: 'lsblk -o NAME,SIZE,TYPE,FSTYPE,MOUNTPOINT' },
  { name: tk('Inode Usage'), command: 'df -i' },
  { name: tk('Mounted Filesystems'), command: 'findmnt --real' },
  { name: tk('Largest Folders'), command: 'du -xh --max-depth=1 /var | sort -hr | head -10' },
  { name: tk('IP Addresses'), command: 'ip -br addr' },
  { name: tk('Routing Table'), command: 'ip route' },
  { name: tk('Connection Summary'), command: 'ss -s' },
  { name: tk('DNS Check'), command: 'dig +short google.com' },
  { name: tk('Public IP'), command: 'curl -s ifconfig.me' },
  { name: tk('All Containers'), command: 'docker ps -a' },
  { name: tk('Docker Disk Usage'), command: 'docker system df' },
  { name: tk('Unhealthy Containers'), command: 'docker ps --filter health=unhealthy --filter status=restarting' },
  { name: tk('Docker Images'), command: 'docker images' },
  { name: tk('Docker Volumes'), command: 'docker volume ls' },
  { name: tk('Kernel Errors'), command: 'dmesg --level=err,warn | tail -30' },
  { name: tk('Failed Logins'), command: 'grep "Failed password" /var/log/auth.log | tail -20' },
  { name: tk('Cron Jobs'), command: 'crontab -l' },
  { name: tk('Firewall Status'), command: 'ufw status verbose' },
  { name: tk('Array Status'), command: 'cat /proc/mdstat' },
  { name: tk('Syslog Tail'), command: 'tail -n 50 /var/log/syslog' },
  { name: tk('Top CPU Processes'), command: 'ps aux --sort=-%cpu | head -10' },
  { name: tk('Open Ports'), command: 'ss -tulpn' },
  { name: tk('Container Stats'), command: 'docker stats --no-stream' },
] as const;

type AiTerminalSuggestion =
  | { kind: 'command'; command: string }
  | { kind: 'clarify'; message: string }
  | { kind: 'refuse'; message: string };

const DESTRUCTIVE_AI_PROMPT_RE =
  /\b(wipe|erase|shred|destroy|nuke|mkfs|dd\s+if=.*of=\/dev|rm\s+-[a-z]*r[a-z]*f|rm\s+-[a-z]*f[a-z]*r|delete\s+(?:all|everything|the\s+disk|the\s+drive|\/)|remove\s+(?:all|everything)\b|format\s+(?:the\s+)?(?:disk|drive|partition|\/dev)|drop\s+database|truncate\s+table)\b/i;

function extractSafePath(prompt: string): string | null {
  const match = prompt.match(/(?:^|[\s'"])(\/[^\s'"`,;?!)]+|~\/[^\s'"`,;?!)]+)/);
  if (!match?.[1]) return null;
  const cleaned = match[1].replace(/[.,;?!]+$/, '');
  return /^[/~][A-Za-z0-9._/@~+-]*$/.test(cleaned) ? cleaned : null;
}

function extractLineCount(prompt: string, fallback: number, max = 500): number {
  const match =
    prompt.match(/\b(?:last|first|top|tail|head|show|-n)\s+(\d{1,4})\b/i) ??
    prompt.match(/\b(\d{1,4})\s+(?:lines?|entries|items|files?|processes|rows)\b/i);
  if (!match?.[1]) return fallback;
  const parsed = Number.parseInt(match[1], 10);
  if (!Number.isFinite(parsed) || parsed <= 0) return fallback;
  return Math.min(parsed, max);
}

function buildAiTerminalSuggestion(rawPrompt: string): AiTerminalSuggestion {
  const q = rawPrompt.trim();
  if (!q) {
    return {
      kind: 'clarify',
      message: tk('Describe what you want to check — e.g. "show disk usage" or "last 10 lines of system log".'),
    };
  }

  if (DESTRUCTIVE_AI_PROMPT_RE.test(q)) {
    return {
      kind: 'refuse',
      message: tk('Destructive commands are not auto-generated. Type and verify any deletion or disk-wipe command manually.'),
    };
  }

  const path = extractSafePath(q);

  // Largest / biggest files or directories (checked before generic list-files and disk)
  if (/\b(largest|biggest|heaviest|disk\s+hogs?|most\s+(?:disk\s+)?space)\b/i.test(q)) {
    const target = path ?? '.';
    const count = extractLineCount(q, 15, 100);
    return { kind: 'command', command: `du -ah ${target} 2>/dev/null | sort -hr | head -n ${count}` };
  }

  // System / service / kernel logs (honors requested line count and error vs general scope)
  if (/\b(logs?|journal|journalctl|syslog|dmesg)\b/i.test(q)) {
    const count = extractLineCount(q, 50, 500);
    if (/\b(kernel|dmesg)\b/i.test(q)) {
      return { kind: 'command', command: `dmesg -T | tail -n ${count}` };
    }
    if (path && path.startsWith('/var/log')) {
      return { kind: 'command', command: `tail -n ${count} ${path}` };
    }
    const svcMatch = q.match(/(?:of|for)\s+([a-z0-9@._-]+)\s+(?:service\s+)?logs?\b/i);
    const svcCandidate = svcMatch?.[1]?.toLowerCase();
    const genericLogWords = new Set(['the', 'system', 'sys', 'recent', 'last', 'all', 'error', 'errors', 'err', 'warning', 'warnings', 'kernel', 'boot']);
    if (svcCandidate && !genericLogWords.has(svcCandidate)) {
      return { kind: 'command', command: `journalctl -u ${svcCandidate} -n ${count} --no-pager` };
    }
    if (/\b(err(?:or)?s?|fail(?:ed|ures?)?|crit(?:ical)?)\b/i.test(q)) {
      return { kind: 'command', command: `journalctl -p err -n ${count} --no-pager` };
    }
    return { kind: 'command', command: `journalctl -n ${count} --no-pager` };
  }

  // Disk usage / storage space
  if (/\b(disk|space|storage|filesystem|mounts?|\bdf\b|\bdu\b)\b/i.test(q)) {
    if (path) {
      return { kind: 'command', command: `df -h ${path} && du -sh ${path} 2>/dev/null` };
    }
    return { kind: 'command', command: 'df -h && du -sh /* 2>/dev/null | sort -hr | head -n 10' };
  }

  // Memory / RAM / swap
  if (/\b(mem(?:ory)?|ram|swap|oom)\b/i.test(q)) {
    const count = extractLineCount(q, 10, 50);
    return { kind: 'command', command: `free -h && ps aux --sort=-%mem | head -n ${count}` };
  }

  // Docker / containers
  if (/\b(docker|containers?|compose)\b/i.test(q)) {
    if (/\bimages?\b/i.test(q)) {
      return { kind: 'command', command: 'docker images' };
    }
    if (/\b(stats?|usage|cpu|mem)\b/i.test(q)) {
      return { kind: 'command', command: 'docker stats --no-stream' };
    }
    return { kind: 'command', command: 'docker ps -a --format "table {{.Names}}\\t{{.Image}}\\t{{.Status}}"' };
  }

  // Firewall
  if (/\b(firewall|ufw|iptables|nftables)\b/i.test(q)) {
    return { kind: 'command', command: 'ufw status verbose 2>/dev/null || nft list ruleset 2>/dev/null | head -n 40' };
  }

  // Ports / network / IP
  if (/\b(ports?|listen(?:ing)?|sockets?|network|interfaces?|\bip\b|routes?|dns)\b/i.test(q)) {
    return { kind: 'command', command: 'ss -tulnp && ip -brief addr' };
  }

  // Systemd services
  if (/\b(services?|systemd|daemons?|units?)\b/i.test(q)) {
    if (/\b(fail(?:ed)?|broken|down|error)\b/i.test(q)) {
      return { kind: 'command', command: 'systemctl --failed' };
    }
    return { kind: 'command', command: 'systemctl list-units --type=service --state=running' };
  }

  // CPU / load / processes
  if (/\b(cpu|load|top|process(?:es)?|\bps\b)\b/i.test(q)) {
    const count = extractLineCount(q, 12, 100);
    return { kind: 'command', command: `uptime && ps aux --sort=-%cpu | head -n ${count}` };
  }

  // Package updates
  if (/\b(updates?|upgrades?|upgradable|packages?|\bapt\b|\bdnf\b|\bpacman\b)\b/i.test(q)) {
    return { kind: 'command', command: 'apt list --upgradable 2>/dev/null | head -n 30' };
  }

  // Cron / scheduled timers
  if (/\b(cron|crontab|scheduled\s+jobs?|timers?)\b/i.test(q)) {
    return { kind: 'command', command: 'crontab -l 2>/dev/null; systemctl list-timers --all --no-pager | head -n 20' };
  }

  // Virtual machines
  if (/\b(vms?|virtual\s+machines?|kvm|libvirt|virsh)\b/i.test(q)) {
    return { kind: 'command', command: 'virsh list --all' };
  }

  // Uptime / boot
  if (/\b(uptime|boot|reboot)\b/i.test(q)) {
    return { kind: 'command', command: 'uptime && who -b' };
  }

  // Kernel / OS info
  if (/\b(kernel|uname|os\s+version|distro|system\s+info|hostname)\b/i.test(q)) {
    return { kind: 'command', command: 'uname -a && cat /etc/os-release' };
  }

  // Users / whoami
  if (/\b(users?|whoami|logged\s+in|groups?)\b/i.test(q)) {
    return { kind: 'command', command: 'whoami && id && who' };
  }

  // Find / search files
  if (/\b(find|search\s+files?|locate)\b/i.test(q)) {
    return { kind: 'command', command: `find ${path ?? '.'} -maxdepth 3 -ls 2>/dev/null | head -n 30` };
  }

  // Read / view file
  if (/\b(read|cat|tail|head|show\s+content|view\s+file)\b/i.test(q)) {
    if (!path) {
      return {
        kind: 'clarify',
        message: tk('Specify which file path to read — for example: "show last 20 lines of /etc/hosts".'),
      };
    }
    const count = extractLineCount(q, 50, 500);
    const cmd = /\b(tail|last)\b/i.test(q) ? `tail -n ${count} ${path}` : `head -n ${count} ${path}`;
    return { kind: 'command', command: cmd };
  }

  // List directory contents
  if (/\b(list\s+files|\bls\b|show\s+files|files\s+in|directory|folder)\b/i.test(q)) {
    return { kind: 'command', command: path ? `ls -la ${path}` : 'ls -la' };
  }

  // Unclear / vague prompt — ask for clarification instead of guessing a command
  return {
    kind: 'clarify',
    message: tk('Request is too broad — specify what to inspect (e.g. "largest files in /var", "last 10 lines of system log", "top CPU processes", or "free memory").'),
  };
}

const ANSI_CSI_RE = new RegExp(`${String.fromCharCode(27)}\\[[0-9;?]*[A-Za-z]`, 'g');
const ANSI_OSC_RE = new RegExp(
  `${String.fromCharCode(27)}\\][^${String.fromCharCode(7)}]*${String.fromCharCode(7)}`,
  'g',
);

const CUSTOM_KEY_ITEMS = [
  { label: 'Ctrl+C', key: 'CTRL_C' },
  { label: 'Ctrl+D', key: 'CTRL_D' },
  { label: 'Ctrl+L', key: 'CTRL_L' },
  { label: '| (Pipe)', key: ' | ' },
  { label: '/ (Slash)', key: '/' },
  { label: '- (Dash)', key: '-' },
  { label: '~ (Tilde)', key: '~' },
  { label: '> (Redirect)', key: ' > ' },
  { label: '&& (And)', key: ' && ' },
  { label: 'sudo ', key: 'sudo ' },
  { label: 'grep ', key: ' | grep ' },
  { label: '--help', key: ' --help' },
] as const;

const COMMON_COMMANDS = [
  'apt',
  'bash',
  'cat',
  'cd',
  'chmod',
  'chown',
  'clear',
  'cp',
  'curl',
  'df',
  'docker',
  'du',
  'echo',
  'find',
  'free',
  'grep',
  'head',
  'htop',
  'id',
  'ip',
  'journalctl',
  'kill',
  'ls',
  'mkdir',
  'mv',
  'nano',
  'ping',
  'ps',
  'pwd',
  'rm',
  'rmdir',
  'service',
  'ss',
  'sudo',
  'systemctl',
  'tail',
  'tar',
  'top',
  'touch',
  'uname',
  'uptime',
  'virsh',
  'whoami',
] as const;

function longestCommonPrefix(values: string[]): string {
  if (values.length === 0) return '';
  let prefix = values[0] ?? '';
  for (let i = 1; i < values.length; i += 1) {
    const curr = values[i] ?? '';
    let j = 0;
    while (j < prefix.length && j < curr.length && prefix[j] === curr[j]) {
      j += 1;
    }
    prefix = prefix.slice(0, j);
    if (!prefix) break;
  }
  return prefix;
}

function stripAnsi(raw: string): string {
  return raw.replace(ANSI_CSI_RE, '').replace(ANSI_OSC_RE, '').replace(/\r/g, '');
}

export function TerminalView() {
  const router = useRouter();
  const { server, serverId, activePeer, activePeerId } = useCurrentServer();
  const meQuery = useMe(serverId);
  const canManage = !meQuery.data || hasPermission(meQuery.data, 'server:manage');

  const overviewQuery = useServerOverview(serverId);
  const sessionsQuery = useTerminalSessions(serverId);
  const snippetsQuery = useTerminalSnippets(serverId);
  const historyQuery = useTerminalHistory(serverId);

  const createSession = useCreateTerminalSession(serverId);
  const killSession = useKillTerminalSession(serverId);
  const installTmux = useInstallTmux(serverId);
  const saveSnippet = useSaveTerminalSnippet(serverId);
  const deleteSnippet = useDeleteTerminalSnippet(serverId);
  const clearHistory = useClearTerminalHistory(serverId);
  const execCommand = useExecCommand(serverId);

  const [activeSession, setActiveSession] = useState<string>('local');
  const [cwd, setCwd] = useState<string>('/root');
  const [commandInput, setCommandInput] = useState<string>('');
  const [selection, setSelection] = useState<{ start: number; end: number }>({ start: 0, end: 0 });
  const [localHistory, setLocalHistory] = useState<string[]>([]);
  const [historyIndex, setHistoryIndex] = useState<number>(-1);
  const [reconnecting, setReconnecting] = useState(false);

  const [ctrlActive, setCtrlActive] = useState(false);
  const [altActive, setAltActive] = useState(false);
  const [shiftActive, setShiftActive] = useState(false);

  const [aiBarOpen, setAiBarOpen] = useState(true);
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiFeedback, setAiFeedback] = useState<{ tone: 'info' | 'warn'; text: string } | null>(null);
  const lastAiCommandRef = useRef<string | null>(null);

  const [snippetsSheetOpen, setSnippetsSheetOpen] = useState(false);
  const [quickCommandsOpen, setQuickCommandsOpen] = useState(false);
  const [newSnippetName, setNewSnippetName] = useState('');
  const [newSnippetCmd, setNewSnippetCmd] = useState('');

  const [historySheetOpen, setHistorySheetOpen] = useState(false);
  const [sessionsSheetOpen, setSessionsSheetOpen] = useState(false);
  const [newSessionName, setNewSessionName] = useState('');
  const [sessionError, setSessionError] = useState<string | null>(null);
  const [moreKeysOpen, setMoreKeysOpen] = useState(false);

  const [clipboardSheetOpen, setClipboardSheetOpen] = useState(false);
  const [pasteDraft, setPasteDraft] = useState('');
  const [clipboardHistory, setClipboardHistory] = useState<string[]>(() => getClipboardHistory());

  const [wsState, setWsState] = useState<'connecting' | 'connected' | 'ready'>('ready');
  const [bannerCleared, setBannerCleared] = useState(false);
  const [outputLines, setOutputLines] = useState<string[]>([]);
  const [pasting, setPasting] = useState(false);
  const [clipboardNotice, setClipboardNotice] = useState<string | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const wsTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pasteWatchdogRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const noticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sessionLogsRef = useRef<Record<string, string[]>>({});
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView> | null>(null);
  const inputRef = useRef<React.ComponentRef<typeof TextInput> | null>(null);

  const showClipboardNotice = useCallback((msg: string) => {
    setClipboardNotice(msg);
    if (noticeTimerRef.current) {
      clearTimeout(noticeTimerRef.current);
    }
    noticeTimerRef.current = setTimeout(() => {
      setClipboardNotice(null);
      noticeTimerRef.current = null;
    }, 4500);
  }, []);

  const overview = overviewQuery.data;
  const hostname =
    overview?.system.hostname ||
    sessionsQuery.data?.host.name ||
    server.name.toLowerCase().replace(/[^a-z0-9-]/g, '') ||
    'host';
  const ipAddr = overview?.system.primaryIp ?? '—';

  const welcomeBanner = useMemo(() => {
    if (!overview) {
      return [
        t('Connected to {name}', { name: server.name }),
        '',
      ];
    }
    const osName = overview.system.osName || 'Linux';
    const kernel = overview.system.kernel || '—';
    const arch = overview.system.arch || '—';
    const load = overview.cpu.load?.[0] != null ? overview.cpu.load[0].toFixed(2) : '—';
    const temp =
      overview.cpu.temperatureC != null
        ? `${overview.cpu.temperatureC.toFixed(1)} °C`
        : t('No sensor');
    const memPct = `${Math.round(overview.memory.usedPct)}%`;
    const swapPct =
      overview.memory.swapTotal > 0
        ? `${Math.round((overview.memory.swapUsed / overview.memory.swapTotal) * 100)}%`
        : '0%';
    const rootDisk = overview.disks.find((d) => d.mountPoint === '/') ?? overview.disks[0];
    const diskUsage =
      rootDisk && rootDisk.used != null && rootDisk.capacity
        ? `${((rootDisk.used / rootDisk.capacity) * 100).toFixed(1)}% of ${bytes(rootDisk.capacity)}`
        : '—';

    return [
      `Welcome to ${osName} (GNU/Linux ${kernel} ${arch})`,
      '',
      ` System load:   ${load}              Temperature:   ${temp}`,
      ` Usage of /:    ${diskUsage}`,
      ` Memory usage:  ${memPct}               IPv4 address:  ${ipAddr}`,
      ` Swap usage:    ${swapPct}`,
      '',
    ];
  }, [overview, ipAddr, server.name]);

  const connectSocket = async (sessionTarget: string) => {
    if (wsTimeoutRef.current) {
      clearTimeout(wsTimeoutRef.current);
      wsTimeoutRef.current = null;
    }
    try {
      wsRef.current?.close();
    } catch {
      // ignore
    }
    if (typeof WebSocket === 'undefined' || isDemoServer(serverId)) {
      setWsState('ready');
      return;
    }
    try {
      setWsState('connecting');
      const isTmux = sessionTarget.startsWith('tmux:');
      const query = isTmux
        ? `/ai-agents/terminal?mode=tmux&session=${encodeURIComponent(sessionTarget.slice(5))}&cols=120&rows=34`
        : '/ai-agents/terminal?mode=shell&cols=120&rows=34';
      const url = activePeerId
        ? await buildPeerStreamSocketUrl(
            serverId,
            activePeerId,
            'terminal',
            isTmux ? { mode: 'tmux', session: sessionTarget.slice(5) } : { mode: 'shell' },
            { cols: '120', rows: '34' },
          )
        : await buildTicketedSocketUrl(serverId, query);
      const ws = new WebSocket(url);
      wsRef.current = ws;
      wsTimeoutRef.current = setTimeout(() => {
        if (wsRef.current === ws && ws.readyState === WebSocket.CONNECTING) {
          try {
            ws.close();
          } catch {
            // ignore
          }
          setWsState('ready');
          appendOutput(t('[Live terminal socket timed out — ready for command execution]'));
        }
      }, 10_000);
      ws.onopen = () => {
        if (wsTimeoutRef.current) {
          clearTimeout(wsTimeoutRef.current);
          wsTimeoutRef.current = null;
        }
        setWsState('connected');
      };
      ws.onmessage = (event) => {
        if (typeof event.data === 'string') {
          try {
            const parsed = JSON.parse(event.data) as { t?: string; message?: string; code?: number };
            if (parsed.t === 'error' && parsed.message) {
              appendOutput(`[Error] ${parsed.message}`);
            } else if (parsed.t === 'exit') {
              appendOutput(`[Session ended: code ${parsed.code ?? 0}]`);
            }
          } catch {
            appendOutput(stripAnsi(event.data));
          }
        }
      };
      ws.onerror = () => {
        if (wsTimeoutRef.current) {
          clearTimeout(wsTimeoutRef.current);
          wsTimeoutRef.current = null;
        }
        setWsState('ready');
      };
      ws.onclose = () => {
        if (wsTimeoutRef.current) {
          clearTimeout(wsTimeoutRef.current);
          wsTimeoutRef.current = null;
        }
        setWsState('ready');
      };
    } catch {
      if (wsTimeoutRef.current) {
        clearTimeout(wsTimeoutRef.current);
        wsTimeoutRef.current = null;
      }
      setWsState('ready');
    }
  };

  useEffect(() => {
    try {
      wsRef.current?.close();
    } catch {
      // ignore
    }
    wsRef.current = null;
    setWsState('ready');
  }, [activePeerId, serverId]);

  useEffect(() => {
    return () => {
      if (wsTimeoutRef.current) {
        clearTimeout(wsTimeoutRef.current);
      }
      if (pasteWatchdogRef.current) {
        clearTimeout(pasteWatchdogRef.current);
      }
      if (noticeTimerRef.current) {
        clearTimeout(noticeTimerRef.current);
      }
      try {
        wsRef.current?.close();
      } catch {
        // ignore
      }
    };
  }, []);

  const appendOutput = (text: string) => {
    const clean = stripAnsi(text);
    const lines = clean.split('\n');
    setOutputLines((prev) => [...prev.slice(-300), ...lines]);
    setTimeout(() => {
      scrollRef.current?.scrollToEnd({ animated: true });
    }, 50);
  };

  const switchSession = (targetSession: string) => {
    if (targetSession === activeSession) {
      setSessionsSheetOpen(false);
      return;
    }
    sessionLogsRef.current[activeSession] = outputLines;
    const restored = sessionLogsRef.current[targetSession] ?? [];
    const notice = targetSession.startsWith('tmux:')
      ? t('[Switched to tmux session: {name}]', { name: targetSession.slice(5) })
      : t('[Switched to primary server shell]');
    setActiveSession(targetSession);
    setBannerCleared(targetSession.startsWith('tmux:'));
    setOutputLines([...restored, notice]);
    setSessionsSheetOpen(false);
    setSessionError(null);
    void connectSocket(targetSession);
  };

  const runCommand = async (rawCmd?: string) => {
    const cmd = (rawCmd ?? commandInput).trim();
    if (!cmd) return;
    setCommandInput('');
    setSelection({ start: 0, end: 0 });
    setAiFeedback(null);
    lastAiCommandRef.current = null;
    setLocalHistory((prev) => [cmd, ...prev.filter((item) => item !== cmd)].slice(0, 50));
    setHistoryIndex(-1);

    if (activeSession.startsWith('tmux:') && wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(`${cmd}\r`);
      return;
    }

    appendOutput(`root@${hostname}:${cwd === '/root' ? '~' : cwd}# ${cmd}`);

    if (cmd === 'clear' || cmd === 'cls') {
      setBannerCleared(true);
      setOutputLines([]);
      return;
    }

    if (cmd.startsWith('cd ')) {
      const target = cmd.slice(3).trim();
      if (target === '~') {
        setCwd('/root');
        return;
      }
      if (target.startsWith('/')) {
        setCwd(target);
        return;
      }
      if (target === '..') {
        const parts = cwd.split('/').filter(Boolean);
        parts.pop();
        setCwd(`/${parts.join('/')}`);
        return;
      }
      setCwd(`${cwd === '/' ? '' : cwd}/${target}`);
      return;
    }

    try {
      const res = await execCommand.mutateAsync({ command: cmd, cwd });
      if (res.output) {
        appendOutput(res.output.trimEnd());
      } else if (res.exitCode === 0) {
        appendOutput(t('(Command completed with exit code 0)'));
      } else {
        appendOutput(t('(Exit code {code})', { code: res.exitCode ?? 0 }));
      }
    } catch (err) {
      appendOutput(
        err instanceof Error ? `bash: ${err.message}` : t('Command execution failed.'),
      );
    }
  };

  const updateCommandAndCaret = useCallback((nextText: string, caretPos?: number) => {
    const pos = Math.max(0, Math.min(nextText.length, caretPos ?? nextText.length));
    setCommandInput(nextText);
    setSelection({ start: pos, end: pos });
    if (Platform.OS === 'web') {
      setTimeout(() => {
        const el = inputRef.current as unknown as {
          focus?: () => void;
          setSelectionRange?: (start: number, end: number) => void;
        } | null;
        el?.focus?.();
        el?.setSelectionRange?.(pos, pos);
      }, 0);
    }
  }, []);

  const moveCursor = useCallback(
    (delta: -1 | 1) => {
      const current = Math.max(0, Math.min(commandInput.length, selection.start));
      const nextPos = Math.max(0, Math.min(commandInput.length, current + delta));
      setSelection({ start: nextPos, end: nextPos });
      inputRef.current?.focus();
      if (Platform.OS === 'web') {
        setTimeout(() => {
          const el = inputRef.current as unknown as {
            focus?: () => void;
            setSelectionRange?: (start: number, end: number) => void;
          } | null;
          el?.focus?.();
          el?.setSelectionRange?.(nextPos, nextPos);
        }, 0);
      }
    },
    [commandInput.length, selection.start],
  );

  const insertAtCursor = useCallback(
    (snippet: string) => {
      const start = Math.max(0, Math.min(commandInput.length, selection.start));
      const end = Math.max(start, Math.min(commandInput.length, selection.end));
      const nextText = `${commandInput.slice(0, start)}${snippet}${commandInput.slice(end)}`;
      updateCommandAndCaret(nextText, start + snippet.length);
    },
    [commandInput, selection.end, selection.start, updateCommandAndCaret],
  );

  const handleReconnect = async () => {
    if (reconnecting) return;
    setReconnecting(true);
    setWsState('connecting');
    setBannerCleared(false);
    setOutputLines([t('[Reconnecting SSH session to {host}…]', { host: hostname })]);
    try {
      wsRef.current?.close();
    } catch {
      // ignore
    }
    const minVisibleDelay = new Promise<void>((resolve) => setTimeout(resolve, 450));
    await Promise.allSettled([
      overviewQuery.refetch(),
      sessionsQuery.refetch(),
      connectSocket(activeSession),
      minVisibleDelay,
    ]);
    const loginTime = new Date().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    setOutputLines([
      t('Last login: {time} on {host} (/bin/bash)', { time: loginTime, host: hostname }),
    ]);
    setWsState((prev) => (prev === 'connecting' ? 'ready' : prev));
    setReconnecting(false);
  };

  const handleTabComplete = useCallback(async () => {
    const liveEl =
      Platform.OS === 'web'
        ? (inputRef.current as unknown as HTMLInputElement | null)
        : null;
    const liveText =
      liveEl && typeof liveEl.value === 'string' ? liveEl.value : commandInput;
    const rawCursor =
      liveEl && typeof liveEl.selectionEnd === 'number'
        ? liveEl.selectionEnd
        : selection.end === 0 && selection.start === 0 && liveText.length > 0
          ? liveText.length
          : selection.end;
    const cursorPos = Math.max(0, Math.min(liveText.length, rawCursor));
    const beforeCursor = liveText.slice(0, cursorPos);
    const afterCursor = liveText.slice(cursorPos);
    const wsIdx = Math.max(beforeCursor.lastIndexOf(' '), beforeCursor.lastIndexOf('\t'));
    const tokenStart = wsIdx + 1;
    const token = beforeCursor.slice(tokenStart);

    // Complete common commands when typing the first word without a slash
    if (tokenStart === 0 && token.length > 0 && !token.includes('/')) {
      const cmdMatches = COMMON_COMMANDS.filter((c) => c.startsWith(token));
      if (cmdMatches.length === 1 && cmdMatches[0]) {
        const replacement = `${cmdMatches[0]} `;
        updateCommandAndCaret(
          `${replacement}${afterCursor}`,
          replacement.length,
        );
        inputRef.current?.focus();
        return;
      }
      if (cmdMatches.length > 1) {
        const lcp = longestCommonPrefix([...cmdMatches]);
        if (lcp.length > token.length) {
          updateCommandAndCaret(`${lcp}${afterCursor}`, lcp.length);
        }
        appendOutput(cmdMatches.join('  '));
        inputRef.current?.focus();
        return;
      }
    }

    // Complete file/directory paths against the remote filesystem
    let dirToList = cwd || '/root';
    let prefix = token;
    let tokenPrefix = '';

    if (token.startsWith('/')) {
      const lastSlash = token.lastIndexOf('/');
      dirToList = lastSlash === 0 ? '/' : token.slice(0, lastSlash);
      prefix = token.slice(lastSlash + 1);
      tokenPrefix = token.slice(0, lastSlash + 1);
    } else if (token.startsWith('~/')) {
      const rest = token.slice(2);
      const lastSlash = rest.lastIndexOf('/');
      dirToList = lastSlash === -1 ? '/root' : `/root/${rest.slice(0, lastSlash)}`;
      prefix = lastSlash === -1 ? rest : rest.slice(lastSlash + 1);
      tokenPrefix = lastSlash === -1 ? '~/' : `~/${rest.slice(0, lastSlash + 1)}`;
    } else if (token.includes('/')) {
      const lastSlash = token.lastIndexOf('/');
      const relDir = token.slice(0, lastSlash);
      dirToList = `${cwd === '/' ? '' : cwd}/${relDir}`;
      prefix = token.slice(lastSlash + 1);
      tokenPrefix = token.slice(0, lastSlash + 1);
    }

    try {
      let entries: FileEntry[] = [];
      if (dirToList === '/') {
        try {
          entries = await listDirectoryViaShell(serverId, '/', activePeerId);
        } catch {
          entries = await peerAwareServerApi<FileEntry[]>(
            serverId,
            activePeerId,
            `/server/files/list${qs({ path: dirToList })}`,
          );
        }
      } else {
        try {
          entries = await peerAwareServerApi<FileEntry[]>(
            serverId,
            activePeerId,
            `/server/files/list${qs({ path: dirToList })}`,
          );
        } catch {
          entries = await listDirectoryViaShell(serverId, dirToList, activePeerId);
        }
      }
      const matches = entries.filter((e) => e.name.startsWith(prefix));
      if (matches.length === 1 && matches[0]) {
        const match = matches[0];
        const suffix = match.type === 'dir' ? '/' : '';
        const completed = `${tokenPrefix}${match.name}${suffix}`;
        const nextText = `${beforeCursor.slice(0, tokenStart)}${completed}${afterCursor}`;
        updateCommandAndCaret(nextText, tokenStart + completed.length);
        inputRef.current?.focus();
      } else if (matches.length > 1) {
        const lcp = longestCommonPrefix(matches.map((m) => m.name));
        if (lcp.length > prefix.length) {
          const completed = `${tokenPrefix}${lcp}`;
          const nextText = `${beforeCursor.slice(0, tokenStart)}${completed}${afterCursor}`;
          updateCommandAndCaret(nextText, tokenStart + completed.length);
        }
        appendOutput(
          matches.map((m) => (m.type === 'dir' ? `${m.name}/` : m.name)).join('  '),
        );
        inputRef.current?.focus();
      }
    } catch {
      // Directory unreadable or missing — leave input unchanged
    }
  }, [commandInput, cwd, selection.end, selection.start, serverId, updateCommandAndCaret]);

  const handleTabCompleteRef = useRef(handleTabComplete);
  useEffect(() => {
    handleTabCompleteRef.current = handleTabComplete;
  }, [handleTabComplete]);

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const el = inputRef.current as unknown as HTMLInputElement | null;
    if (!el || typeof el.addEventListener !== 'function') return;
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Tab') {
        ev.preventDefault();
        ev.stopPropagation();
        void handleTabCompleteRef.current();
      }
    };
    el.addEventListener('keydown', onKeyDown, true);
    return () => {
      el.removeEventListener('keydown', onKeyDown, true);
    };
  }, []);

  const handleDismissAiSuggestion = useCallback(() => {
    setAiFeedback(null);
    setAiPrompt('');
    lastAiCommandRef.current = null;
    updateCommandAndCaret('', 0);
  }, [updateCommandAndCaret]);

  const handleToggleAiBar = useCallback(() => {
    setAiBarOpen((prev) => {
      if (prev) {
        setAiFeedback(null);
        setAiPrompt('');
        if (lastAiCommandRef.current && commandInput === lastAiCommandRef.current) {
          updateCommandAndCaret('', 0);
        }
        lastAiCommandRef.current = null;
      }
      return !prev;
    });
  }, [commandInput, updateCommandAndCaret]);

  const handleGenerateAiCommand = () => {
    const q = aiPrompt.trim();
    if (!q) return;
    const suggestion = buildAiTerminalSuggestion(q);
    if (suggestion.kind === 'command') {
      lastAiCommandRef.current = suggestion.command;
      updateCommandAndCaret(suggestion.command, suggestion.command.length);
      setAiFeedback({
        tone: 'info',
        text: t('Command ready to review below — edit or press Run, or tap Clear to dismiss.'),
      });
      setAiPrompt('');
      inputRef.current?.focus();
      return;
    }
    // Clarify or refuse: always clear any previous AI-populated command so stale commands never persist
    lastAiCommandRef.current = null;
    updateCommandAndCaret('', 0);
    setAiFeedback({
      tone: 'warn',
      text: t(suggestion.message),
    });
  };

  const handleSpecialKey = (key: string) => {
    if (key === 'ESC') {
      setCtrlActive(false);
      setAltActive(false);
      setShiftActive(false);
      updateCommandAndCaret('', 0);
      return;
    }
    if (key === 'TAB') {
      void handleTabComplete();
      return;
    }
    if (key === 'LEFT') {
      moveCursor(-1);
      return;
    }
    if (key === 'RIGHT') {
      moveCursor(1);
      return;
    }
    if (key === 'UP') {
      const allHistory = [
        ...localHistory,
        ...(historyQuery.data?.map((h) => h.command) ?? []),
      ];
      if (allHistory.length === 0) return;
      const nextIdx = Math.min(allHistory.length - 1, historyIndex + 1);
      setHistoryIndex(nextIdx);
      const nextCmd = allHistory[nextIdx] ?? '';
      updateCommandAndCaret(nextCmd, nextCmd.length);
      return;
    }
    if (key === 'DOWN') {
      const allHistory = [
        ...localHistory,
        ...(historyQuery.data?.map((h) => h.command) ?? []),
      ];
      if (historyIndex <= 0) {
        setHistoryIndex(-1);
        updateCommandAndCaret('', 0);
        return;
      }
      const nextIdx = historyIndex - 1;
      setHistoryIndex(nextIdx);
      const nextCmd = allHistory[nextIdx] ?? '';
      updateCommandAndCaret(nextCmd, nextCmd.length);
      return;
    }
    if (key === 'CTRL_C') {
      appendOutput('^C');
      updateCommandAndCaret('', 0);
      setCtrlActive(false);
      return;
    }
    if (key === 'CTRL_D') {
      appendOutput('^D');
      setCtrlActive(false);
      return;
    }
    if (key === 'CTRL_L') {
      setBannerCleared(true);
      setOutputLines([]);
      setCtrlActive(false);
      return;
    }
    insertAtCursor(key);
  };

  const handlePaste = () => {
    if (pasting) return;
    setPasting(true);

    let finished = false;
    const conclude = (text: string | null, openSheet = false) => {
      if (finished) return;
      finished = true;
      if (pasteWatchdogRef.current) {
        clearTimeout(pasteWatchdogRef.current);
        pasteWatchdogRef.current = null;
      }
      setPasting(false);
      if (text) {
        setClipboardHistory(recordClipboardEntry(text));
        insertAtCursor(text);
        showClipboardNotice(t('Pasted from clipboard'));
      } else if (openSheet) {
        setClipboardHistory(getClipboardHistory());
        setPasteDraft('');
        setClipboardSheetOpen(true);
      } else {
        showClipboardNotice(t('Clipboard is empty'));
        inputRef.current?.focus();
      }
    };

    // Watchdog guarantees the terminal never hangs even if a browser clipboard API stalls.
    pasteWatchdogRef.current = setTimeout(() => {
      conclude(null, true);
    }, 1800);

    // Never read the clipboard synchronously inside the click handler.
    setTimeout(() => {
      void (async () => {
        try {
          const result = await readFromClipboard({ allowPrompt: false });
          if (result.source === 'system' && result.text) {
            conclude(result.text);
          } else if (Platform.OS !== 'web' && result.text) {
            conclude(result.text);
          } else {
            // On Web when browser read permission is not yet granted, open the built-in
            // Clipboard sheet (native Paste box + recent clips + 1-tap system clipboard read).
            conclude(null, true);
          }
        } catch {
          conclude(null, true);
        }
      })();
    }, 0);
  };

  const handleReadSystemClipboardFromSheet = async () => {
    const result = await readFromClipboard({ allowPrompt: true });
    if (result.text) {
      setClipboardHistory(recordClipboardEntry(result.text));
      setClipboardSheetOpen(false);
      insertAtCursor(result.text);
      showClipboardNotice(t('Pasted from clipboard'));
    } else {
      showClipboardNotice(t('Paste directly into the box below (Ctrl+V / long-press).'));
    }
  };

  const handleCopyAll = () => {
    const fullText = [...welcomeBanner, ...outputLines].join('\n');
    setClipboardHistory(recordClipboardEntry(fullText));
    setTimeout(() => {
      void (async () => {
        const ok = await copyToClipboard(fullText);
        if (ok) {
          showClipboardNotice(t('Copied terminal output to clipboard'));
          appendOutput(t('[Copied terminal output to clipboard]'));
        } else {
          showClipboardNotice(t('Saved terminal output to app clipboard'));
          appendOutput(t('[Saved terminal output to app clipboard]'));
        }
      })();
    }, 0);
  };

  // Capture native browser Ctrl+V / Cmd+V paste events so pasted text is also saved in clipboard history.
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const onWindowPaste = (event: ClipboardEvent) => {
      const pasted = event.clipboardData?.getData('text/plain');
      if (!pasted) return;
      setClipboardHistory(recordClipboardEntry(pasted));
      const activeTag = (document.activeElement?.tagName ?? '').toLowerCase();
      if (activeTag !== 'input' && activeTag !== 'textarea' && !clipboardSheetOpen) {
        event.preventDefault();
        insertAtCursor(pasted);
      }
    };
    window.addEventListener('paste', onWindowPaste);
    return () => window.removeEventListener('paste', onWindowPaste);
  }, [clipboardSheetOpen, insertAtCursor]);

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const el = inputRef.current as unknown as HTMLElement | null;
    if (!el || typeof el.addEventListener !== 'function') return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Tab') {
        event.preventDefault();
        void handleTabComplete();
      }
    };
    el.addEventListener('keydown', onKeyDown);
    return () => {
      el.removeEventListener('keydown', onKeyDown);
    };
  }, [canManage, handleTabComplete]);

  if (!canManage) {
    return (
      <View style={styles.screen}>
        <AppHeader activeNav="terminal" title={t('Terminal')} />
        <View style={styles.centered}>
          <EmptyState
            title={t('Access restricted')}
            description={t('Terminal requires the server:manage permission.')}
          />
        </View>
      </View>
    );
  }

  const tmuxSessions = sessionsQuery.data?.sessions ?? [];

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <AppHeader
        activeNav="terminal"
        title={t('Terminal')}
        subtitle={
          activeSession.startsWith('tmux:')
            ? `${activePeer?.displayName ?? server.name} · tmux:${activeSession.slice(5)}`
            : `${activePeer?.displayName ?? server.name} (${ipAddr})`
        }
        badge={
          <View style={styles.termHeaderBadge}>
            <Terminal size={15} color={colors.white} />
          </View>
        }
        rightSlot={
          <View style={styles.headerRightRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('Switch tmux session')}
              testID="terminal-sessions-trigger"
              onPress={() => {
                setSessionError(null);
                void sessionsQuery.refetch();
                setSessionsSheetOpen(true);
              }}
              style={[
                styles.sessionPillBtn,
                activeSession.startsWith('tmux:') && styles.sessionPillBtnActive,
              ]}
            >
              <Layers
                size={13}
                color={activeSession.startsWith('tmux:') ? colors.white : colors.brand2}
              />
              <Text style={styles.sessionPillText} numberOfLines={1}>
                {activeSession.startsWith('tmux:')
                  ? activeSession.slice(5)
                  : tmuxSessions.length > 0
                    ? `tmux (${tmuxSessions.length})`
                    : 'tmux'}
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('Reconnect terminal')}
              disabled={reconnecting}
              onPress={() => void handleReconnect()}
              style={styles.headerIconBtn}
            >
              {reconnecting ? (
                <ActivityIndicator size="small" color={colors.amber} />
              ) : (
                <RotateCw size={17} color={colors.ink2} />
              )}
            </Pressable>
          </View>
        }
      />

      <RemotePeerBanner />

      {/* Terminal Output Viewport */}
      <ScrollView
        ref={scrollRef}
        style={styles.terminalViewport}
        contentContainerStyle={styles.terminalContent}
        keyboardShouldPersistTaps="handled"
      >
        <Pressable onPress={() => inputRef.current?.focus()}>
          {!bannerCleared
            ? welcomeBanner.map((line, idx) => (
                <Text key={`banner-${idx}`} style={styles.terminalBannerText}>
                  {line}
                </Text>
              ))
            : null}

          {outputLines.map((line, idx) => (
            <Text
              key={`line-${idx}`}
              style={[
                styles.terminalOutputText,
                line.startsWith(`root@${hostname}`) && styles.terminalPromptEcho,
                line.startsWith('bash:') && styles.terminalErrorText,
              ]}
            >
              {line}
            </Text>
          ))}

          <View style={styles.promptLine}>
            <Text style={styles.promptPrefix}>
              {`root@${hostname}:${cwd === '/root' ? '~' : cwd}# `}
            </Text>
            <Text style={styles.promptLiveText}>
              {commandInput.slice(0, Math.max(0, Math.min(commandInput.length, selection.start)))}
            </Text>
            <View style={styles.cursorBlock} />
            <Text style={styles.promptLiveText}>
              {commandInput.slice(Math.max(0, Math.min(commandInput.length, selection.start)))}
            </Text>
          </View>
        </Pressable>
      </ScrollView>

      {/* Status Bar */}
      <View style={styles.statusBar}>
        <View style={styles.statusLeft}>
          <View
            style={[
              styles.connectedDot,
              (wsState === 'connecting' || reconnecting) && { backgroundColor: colors.amber },
            ]}
          />
          <Text
            style={[
              styles.connectedText,
              (wsState === 'connecting' || reconnecting) && { color: colors.amber },
            ]}
          >
            {wsState === 'connecting' || reconnecting ? t('Connecting…') : t('Connected')}
          </Text>
          <Text style={styles.statusSep}>|</Text>
          <Lock size={11} color={colors.muted} />
          <Text style={styles.statusMeta}>SSH · bash</Text>
          <Text style={styles.statusSep}>|</Text>
          <Text style={styles.statusMeta}>UTF-8</Text>
        </View>
        <Text style={styles.statusMeta}>120 × 34</Text>
      </View>

      {/* 6 Quick Tool Action Buttons */}
      <View style={styles.toolsRow}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.toolsScroll}
        >
          <Pressable
            accessibilityRole="button"
            onPress={handleToggleAiBar}
            style={[styles.toolBtn, aiBarOpen && styles.toolBtnAiActive]}
          >
            <Sparkles size={15} color={aiBarOpen ? colors.purple : colors.ink2} />
            <Text style={[styles.toolBtnLabel, aiBarOpen && styles.toolBtnLabelActive]}>
              {t('AI Cmd')}
            </Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            testID="terminal-quick-commands-trigger"
            onPress={() => setQuickCommandsOpen(true)}
            style={styles.toolBtn}
          >
            <Zap size={15} color="#38bdf8" />
            <Text style={styles.toolBtnLabel}>{t('Quick Cmds')}</Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            onPress={() => setSnippetsSheetOpen(true)}
            style={styles.toolBtn}
          >
            <Code2 size={15} color={colors.ink2} />
            <Text style={styles.toolBtnLabel}>{t('Snippets')}</Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            onPress={() => setHistorySheetOpen(true)}
            style={styles.toolBtn}
          >
            <History size={15} color={colors.ink2} />
            <Text style={styles.toolBtnLabel}>{t('History')}</Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            onPress={() => router.push(`/${serverId}/files` as never)}
            style={styles.toolBtn}
          >
            <Folder size={15} color={colors.ink2} />
            <Text style={styles.toolBtnLabel}>{t('Files')}</Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            onPress={() => setSessionsSheetOpen(true)}
            style={styles.toolBtn}
          >
            <Layers size={15} color={colors.ink2} />
            <Text style={styles.toolBtnLabel}>{t('Sessions')}</Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            disabled={pasting}
            onPress={handlePaste}
            style={styles.toolBtn}
          >
            <ClipboardPaste size={15} color={colors.ink2} />
            <Text style={styles.toolBtnLabel}>{t('Paste')}</Text>
          </Pressable>
        </ScrollView>
      </View>

      {clipboardNotice ? (
        <View accessibilityRole="alert" style={styles.clipboardNoticeBar}>
          <Text style={styles.clipboardNoticeText}>{clipboardNotice}</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('Dismiss')}
            onPress={() => setClipboardNotice(null)}
          >
            <Text style={styles.clipboardNoticeDismiss}>✕</Text>
          </Pressable>
        </View>
      ) : null}

      {/* AI Command Bar */}
      {aiBarOpen ? (
        <View style={styles.aiBarWrap}>
          <View style={styles.aiCommandBar}>
            <Sparkles size={16} color={colors.purple} />
            <TextInput
              value={aiPrompt}
              onChangeText={setAiPrompt}
              onSubmitEditing={handleGenerateAiCommand}
              placeholder={t('Ask AI to generate a command...')}
              placeholderTextColor={colors.muted}
              style={styles.aiInput}
              accessibilityLabel={t('Ask AI to generate a command')}
            />
            {aiPrompt.length > 0 || commandInput.length > 0 || aiFeedback ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('Clear AI suggestion')}
                onPress={handleDismissAiSuggestion}
                style={styles.aiClearBtn}
              >
                <X size={13} color={colors.ink2} />
              </Pressable>
            ) : null}
            <Pressable
              accessibilityRole="button"
              onPress={handleGenerateAiCommand}
              style={styles.askAiBtn}
            >
              <Send size={12} color={colors.white} />
              <Text style={styles.askAiBtnText}>{t('Ask AI')}</Text>
            </Pressable>
          </View>
          {aiFeedback ? (
            <View
              accessibilityRole="alert"
              style={[
                styles.aiFeedbackBar,
                aiFeedback.tone === 'warn' && styles.aiFeedbackBarWarn,
              ]}
            >
              <Text
                style={[
                  styles.aiFeedbackText,
                  aiFeedback.tone === 'warn' && styles.aiFeedbackTextWarn,
                ]}
              >
                {aiFeedback.text}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('Dismiss')}
                onPress={handleDismissAiSuggestion}
                style={styles.aiFeedbackDismissBtn}
              >
                <Text style={styles.aiFeedbackDismissText}>{t('Clear')}</Text>
              </Pressable>
            </View>
          ) : null}
        </View>
      ) : null}

      {/* Essential Terminal Shortcut Keys (2 rows matching design) */}
      <View style={styles.shortcutKeyboard}>
        <View style={styles.keyRow}>
          <Pressable
            accessibilityRole="button"
            onPress={() => handleSpecialKey('ESC')}
            style={styles.keyCap}
          >
            <Text style={styles.keyText}>Esc</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => handleSpecialKey('TAB')}
            style={styles.keyCap}
          >
            <Text style={styles.keyText}>Tab</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => setCtrlActive((v) => !v)}
            style={[styles.keyCap, ctrlActive && styles.keyCapActive]}
          >
            <Text style={[styles.keyText, ctrlActive && styles.keyTextActive]}>Ctrl</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => setAltActive((v) => !v)}
            style={[styles.keyCap, altActive && styles.keyCapActive]}
          >
            <Text style={[styles.keyText, altActive && styles.keyTextActive]}>Alt</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => setShiftActive((v) => !v)}
            style={[styles.keyCap, shiftActive && styles.keyCapActive]}
          >
            <Text style={[styles.keyText, shiftActive && styles.keyTextActive]}>Shift</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('Up')}
            onPress={() => handleSpecialKey('UP')}
            style={styles.keyCap}
          >
            <ArrowUp size={15} color={colors.ink} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('Toggle keyboard')}
            onPress={() => Keyboard.dismiss()}
            style={styles.keyCap}
          >
            <KeyboardIcon size={15} color={colors.ink} />
          </Pressable>
        </View>

        <View style={styles.keyRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('Copy output')}
            onPress={handleCopyAll}
            style={styles.keyCap}
          >
            <Copy size={14} color={colors.ink} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('Paste')}
            disabled={pasting}
            onPress={handlePaste}
            style={styles.keyCap}
          >
            <ClipboardPaste size={14} color={colors.ink} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('Clear')}
            onPress={() => {
              setBannerCleared(true);
              setOutputLines([]);
            }}
            style={styles.keyCap}
          >
            <Eraser size={14} color={colors.ink} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => handleSpecialKey('CTRL_C')}
            style={styles.keyCap}
          >
            <Text style={styles.keyText}>^C</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('Left')}
            onPress={() => handleSpecialKey('LEFT')}
            style={styles.keyCap}
          >
            <ArrowLeft size={15} color={colors.ink} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('Down')}
            onPress={() => handleSpecialKey('DOWN')}
            style={styles.keyCap}
          >
            <ArrowDown size={15} color={colors.ink} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('Right')}
            onPress={() => handleSpecialKey('RIGHT')}
            style={styles.keyCap}
          >
            <ArrowRight size={15} color={colors.ink} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('More keys')}
            onPress={() => setMoreKeysOpen(true)}
            style={styles.keyCap}
          >
            <MoreHorizontal size={15} color={colors.ink} />
          </Pressable>
        </View>
      </View>

      {/* Command Input Bar */}
      <View style={styles.commandInputBar}>
        <Text style={styles.inputPromptChar}>#</Text>
        <TextInput
          ref={inputRef}
          value={commandInput}
          selection={Platform.OS === 'web' ? undefined : selection}
          onSelectionChange={(e) => {
            setSelection(e.nativeEvent.selection);
          }}
          onKeyPress={(e) => {
            if (e.nativeEvent.key === 'Tab') {
              if (Platform.OS !== 'web') {
                void handleTabComplete();
              }
            } else if (e.nativeEvent.key === 'ArrowUp') {
              handleSpecialKey('UP');
            } else if (e.nativeEvent.key === 'ArrowDown') {
              handleSpecialKey('DOWN');
            }
          }}
          onChangeText={(text) => {
            if (ctrlActive && text.length === 1) {
              const ch = text.toUpperCase();
              if (ch === 'C') {
                handleSpecialKey('CTRL_C');
                return;
              }
              if (ch === 'D') {
                handleSpecialKey('CTRL_D');
                return;
              }
              if (ch === 'L') {
                handleSpecialKey('CTRL_L');
                return;
              }
            }
            const next = shiftActive ? text.toUpperCase() : text;
            setCommandInput(next);
            if (Platform.OS === 'web') {
              const el = inputRef.current as unknown as HTMLInputElement | null;
              const pos = el?.selectionStart ?? next.length;
              setSelection({ start: pos, end: el?.selectionEnd ?? pos });
            } else {
              setSelection({ start: next.length, end: next.length });
            }
          }}
          onSubmitEditing={() => void runCommand()}
          placeholder={t('Type a shell command (e.g. df -h, docker ps, neofetch)...')}
          placeholderTextColor={colors.muted}
          autoCapitalize="none"
          autoCorrect={false}
          style={styles.commandInput}
          accessibilityLabel={t('Terminal command input')}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('Run command')}
          disabled={!commandInput.trim() || execCommand.isPending}
          onPress={() => void runCommand()}
          style={[
            styles.runCmdBtn,
            (!commandInput.trim() || execCommand.isPending) && styles.runCmdBtnDisabled,
          ]}
        >
          {execCommand.isPending ? (
            <ActivityIndicator size="small" color={colors.white} />
          ) : (
            <>
              <Play size={15} color={colors.white} />
              <Text style={styles.runCmdText}>{t('Run')}</Text>
            </>
          )}
        </Pressable>
      </View>

      {/* Snippets Bottom Sheet */}
      <Sheet
        visible={snippetsSheetOpen}
        onClose={() => setSnippetsSheetOpen(false)}
        title={t('Terminal Snippets')}
      >
        <View style={styles.sheetStack}>
          <Text style={styles.sheetSectionTitle}>{t('Save New Snippet')}</Text>
          <TextField
            placeholder={t('Snippet name (e.g. Check disk usage)')}
            value={newSnippetName}
            onChangeText={setNewSnippetName}
          />
          <TextField
            placeholder={t('Command (e.g. df -h)')}
            value={newSnippetCmd}
            onChangeText={setNewSnippetCmd}
          />
          <Button
            label={t('Save Snippet')}
            size="sm"
            loading={saveSnippet.isPending}
            disabled={!newSnippetName.trim() || !newSnippetCmd.trim()}
            onPress={() => {
              saveSnippet.mutate(
                { name: newSnippetName.trim(), command: newSnippetCmd.trim() },
                {
                  onSuccess: () => {
                    setNewSnippetName('');
                    setNewSnippetCmd('');
                  },
                },
              );
            }}
          />

          {(snippetsQuery.data ?? []).length > 0 ? (
            <>
              <Text style={styles.sheetSectionTitle}>{t('Saved on Server')}</Text>
              <View style={styles.sheetCard}>
                {(snippetsQuery.data ?? []).map((snip, idx) => (
                  <ListRow
                    key={snip.id}
                    title={snip.name}
                    subtitle={snip.command}
                    borderBottom={idx < (snippetsQuery.data?.length ?? 0) - 1}
                    onPress={() => {
                      setSnippetsSheetOpen(false);
                      void runCommand(snip.command);
                    }}
                    trailing={
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => deleteSnippet.mutate(snip.id)}
                      >
                        <Trash2 size={16} color={colors.red} />
                      </Pressable>
                    }
                  />
                ))}
              </View>
            </>
          ) : null}

          <Text style={styles.sheetSectionTitle}>{t('Built-in Command Library')}</Text>
          <View style={styles.sheetCard}>
            {BUILTIN_SNIPPETS.map((snip, idx) => (
              <ListRow
                key={`${snip.name}:${snip.command}`}
                title={t(snip.name)}
                subtitle={snip.command}
                borderBottom={idx < BUILTIN_SNIPPETS.length - 1}
                onPress={() => {
                  setSnippetsSheetOpen(false);
                  void runCommand(snip.command);
                }}
              />
            ))}
          </View>
        </View>
      </Sheet>

      <QuickCommandsSheet
        visible={quickCommandsOpen}
        onClose={() => setQuickCommandsOpen(false)}
        onRunCommand={(cmd) => {
          void runCommand(cmd);
        }}
      />

      {/* Command History Bottom Sheet */}
      <Sheet
        visible={historySheetOpen}
        onClose={() => setHistorySheetOpen(false)}
        title={t('Command History')}
      >
        <View style={styles.sheetStack}>
          <View style={styles.rowBetween}>
            <Text style={styles.sheetSectionTitle}>{t('Recent Commands')}</Text>
            <Button
              label={t('Clear History')}
              variant="ghost"
              size="sm"
              loading={clearHistory.isPending}
              onPress={() => {
                setLocalHistory([]);
                clearHistory.mutate();
              }}
            />
          </View>
          <View style={styles.sheetCard}>
            {(historyQuery.data ?? []).length === 0 && localHistory.length === 0 ? (
              <View style={styles.emptyPad}>
                <Text style={styles.mutedText}>{t('No command history yet.')}</Text>
              </View>
            ) : (
              <>
                {localHistory.map((cmd, idx) => (
                  <ListRow
                    key={`local-${idx}`}
                    title={cmd}
                    subtitle={t('Current session')}
                    borderBottom
                    onPress={() => {
                      setHistorySheetOpen(false);
                      void runCommand(cmd);
                    }}
                  />
                ))}
                {(historyQuery.data ?? []).map((entry, idx) => (
                  <ListRow
                    key={`srv-${idx}`}
                    title={entry.command}
                    subtitle={`${entry.cwd} · ${dateTime(entry.at)}`}
                    borderBottom={idx < (historyQuery.data?.length ?? 0) - 1}
                    onPress={() => {
                      setHistorySheetOpen(false);
                      void runCommand(entry.command);
                    }}
                  />
                ))}
              </>
            )}
          </View>
        </View>
      </Sheet>

      {/* Sessions Manager Sheet */}
      <Sheet
        visible={sessionsSheetOpen}
        onClose={() => setSessionsSheetOpen(false)}
        title={t('Terminal Sessions (tmux)')}
        subtitle={t('Switch between persistent tmux sessions or start a new one.')}
        testID="terminal-sessions-sheet"
      >
        <View style={styles.sheetStack}>
          {sessionsQuery.data && !sessionsQuery.data.tmux ? (
            <View style={styles.tmuxMissingBox}>
              <Text style={styles.tmuxMissingText}>
                {t('tmux is not installed on this server yet. Install tmux to keep persistent sessions running across disconnects.')}
              </Text>
              <Button
                label={installTmux.isPending ? t('Installing tmux…') : t('Install tmux')}
                size="sm"
                loading={installTmux.isPending}
                onPress={() => {
                  setSessionError(null);
                  installTmux.mutate(undefined, {
                    onSuccess: () => {
                      showClipboardNotice(t('Started installing tmux on this server.'));
                    },
                    onError: (err) => {
                      setSessionError(
                        err instanceof Error ? err.message : t('Could not install tmux.'),
                      );
                    },
                  });
                }}
              />
            </View>
          ) : (
            <View style={styles.newSessionRow}>
              <View style={styles.newSessionInputWrap}>
                <TextField
                  placeholder={t('Session name (optional, e.g. deploy)')}
                  value={newSessionName}
                  onChangeText={setNewSessionName}
                  autoCapitalize="none"
                  autoCorrect={false}
                />
              </View>
              <Button
                label={t('New')}
                size="sm"
                icon={<Plus size={14} color={colors.white} />}
                loading={createSession.isPending}
                onPress={() => {
                  setSessionError(null);
                  createSession.mutate(newSessionName.trim() || undefined, {
                    onSuccess: (created) => {
                      setNewSessionName('');
                      switchSession(`tmux:${created.name}`);
                    },
                    onError: (err) => {
                      setSessionError(
                        err instanceof Error ? err.message : t('Could not create tmux session.'),
                      );
                    },
                  });
                }}
              />
            </View>
          )}

          {sessionError ? (
            <View accessibilityRole="alert" style={styles.sessionErrorBox}>
              <Text style={styles.sessionErrorText}>{sessionError}</Text>
            </View>
          ) : null}

          <Text style={styles.sheetSectionTitle}>
            {t('Sessions ({count})', { count: String(tmuxSessions.length + 1) })}
          </Text>
          <View style={styles.sheetCard}>
            <ListRow
              title={`root@${hostname}`}
              subtitle={t('Primary Server Shell')}
              borderBottom={tmuxSessions.length > 0}
              onPress={() => switchSession('local')}
              leading={
                activeSession === 'local' ? (
                  <Check size={15} color={colors.green} strokeWidth={3} />
                ) : (
                  <Terminal size={15} color={colors.muted} />
                )
              }
              trailing={
                activeSession === 'local' ? (
                  <StatusPill label={t('Active')} tone="success" />
                ) : null
              }
            />
            {tmuxSessions.map((sess, idx) => {
              const isCurrent = activeSession === `tmux:${sess.name}`;
              return (
                <ListRow
                  key={sess.name}
                  title={`tmux · ${sess.name}`}
                  subtitle={t('{windows} windows · {attached} attached', {
                    windows: sess.windows,
                    attached: sess.attached,
                  })}
                  borderBottom={idx < tmuxSessions.length - 1}
                  onPress={() => switchSession(`tmux:${sess.name}`)}
                  leading={
                    isCurrent ? (
                      <Check size={15} color={colors.green} strokeWidth={3} />
                    ) : (
                      <Layers size={15} color={colors.brand2} />
                    )
                  }
                  trailing={
                    <View style={styles.sessionRowTrailing}>
                      {isCurrent ? <StatusPill label={t('Active')} tone="success" /> : null}
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={t('Kill session {name}', { name: sess.name })}
                        onPress={() => {
                          setSessionError(null);
                          killSession.mutate(sess.name, {
                            onSuccess: () => {
                              if (isCurrent) switchSession('local');
                            },
                            onError: (err) => {
                              setSessionError(
                                err instanceof Error
                                  ? err.message
                                  : t('Could not kill tmux session.'),
                              );
                            },
                          });
                        }}
                      >
                        <Trash2 size={16} color={colors.red} />
                      </Pressable>
                    </View>
                  }
                />
              );
            })}
          </View>
        </View>
      </Sheet>

      {/* Permanent Clipboard Sheet */}
      <Sheet
        visible={clipboardSheetOpen}
        onClose={() => setClipboardSheetOpen(false)}
        title={t('Clipboard')}
        subtitle={t('Paste text below or pick a recent item copied in Servix.')}
        testID="terminal-clipboard-sheet"
      >
        <View style={styles.sheetStack}>
          <TextField
            label={t('Paste Here')}
            placeholder={t('Long-press or press Ctrl+V to paste text here...')}
            value={pasteDraft}
            onChangeText={setPasteDraft}
            multiline
            numberOfLines={4}
            autoCapitalize="none"
            autoCorrect={false}
            style={styles.pasteBox}
          />
          <View style={styles.rowBetween}>
            <Button
              label={t('Read System Clipboard')}
              size="sm"
              variant="secondary"
              onPress={() => void handleReadSystemClipboardFromSheet()}
            />
            <Button
              label={t('Insert into Terminal')}
              size="sm"
              disabled={!pasteDraft.trim()}
              onPress={() => {
                const text = pasteDraft;
                setClipboardHistory(recordClipboardEntry(text));
                setPasteDraft('');
                setClipboardSheetOpen(false);
                insertAtCursor(text);
                showClipboardNotice(t('Inserted text into terminal'));
              }}
            />
          </View>

          <View style={styles.rowBetween}>
            <Text style={styles.sheetSectionTitle}>{t('Recent Clips')}</Text>
            {clipboardHistory.length > 0 ? (
              <Button
                label={t('Clear')}
                size="sm"
                variant="ghost"
                onPress={() => {
                  clearClipboardHistory();
                  setClipboardHistory([]);
                }}
              />
            ) : null}
          </View>
          <View style={styles.sheetCard}>
            {clipboardHistory.length === 0 ? (
              <View style={styles.emptyPad}>
                <Text style={styles.mutedText}>
                  {t('Items you copy in Terminal, Files, or Docker appear here permanently.')}
                </Text>
              </View>
            ) : (
              clipboardHistory.map((clip, idx) => (
                <ListRow
                  key={`clip-${idx}`}
                  title={clip.replace(/\s+/g, ' ').slice(0, 80)}
                  subtitle={t('{chars} chars', { chars: String(clip.length) })}
                  borderBottom={idx < clipboardHistory.length - 1}
                  onPress={() => {
                    setClipboardSheetOpen(false);
                    insertAtCursor(clip);
                    showClipboardNotice(t('Pasted from clipboard'));
                  }}
                />
              ))
            )}
          </View>
        </View>
      </Sheet>

      {/* More Custom Keys Sheet */}
      <Sheet
        visible={moreKeysOpen}
        onClose={() => setMoreKeysOpen(false)}
        title={t('Custom Keys & Signals')}
      >
        <View style={styles.customKeysGrid}>
          {CUSTOM_KEY_ITEMS.map((k) => (
            <Pressable
              key={k.label}
              accessibilityRole="button"
              onPress={() => {
                handleSpecialKey(k.key);
                setMoreKeysOpen(false);
              }}
              style={styles.customKeyBtn}
            >
              <Text style={styles.customKeyLabel}>{k.label}</Text>
            </Pressable>
          ))}
        </View>
      </Sheet>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.app,
  },
  centered: {
    flex: 1,
    justifyContent: 'center',
    padding: spacing.xl,
  },
  termHeaderBadge: {
    width: 28,
    height: 28,
    borderRadius: radii.sm,
    backgroundColor: colors.purpleDeep,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerRightRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  sessionPillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    height: 30,
    maxWidth: 112,
    paddingHorizontal: 9,
    borderRadius: radii.pill,
    backgroundColor: colors.panel2,
    borderWidth: 1,
    borderColor: colors.lineStrong,
  },
  sessionPillBtnActive: {
    backgroundColor: colors.purpleDeep,
    borderColor: colors.purple,
  },
  sessionPillText: {
    color: colors.white,
    fontSize: 11.5,
    fontWeight: '700',
  },
  headerIconBtn: {
    width: 34,
    height: 34,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tmuxMissingBox: {
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radii.md,
    backgroundColor: 'rgba(249, 178, 80, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(249, 178, 80, 0.4)',
  },
  tmuxMissingText: {
    color: colors.amber,
    fontSize: 12,
    lineHeight: 17,
  },
  newSessionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  newSessionInputWrap: {
    flex: 1,
  },
  sessionErrorBox: {
    padding: spacing.sm,
    borderRadius: radii.md,
    backgroundColor: 'rgba(240, 67, 90, 0.14)',
    borderWidth: 1,
    borderColor: colors.red,
  },
  sessionErrorText: {
    color: colors.red,
    fontSize: 12,
    fontWeight: '600',
  },
  sessionRowTrailing: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  pasteBox: {
    fontFamily: 'monospace',
    fontSize: 13,
    minHeight: 96,
    textAlignVertical: 'top',
  },
  tabsBar: {
    backgroundColor: colors.topbar,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
    paddingVertical: 6,
    paddingHorizontal: spacing.sm,
  },
  tabsScroll: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  sessionTab: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.panel,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.line,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  sessionTabActive: {
    backgroundColor: '#16113a',
    borderColor: colors.purple,
  },
  sessionTabText: {
    color: colors.white,
    fontFamily: 'monospace',
    fontSize: 12,
    fontWeight: '600',
  },
  newSessionBtn: {
    width: 32,
    height: 32,
    borderRadius: radii.md,
    backgroundColor: colors.panel,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  terminalViewport: {
    flex: 1,
    backgroundColor: '#020810',
  },
  terminalContent: {
    padding: spacing.md,
    gap: 2,
  },
  terminalBannerText: {
    color: '#23e67e',
    fontFamily: 'monospace',
    fontSize: 11.5,
    lineHeight: 17,
  },
  terminalOutputText: {
    color: colors.ink,
    fontFamily: 'monospace',
    fontSize: 12,
    lineHeight: 18,
  },
  terminalPromptEcho: {
    color: '#23e67e',
    fontWeight: '700',
    marginTop: 4,
  },
  terminalErrorText: {
    color: colors.red,
  },
  promptLine: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    marginTop: 6,
  },
  promptPrefix: {
    color: '#23e67e',
    fontFamily: 'monospace',
    fontSize: 12.5,
    fontWeight: '700',
  },
  promptLiveText: {
    color: colors.white,
    fontFamily: 'monospace',
    fontSize: 12.5,
  },
  cursorBlock: {
    width: 8,
    height: 15,
    backgroundColor: '#23e67e',
    marginLeft: 2,
  },
  statusBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    backgroundColor: colors.topbar,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: colors.line,
  },
  statusLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  connectedDot: {
    width: 7,
    height: 7,
    borderRadius: radii.pill,
    backgroundColor: colors.green,
  },
  connectedText: {
    color: colors.green,
    fontSize: 11,
    fontWeight: '700',
  },
  statusSep: {
    color: colors.lineStrong,
    fontSize: 11,
    marginHorizontal: 2,
  },
  statusMeta: {
    color: colors.ink2,
    fontSize: 11,
  },
  toolsRow: {
    backgroundColor: colors.app,
    paddingVertical: 6,
    paddingHorizontal: spacing.sm,
  },
  toolsScroll: {
    flexDirection: 'row',
    gap: spacing.xs,
  },
  toolBtn: {
    minWidth: 56,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: radii.md,
    backgroundColor: colors.panel,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  toolBtnAiActive: {
    backgroundColor: '#19133a',
    borderColor: colors.purple,
  },
  toolBtnLabel: {
    color: colors.ink2,
    fontSize: 10.5,
    fontWeight: '600',
  },
  toolBtnLabelActive: {
    color: colors.white,
  },
  aiBarWrap: {
    marginHorizontal: spacing.sm,
    marginBottom: 6,
    gap: 5,
  },
  aiCommandBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radii.pill,
    backgroundColor: colors.panel,
    borderWidth: 1,
    borderColor: '#483494',
  },
  aiInput: {
    flex: 1,
    color: colors.white,
    fontSize: 12.5,
    paddingVertical: 2,
  },
  aiClearBtn: {
    width: 24,
    height: 24,
    borderRadius: radii.pill,
    backgroundColor: colors.panel2,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  askAiBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#2d1f68',
    borderWidth: 1,
    borderColor: colors.purple,
    borderRadius: radii.pill,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  askAiBtnText: {
    color: colors.white,
    fontSize: 11.5,
    fontWeight: '700',
  },
  aiFeedbackBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
    borderRadius: radii.md,
    backgroundColor: 'rgba(139, 92, 246, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(139, 92, 246, 0.45)',
  },
  aiFeedbackBarWarn: {
    backgroundColor: 'rgba(249, 178, 80, 0.14)',
    borderColor: 'rgba(249, 178, 80, 0.5)',
  },
  aiFeedbackText: {
    flex: 1,
    color: colors.ink,
    fontSize: 11.5,
    lineHeight: 16,
  },
  aiFeedbackTextWarn: {
    color: colors.amber,
  },
  aiFeedbackDismissBtn: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    backgroundColor: colors.panel2,
  },
  aiFeedbackDismissText: {
    color: colors.white,
    fontSize: 11,
    fontWeight: '700',
  },
  shortcutKeyboard: {
    backgroundColor: colors.topbar,
    borderTopWidth: 1,
    borderColor: colors.lineStrong,
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
    gap: 6,
  },
  keyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  keyCap: {
    flex: 1,
    height: 33,
    borderRadius: radii.sm,
    backgroundColor: colors.panel2,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  keyCapActive: {
    backgroundColor: colors.navActive,
    borderColor: colors.brand2,
  },
  keyText: {
    color: colors.ink,
    fontSize: 12,
    fontWeight: '600',
  },
  keyTextActive: {
    color: colors.white,
    fontWeight: '800',
  },
  commandInputBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
    backgroundColor: colors.panel,
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
  inputPromptChar: {
    color: colors.green,
    fontFamily: 'monospace',
    fontSize: 15,
    fontWeight: '700',
  },
  commandInput: {
    flex: 1,
    height: 38,
    backgroundColor: colors.field,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    paddingHorizontal: spacing.md,
    color: colors.white,
    fontFamily: 'monospace',
    fontSize: 13,
  },
  runCmdBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: colors.brand,
    borderRadius: radii.md,
    paddingHorizontal: 12,
    height: 38,
  },
  runCmdBtnDisabled: {
    opacity: 0.45,
  },
  runCmdText: {
    color: colors.white,
    fontSize: 13,
    fontWeight: '700',
  },
  sheetStack: {
    gap: spacing.md,
  },
  sheetSectionTitle: {
    color: colors.ink2,
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  sheetCard: {
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.panel,
    overflow: 'hidden',
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  emptyPad: {
    padding: spacing.lg,
  },
  mutedText: {
    color: colors.muted,
    fontSize: 13,
  },
  customKeysGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  customKeyBtn: {
    width: '30%',
    flexGrow: 1,
    paddingVertical: 10,
    borderRadius: radii.md,
    backgroundColor: colors.panel2,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    alignItems: 'center',
  },
  customKeyLabel: {
    color: colors.white,
    fontFamily: 'monospace',
    fontSize: 12,
    fontWeight: '600',
  },
  clipboardNoticeBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    marginHorizontal: spacing.sm,
    marginBottom: 4,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radii.sm,
    backgroundColor: 'rgba(245, 158, 11, 0.16)',
    borderWidth: 1,
    borderColor: colors.amber,
  },
  clipboardNoticeText: {
    flex: 1,
    color: colors.amber,
    fontSize: 12,
    fontWeight: '600',
  },
  clipboardNoticeDismiss: {
    color: colors.amber,
    fontSize: 13,
    fontWeight: '700',
    paddingHorizontal: 4,
  },
});
