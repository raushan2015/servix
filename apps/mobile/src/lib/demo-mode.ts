// Author: RAUSHAN KUMAR CHAUDHARY
import type {
  ContainerDetail,
  DockerSummary,
  VmItem,
  VmSummary,
} from '@servix/types';
import { setServerToken, upsertServer } from './servers';

export const DEMO_SERVER_ID = 'srv_demo_local';
export const DEMO_SERVER_ADDRESS = 'https://demo.servix.local';
export const DEMO_SERVER_NAME = 'Servix Demo Server';
export const DEMO_SERVER_VERSION = 'v1.0.325';
export const DEMO_SERVER_TOKEN = 'demo.local.session.token';

const DEMO_HOST_ALIASES = new Set(['demo', 'demo.servix.app', 'demo.servix.local']);

export function isDemoAddressInput(raw: string): boolean {
  const cleaned = raw.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
  return DEMO_HOST_ALIASES.has(cleaned);
}

export function isDemoUrl(url: string): boolean {
  return url.startsWith(DEMO_SERVER_ADDRESS);
}

export function isDemoServer(serverIdOrAddress: string | undefined | null): boolean {
  if (!serverIdOrAddress) return false;
  return serverIdOrAddress === DEMO_SERVER_ID || serverIdOrAddress.startsWith(DEMO_SERVER_ADDRESS);
}

/**
 * Registers the local offline Demo Server and stores a local demo session token so the
 * app enters the dashboard directly without contacting any external server.
 */
export async function activateDemoServer(): Promise<string> {
  const saved = upsertServer({
    id: DEMO_SERVER_ID,
    name: DEMO_SERVER_NAME,
    address: DEMO_SERVER_ADDRESS,
    version: DEMO_SERVER_VERSION,
    sso: { google: false, microsoft: false, github: false },
  });
  await setServerToken(saved.id, DEMO_SERVER_TOKEN);
  return saved.id;
}

const RAW_DISK = 214_748_364_800; // 214.7 GB
const FS_TOTAL = 207_100_000_000; // 207.1 GB
const FS_USED = 48_400_000_000; // 48.4 GB
const FS_FREE = FS_TOTAL - FS_USED;

type DemoContainer = ContainerDetail;

interface DemoAutomation {
  id: string;
  name: string;
  description: string;
  category: string;
  tags: string[];
  language: 'bash' | 'sh' | 'python3' | 'node';
  state: 'active' | 'paused' | 'draft';
  enabled: boolean;
  privileged: boolean;
  hasDraftChanges: boolean;
  publishedVersion: number | null;
  currentVersionId: string | null;
  trigger: {
    type: 'cron' | 'manual';
    expression: string | null;
    runAt: null;
    timezone: null;
    enabled: boolean;
    catchUpPolicy: 'skip';
    maxCatchUp: number;
  };
  runAs: string;
  lastRun: null;
  nextRun: string | null;
  runningCount: number;
  legacyJob: boolean;
  source: string;
  createdAt: string;
  updatedAt: string;
}

interface DemoFileNode {
  name: string;
  path: string;
  type: 'dir' | 'file';
  size: number;
  modifiedAt: string;
  kind: string;
  content?: string;
}

interface DemoState {
  containers: DemoContainer[];
  automations: DemoAutomation[];
  files: Record<string, DemoFileNode[]>;
  shares: Array<{ id: string; path: string; url: string; expiresAt: string | null; createdAt: string }>;
  alertRules: Array<{
    id: string;
    ruleName: string;
    metric: string;
    condition: string;
    threshold: string;
    duration: string;
    active: boolean;
  }>;
  sessions: string[];
  chats: Array<{
    id: string;
    title: string;
    updatedAt: string;
    messages: Array<{ id: string; role: 'user' | 'assistant'; content: string; createdAt: string; status: 'done' }>;
  }>;
}

function createInitialDemoState(): DemoState {
  const now = new Date().toISOString();
  return {
    containers: [
      {
        id: 'a1b2c3d4e5f6',
        shortId: 'a1b2c3d4e5f6',
        name: 'nginx-proxy',
        description: 'Reverse proxy and TLS terminator',
        image: 'nginx:alpine',
        state: 'running',
        status: 'Up 14 days (healthy)',
        cpuPct: 0.8,
        memUsed: 42_000_000,
        memLimit: 512_000_000,
        ports: ['0.0.0.0:80->80/tcp', '0.0.0.0:443->443/tcp'],
        startedAt: '2026-11-10T08:00:00.000Z',
        createdAt: '2026-11-10T08:00:00.000Z',
        project: 'edge',
        service: 'proxy',
        webUi: null,
        update: null,
        command: 'nginx -g daemon off;',
        restartPolicy: 'unless-stopped',
        limits: { memory: 512_000_000, cpus: 1 },
        health: 'healthy',
        networks: [{ name: 'servix-net', ip: '172.20.0.2', gateway: '172.20.0.1', mac: '02:42:ac:14:00:02' }],
        mounts: [{ type: 'bind', source: '/srv/nginx/conf.d', destination: '/etc/nginx/conf.d', rw: false }],
        portMap: [
          { container: '80/tcp', host: '0.0.0.0:80' },
          { container: '443/tcp', host: '0.0.0.0:443' },
        ],
        envKeys: ['TZ'],
        sizeRw: 2_400_000,
        sizeRoot: 43_000_000,
        history: [],
      },
      {
        id: 'b2c3d4e5f6a1',
        shortId: 'b2c3d4e5f6a1',
        name: 'postgres-db',
        description: 'Primary application PostgreSQL database',
        image: 'postgres:16-alpine',
        state: 'running',
        status: 'Up 14 days',
        cpuPct: 2.1,
        memUsed: 318_000_000,
        memLimit: 2_048_000_000,
        ports: ['127.0.0.1:5432->5432/tcp'],
        startedAt: '2026-11-10T08:01:00.000Z',
        createdAt: '2026-11-10T08:01:00.000Z',
        project: 'data',
        service: 'db',
        webUi: null,
        update: null,
        command: 'docker-entrypoint.sh postgres',
        restartPolicy: 'always',
        limits: { memory: 2_048_000_000, cpus: 2 },
        health: 'healthy',
        networks: [{ name: 'servix-net', ip: '172.20.0.3', gateway: '172.20.0.1', mac: '02:42:ac:14:00:03' }],
        mounts: [{ type: 'volume', source: 'pgdata', destination: '/var/lib/postgresql/data', rw: true }],
        portMap: [{ container: '5432/tcp', host: '127.0.0.1:5432' }],
        envKeys: ['POSTGRES_DB', 'POSTGRES_USER'],
        sizeRw: 18_000_000,
        sizeRoot: 245_000_000,
        history: [],
      },
      {
        id: 'c3d4e5f6a1b2',
        shortId: 'c3d4e5f6a1b2',
        name: 'redis-cache',
        description: 'In-memory cache store',
        image: 'redis:7-alpine',
        state: 'exited',
        status: 'Exited (0) 2 hours ago',
        cpuPct: 0,
        memUsed: 0,
        memLimit: 256_000_000,
        ports: ['127.0.0.1:6379->6379/tcp'],
        startedAt: null,
        createdAt: '2026-11-12T11:30:00.000Z',
        project: 'data',
        service: 'cache',
        webUi: null,
        update: null,
        command: 'redis-server',
        restartPolicy: 'on-failure',
        limits: { memory: 256_000_000, cpus: 1 },
        health: null,
        networks: [{ name: 'servix-net', ip: null, gateway: null, mac: null }],
        mounts: [],
        portMap: [{ container: '6379/tcp', host: '127.0.0.1:6379' }],
        envKeys: [],
        sizeRw: 0,
        sizeRoot: 38_000_000,
        history: [],
      },
    ],
    automations: [
      {
        id: 'demo-auto-backup',
        name: 'Nightly DB Backup',
        description: 'Compressed PostgreSQL logical dump with 7-day retention.',
        category: 'backup',
        tags: ['database', 'nightly'],
        language: 'bash',
        state: 'active',
        enabled: true,
        privileged: false,
        hasDraftChanges: false,
        publishedVersion: 2,
        currentVersionId: 'v2-a1b2c3d4',
        trigger: {
          type: 'cron',
          expression: '0 2 * * *',
          runAt: null,
          timezone: null,
          enabled: true,
          catchUpPolicy: 'skip',
          maxCatchUp: 1,
        },
        runAs: 'servix',
        lastRun: null,
        nextRun: new Date(Date.now() + 6 * 3600_000).toISOString(),
        runningCount: 0,
        legacyJob: false,
        source: '#!/usr/bin/env bash\nset -euo pipefail\necho "Backing up PostgreSQL database..."\n',
        createdAt: '2026-11-01T00:00:00.000Z',
        updatedAt: now,
      },
      {
        id: 'demo-auto-cleanup',
        name: 'Docker Image Cleanup',
        description: 'Prune dangling Docker images and stale build cache weekly.',
        category: 'docker',
        tags: ['maintenance'],
        language: 'bash',
        state: 'paused',
        enabled: false,
        privileged: false,
        hasDraftChanges: false,
        publishedVersion: 1,
        currentVersionId: 'v1-d4e5f6a1',
        trigger: {
          type: 'cron',
          expression: '0 4 * * 0',
          runAt: null,
          timezone: null,
          enabled: false,
          catchUpPolicy: 'skip',
          maxCatchUp: 1,
        },
        runAs: 'servix',
        lastRun: null,
        nextRun: null,
        runningCount: 0,
        legacyJob: false,
        source: '#!/usr/bin/env bash\nset -euo pipefail\ndocker image prune -f\n',
        createdAt: '2026-11-05T00:00:00.000Z',
        updatedAt: now,
      },
    ],
    files: {
      '/': [
        { name: 'home', path: '/home', type: 'dir', size: 0, modifiedAt: now, kind: 'Folder' },
        { name: 'srv', path: '/srv', type: 'dir', size: 0, modifiedAt: now, kind: 'Folder' },
        { name: 'var', path: '/var', type: 'dir', size: 0, modifiedAt: now, kind: 'Folder' },
        { name: 'etc', path: '/etc', type: 'dir', size: 0, modifiedAt: now, kind: 'Folder' },
      ],
      '/home': [
        {
          name: 'README.md',
          path: '/home/README.md',
          type: 'file',
          size: 245,
          modifiedAt: now,
          kind: 'Markdown',
          content: '# Servix Demo Server\n\nThis is a local offline demo environment.\nNo real server is connected.\n',
        },
        {
          name: 'docker-compose.yml',
          path: '/home/docker-compose.yml',
          type: 'file',
          size: 312,
          modifiedAt: now,
          kind: 'YAML',
          content: 'services:\n  web:\n    image: nginx:alpine\n    ports:\n      - "80:80"\n',
        },
        {
          name: 'backup.sh',
          path: '/home/backup.sh',
          type: 'file',
          size: 128,
          modifiedAt: now,
          kind: 'Script',
          content: '#!/usr/bin/env bash\nset -euo pipefail\necho "Demo backup complete."\n',
        },
      ],
      '/srv': [
        {
          name: 'nginx.conf',
          path: '/srv/nginx.conf',
          type: 'file',
          size: 198,
          modifiedAt: now,
          kind: 'Config',
          content: 'server {\n  listen 80;\n  server_name demo.servix.local;\n  location / { return 200 "ok"; }\n}\n',
        },
      ],
      '/var': [
        { name: 'log', path: '/var/log', type: 'dir', size: 0, modifiedAt: now, kind: 'Folder' },
      ],
      '/var/log': [
        {
          name: 'syslog',
          path: '/var/log/syslog',
          type: 'file',
          size: 512,
          modifiedAt: now,
          kind: 'Log',
          content: 'Nov 26 11:00:01 servix-demo systemd[1]: Started Servix Host Agent.\nNov 26 11:05:00 servix-demo CRON[2410]: (servix) CMD (Nightly DB Backup)\n',
        },
      ],
      '/etc': [
        {
          name: 'hostname',
          path: '/etc/hostname',
          type: 'file',
          size: 12,
          modifiedAt: now,
          kind: 'File',
          content: 'servix-demo\n',
        },
      ],
    },
    shares: [],
    alertRules: [
      { id: 'r1', ruleName: 'High CPU Usage', metric: 'CPU', condition: '>', threshold: '85%', duration: '5m', active: true },
      { id: 'r2', ruleName: 'High Memory Usage', metric: 'Memory', condition: '>', threshold: '90%', duration: '5m', active: true },
      { id: 'r3', ruleName: 'Low Disk Space', metric: 'Disk', condition: '>', threshold: '85%', duration: '10m', active: true },
    ],
    sessions: ['main', 'logs'],
    chats: [
      {
        id: 'demo-chat-1',
        title: 'Server health summary',
        updatedAt: now,
        messages: [
          {
            id: 'm1',
            role: 'user',
            content: 'How is the server doing right now?',
            createdAt: now,
            status: 'done',
          },
          {
            id: 'm2',
            role: 'assistant',
            content:
              'All systems on **servix-demo** look healthy:\n\n- **CPU:** 14% across 4 cores (load 0.32 / 0.28 / 0.21)\n- **Memory:** 4.8 GB / 16.0 GB (30%)\n- **Disk (`/`):** 48.4 GB / 207.1 GB (23%)\n- **Docker:** 2 running containers (`nginx-proxy`, `postgres-db`), 1 stopped (`redis-cache`)',
            createdAt: now,
            status: 'done',
          },
        ],
      },
    ],
  };
}

let state: DemoState = createInitialDemoState();

export function resetDemoState(): void {
  state = createInitialDemoState();
}

function jsonResponse(data: unknown, status = 200, extraHeaders?: Record<string, string>): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'content-type': 'application/json',
      ...extraHeaders,
    },
  });
}

function parseJsonBody(init?: RequestInit): Record<string, unknown> {
  if (!init?.body || typeof init.body !== 'string') return {};
  try {
    return JSON.parse(init.body) as Record<string, unknown>;
  } catch {
    return {};
  }
}

function buildHistoryPoints(windowKey: string) {
  const count = windowKey === '7d' ? 28 : windowKey === '1d' ? 24 : 20;
  const stepMs =
    windowKey === '7d'
      ? 6 * 3600_000
      : windowKey === '1d'
        ? 3600_000
        : windowKey === '6h'
          ? 18 * 60_000
          : 3 * 60_000;
  const now = Date.now();
  return Array.from({ length: count }, (_, i) => ({
    t: new Date(now - (count - 1 - i) * stepMs).toISOString(),
    cpu: Math.round(12 + Math.sin(i * 0.6) * 6 + (i % 3) * 2),
    mem: Math.round(29 + Math.cos(i * 0.35) * 3),
    rx: 120_000 + (i % 5) * 45_000,
    tx: 85_000 + (i % 4) * 30_000,
  }));
}

function runDemoShellCommand(command: string, cwd: string): { code: number; stdout: string; stderr: string } {
  const cmd = command.trim();
  if (cmd === 'whoami') return { code: 0, stdout: 'servix\n', stderr: '' };
  if (cmd === 'pwd') return { code: 0, stdout: `${cwd || '/home'}\n`, stderr: '' };
  if (cmd.startsWith('uname')) {
    return { code: 0, stdout: 'Linux servix-demo 6.8.0-49-generic #49-Ubuntu SMP x86_64 GNU/Linux\n', stderr: '' };
  }
  if (cmd.startsWith('uptime')) {
    return { code: 0, stdout: ' 12:00:00 up 14 days,  6:42,  1 user,  load average: 0.32, 0.28, 0.21\n', stderr: '' };
  }
  if (cmd.startsWith('df')) {
    return {
      code: 0,
      stdout:
        'Filesystem      Size  Used Avail Use% Mounted on\n/dev/sda1       193G   45G  138G  24% /\ntmpfs           7.8G  2.1M  7.8G   1% /run\n',
      stderr: '',
    };
  }
  if (cmd.startsWith('free')) {
    return {
      code: 0,
      stdout:
        '               total        used        free      shared  buff/cache   available\nMem:            15Gi       4.5Gi       8.2Gi       140Mi       2.9Gi        10Gi\nSwap:          2.0Gi          0B       2.0Gi\n',
      stderr: '',
    };
  }
  if (cmd.startsWith('docker ps')) {
    const lines = [
      'NAMES           STATUS                  PORTS',
      ...state.containers
        .filter((c) => c.state === 'running')
        .map((c) => `${c.name.padEnd(15)} ${c.status.padEnd(23)} ${c.ports.join(', ')}`),
    ];
    return { code: 0, stdout: `${lines.join('\n')}\n`, stderr: '' };
  }
  if (cmd.startsWith('ls')) {
    const entries = state.files[cwd] ?? state.files['/home'] ?? [];
    return {
      code: 0,
      stdout: `${entries.map((e) => (e.type === 'dir' ? `${e.name}/` : e.name)).join('  ')}\n`,
      stderr: '',
    };
  }
  if (cmd.startsWith('echo ')) {
    return { code: 0, stdout: `${cmd.slice(5).replace(/^['"]|['"]$/g, '')}\n`, stderr: '' };
  }
  return {
    code: 0,
    stdout: `[demo] Executed: ${cmd}\nTry commands like: whoami, uname -a, uptime, df -h, free -h, ls, docker ps\n`,
    stderr: '',
  };
}

/**
 * Local in-memory responder for Demo Mode (`https://demo.servix.local`).
 * Never opens any network connection.
 */
export async function handleDemoRequest(rawUrl: string, init?: RequestInit): Promise<Response> {
  const url = new URL(rawUrl);
  const path = url.pathname;
  const method = (init?.method ?? 'GET').toUpperCase();
  const body = parseJsonBody(init);
  const now = new Date().toISOString();

  // Auth & panel discovery
  if (path === '/api/v1/panel') {
    return jsonResponse({
      product: 'servix',
      version: DEMO_SERVER_VERSION,
      firstRun: false,
      sso: { google: false, microsoft: false, github: false },
    });
  }
  if (path === '/api/auth/sign-in/email' && method === 'POST') {
    return jsonResponse(
      {
        token: DEMO_SERVER_TOKEN,
        user: { id: 'demo-user', name: 'Demo Admin', email: String(body.email || 'demo@servix.local') },
      },
      200,
      { 'set-auth-token': DEMO_SERVER_TOKEN },
    );
  }
  if (path === '/api/auth/sign-out' && method === 'POST') {
    return jsonResponse({ success: true });
  }
  if (path === '/api/v1/me') {
    return jsonResponse({
      user: { id: 'demo-user', name: 'Demo Admin', email: 'demo@servix.local', language: 'en' },
      organization: { id: 'demo-org', name: 'Servix Demo Lab', hostOwner: true, language: 'en' },
      role: 'owner',
      areas: ['docker', 'vms', 'files', 'storage', 'smb', 'settings'],
      permissions: [
        'org:manage',
        'members:manage',
        'systems:read',
        'systems:operate',
        'settings:manage',
        'server:read',
        'server:operate',
        'server:manage',
        'automation:read',
        'automation:read_logs',
        'automation:edit',
        'automation:run',
        'automation:publish',
        'automation:privileged',
        'automation:secrets',
      ],
    });
  }
  if (path === '/api/v1/me/notifications') {
    return jsonResponse({
      unread: 1,
      items: [
        {
          id: 'notif-1',
          title: 'Demo Mode Active',
          body: 'You are viewing sample Linux server data stored locally on this device.',
          severity: 'info',
          read: false,
          createdAt: now,
        },
      ],
    });
  }
  if (path === '/api/v1/me/notifications/read') {
    return jsonResponse({ updated: 1 });
  }

  // Server Overview, History, Activity
  if (path === '/api/v1/server/overview' || path === '/api/v1/server/refresh') {
    const runningCount = state.containers.filter((c) => c.state === 'running').length;
    return jsonResponse({
      collectedAt: now,
      agentVersion: DEMO_SERVER_VERSION,
      system: {
        hostname: 'servix-demo',
        osName: 'Ubuntu 24.04.2 LTS',
        osVersion: '24.04',
        kernel: '6.8.0-49-generic',
        arch: 'x86_64',
        platform: 'KVM / QEMU',
        uptimeSeconds: 1_233_720,
        primaryIp: '192.168.10.24',
      },
      board: { manufacturer: 'Servix', model: 'Demo Linux Node' },
      cpu: {
        model: 'AMD EPYC 7763 4-Core',
        cores: 4,
        threads: 4,
        usagePct: 14,
        frequencyMhz: 2450,
        temperatureC: 44,
        load: [0.32, 0.28, 0.21],
      },
      memory: {
        total: 16 * 1024 ** 3,
        used: Math.round(4.8 * 1024 ** 3),
        available: Math.round(11.2 * 1024 ** 3),
        usedPct: 30,
        swapTotal: 2 * 1024 ** 3,
        swapUsed: 0,
      },
      network: {
        iface: 'eth0',
        state: 'up',
        speedMbps: 1000,
        duplex: 'full',
        ipv4: '192.168.10.24',
        gateway: '192.168.10.1',
        dns: ['1.1.1.1', '9.9.9.9'],
        rxRate: 185_000,
        txRate: 92_000,
        packetsIn: 1_420_000,
        packetsOut: 980_000,
        errorsIn: 0,
        errorsOut: 0,
      },
      health: [
        { key: 'cpu_temp', label: 'CPU Temperature', state: 'ok', value: '44°C' },
        { key: 'drives', label: 'Drive Health', state: 'ok', value: 'Healthy' },
        { key: 'network', label: 'Network Status', state: 'ok', value: 'Connected' },
        { key: 'docker', label: 'Docker Daemon', state: 'ok', value: `Running (${runningCount})` },
        { key: 'virtualization', label: 'Virtualization (KVM)', state: 'ok', value: 'Running' },
      ],
      disks: [
        {
          name: 'sda',
          kind: 'ssd',
          model: 'Samsung PM9A1 NVMe',
          size: RAW_DISK,
          interface: 'NVMe',
          health: 'ok',
          healthText: 'Healthy',
          temperatureC: 34,
          filesystem: 'ext4',
          mountPoint: '/',
          used: FS_USED,
          capacity: FS_TOTAL,
          mountedPartitions: 2,
          partitions: 2,
        },
      ],
    });
  }
  if (path === '/api/v1/server/history') {
    const windowKey = url.searchParams.get('window') ?? '1h';
    return jsonResponse({ window: windowKey, points: buildHistoryPoints(windowKey) });
  }
  if (path === '/api/v1/server/activity') {
    return jsonResponse([
      { id: 'act-1', title: 'Container nginx-proxy healthy', detail: 'Docker Engine', at: now },
      { id: 'act-2', title: 'Nightly DB Backup succeeded', detail: 'Automation', at: new Date(Date.now() - 3600_000).toISOString() },
    ]);
  }

  // Docker
  if (path === '/api/v1/server/docker/summary') {
    const running = state.containers.filter((c) => c.state === 'running').length;
    const summary: DockerSummary = {
      engine: {
        running: true,
        version: '27.5.1',
        apiVersion: '1.47',
        os: 'Ubuntu 24.04.2 LTS',
        startedAt: '2026-11-10T08:00:00.000Z',
        storageDriver: 'overlay2',
        rootDir: '/var/lib/docker',
        cgroupDriver: 'systemd',
        loggingDriver: 'json-file',
        cpus: 4,
        memTotal: 16 * 1024 ** 3,
      },
      containers: {
        total: state.containers.length,
        running,
        stopped: state.containers.length - running,
        paused: 0,
      },
      images: { count: 3, size: 326_000_000 },
      volumes: { count: 2, size: 420_000_000 },
      networks: { count: 2, connected: running },
      stacks: { count: 0, running: 0 },
    };
    return jsonResponse(summary);
  }
  if (path === '/api/v1/server/docker/containers' && method === 'GET') {
    return jsonResponse(state.containers);
  }
  if (path === '/api/v1/server/docker/containers' && method === 'POST') {
    const id = `demo${Date.now().toString(16).slice(-8)}`;
    const created: DemoContainer = {
      id,
      shortId: id,
      name: String(body.name || 'demo-container'),
      description: '',
      image: String(body.image || 'nginx:alpine'),
      state: 'running',
      status: 'Up Less than a second',
      cpuPct: 0.3,
      memUsed: 18_000_000,
      memLimit: 512_000_000,
      ports: Array.isArray(body.ports) ? body.ports.map(String) : [],
      startedAt: now,
      createdAt: now,
      project: null,
      service: null,
      webUi: null,
      update: null,
      command: String(body.command || ''),
      restartPolicy: String(body.restartPolicy || 'unless-stopped'),
      limits: { memory: 512_000_000, cpus: 1 },
      health: null,
      networks: [{ name: 'servix-net', ip: '172.20.0.10', gateway: '172.20.0.1', mac: null }],
      mounts: [],
      portMap: [],
      envKeys: [],
      sizeRw: 0,
      sizeRoot: 43_000_000,
      history: [],
    };
    state.containers = [created, ...state.containers];
    return jsonResponse(created, 201);
  }
  if (path === '/api/v1/server/docker/containers/action' && method === 'POST') {
    const id = String(body.id || '');
    const action = String(body.action || '');
    if (action === 'remove') {
      state.containers = state.containers.filter((c) => c.id !== id);
    } else {
      state.containers = state.containers.map((c) => {
        if (c.id !== id) return c;
        if (action === 'stop') return { ...c, state: 'exited', status: 'Exited (0) just now', cpuPct: 0 };
        return { ...c, state: 'running', status: 'Up just now', cpuPct: 0.6 };
      });
    }
    return jsonResponse({ ok: true });
  }
  if (path.match(/^\/api\/v1\/server\/docker\/containers\/[^/]+\/logs$/)) {
    return jsonResponse({
      logs: '[demo] 2026-11-26T11:55:00Z INFO Service listening on port 80\n[demo] 2026-11-26T11:58:12Z INFO Healthcheck OK (200)\n',
    });
  }
  if (path.match(/^\/api\/v1\/server\/docker\/containers\/[^/]+$/)) {
    const id = path.split('/').pop();
    const found = state.containers.find((c) => c.id === id) ?? state.containers[0];
    return jsonResponse(found);
  }
  if (path === '/api/v1/server/docker/images') {
    return jsonResponse([
      { id: 'sha256:111', tags: ['nginx:alpine'], sizeBytes: 43_000_000, created: '2026-11-01T00:00:00Z', inUse: true },
      { id: 'sha256:222', tags: ['postgres:16-alpine'], sizeBytes: 245_000_000, created: '2026-11-01T00:00:00Z', inUse: true },
      { id: 'sha256:333', tags: ['redis:7-alpine'], sizeBytes: 38_000_000, created: '2026-11-01T00:00:00Z', inUse: false },
    ]);
  }
  if (path === '/api/v1/server/docker/volumes') {
    return jsonResponse([
      { name: 'pgdata', driver: 'local', mountpoint: '/var/lib/docker/volumes/pgdata/_data', inUse: true },
      { name: 'nginx-certs', driver: 'local', mountpoint: '/var/lib/docker/volumes/nginx-certs/_data', inUse: true },
    ]);
  }
  if (path === '/api/v1/server/docker/networks') {
    return jsonResponse([
      { id: 'net-1', name: 'bridge', driver: 'bridge', scope: 'local', containers: 0 },
      { id: 'net-2', name: 'servix-net', driver: 'bridge', scope: 'local', containers: 2 },
    ]);
  }
  if (path === '/api/v1/server/docker/stacks' || path === '/api/v1/server/docker/templates') {
    return jsonResponse([]);
  }
  if (path === '/api/v1/server/docker/updates') {
    return jsonResponse({ checking: false, updates: [] });
  }
  if (path === '/api/v1/server/docker/create-options') {
    return jsonResponse({
      networks: ['bridge', 'servix-net', 'host'],
      volumes: ['pgdata', 'nginx-certs'],
      gpus: { nvidia: false, dri: false, cards: [] },
    });
  }

  // VMs
  if (path === '/api/v1/server/vms/summary') {
    const vmSummary: VmSummary = {
      libvirt: { available: true, version: 'QEMU 9.2.0', reason: null },
      kvm: true,
      total: 2,
      running: 1,
      stopped: 1,
      paused: 0,
      host: {
        cpuPct: 14,
        cores: 4,
        threads: 4,
        memUsed: Math.round(4.8 * 1024 ** 3),
        memTotal: 16 * 1024 ** 3,
        storageUsed: FS_USED,
        storageTotal: FS_TOTAL,
      },
    };
    return jsonResponse(vmSummary);
  }
  if (path === '/api/v1/server/vms') {
    const vms: VmItem[] = [
      {
        name: 'ubuntu-dev',
        uuid: 'demo-vm-1',
        description: 'Ubuntu 24.04 development VM',
        os: 'Ubuntu 24.04 LTS',
        osFamily: 'ubuntu',
        webUi: null,
        login: null,
        state: 'running',
        vcpus: 2,
        cpuPct: 6.4,
        memUsed: 1_800_000_000,
        memMax: 4_294_967_296,
        diskUsed: 12_400_000_000,
        diskCapacity: 42_949_672_960,
        ip: '192.168.122.41',
        startedAt: '2026-11-20T08:00:00.000Z',
        autostart: true,
      },
      {
        name: 'debian-staging',
        uuid: 'demo-vm-2',
        description: 'Debian 12 staging VM',
        os: 'Debian 12',
        osFamily: 'debian',
        webUi: null,
        login: null,
        state: 'shutoff',
        vcpus: 2,
        cpuPct: 0,
        memUsed: 0,
        memMax: 2_147_483_648,
        diskUsed: 6_200_000_000,
        diskCapacity: 21_474_836_480,
        ip: null,
        startedAt: null,
        autostart: false,
      },
    ];
    return jsonResponse(vms);
  }
  if (path.startsWith('/api/v1/server/vms/')) {
    return jsonResponse([]);
  }

  // Storage
  if (path === '/api/v1/server/storage') {
    return jsonResponse({
      summary: {
        totalDrives: 1,
        internal: 1,
        external: 0,
        capacityBytes: RAW_DISK,
        usedBytes: FS_USED,
        freeBytes: FS_FREE,
        mounted: 1,
        mountable: 1,
        healthy: 1,
      },
      drives: [
        {
          name: 'sda',
          path: '/dev/sda',
          model: 'Samsung PM9A1 NVMe',
          serial: 'DEMO-NVME-001',
          alias: 'System SSD',
          kind: 'ssd',
          typeLabel: 'SSD',
          interface: 'NVMe',
          internal: true,
          removable: false,
          sizeBytes: RAW_DISK,
          partitionTable: 'gpt',
          partitions: [
            {
              name: 'sda1',
              path: '/dev/sda1',
              number: 1,
              startBytes: 0,
              sizeBytes: FS_TOTAL,
              fsType: 'ext4',
              label: 'root',
              uuid: 'demo-uuid-1',
              typeName: 'Linux filesystem',
              mountPoint: '/',
              via: null,
              mountedFs: 'ext4',
              usedBytes: FS_USED,
              freeBytes: FS_FREE,
              system: true,
            },
          ],
          free: [],
          wholeDiskFs: null,
          fileSystems: ['ext4'],
          mountPoints: ['/'],
          status: 'mounted',
          health: 'good',
          temperatureC: 34,
          system: true,
        },
      ],
      scannedAt: now,
    });
  }
  if (path === '/api/v1/server/storage/network-drives') {
    return jsonResponse({ drives: [] });
  }
  if (path === '/api/v1/server/storage/swap') {
    return jsonResponse({ usedBytes: 0, totalBytes: 2 * 1024 ** 3, swappiness: 60 });
  }

  // Files
  if (path === '/api/v1/server/files/roots') {
    return jsonResponse([
      { path: '/home', writable: true, total: FS_TOTAL, used: FS_USED },
      { path: '/srv', writable: true, total: FS_TOTAL, used: FS_USED },
      { path: '/var/log', writable: false, total: FS_TOTAL, used: FS_USED },
    ]);
  }
  if (path === '/api/v1/server/files/list') {
    const dir = url.searchParams.get('path') || '/';
    return jsonResponse(state.files[dir] ?? []);
  }
  if (path === '/api/v1/server/files/storage') {
    return jsonResponse({ path: url.searchParams.get('path') || '/', mount: '/', total: FS_TOTAL, used: FS_USED, free: FS_FREE });
  }
  if (path === '/api/v1/server/files/read') {
    const targetPath = url.searchParams.get('path') || '';
    const all = Object.values(state.files).flat();
    const node = all.find((f) => f.path === targetPath);
    return jsonResponse({
      path: targetPath,
      content: node?.content ?? '# Sample file\n',
      size: node?.size ?? 14,
      binary: false,
    });
  }
  if (path === '/api/v1/server/files/stat') {
    const targetPath = url.searchParams.get('path') || '/';
    return jsonResponse({
      name: targetPath.split('/').pop() || '/',
      path: targetPath,
      size: 256,
      mode: '-rw-r--r--',
      octal: '0644',
      owner: 'servix',
      group: 'servix',
      modifiedAt: now,
    });
  }
  if (path === '/api/v1/server/files/shares' && method === 'GET') {
    return jsonResponse(state.shares);
  }
  if (path === '/api/v1/server/files/share' && method === 'POST') {
    const id = Date.now().toString(16).padEnd(16, 'a').slice(0, 16);
    const created = {
      id,
      path: String(body.path || '/home/README.md'),
      url: `/api/v1/public/share/${id}`,
      expiresAt: new Date(Date.now() + 24 * 3600_000).toISOString(),
      createdAt: now,
    };
    state.shares = [created, ...state.shares];
    return jsonResponse(created);
  }
  if (path === '/api/v1/server/files/shares/revoke' && method === 'POST') {
    state.shares = state.shares.filter((s) => s.id !== body.id);
    return jsonResponse({ ok: true });
  }
  if (path === '/api/v1/server/files/exec' && method === 'POST') {
    return jsonResponse(runDemoShellCommand(String(body.command || ''), String(body.cwd || '/home')));
  }
  if (path.startsWith('/api/v1/server/files/')) {
    return jsonResponse({ ok: true });
  }

  // Terminal
  if (path === '/api/v1/server/terminal/sessions' && method === 'GET') {
    return jsonResponse({
      tmuxInstalled: true,
      sessions: state.sessions.map((name) => ({ name, windows: 1, attached: name === 'main', createdAt: now })),
    });
  }
  if (path === '/api/v1/server/terminal/sessions' && method === 'POST') {
    const name = String(body.name || `session-${state.sessions.length + 1}`);
    if (!state.sessions.includes(name)) state.sessions.push(name);
    return jsonResponse({ name }, 201);
  }
  if (path === '/api/v1/server/terminal/snippets') {
    return jsonResponse([]);
  }
  if (path === '/api/v1/server/terminal/history') {
    return jsonResponse([]);
  }

  // Automations & Scheduled Jobs
  if (path === '/api/v1/server/automations' && method === 'GET') {
    return jsonResponse({
      automations: state.automations,
      totalCount: state.automations.length,
      activeCount: state.automations.filter((a) => a.enabled).length,
      runs24h: 3,
      success24h: 3,
      failed24h: 0,
      runningCount: 0,
      cronRunning: true,
      cronDaemon: 'cron',
      timeZone: 'UTC',
    });
  }
  if (path === '/api/v1/server/automations' && method === 'POST') {
    const created: DemoAutomation = {
      id: `demoauto${Date.now().toString(36)}`,
      name: String(body.name || 'New Demo Script'),
      description: String(body.description || ''),
      category: String(body.category || 'custom'),
      tags: [],
      language: (body.language as DemoAutomation['language']) || 'bash',
      state: 'draft',
      enabled: false,
      privileged: false,
      hasDraftChanges: true,
      publishedVersion: null,
      currentVersionId: null,
      trigger: (body.trigger as DemoAutomation['trigger']) ?? {
        type: 'manual',
        expression: null,
        runAt: null,
        timezone: null,
        enabled: false,
        catchUpPolicy: 'skip',
        maxCatchUp: 1,
      },
      runAs: 'servix',
      lastRun: null,
      nextRun: null,
      runningCount: 0,
      legacyJob: false,
      source: String(body.source || '#!/usr/bin/env bash\necho ok\n'),
      createdAt: now,
      updatedAt: now,
    };
    state.automations = [created, ...state.automations];
    return jsonResponse(created, 201);
  }
  if (path.match(/^\/api\/v1\/server\/automations\/[^/]+\/publish$/) && method === 'POST') {
    const id = path.split('/')[5];
    let updated: DemoAutomation | undefined;
    state.automations = state.automations.map((a) => {
      if (a.id !== id) return a;
      const enabled = body.enableSchedule === true;
      updated = { ...a, state: enabled ? 'active' : 'paused', enabled, hasDraftChanges: false, publishedVersion: (a.publishedVersion ?? 0) + 1 };
      return updated;
    });
    return jsonResponse({ summary: updated, version: { id: 'v1-demo0001', version: 1, automationId: id } });
  }
  if (path.match(/^\/api\/v1\/server\/automations\/[^/]+\/enable$/) && method === 'POST') {
    const id = path.split('/')[5];
    let updated: DemoAutomation | undefined;
    state.automations = state.automations.map((a) => {
      if (a.id !== id) return a;
      const enabled = body.enabled === true;
      updated = { ...a, enabled, state: enabled ? 'active' : 'paused' };
      return updated;
    });
    return jsonResponse(updated ?? { ok: true });
  }
  if (path.match(/^\/api\/v1\/server\/automations\/[^/]+\/run$/) && method === 'POST') {
    return jsonResponse({ runId: `run-${Date.now()}`, status: 'running' });
  }
  if (path.match(/^\/api\/v1\/server\/automations\/[^/]+$/) && method === 'DELETE') {
    const id = path.split('/').pop();
    state.automations = state.automations.filter((a) => a.id !== id);
    return jsonResponse({ ok: true });
  }
  if (path === '/api/v1/server/automations/runs') {
    return jsonResponse({ runs: [], nextCursor: null });
  }
  if (path === '/api/v1/server/automations/templates') {
    return jsonResponse([
      {
        id: 'tpl-disk',
        name: 'Disk Usage Threshold Check',
        description: 'Check mounted filesystems and alert if usage exceeds 85%.',
        category: 'monitoring',
        language: 'sh',
        recommendedSchedule: '0 */6 * * *',
        defaultRunAs: 'servix',
        source: '#!/bin/sh\ndf -hP\n',
      },
    ]);
  }
  if (path === '/api/v1/server/jobs') {
    return jsonResponse({
      jobs: state.automations.map((a) => ({
        id: a.id,
        name: a.name,
        description: a.description,
        command: a.source,
        schedule: a.trigger.expression || '0 3 * * *',
        category: a.category,
        enabled: a.enabled,
        managed: true,
        source: 'Servix',
        user: a.runAs,
        lastRun: null,
        nextRun: a.nextRun,
        createdAt: a.createdAt,
      })),
      success24h: 3,
      failed24h: 0,
      executions7d: 18,
      daily7d: [2, 3, 2, 3, 2, 3, 3],
      cronRunning: true,
      cronDaemon: 'cron',
      timeZone: 'UTC',
    });
  }

  // Diagnostics, Monitoring, Services, Tools, SMB, Systems
  if (path === '/api/v1/server/diagnostics') {
    return jsonResponse({
      systemHealth: { status: 'Healthy', message: 'All core checks nominal' },
      hardwareStatus: { status: 'Healthy', message: 'Disks, CPU and memory OK' },
      serviceStatus: { status: 'Healthy', running: 24, total: 24 },
      lastDiagnostic: { timestamp: now, result: 'Completed successfully' },
      systemInfo: {
        hostname: 'servix-demo',
        os: 'Ubuntu 24.04.2 LTS',
        kernel: '6.8.0-49-generic',
        uptime: '14 days, 6 hours',
        cpu: 'AMD EPYC 7763 4-Core',
        memory: '4.8 GB / 16.0 GB (30%)',
        loadAverage: '0.32, 0.28, 0.21',
        rootFilesystem: '48.4 GB / 207.1 GB (23%)',
        dockerVersion: 'Docker 27.5.1',
        virtualization: 'KVM',
        raid: 'None',
      },
      storageHealth: [{ device: 'sda', type: 'SSD', status: 'Online', temp: '34°C', health: 'Good' }],
      logs: [],
      reports: [],
    });
  }
  if (path === '/api/v1/server/monitoring') {
    return jsonResponse({
      summary: {
        health: { value: 'Healthy' },
        cpu: { value: '14%' },
        memory: { value: '30%' },
        disk: { value: '23%' },
        services: { value: '24/24' },
        containers: { value: String(state.containers.filter((c) => c.state === 'running').length) },
      },
      alertRules: state.alertRules,
      activeAlerts: [],
      notificationChannels: [],
      recentAlerts: [],
      recentEvents: [],
    });
  }
  if (path === '/api/v1/server/services') {
    return jsonResponse({
      initSystem: 'systemd',
      total: 4,
      running: 4,
      failed: 0,
      services: [
        { name: 'docker', description: 'Docker Application Container Engine', state: 'running', enabled: true, memoryBytes: 120_000_000 },
        { name: 'ssh', description: 'OpenBSD Secure Shell server', state: 'running', enabled: true, memoryBytes: 12_000_000 },
        { name: 'cron', description: 'Regular background program processing daemon', state: 'running', enabled: true, memoryBytes: 4_000_000 },
        { name: 'servix-agent', description: 'Servix Host Management Agent', state: 'running', enabled: true, memoryBytes: 48_000_000 },
      ],
    });
  }
  if (path === '/api/v1/server/settings/tools') {
    return jsonResponse({
      packageManager: 'apt',
      tools: [
        { key: 'tmux', name: 'tmux', group: 'Terminal', usedBy: 'Terminal', installed: true, description: 'Persistent terminal sessions.' },
        { key: 'htop', name: 'htop', group: 'Monitoring', usedBy: 'Diagnostics', installed: true, description: 'Interactive process viewer.' },
        { key: 'jq', name: 'jq', group: 'System', usedBy: 'Automations', installed: true, description: 'Command-line JSON processor.' },
        { key: 'smartmontools', name: 'smartmontools', group: 'Storage', usedBy: 'Storage', installed: true, description: 'SMART disk health monitoring.' },
      ],
    });
  }
  if (path === '/api/v1/server/smb') {
    return jsonResponse({ installed: true, running: true, sharesCount: 1, connectionsCount: 0, usersCount: 1 });
  }
  if (path === '/api/v1/server/smb/shares') {
    return jsonResponse([{ name: 'media', path: '/srv/media', comment: 'Shared media folder', readOnly: false, guestOk: false }]);
  }
  if (path === '/api/v1/systems/overview') {
    return jsonResponse({
      status: 'healthy',
      totalServices: 4,
      healthyServices: 4,
      degradedServices: 0,
      downServices: 0,
    });
  }
  if (path === '/api/v1/systems/services') {
    return jsonResponse([
      { key: 'api', name: 'Servix API', status: 'healthy', uptimeSec: 1_233_720 },
      { key: 'agent', name: 'Host Agent', status: 'healthy', uptimeSec: 1_233_720 },
      { key: 'postgres', name: 'PostgreSQL', status: 'healthy', uptimeSec: 1_233_720 },
      { key: 'redis', name: 'Redis', status: 'healthy', uptimeSec: 1_233_720 },
    ]);
  }
  if (path === '/api/v1/systems/resources') {
    return jsonResponse({ cpuPct: 14, memPct: 30, diskPct: 23 });
  }
  if (path === '/api/v1/systems/events') {
    return jsonResponse([]);
  }

  // AI Chat
  if (path === '/api/v1/chats' && method === 'GET') {
    return jsonResponse(state.chats.map((c) => ({ id: c.id, title: c.title, updatedAt: c.updatedAt })));
  }
  if (path === '/api/v1/chats' && method === 'POST') {
    const id = `demo-chat-${Date.now()}`;
    const created = { id, title: String(body.title || 'New Demo Chat'), updatedAt: now, messages: [] };
    state.chats = [created, ...state.chats];
    return jsonResponse(created, 201);
  }
  if (path === '/api/v1/chats/models') {
    return jsonResponse([{ id: 'demo-ai', name: 'Servix Demo Assistant', connected: true, models: [{ id: 'demo-v1', name: 'Demo Assistant' }] }]);
  }
  if (path === '/api/v1/chats/policy') {
    return jsonResponse({ policy: { mode: 'confirm', allowReadOnly: true } });
  }
  if (path.match(/^\/api\/v1\/chats\/[^/]+\/messages$/) && method === 'POST') {
    const id = path.split('/')[4];
    const prompt = String(body.content || body.message || '');
    const userMsg = { id: `u-${Date.now()}`, role: 'user' as const, content: prompt, createdAt: now, status: 'done' as const };
    const aiMsg = {
      id: `a-${Date.now() + 1}`,
      role: 'assistant' as const,
      content: `*(Demo Mode)* Received: "${prompt}". On a connected Linux server, Servix AI inspects live metrics, logs, Docker containers, and services directly on your host.`,
      createdAt: now,
      status: 'done' as const,
    };
    state.chats = state.chats.map((c) => (c.id === id ? { ...c, updatedAt: now, messages: [...c.messages, userMsg, aiMsg] } : c));
    return jsonResponse(aiMsg, 201);
  }
  if (path.match(/^\/api\/v1\/chats\/[^/]+$/)) {
    const id = path.split('/').pop();
    const chat = state.chats.find((c) => c.id === id) ?? state.chats[0];
    return jsonResponse(chat);
  }

  // Safe default fallback for any other demo endpoint
  return jsonResponse({ ok: true });
}
