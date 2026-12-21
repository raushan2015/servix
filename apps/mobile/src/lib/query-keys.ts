// Author: RAUSHAN KUMAR CHAUDHARY
/**
 * Query keys in one place, each starting with the server's id so two servers never share cached data (§6).
 */
export function qk(serverId: string) {
  return {
    all: [serverId] as const,
    panel: [serverId, 'panel'] as const,
    me: [serverId, 'me'] as const,
    notifications: [serverId, 'me', 'notifications'] as const,
    serverOverview: [serverId, 'server', 'overview'] as const,
    serverHistory: (window: string) => [serverId, 'server', 'history', window] as const,
    serverActivity: (limit: number) => [serverId, 'server', 'activity', limit] as const,
    docker: {
      all: [serverId, 'server', 'docker'] as const,
      summary: [serverId, 'server', 'docker', 'summary'] as const,
      containers: [serverId, 'server', 'docker', 'containers'] as const,
      updates: [serverId, 'server', 'docker', 'updates'] as const,
      container: (id: string) => [serverId, 'server', 'docker', 'container', id] as const,
      logs: (id: string, tail: number) => [serverId, 'server', 'docker', 'logs', id, tail] as const,
      images: [serverId, 'server', 'docker', 'images'] as const,
      volumes: [serverId, 'server', 'docker', 'volumes'] as const,
      networks: [serverId, 'server', 'docker', 'networks'] as const,
      stacks: [serverId, 'server', 'docker', 'stacks'] as const,
      templates: [serverId, 'server', 'docker', 'templates'] as const,
      registries: [serverId, 'server', 'docker', 'registries'] as const,
      engine: [serverId, 'server', 'docker', 'engine'] as const,
      createOptions: [serverId, 'server', 'docker', 'create-options'] as const,
    },
    terminal: {
      all: [serverId, 'server', 'terminal'] as const,
      sessions: [serverId, 'server', 'terminal', 'sessions'] as const,
      snippets: [serverId, 'server', 'terminal', 'snippets'] as const,
      history: [serverId, 'server', 'terminal', 'history'] as const,
    },
    files: {
      all: [serverId, 'server', 'files'] as const,
      roots: [serverId, 'server', 'files', 'roots'] as const,
      list: (path: string) => [serverId, 'server', 'files', 'list', path] as const,
      stat: (path: string) => [serverId, 'server', 'files', 'stat', path] as const,
      read: (path: string) => [serverId, 'server', 'files', 'read', path] as const,
      storage: (path: string) => [serverId, 'server', 'files', 'storage', path] as const,
      search: (path: string, q: string) => [serverId, 'server', 'files', 'search', path, q] as const,
      shares: [serverId, 'server', 'files', 'shares'] as const,
    },
    storage: {
      all: [serverId, 'server', 'storage'] as const,
      overview: [serverId, 'server', 'storage', 'overview'] as const,
      drive: (name: string) => [serverId, 'server', 'storage', 'drive', name] as const,
      networkDrives: [serverId, 'server', 'storage', 'network-drives'] as const,
      swap: [serverId, 'server', 'storage', 'swap'] as const,
    },
    vms: {
      all: [serverId, 'server', 'vms'] as const,
      summary: [serverId, 'server', 'vms', 'summary'] as const,
      list: [serverId, 'server', 'vms', 'list'] as const,
      detail: (name: string) => [serverId, 'server', 'vms', 'detail', name] as const,
      logs: (name: string, tail: number) => [serverId, 'server', 'vms', 'logs', name, tail] as const,
      snapshots: (name?: string) => [serverId, 'server', 'vms', 'snapshots', name ?? ''] as const,
      networks: [serverId, 'server', 'vms', 'networks'] as const,
      pools: [serverId, 'server', 'vms', 'pools'] as const,
      isos: [serverId, 'server', 'vms', 'isos'] as const,
      templates: [serverId, 'server', 'vms', 'templates'] as const,
      activity: (limit: number) => [serverId, 'server', 'vms', 'activity', limit] as const,
      tasks: [serverId, 'server', 'vms', 'tasks'] as const,
    },
    automations: {
      all: [serverId, 'server', 'automations'] as const,
      overview: [serverId, 'server', 'automations', 'overview'] as const,
      detail: (id: string) => [serverId, 'server', 'automations', 'detail', id] as const,
      templates: [serverId, 'server', 'automations', 'templates'] as const,
      runs: [serverId, 'server', 'automations', 'runs'] as const,
    },
    hostServices: {
      all: [serverId, 'server', 'services'] as const,
      overview: [serverId, 'server', 'services', 'overview'] as const,
      detail: (name: string) => [serverId, 'server', 'services', 'detail', name] as const,
      logs: (name: string, lines: number) => [serverId, 'server', 'services', 'logs', name, lines] as const,
    },
    chats: (q?: string) => [serverId, 'chats', 'list', q ?? ''] as const,
    chat: (id: string) => [serverId, 'chats', 'detail', id] as const,
    chatModels: [serverId, 'chats', 'models'] as const,
    chatPolicy: [serverId, 'chats', 'policy'] as const,
    systems: {
      all: [serverId, 'systems'] as const,
      overview: [serverId, 'systems', 'overview'] as const,
      services: [serverId, 'systems', 'services'] as const,
      service: (key: string) => [serverId, 'systems', 'service', key] as const,
      resources: [serverId, 'systems', 'resources'] as const,
      events: (limit: number) => [serverId, 'systems', 'events', limit] as const,
    },
    compute: {
      all: [serverId, 'compute'] as const,
      pool: [serverId, 'compute', 'pool'] as const,
      policy: [serverId, 'compute', 'policy'] as const,
      peerGrants: [serverId, 'compute', 'peer-grants'] as const,
      resources: [serverId, 'compute', 'resource-manager'] as const,
      builds: [serverId, 'compute', 'github-builds'] as const,
      projects: [serverId, 'compute', 'github-projects'] as const,
      protection: [serverId, 'compute', 'protection'] as const,
      protectionEvents: (limit: number) => [serverId, 'compute', 'protection-events', limit] as const,
      reservations: (limit: number) => [serverId, 'compute', 'reservations', limit] as const,
      diagnostics: (limit: number) => [serverId, 'compute', 'diagnostics', limit] as const,
      workloads: (limit: number) => [serverId, 'compute', 'workloads', limit] as const,
      batches: (limit: number) => [serverId, 'compute', 'batches', limit] as const,
      scheduler: [serverId, 'compute', 'scheduler'] as const,
      cooperation: [serverId, 'compute', 'cooperation'] as const,
      imagePulls: [serverId, 'compute', 'image-pulls'] as const,
      plans: (limit = 20) => [serverId, 'compute', 'plans', limit] as const,
      comparison: [serverId, 'compute', 'comparison'] as const,
      services: [serverId, 'compute', 'services'] as const,
      migrations: (limit = 20) => [serverId, 'compute', 'migrations', limit] as const,
    },
  };
}

/** Build a query string, skipping empty values. */
export function qs(q: Record<string, unknown>): string {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(q)) {
    if (v !== undefined && v !== '' && v !== null) p.set(k, String(v));
  }
  const out = p.toString();
  return out ? `?${out}` : '';
}

/** Standard live poll interval matching the web panel. */
export const LIVE = 20_000;
