// Author: RAUSHAN KUMAR CHAUDHARY
/**
 * What each registry service is (description, tabs, dependencies) and how the
 * SystemsMonitor measures it. Runtime state lives in the `service` table.
 */
export type ProbeKind = 'api' | 'in-api' | 'postgres' | 'redis' | 'worker' | 'host-agent';

export interface ServiceMeta {
  /** "Type" column of the services table. */
  type: string;
  description: string;
  kinds: string[];
  dependsOn: string[];
  probe?: ProbeKind;
  /** Docker Compose service that runs it (Restart restarts that container). */
  compose?: string;
}

export const HOST_AGENT = 'Host Agent';
export const WORKER = 'Worker';
/** What the worker's row was called before; the monitor renames it and keeps its availability history. */
export const WORKER_OLD_NAME = 'Notification Service';

/** Only components that really run in this stack; the SystemsMonitor creates their rows for the server owner. */
export const SERVICE_CATALOG: Record<string, ServiceMeta> = {
  'Control Plane API': {
    type: 'Node.js',
    description: 'API · Auth · Events',
    kinds: ['services', 'containers', 'network'],
    dependsOn: ['PostgreSQL', 'Redis', WORKER, HOST_AGENT],
    probe: 'api',
    compose: 'api',
  },
  PostgreSQL: { type: 'Database', description: 'Primary Database', kinds: ['services', 'containers', 'databases', 'storage'], dependsOn: [], probe: 'postgres', compose: 'postgres' },
  Redis: { type: 'Cache', description: 'Cache & Job Queue', kinds: ['containers', 'databases'], dependsOn: [], probe: 'redis', compose: 'redis' },
  [HOST_AGENT]: { type: 'Host Service', description: 'Server Management · AI Agents', kinds: ['services', 'network'], dependsOn: [], probe: 'host-agent' },
  Authentication: { type: 'Auth', description: 'Sessions, SSO & API keys', kinds: ['services', 'network'], dependsOn: ['PostgreSQL', 'Redis'], probe: 'in-api' },
  'Audit Service': { type: 'Audit', description: 'Audit log writer', kinds: ['services'], dependsOn: ['PostgreSQL'], probe: 'in-api' },
  [WORKER]: { type: 'Background', description: 'Background jobs · Email & in-app notifications', kinds: ['services', 'containers'], dependsOn: ['PostgreSQL', 'Redis'], probe: 'worker', compose: 'worker' },
};

/** Rows of earlier versions for components that never existed or are gone (the agents' runtime containers); the monitor removes them. */
export const RETIRED_SERVICES = ['Temporal Server', 'Temporal Worker', 'LangGraph Runtime', 'Realtime Gateway', 'Agent Runtime'];

export const serviceMeta = (name: string): ServiceMeta => SERVICE_CATALOG[name] ?? { type: 'Service', description: '', kinds: ['services'], dependsOn: [] };

export const slugify = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
