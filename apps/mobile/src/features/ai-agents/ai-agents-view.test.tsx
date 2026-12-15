// Author: RAUSHAN KUMAR CHAUDHARY
import type { AiAgentsOverview, HermesConfigOverview, HermesMessagingOverview, Me } from '@servix/types';
import { focusManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react-native';
import React, { type ReactNode } from 'react';
import { ServerProvider } from '@/features/servers/server-context';
import { LanguageProvider } from '@/lib/i18n';
import { qk } from '@/lib/query-keys';
import type { SavedServer } from '@/lib/servers';
import { agentTheme } from './agent-themes';
import { AiAgentsView } from './ai-agents-view';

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
  areas: ['ai-agents'],
};

const MOCK_OVERVIEW: AiAgentsOverview = {
  checkedAt: '2026-12-03T00:00:00.000Z',
  server: {
    target: 'host',
    os: { id: 'ubuntu', idLike: 'debian', name: 'Ubuntu 26.04.1 LTS', version: '26.04', family: 'debian' },
    arch: 'x86_64',
    libc: 'glibc',
    packageManager: 'apt',
    immutableRoot: false,
    isRoot: true,
    toolsDir: '/opt/servix/tools',
    commands: { curl: true, git: true, node: true },
    nodeVersion: 'v24.22.2',
  },
  tools: [
    {
      key: 'antigravity-cli',
      name: 'Antigravity CLI',
      vendor: 'Google',
      homepage: 'https://antigravity.google',
      docs: 'https://github.com/google-antigravity/antigravity-cli',
      server: false,
      plans: ['Google account (free)', 'Google AI Pro', 'Google AI Ultra'],
      billing: 'Google AI plan',
      policy: null,
      installed: true,
      broken: false,
      version: '1.5.22',
      latest: null,
      updateAvailable: false,
      signedIn: true,
      account: null,
      limits: [
        { group: 'Gemini Models', window: '5h', label: '5-hour', availablePct: 89, resetsAt: null },
        { group: 'Gemini Models', window: 'weekly', label: 'Weekly', availablePct: 97, resetsAt: null },
        { group: 'Claude and GPT models', window: '5h', label: '5-hour', availablePct: 100, resetsAt: null },
        { group: 'Claude and GPT models', window: 'weekly', label: 'Weekly', availablePct: 50, resetsAt: null },
      ],
    },
    {
      key: 'codex',
      name: 'Codex CLI',
      vendor: 'OpenAI',
      homepage: 'https://openai.com/codex',
      docs: 'https://learn.chatgpt.com/docs/codex/cli',
      server: false,
      plans: ['Plus', 'Pro', 'Business'],
      billing: 'ChatGPT plan',
      policy: null,
      installed: true,
      broken: false,
      version: '0.172.0',
      latest: '0.173.0',
      updateAvailable: true,
      signedIn: true,
      account: 'ChatGPT',
      limits: [
        { group: null, window: '5h', label: '5-hour', availablePct: 78, resetsAt: null },
        { group: null, window: 'weekly', label: 'Weekly', availablePct: 36, resetsAt: null },
      ],
    },
    {
      key: 'gemini-cli',
      name: 'Gemini CLI',
      vendor: 'Google',
      homepage: 'https://geminicli.com',
      docs: 'https://geminicli.com/docs/get-started/authentication/',
      server: false,
      plans: ['Google account (free)', 'Google AI Pro'],
      billing: 'Google AI plan',
      policy: null,
      installed: false,
      broken: false,
      version: null,
      latest: '0.72.0',
      updateAvailable: false,
      signedIn: null,
      account: null,
      limits: [],
    },
    {
      key: 'opencode',
      name: 'OpenCode',
      vendor: 'OpenCode',
      homepage: 'https://opencode.ai',
      docs: 'https://opencode.ai/docs',
      server: false,
      plans: ['OpenCode Zen'],
      billing: 'OpenCode Zen',
      policy: null,
      installed: false,
      broken: false,
      version: null,
      latest: '1.19.6',
      updateAvailable: false,
      signedIn: null,
      account: null,
      limits: [],
    },
  ],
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
    activeClients.pop()?.clear();
  }
});

function createWrapper(
  overview: AiAgentsOverview = MOCK_OVERVIEW,
  hermesConfig?: HermesConfigOverview,
  hermesMessaging?: HermesMessagingOverview,
) {
  const qc = new QueryClient({
    defaultOptions: {
      queries: { retry: false, staleTime: Infinity, gcTime: Infinity, refetchInterval: false },
      mutations: { retry: false, gcTime: Infinity },
    },
  });
  activeClients.push(qc);
  qc.setQueryData(qk(MOCK_SERVER.id).me, MOCK_ME_ADMIN);
  qc.setQueryData(['server', MOCK_SERVER.id, 'ai-agents'], overview);
  if (hermesConfig) qc.setQueryData(['server', MOCK_SERVER.id, 'ai-agents', 'hermes'], hermesConfig);
  if (hermesMessaging) qc.setQueryData(['server', MOCK_SERVER.id, 'ai-agents', 'hermes', 'messaging'], hermesMessaging);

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

describe('Mobile AiAgentsView', () => {
  it('renders colorful summary pills, agent cards, and 5-hour/weekly limit bars', async () => {
    await render(<AiAgentsView />, { wrapper: createWrapper() });

    expect(screen.getByText('2 signed in')).toBeTruthy();
    expect(screen.getByText('2/4 installed')).toBeTruthy();
    expect(screen.getByText('2 with live limits')).toBeTruthy();
    expect(screen.getByText('1 updates')).toBeTruthy();

    expect(screen.getByText('Gemini Models')).toBeTruthy();
    expect(screen.getByText('Claude and GPT models')).toBeTruthy();
    expect(screen.getAllByText('5-hour limit').length).toBe(3);
    expect(screen.getAllByText('Weekly limit').length).toBe(3);
    expect(screen.getByText('89% left')).toBeTruthy();
    expect(screen.getByText('50% left')).toBeTruthy();
    expect(screen.getByText('78% left')).toBeTruthy();
    expect(screen.getByText('36% left')).toBeTruthy();
  });

  it('opens detail sheet when pressing an agent card, shows Update or Reinstall, filters by Available, and provides themes for all newly added agents', async () => {
    await render(<AiAgentsView />, { wrapper: createWrapper() });

    await fireEvent.press(screen.getByLabelText('Codex CLI'));
    expect(screen.getByText('ChatGPT plan')).toBeTruthy();
    expect(screen.getByText('Update')).toBeTruthy();
    expect(screen.getByText('Sign Out')).toBeTruthy();

    await fireEvent.press(screen.getByLabelText('Antigravity CLI'));
    expect(screen.getByText('Reinstall')).toBeTruthy();

    await fireEvent.press(screen.getByText('Available (2)'));
    expect(screen.getByLabelText('Gemini CLI')).toBeTruthy();
    expect(screen.getByLabelText('OpenCode')).toBeTruthy();
    expect(screen.queryByLabelText('Antigravity CLI')).toBeNull();

    const newKeys = ['opencode', 'cursor-cli', 'qwen-code', 'amp', 'kiro-cli', 'kimi-cli', 'droid', 'auggie', 'goose', 'mistral-vibe', 'aider', 'crush'];
    for (const k of newKeys) {
      const theme = agentTheme(k);
      expect(theme.mark).not.toBe('AI');
    }
  });

  it('renders the managed Hermes runtime card and opens the native provider configuration sheet', async () => {
    const hermesOverview: AiAgentsOverview = {
      ...MOCK_OVERVIEW,
      tools: [
        ...MOCK_OVERVIEW.tools,
        {
          key: 'hermes',
          name: 'Hermes Agent',
          vendor: 'Hermes Agent',
          homepage: 'https://hermes-agent.nousresearch.com',
          docs: 'https://hermes-agent.nousresearch.com/docs',
          server: false,
          plans: ['Any provider Hermes can sign in to'],
          billing: 'BYOK or local endpoint',
          policy: null,
          installed: true,
          broken: false,
          version: 'v0.23.6',
          latest: 'v0.23.6',
          updateAvailable: false,
          signedIn: true,
          account: 'openrouter · anthropic/claude-sonnet-4.6',
          limits: [],
        },
      ],
    };
    const hermesConfig: HermesConfigOverview = {
      installed: true,
      broken: false,
      version: 'v0.23.6',
      commit: 'a6d60eda2aa6',
      channel: 'stable',
      runAsUser: 'servix-hermes',
      hermesHome: '/var/lib/servix/hermes/home',
      activeProvider: 'openrouter',
      defaultModel: 'anthropic/claude-sonnet-4.6',
      baseUrl: null,
      configuredProviders: [
        {
          provider: 'openrouter',
          name: 'OpenRouter',
          credentialCount: 1,
          labels: ['Primary key'],
          authType: 'api_key',
          active: true,
        },
      ],
      backupsCount: 2,
      activeSessionsCount: 1,
      gatewayRunning: true,
      connectedPlatformsCount: 1,
    };
    const hermesMessaging: HermesMessagingOverview = {
      installed: true,
      broken: false,
      gateway: {
        running: true,
        pid: 9021,
        state: 'running',
        serviceInstalled: true,
        serviceBackend: 'systemd',
        uptimeSeconds: 120,
        startedAt: '100',
        updatedAt: '220',
        exitReason: null,
        logTail: ['[gateway] Telegram adapter connected'],
      },
      platforms: [
        {
          id: 'telegram',
          name: 'Telegram',
          description: 'Telegram Bot API adapter',
          docsUrl: '',
          enabled: true,
          configured: true,
          state: 'connected',
          errorCode: null,
          errorMessage: null,
          updatedAt: null,
          homeChannel: null,
          envVars: [
            {
              key: 'TELEGRAM_BOT_TOKEN',
              prompt: 'Bot Token',
              description: 'From @BotFather',
              help: '',
              url: null,
              required: true,
              isSet: true,
              redactedValue: '1234••••ABCD',
              value: null,
              isPassword: true,
              isList: false,
              advanced: false,
            },
            {
              key: 'TELEGRAM_ALLOWED_USERS',
              prompt: 'Allowed users',
              description: 'Comma-separated Telegram user IDs',
              help: '',
              url: null,
              required: false,
              isSet: true,
              redactedValue: null,
              value: '1001,1002',
              isPassword: false,
              isList: true,
              advanced: false,
            },
          ],
        },
        {
          id: 'discord',
          name: 'Discord',
          description: 'Discord bot adapter',
          docsUrl: '',
          enabled: false,
          configured: false,
          state: 'disabled',
          errorCode: null,
          errorMessage: null,
          updatedAt: null,
          homeChannel: null,
          envVars: [],
        },
      ],
      availableCatalog: [],
      pendingPairings: [
        {
          platform: 'telegram',
          userId: '7777',
          code: 'PAIR9999',
          senderName: 'Alice',
          createdAt: '2026-12-07T00:00:00.000Z',
        },
      ],
      approvedPairings: [],
    };

    await render(<AiAgentsView />, { wrapper: createWrapper(hermesOverview, hermesConfig, hermesMessaging) });

    expect(screen.getByText('Managed Open Runtime — Hermes Agent')).toBeTruthy();
    expect(screen.getByText('Isolated user: servix-hermes')).toBeTruthy();
    expect(screen.getByText('Gateway running · 1 connected')).toBeTruthy();
    expect(screen.getAllByText('openrouter · anthropic/claude-sonnet-4.6').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('2 backups · 1 sessions')).toBeTruthy();

    await fireEvent.press(screen.getByText('Configure Providers'));
    expect(screen.getAllByText('Configure Hermes Agent').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Configured providers').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Primary key').length).toBeGreaterThanOrEqual(1);

    await fireEvent.press(screen.getByText('Messaging'));
    expect(screen.getAllByText('Hermes Messaging Gateway').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Telegram').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Discord').length).toBeGreaterThanOrEqual(1);
    await fireEvent.press(screen.getByText('Pairing & access (1 pending)'));
    expect(screen.getByText('telegram · PAIR9999')).toBeTruthy();
  });
});
