// Author: RAUSHAN KUMAR CHAUDHARY
export const PERMISSIONS = [
  'org:manage',
  /** Add people, change their role and what they may open, remove them. */
  'members:manage',
  'systems:read',
  'systems:operate',
  'settings:manage',
  /**
   * The server Servix runs on — read: see it; operate: start and stop what runs on it (containers, virtual
   * machines); manage: change it, and everything AI does there (AI agents, AI Chat, skills).
   */
  'server:read',
  'server:operate',
  'server:manage',
  /**
   * Settings › Automation: granular server script permissions.
   * Privileged (`root`) scripts and secrets stay owner-only unless enabled by organization policy.
   */
  'automation:read',
  'automation:read_logs',
  'automation:edit',
  'automation:run',
  'automation:publish',
  'automation:privileged',
  'automation:secrets',
  /**
   * Servix Connect: multi-server discovery, pairing, trust management and read-only remote monitoring.
   */
  'connect:read',
  'connect:request',
  'connect:approve',
  'connect:manage',
  'connect:view_remote',
  /**
   * Servix Compute: resource inventory, contribution policies, capacity, reservations, protection & bounded diagnostics.
   */
  'compute:inventory:read',
  'compute:capacity:read',
  'compute:policy:read',
  'compute:policy:manage',
  'compute:reservations:read',
  'compute:diagnostics:run',
  'compute:protection:read',
  'compute:protection:manage',
  'compute:emergency:stop',
  /**
   * Servix Compute Phase 4: general-purpose cooperative workloads, artifacts, scheduler & assistance.
   */
  'compute:workloads:submit',
  'compute:workloads:execute',
  'compute:workloads:read',
  'compute:workloads:cancel',
  'compute:artifacts:transfer',
  'compute:scheduler:manage',
  'compute:assistance:request',
  'compute:assistance:monitor',
  /**
   * Servix Compute Phase 5: intelligent splitting, adapters, replication & load balancing.
   */
  'compute:plans:manage',
  'compute:services:read',
  'compute:services:manage',
  'compute:services:route',
  /**
   * Servix Compute Final Phase: supported workload relocation, checkpointing & VM migration.
   */
  'compute:migrations:read',
  'compute:migrations:manage',
] as const;
export type Permission = (typeof PERMISSIONS)[number];

/**
 * owner: the main administrator — the first account of the server. admin: an administrator the owner added.
 * operator: looks, and starts and stops containers and virtual machines. viewer: looks only.
 */
export const ROLES = ['owner', 'admin', 'operator', 'viewer'] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  owner: PERMISSIONS,
  admin: PERMISSIONS.filter((p) => p !== 'org:manage' && p !== 'automation:privileged' && p !== 'automation:secrets'),
  operator: [
    'systems:read',
    'server:read',
    'server:operate',
    'automation:read',
    'automation:run',
    'compute:inventory:read',
    'compute:capacity:read',
    'compute:reservations:read',
    'compute:protection:read',
    'compute:workloads:read',
    'compute:assistance:monitor',
  ],
  viewer: [
    'systems:read',
    'server:read',
    'automation:read',
    'compute:inventory:read',
    'compute:capacity:read',
    'compute:protection:read',
    'compute:workloads:read',
    'compute:assistance:monitor',
  ],
};

/** Roles that open every part of the server; the others open the parts they were given (Member.areas). */
export const isAdministrator = (role: Role): boolean => role === 'owner' || role === 'admin';

/**
 * The parts of My Server a person can be given. Administrators have all of them. The Dashboard is everyone's;
 * AI (AI Chat, AI Agents, Skills) and the terminal are the administrators' alone and are not a part to give.
 */
export const AREAS = ['docker', 'vms', 'files', 'storage', 'smb', 'settings'] as const;
export type Area = (typeof AREAS)[number];

/** What a new person of a role is offered to open; the administrator ticks what applies. */
export const DEFAULT_AREAS: Record<Role, readonly Area[]> = {
  owner: AREAS,
  admin: AREAS,
  operator: ['docker', 'vms'],
  viewer: ['docker', 'vms', 'storage', 'smb'],
};

/** The part of My Server an API path (after /api/v1) belongs to; null for what is not one (the Dashboard, the account). */
export function areaOfPath(path: string): Area | null {
  const p = path.replace(/^\/server\/?/, '/');
  if (p === path) return null;
  if (/^\/docker(\/|$)/.test(p)) return 'docker';
  if (/^\/vms(\/|$)/.test(p)) return 'vms';
  if (/^\/files(\/|$)/.test(p)) return 'files';
  if (/^\/(storage|encryption|nfs-exports)(\/|$)/.test(p)) return 'storage';
  if (/^\/smb(\/|$)/.test(p)) return 'smb';
  // The Dashboard: what the server is and how it is doing.
  if (/^\/(servers|overview|history|activity|refresh|tasks)?(\/|$)/.test(p)) return null;
  // Everything else under /server is one of its Settings pages.
  return 'settings';
}

/**
 * Permissions that act on the server Servix runs on. They exist only in the
 * host-owner organization (Organization.hostOwner).
 */
export const HOST_PERMISSIONS: readonly Permission[] = [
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
  'connect:read',
  'connect:request',
  'connect:approve',
  'connect:manage',
  'connect:view_remote',
  'compute:inventory:read',
  'compute:capacity:read',
  'compute:policy:read',
  'compute:policy:manage',
  'compute:reservations:read',
  'compute:diagnostics:run',
  'compute:protection:read',
  'compute:protection:manage',
  'compute:emergency:stop',
];

export interface PermissionScope {
  /** The caller's organization owns this server. */
  hostOwner: boolean;
}

/** What a role may do in its organization. */
export function permissionsFor(role: Role, scope: PermissionScope): Permission[] {
  const all = ROLE_PERMISSIONS[role];
  return scope.hostOwner ? [...all] : all.filter((p) => !HOST_PERMISSIONS.includes(p));
}

export function can(role: Role, permission: Permission, scope: PermissionScope): boolean {
  return permissionsFor(role, scope).includes(permission);
}

/** Whether a person may open a part of My Server: administrators all of it, the others what they were given. */
export function opens(role: Role, areas: readonly string[], area: Area): boolean {
  return isAdministrator(role) || areas.includes(area);
}
