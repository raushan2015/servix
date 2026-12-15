// Author: RAUSHAN KUMAR CHAUDHARY
/** Shared enumerations. */

/** owner: the main administrator (the first account). admin: an administrator the owner added. operator: looks, starts and stops. viewer: looks. */
export const MEMBER_ROLES = ['owner', 'admin', 'operator', 'viewer'] as const;
export type MemberRole = (typeof MEMBER_ROLES)[number];

/** The parts of My Server an operator or a viewer can be given; administrators open all of it. */
export const MEMBER_AREAS = ['docker', 'vms', 'files', 'storage', 'smb', 'settings'] as const;
export type MemberArea = (typeof MEMBER_AREAS)[number];

export const ACTOR_TYPES = ['user', 'system'] as const;
export type ActorType = (typeof ACTOR_TYPES)[number];
