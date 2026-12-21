// Author: RAUSHAN KUMAR CHAUDHARY
import type { Me } from '@servix/types';
import { focusManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import React, { type ReactNode } from 'react';
import { ServerProvider } from '@/features/servers/server-context';
import { LanguageProvider } from '@/lib/i18n';
import { buildTicketedSocketUrl } from '@/lib/socket-ticket';
import { runTicketedShellCommand } from '@/lib/terminal-exec';
import { qk } from '@/lib/query-keys';
import type { SavedServer } from '@/lib/servers';
import {
  QUICK_COMMAND_GROUPS,
  TOTAL_QUICK_COMMANDS,
} from './components/quick-commands-sheet';
import { TerminalView } from './terminal-view';

jest.mock('@/lib/socket-ticket', () => ({
  buildTicketedSocketUrl: jest.fn().mockResolvedValue('ws://localhost/terminal'),
}));

jest.mock('@/lib/terminal-exec', () => ({
  isDestructiveShellCommand: () => false,
  runTicketedShellCommand: jest.fn().mockResolvedValue({
    exitCode: 0,
    stdout: 'Personalities : [linear] [raid0]\nunused devices: <none>',
    stderr: '',
  }),
  listDirectoryViaShell: jest.fn().mockResolvedValue([]),
}));

const MOCK_SERVER: SavedServer = {
  id: 'srv_prod',
  name: 'Prod Node',
  address: 'https://panel.example.com',
  version: 'v1.0.326',
  addedAt: '2026-10-27T00:00:00.000Z',
  lastUsedAt: '2026-10-27T00:00:00.000Z',
};

const MOCK_ME_ADMIN: Me = {
  user: {
    id: 'usr_1',
    name: 'Raushan',
    email: 'admin@example.com',
    image: null,
    title: 'Admin',
    phone: null,
    location: null,
    timezone: 'UTC',
    language: 'en',
    bio: null,
    responsibilities: null,
    skills: [],
    website: null,
    linkedin: null,
    github: null,
    twoFactorEnabled: true,
    lastLoginAt: '2026-10-27T00:00:00.000Z',
    passwordChangedAt: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    preferences: {},
  },
  organization: {
    id: 'org_1',
    name: 'Servix Cloud',
    tagline: null,
    kind: 'company',
    language: 'en',
  },
  role: 'owner',
  permissions: ['server:read', 'server:manage'],
  areas: ['server', 'terminal'],
};

const activeClients: QueryClient[] = [];
const originalWebSocket = globalThis.WebSocket;

class TerminalSocket {
  static OPEN = 1;
  static clients: TerminalSocket[] = [];
  readyState = TerminalSocket.OPEN;
  send = jest.fn();
  close = jest.fn();
  onopen?: () => void;
  onclose?: () => void;
  onmessage?: (event: { data: ArrayBuffer }) => void;

  constructor() {
    TerminalSocket.clients.push(this);
  }
}

beforeEach(() => {
  TerminalSocket.clients = [];
  globalThis.WebSocket = TerminalSocket as unknown as typeof WebSocket;
});

afterEach(() => {
  globalThis.WebSocket = originalWebSocket;
  while (activeClients.length) {
    activeClients.pop()?.clear();
  }
  focusManager.setEventListener(() => () => {});
  jest.clearAllMocks();
});

function createTestWrapper(seed?: (qc: QueryClient) => void) {
  const qc = new QueryClient({
    defaultOptions: {
      queries: { retry: false, staleTime: Infinity, gcTime: Infinity },
      mutations: { retry: false, gcTime: Infinity },
    },
  });
  activeClients.push(qc);
  qc.setQueryData(qk(MOCK_SERVER.id).me, MOCK_ME_ADMIN);
  qc.setQueryData(qk(MOCK_SERVER.id).terminal.sessions, {
    host: { name: 'unraid', fqdn: 'unraid.local' },
    tmux: true,
    sessions: [],
  });
  qc.setQueryData(qk(MOCK_SERVER.id).terminal.snippets, []);
  qc.setQueryData(qk(MOCK_SERVER.id).terminal.history, []);
  seed?.(qc);

  return function Wrapper({ children }: { children: ReactNode }) {
    return (
      <QueryClientProvider client={qc}>
        <LanguageProvider>
          <ServerProvider server={MOCK_SERVER}>{children}</ServerProvider>
        </LanguageProvider>
      </QueryClientProvider>
    );
  };
}

const EXPECTED_NEW_COMMANDS = [
  'uptime -p',
  'cat /etc/os-release && uname -a',
  'lscpu | head -20',
  'ps aux --sort=-%cpu | head -10',
  'ps aux --sort=-%mem | head -10',
  'w',
  'last -n 10',
  'timedatectl',
  'sensors',
  '[ -f /var/run/reboot-required ] && echo Yes || echo No',
  'lsblk -o NAME,SIZE,TYPE,FSTYPE,MOUNTPOINT',
  'df -i',
  'findmnt --real',
  'du -xh --max-depth=1 /var | sort -hr | head -10',
  'ip -br addr',
  'ip route',
  'ss -tulpn',
  'ss -s',
  'dig +short google.com',
  'curl -s ifconfig.me',
  'docker ps -a',
  'docker stats --no-stream',
  'docker system df',
  'docker ps --filter health=unhealthy --filter status=restarting',
  'docker images',
  'docker volume ls',
  'dmesg --level=err,warn | tail -30',
  'grep "Failed password" /var/log/auth.log | tail -20',
  'crontab -l',
  'ufw status verbose',
  'cat /proc/mdstat',
  'tail -n 50 /var/log/syslog',
];

describe('Persistent terminal', () => {
  it('attaches to servix once, shows binary output and reattaches after a disconnect', async () => {
    const Wrapper = createTestWrapper((qc) => {
      qc.setQueryData(qk(MOCK_SERVER.id).terminal.sessions, {
        host: { name: 'ubuntu', fqdn: 'ubuntu.local' },
        tmux: true,
        sessions: [{ name: 'logs', windows: 1, attached: 0 }, { name: 'servix', windows: 1, attached: 1 }],
      });
    });
    await render(<TerminalView />, { wrapper: Wrapper });
    const path = '/ai-agents/terminal?mode=tmux&session=servix&cols=120&rows=34';
    expect(buildTicketedSocketUrl).toHaveBeenCalledWith(MOCK_SERVER.id, path);
    expect(TerminalSocket.clients).toHaveLength(1);
    const client = TerminalSocket.clients[0]!;
    await act(async () => {
      client.onopen?.();
      client.onmessage?.({ data: new TextEncoder().encode('\x1b[?1049h\x1b(B\x1b[32mpwd\x1b[m').buffer });
    });
    expect(screen.getByText('pwd')).toBeTruthy();
    await fireEvent.press(screen.getByText('Sessions'));
    expect(screen.getByText('Sessions (2)')).toBeTruthy();
    expect(screen.queryByText('tmux · servix')).toBeNull();
    await fireEvent.press(screen.getByText('tmux · logs'));
    expect(client.close).toHaveBeenCalled();
    expect(buildTicketedSocketUrl).toHaveBeenLastCalledWith(MOCK_SERVER.id, path.replace('servix', 'logs'));
    await fireEvent.press(screen.getByText('Sessions'));
    await fireEvent.press(screen.getByText('servix'));
    expect(buildTicketedSocketUrl).toHaveBeenLastCalledWith(MOCK_SERVER.id, path);
    await act(async () => TerminalSocket.clients.at(-1)?.onclose?.());
    expect(screen.getByText('Disconnected')).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Terminal command input'), 'pwd');
    await fireEvent(screen.getByLabelText('Terminal command input'), 'submitEditing');
    expect(runTicketedShellCommand).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByLabelText('Reconnect terminal'));
    expect(buildTicketedSocketUrl).toHaveBeenLastCalledWith(MOCK_SERVER.id, path);
    expect(TerminalSocket.clients).toHaveLength(4);
  });

  it('offers installation if tmux is missing', async () => {
    const Wrapper = createTestWrapper((qc) => {
      qc.setQueryData(qk(MOCK_SERVER.id).terminal.sessions, {
        host: { name: 'ubuntu', fqdn: 'ubuntu.local' }, tmux: false, sessions: [],
      });
    });
    await render(<TerminalView />, { wrapper: Wrapper });
    await fireEvent.press(screen.getByText('Sessions'));
    expect(screen.getByText('Install tmux')).toBeTruthy();
    expect(buildTicketedSocketUrl).not.toHaveBeenCalled();
  });
});

describe('Mobile Terminal Quick Commands parity', () => {
  it('defines all 42 commands across 6 categories matching Web', () => {
    expect(TOTAL_QUICK_COMMANDS).toBe(42);
    expect(QUICK_COMMAND_GROUPS.map((g) => g.key)).toEqual([
      'system',
      'disk',
      'network',
      'docker',
      'logs-security',
      'unraid',
    ]);
    const allCmds = new Set(QUICK_COMMAND_GROUPS.flatMap((g) => g.commands.map((c) => c.cmd)));
    for (const cmd of EXPECTED_NEW_COMMANDS) {
      expect(allCmds.has(cmd)).toBe(true);
    }
  });

  it('opens Quick Cmds sheet, filters commands, and runs a quick command', async () => {
    const Wrapper = createTestWrapper();
    await render(<TerminalView />, { wrapper: Wrapper });

    const client = TerminalSocket.clients[0]!;
    await act(async () => client.onopen?.());
    await fireEvent.press(screen.getByTestId('terminal-quick-commands-trigger'));
    expect(screen.getByTestId('terminal-quick-commands-sheet')).toBeTruthy();
    expect(screen.getByText('42/42')).toBeTruthy();

    await fireEvent.changeText(screen.getByLabelText('Filter commands...'), 'Array Status');
    expect(screen.getByText('1/42')).toBeTruthy();
    expect(screen.getByText('cat /proc/mdstat')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('quick-cmd-run-unraid-array'));
    expect(screen.queryByTestId('terminal-quick-commands-sheet')).toBeNull();
    expect(client.send).toHaveBeenCalledWith(JSON.stringify({ t: 'in', d: 'cat /proc/mdstat\r' }));
    expect(runTicketedShellCommand).not.toHaveBeenCalled();
  });
});
