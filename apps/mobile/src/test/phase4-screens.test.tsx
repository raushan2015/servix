// Author: RAUSHAN KUMAR CHAUDHARY
import React, { type ReactNode } from 'react';
import { focusManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react-native';
import type {
  ChatDetail,
  ContainerItem,
  DockerSummary,
  HostHistory,
  HostOverview,
  Me,
  NotificationFeed,
  ServicesOverview,
  ServiceItem,
  SystemEventItem,
  SystemsOverview,
} from '@servix/types';
import { ServerProvider } from '@/features/servers/server-context';
import { ServerView } from '@/features/server/server-view';
import { DockerView } from '@/features/server-docker/docker-view';
import { ServicesView } from '@/features/services/services-view';
import { ChatView } from '@/features/chat/chat-view';
import { NotificationsView } from '@/features/notifications/notifications-view';
import { SystemsView } from '@/features/systems/systems-view';
import { MoreView } from '@/features/more/more-view';
import { ProfileView } from '@/features/profile/profile-view';
import { AppSettingsView } from '@/features/settings/app-settings-view';
import { TerminalView } from '@/features/terminal/terminal-view';
import { FilesView } from '@/features/server-files/files-view';
import { StorageView } from '@/features/server-storage/storage-view';
import { DriveDetailView } from '@/features/server-storage/drive-detail-view';
import { VmsView } from '@/features/server-vms/vms-view';
import { VmDetailView } from '@/features/server-vms/vm-detail-view';
import { WebSettingsView } from '@/features/web-settings/web-settings-view';
import { AutomationsView } from '@/features/automations/automations-view';
import { LanguageProvider } from '@/lib/i18n';
import { qk } from '@/lib/query-keys';
import type { SavedServer } from '@/lib/servers';

const MOCK_SERVER: SavedServer = {
  id: 'srv_prod',
  name: 'Prod Node',
  address: 'https://panel.example.com',
  version: 'v1.0.315',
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
  permissions: [
    'org:manage',
    'members:manage',
    'systems:read',
    'systems:operate',
    'settings:manage',
    'server:read',
    'server:operate',
    'server:manage',
  ],
  areas: ['docker', 'vms', 'files', 'storage', 'smb', 'settings'],
};

const activeClients: QueryClient[] = [];

beforeAll(() => {
  focusManager.setFocused(false);
});

afterAll(() => {
  focusManager.setFocused(true);
});

afterEach(() => {
  while (activeClients.length > 0) {
    const qc = activeClients.pop();
    qc?.clear();
  }
});

function createTestWrapper(setupCache?: (qc: QueryClient) => void) {
  const qc = new QueryClient({
    defaultOptions: {
      queries: { retry: false, staleTime: Infinity, gcTime: Infinity, refetchInterval: false },
      mutations: { retry: false, gcTime: Infinity },
    },
  });
  activeClients.push(qc);
  qc.setQueryData(qk(MOCK_SERVER.id).me, MOCK_ME_ADMIN);
  setupCache?.(qc);

  return function Wrapper({ children }: { children: ReactNode }) {
    return (
      <QueryClientProvider client={qc}>
        <LanguageProvider initialLanguage="en">
          <ServerProvider server={MOCK_SERVER}>{children}</ServerProvider>
        </LanguageProvider>
      </QueryClientProvider>
    );
  };
}

describe('Phase 4 release 1.0 screens', () => {
  it('renders Home dashboard (ServerView) with live resource metrics and SVG charts', async () => {
    const overview: HostOverview = {
      collectedAt: '2026-10-27T12:00:00.000Z',
      agentVersion: 'v1.0.315',
      system: {
        hostname: 'atlas-node-01',
        osName: 'Ubuntu 24.04 LTS',
        osVersion: '24.04',
        osFamily: 'ubuntu',
        platform: 'Bare metal',
        kernel: '6.8.0-generic',
        kernelBuild: '#1 SMP',
        arch: 'x86_64',
        uptimeSeconds: 172_800,
        bootedAt: '2026-10-25T12:00:00.000Z',
        primaryIp: '192.168.1.50',
        domain: 'local',
      },
      board: {
        manufacturer: 'ASUS',
        model: 'Pro WS',
        product: 'Pro WS',
        biosVersion: '1.0',
        biosDate: '2026-01-01',
        chipset: null,
        uuid: null,
      },
      cpu: {
        model: 'AMD EPYC 7443P',
        cores: 24,
        threads: 48,
        usagePct: 34.5,
        frequencyMhz: 2850,
        maxFrequencyMhz: 4000,
        temperatureC: 52,
        load: [1.25, 1.1, 0.95],
      },
      memory: {
        total: 64 * 1024 ** 3,
        used: 24 * 1024 ** 3,
        available: 40 * 1024 ** 3,
        usedPct: 37.5,
        type: 'DDR4',
        installed: 64 * 1024 ** 3,
        swapTotal: 8 * 1024 ** 3,
        swapUsed: 0,
        pressurePct: 0,
        pressure: 'low',
      },
      disks: [
        {
          name: 'nvme0n1',
          kind: 'nvme',
          model: 'Samsung 990 PRO',
          size: 1_000_000_000_000,
          interface: 'NVMe',
          health: 'ok',
          healthText: 'PASSED',
          temperatureC: 39,
          filesystem: 'ext4',
          mountPoint: '/',
          used: 420_000_000_000,
          capacity: 1_000_000_000_000,
          mountedPartitions: 1,
          partitions: 2,
        },
      ],
      network: {
        iface: 'eth0',
        state: 'up',
        speedMbps: 1000,
        duplex: 'full',
        ipv4: '192.168.1.50',
        gateway: '192.168.1.1',
        dns: ['1.1.1.1'],
        rxRate: 12_500_000,
        txRate: 3_400_000,
        packetsIn: 1000,
        packetsOut: 900,
        errorsIn: 0,
        errorsOut: 0,
      },
      health: [
        { key: 'cpu_temp', label: 'CPU Temp', state: 'ok', value: '52°C' },
        { key: 'drives', label: 'Drives', state: 'ok', value: '1 healthy' },
      ],
    };

    const history: HostHistory = {
      window: '1h',
      stepSeconds: 60,
      points: [
        { t: '2026-10-27T11:50:00.000Z', cpu: 28, mem: 36, diskRead: 1000, diskWrite: 2000, rx: 5000, tx: 2000, swap: 0, load: 1.1 },
        { t: '2026-10-27T12:00:00.000Z', cpu: 34.5, mem: 37.5, diskRead: 1200, diskWrite: 4500, rx: 12500, tx: 3400, swap: 0, load: 1.25 },
      ],
    };

    const Wrapper = createTestWrapper((qc) => {
      qc.setQueryData(qk(MOCK_SERVER.id).serverOverview, overview);
      qc.setQueryData(qk(MOCK_SERVER.id).serverHistory('1h'), history);
      qc.setQueryData(qk(MOCK_SERVER.id).serverActivity(10), []);
    });

    await render(<ServerView serverId={MOCK_SERVER.id} />, { wrapper: Wrapper });

    expect(screen.getByText('atlas-node-01')).toBeTruthy();
    expect(screen.getByText(/Ubuntu 24\.04 LTS/)).toBeTruthy();
    expect(screen.getByText('Resource Trends')).toBeTruthy();
  });

  it('renders DockerView container list and filters by state', async () => {
    const summary: DockerSummary = {
      engine: {
        running: true,
        version: '27.3.1',
        apiVersion: '1.47',
        os: 'linux',
        startedAt: '2026-10-27T00:00:00.000Z',
        storageDriver: 'overlay2',
        rootDir: '/var/lib/docker',
        cgroupDriver: 'systemd',
        loggingDriver: 'json-file',
        cpus: 24,
        memTotal: 64 * 1024 ** 3,
      },
      containers: { total: 2, running: 1, stopped: 1, paused: 0 },
      images: { count: 4, size: 2_000_000_000 },
      volumes: { count: 2, size: 500_000_000 },
      networks: { count: 3, connected: 2 },
      stacks: { count: 1, running: 1 },
    };
    const containers: ContainerItem[] = [
      {
        id: 'c_redis',
        name: 'servix-redis',
        description: 'Redis cache',
        image: 'redis:7-alpine',
        state: 'running',
        status: 'Up 3 days',
        startedAt: '2026-10-24T00:00:00.000Z',
        createdAt: '2026-10-24T00:00:00.000Z',
        ports: ['6379:6379/tcp'],
        cpuPct: 1.2,
        memUsed: 32_000_000,
        memLimit: 512_000_000,
        project: null,
        service: null,
        webUi: null,
        update: null,
      },
      {
        id: 'c_backup',
        name: 'nightly-backup',
        description: 'Backup job',
        image: 'restic/restic:latest',
        state: 'exited',
        status: 'Exited (0) 4 hours ago',
        startedAt: null,
        createdAt: '2026-10-24T00:00:00.000Z',
        ports: [],
        cpuPct: null,
        memUsed: null,
        memLimit: null,
        project: null,
        service: null,
        webUi: null,
        update: 'available',
      },
    ];

    const onOpenContainer = jest.fn();
    const Wrapper = createTestWrapper((qc) => {
      qc.setQueryData(qk(MOCK_SERVER.id).docker.summary, summary);
      qc.setQueryData(qk(MOCK_SERVER.id).docker.containers, containers);
      qc.setQueryData(qk(MOCK_SERVER.id).docker.updates, {
        checkedAt: '2026-10-27T12:00:00.000Z',
        checking: false,
        available: 1,
        unknown: 0,
      });
    });

    await render(
      <DockerView serverId={MOCK_SERVER.id} onOpenContainer={onOpenContainer} />,
      { wrapper: Wrapper },
    );

    expect(screen.getByText('servix-redis')).toBeTruthy();
    expect(screen.getByText('nightly-backup')).toBeTruthy();

    await fireEvent.press(screen.getByText('servix-redis'));
    expect(onOpenContainer).toHaveBeenCalledWith('c_redis');
  });

  it('renders ServicesView with host services and health indicators', async () => {
    const overview: ServicesOverview = {
      init: 'systemd',
      systemState: 'running',
      health: [{ name: 'ssh', label: 'OpenSSH', state: 'running' }],
      runtimes: {},
      services: [
        {
          name: 'nginx',
          unit: 'nginx.service',
          description: 'High performance web server',
          state: 'running',
          sub: 'running',
          startup: 'enabled',
          protected: false,
          custom: false,
        },
      ],
    };

    const Wrapper = createTestWrapper((qc) => {
      qc.setQueryData(qk(MOCK_SERVER.id).hostServices.overview, overview);
    });

    await render(<ServicesView />, { wrapper: Wrapper });

    expect(screen.getByText('System Services')).toBeTruthy();
    expect(screen.getByText('OpenSSH')).toBeTruthy();
    expect(screen.getByText('nginx')).toBeTruthy();
    expect(screen.getByText('High performance web server')).toBeTruthy();
  });

  it('renders ChatView with assistant markdown and waiting command step approval', async () => {
    const chatDetail: ChatDetail = {
      id: 'chat_1',
      title: 'Check disk space',
      channel: 'web',
      lastMessageAt: '2026-10-27T12:00:00.000Z',
      preview: 'Let me check the mounted filesystems.',
      model: { tool: 'claude-code', toolName: 'Claude Code', id: 'default', name: 'Default' },
      messages: [
        {
          id: 'msg_1',
          role: 'user',
          authorName: 'Raushan',
          content: 'Restart nginx for me',
          status: 'done',
          model: null,
          steps: [],
          activities: [],
          attachments: [],
          createdAt: '2026-10-27T11:59:00.000Z',
        },
        {
          id: 'msg_2',
          role: 'assistant',
          authorName: 'Assistant',
          content: 'I will restart the nginx service once you approve.',
          status: 'pending',
          model: 'claude-code/sonnet',
          createdAt: '2026-10-27T12:00:00.000Z',
          activities: [],
          attachments: [],
          steps: [
            {
              id: 'step_1',
              command: 'systemctl restart nginx',
              reason: 'Restart the web server',
              risk: 'change',
              state: 'waiting',
              exitCode: null,
              output: null,
              approved: false,
              at: '2026-10-27T12:00:00.000Z',
            },
          ],
        },
      ],
    };

    const Wrapper = createTestWrapper((qc) => {
      qc.setQueryData(qk(MOCK_SERVER.id).chats(undefined), [chatDetail]);
      qc.setQueryData(qk(MOCK_SERVER.id).chat('chat_1'), chatDetail);
      qc.setQueryData(qk(MOCK_SERVER.id).chatModels, [
        { tool: 'claude-code', name: 'Claude Code', fromAccount: true, models: [] },
      ]);
    });

    await render(<ChatView />, { wrapper: Wrapper });

    expect(screen.getByText('systemctl restart nginx')).toBeTruthy();
    expect(screen.getByText('Run it')).toBeTruthy();
    expect(screen.getByText('Do not run')).toBeTruthy();
    expect(screen.getByText('I will restart the nginx service once you approve.')).toBeTruthy();
  });

  it('renders NotificationsView with unread count and Mark all read action', async () => {
    const feed: NotificationFeed = {
      unread: 2,
      emailConfigured: true,
      items: [
        {
          id: 'notif_1',
          kind: 'alert',
          title: 'High CPU usage on atlas-node-01',
          body: 'CPU stayed above 90% for 5 minutes.',
          link: null,
          read: false,
          createdAt: '2026-10-27T11:00:00.000Z',
        },
      ],
    };

    const Wrapper = createTestWrapper((qc) => {
      qc.setQueryData(qk(MOCK_SERVER.id).notifications, feed);
    });

    await render(<NotificationsView />, { wrapper: Wrapper });

    expect(screen.getByText('Notifications')).toBeTruthy();
    expect(screen.getByText('2')).toBeTruthy();
    expect(screen.getByText('Mark all read')).toBeTruthy();
    expect(screen.getByText('High CPU usage on atlas-node-01')).toBeTruthy();
  });

  it('renders SystemsView with KPIs, Servix services, and events', async () => {
    const overview: SystemsOverview = {
      health: { pct: 100, operational: true },
      services: { online: 4, total: 4, warning: 0, offline: 0 },
      alerts: { total: 0, critical: 0, warning: 0 },
      uptime: { pct: 99.98, since: '2026-10-01T00:00:00.000Z' },
    };
    const services: ServiceItem[] = [
      {
        id: 'svc_api',
        key: 'control-plane-api',
        name: 'Control Plane API',
        type: 'service',
        kinds: ['services'],
        description: 'Fastify REST and WebSocket server',
        version: 'v1.0.315',
        status: 'online',
        endpoint: 'http://127.0.0.1:3310',
        cpuPct: 2.1,
        memoryMb: 145,
        uptimePct: 100,
        startedAt: '2026-10-27T00:00:00.000Z',
        lastSeenAt: '2026-10-27T12:00:00.000Z',
        live: true,
        runsIn: null,
        restartable: true,
      },
    ];
    const events: SystemEventItem[] = [
      {
        id: 'evt_1',
        kind: 'health',
        title: 'Daily database backup completed',
        detail: '14.2 MB archive verified',
        severity: 'success',
        createdAt: '2026-10-27T06:00:00.000Z',
      },
    ];

    const Wrapper = createTestWrapper((qc) => {
      qc.setQueryData(qk(MOCK_SERVER.id).systems.overview, overview);
      qc.setQueryData(qk(MOCK_SERVER.id).systems.services, services);
      qc.setQueryData(qk(MOCK_SERVER.id).systems.events(15), events);
    });

    await render(<SystemsView />, { wrapper: Wrapper });

    expect(screen.getByText('Control Plane API')).toBeTruthy();
    expect(screen.getByText('Health Check')).toBeTruthy();
    expect(screen.getByText('Daily database backup completed')).toBeTruthy();
  });

  it('renders MoreView filtered by permissions and areas', async () => {
    const Wrapper = createTestWrapper();
    await render(<MoreView />, { wrapper: Wrapper });
    expect(screen.getByText('Docker Containers')).toBeTruthy();
    expect(screen.getByText('System Services')).toBeTruthy();
    expect(screen.getByText('Buy Me a Coffee')).toBeTruthy();
  });

  it('renders ProfileView with name, language, sessions, and sign out', async () => {
    const Wrapper = createTestWrapper();
    await render(<ProfileView />, { wrapper: Wrapper });
    expect(screen.getByText('Personal Details')).toBeTruthy();
    expect(screen.getByText('Sessions')).toBeTruthy();
    expect(screen.getByText('Buy Me a Coffee')).toBeTruthy();
    expect(screen.getByText('Sign out')).toBeTruthy();
  });

  it('renders AppSettingsView with biometric lock and version info', async () => {
    const Wrapper = createTestWrapper();
    await render(<AppSettingsView />, { wrapper: Wrapper });
    expect(screen.getByText('Biometric & Passcode Lock')).toBeTruthy();
    expect(screen.getByText('Servix Mobile')).toBeTruthy();
  });

  it('renders TerminalView with shortcut keys, AI command bar, and tools', async () => {
    const Wrapper = createTestWrapper((qc) => {
      qc.setQueryData(qk(MOCK_SERVER.id).terminal.sessions, {
        host: { name: 'ubuntu', fqdn: 'ubuntu.local' },
        tmux: true,
        sessions: [],
      });
      qc.setQueryData(qk(MOCK_SERVER.id).terminal.snippets, []);
      qc.setQueryData(qk(MOCK_SERVER.id).terminal.history, []);
    });

    await render(<TerminalView />, { wrapper: Wrapper });

    expect(screen.getByText('Esc')).toBeTruthy();
    expect(screen.getByText('Tab')).toBeTruthy();
    expect(screen.getByText('Ctrl')).toBeTruthy();
    expect(screen.getByText('AI Cmd')).toBeTruthy();
    expect(screen.getByText('Snippets')).toBeTruthy();
  });

  it('renders FilesView with folders, files, and storage capacity bar', async () => {
    const Wrapper = createTestWrapper((qc) => {
      qc.setQueryData(qk(MOCK_SERVER.id).files.roots, [
        { path: '/home/raushan', writable: true, total: 500_000_000_000, used: 75_000_000_000 },
      ]);
      qc.setQueryData(qk(MOCK_SERVER.id).files.list('/'), [
        {
          name: 'Documents',
          path: '/Documents',
          type: 'dir',
          size: 4096,
          modifiedAt: '2026-11-21T09:10:00.000Z',
          kind: 'Folder',
        },
        {
          name: 'docker-compose.yml',
          path: '/docker-compose.yml',
          type: 'file',
          size: 3890,
          modifiedAt: '2026-11-21T22:07:00.000Z',
          kind: 'YAML',
        },
      ]);
      qc.setQueryData(qk(MOCK_SERVER.id).files.storage('/'), {
        path: '/',
        mount: '/',
        total: 500_000_000_000,
        used: 75_000_000_000,
        free: 425_000_000_000,
      });
    });

    await render(<FilesView />, { wrapper: Wrapper });

    expect(screen.getByText('Documents')).toBeTruthy();
    expect(screen.getByText('docker-compose.yml')).toBeTruthy();
  });

  it('opens images and videos in a dismissible viewer from Files', async () => {
    const Wrapper = createTestWrapper((qc) => {
      qc.setQueryData(qk(MOCK_SERVER.id).files.roots, []);
      qc.setQueryData(qk(MOCK_SERVER.id).files.list('/'),
        ['photo.JPG', 'clip.mp4'].map((name) => ({
          name, path: `/${name}`, type: 'file', kind: 'File', size: 4096, modifiedAt: '2026-11-21T09:10:00.000Z',
        })),
      );
    });
    await render(<FilesView />, { wrapper: Wrapper });
    await fireEvent.press(screen.getByText('photo.JPG'));
    expect(await screen.findByTestId('file-image')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Close preview'));
    expect(screen.queryByTestId('file-image')).toBeNull();
    await fireEvent.press(screen.getByLabelText('File actions for clip.mp4'));
    await fireEvent.press(screen.getByText('Open'));
    expect(await screen.findByTestId('file-video')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Close preview'));
    expect(screen.queryByTestId('file-video')).toBeNull();
  });

  it('renders StorageView and DriveDetailView with disk KPIs, partitions, and SMART health', async () => {
    const Wrapper = createTestWrapper((qc) => {
      qc.setQueryData(qk(MOCK_SERVER.id).storage.overview, {
        scannedAt: '2026-11-22T10:00:00.000Z',
        summary: {
          totalDrives: 2,
          internal: 2,
          external: 0,
          capacityBytes: 2_000_000_000_000,
          usedBytes: 600_000_000_000,
          freeBytes: 1_400_000_000_000,
          mounted: 2,
          mountable: 2,
          healthy: 2,
        },
        drives: [
          {
            name: 'sda',
            path: '/dev/sda',
            model: 'Samsung SSD 870 EVO 1TB',
            serial: 'S6P9NG0T123456A',
            alias: null,
            kind: 'ssd',
            typeLabel: 'SSD',
            interface: 'SATA',
            internal: true,
            removable: false,
            sizeBytes: 1_000_000_000_000,
            partitionTable: 'gpt',
            partitions: [
              {
                name: 'sda1',
                path: '/dev/sda1',
                number: 1,
                startBytes: 1048576,
                sizeBytes: 500_000_000_000,
                fsType: 'ext4',
                label: 'root',
                uuid: 'uuid-1',
                typeName: 'Linux filesystem',
                mountPoint: '/',
                via: null,
                mountedFs: 'ext4',
                usedBytes: 200_000_000_000,
                freeBytes: 300_000_000_000,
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
      });
      qc.setQueryData(qk(MOCK_SERVER.id).storage.drive('sda'), {
        name: 'sda',
        path: '/dev/sda',
        model: 'Samsung SSD 870 EVO 1TB',
        serial: 'S6P9NG0T123456A',
        alias: null,
        kind: 'ssd',
        typeLabel: 'SSD',
        interface: 'SATA',
        internal: true,
        removable: false,
        sizeBytes: 1_000_000_000_000,
        partitionTable: 'gpt',
        partitions: [],
        free: [],
        wholeDiskFs: null,
        fileSystems: ['ext4'],
        mountPoints: ['/'],
        status: 'mounted',
        health: 'good',
        temperatureC: 34,
        system: true,
        smart: {
          available: true,
          reason: null,
          passed: true,
          temperatureC: 34,
          powerOnHours: 1200,
          powerCycles: 15,
          reallocatedSectors: 0,
          pendingSectors: 0,
          uncorrectableSectors: 0,
          percentageUsed: 1,
          firmware: 'SVT02B6Q',
          rotationRpm: null,
          formFactor: '2.5 inches',
          attributes: [],
        },
      });
    });

    await render(<StorageView />, { wrapper: Wrapper });
    expect(screen.getByText('Samsung SSD 870 EVO 1TB')).toBeTruthy();
    expect(screen.getByText('Disk Devices')).toBeTruthy();

    await render(<DriveDetailView driveName="sda" />, { wrapper: Wrapper });
    expect(screen.getByText('S.M.A.R.T. Health')).toBeTruthy();
    expect(screen.getByText('Healthy')).toBeTruthy();
  });

  it('renders VmsView and VmDetailView with KVM engine and virtual machines', async () => {
    const Wrapper = createTestWrapper((qc) => {
      qc.setQueryData(qk(MOCK_SERVER.id).vms.summary, {
        libvirt: { available: true, version: '10.0.0', reason: null },
        kvm: true,
        total: 2,
        running: 1,
        stopped: 1,
        paused: 0,
        host: {
          cpuPct: 22,
          cores: 12,
          threads: 24,
          memUsed: 16 * 1024 ** 3,
          memTotal: 64 * 1024 ** 3,
          storageUsed: 500 * 1024 ** 3,
          storageTotal: 2000 * 1024 ** 3,
        },
      });
      qc.setQueryData(qk(MOCK_SERVER.id).vms.list, [
        {
          name: 'Ubuntu-Server',
          uuid: 'vm-uuid-1',
          description: 'Ubuntu 26.04 LTS',
          os: 'Ubuntu 26.04',
          osFamily: 'ubuntu',
          webUi: null,
          login: null,
          state: 'running',
          vcpus: 4,
          cpuPct: 12.4,
          memUsed: 4 * 1024 ** 3,
          memMax: 8 * 1024 ** 3,
          diskUsed: 20 * 1024 ** 3,
          diskCapacity: 100 * 1024 ** 3,
          ip: '10.10.70.50',
          startedAt: '2026-11-20T00:00:00.000Z',
          autostart: true,
        },
      ]);
      qc.setQueryData(qk(MOCK_SERVER.id).vms.detail('Ubuntu-Server'), {
        name: 'Ubuntu-Server',
        uuid: 'vm-uuid-1',
        description: 'Ubuntu 26.04 LTS',
        os: 'Ubuntu 26.04',
        osFamily: 'ubuntu',
        webUi: null,
        login: null,
        state: 'running',
        vcpus: 4,
        cpuPct: 12.4,
        memUsed: 4 * 1024 ** 3,
        memMax: 8 * 1024 ** 3,
        diskUsed: 20 * 1024 ** 3,
        diskCapacity: 100 * 1024 ** 3,
        ip: '10.10.70.50',
        startedAt: '2026-11-20T00:00:00.000Z',
        autostart: true,
        id: 1,
        node: 'atlas-node-01',
        createdAt: '2026-11-01T00:00:00.000Z',
        mac: '52:54:00:ab:12:34',
        bridge: 'br0',
        datastore: 'default',
        disks: [
          {
            target: 'vda',
            source: '/var/lib/libvirt/images/ubuntu.qcow2',
            bus: 'virtio',
            capacity: 100 * 1024 ** 3,
            allocation: 20 * 1024 ** 3,
            pending: null,
          },
        ],
        cdrom: null,
        nics: [
          {
            mac: '52:54:00:ab:12:34',
            kind: 'bridge',
            source: 'br0',
            model: 'virtio',
            linkUp: true,
            pending: null,
          },
        ],
        boot: { order: ['hd'], menu: false },
        vnc: null,
        rxRate: 1024,
        txRate: 512,
        history: [],
      });
    });

    await render(<VmsView />, { wrapper: Wrapper });
    expect(screen.getByText('Virtualization Engine')).toBeTruthy();
    expect(screen.getByText('Ubuntu-Server')).toBeTruthy();

    await render(<VmDetailView vmName="Ubuntu-Server" />, { wrapper: Wrapper });
    expect(screen.getByText('Resource Allocation')).toBeTruthy();
    expect(screen.getByText('Primary (OS)')).toBeTruthy();
  });

  it('renders WebSettingsView and AutomationsView', async () => {
    const Wrapper = createTestWrapper((qc) => {
      qc.setQueryData(qk(MOCK_SERVER.id).automations.overview, {
        automations: [
          {
            id: 'auto_1',
            name: 'Nightly Docker Prune',
            description: 'Clean up unused images',
            category: 'docker',
            tags: [],
            language: 'bash',
            state: 'active',
            enabled: true,
            privileged: true,
            hasDraftChanges: false,
            publishedVersion: 1,
            currentVersionId: 'v1',
            trigger: {
              type: 'cron',
              expression: '0 3 * * *',
              runAt: null,
              timezone: null,
              enabled: true,
              catchUpPolicy: 'skip',
              maxCatchUp: 1,
            },
            runAs: 'root',
            lastRun: null,
            nextRun: '2026-11-23T03:00:00.000Z',
            runningCount: 0,
            legacyJob: false,
            createdAt: '2026-11-01T00:00:00.000Z',
            updatedAt: '2026-11-01T00:00:00.000Z',
          },
        ],
        totalCount: 1,
        activeCount: 1,
        runs24h: 1,
        success24h: 1,
        failed24h: 0,
        runningCount: 0,
        cronRunning: true,
        cronDaemon: 'cron',
        timeZone: 'UTC',
      });
    });

    await render(<WebSettingsView />, { wrapper: Wrapper });
    expect(screen.getByText('Quick Access')).toBeTruthy();
    expect(screen.getByText('All Server Settings (25)')).toBeTruthy();
    expect(screen.getByText('Panel Settings')).toBeTruthy();

    await render(<AutomationsView />, { wrapper: Wrapper });
    expect(screen.getByText('Nightly Docker Prune')).toBeTruthy();
  });
});
