// Author: RAUSHAN KUMAR CHAUDHARY
import { DEFAULT_AREAS, type Area, type Role } from '@servix/permissions';
import { t } from '@/lib/i18n';

/** The roles an administrator can give a person, and what each means on this server. */
export const GIVEN_ROLES: { id: Exclude<Role, 'owner'>; label: string; about: string }[] = [
  {
    id: 'viewer',
    get label() { return t('Viewer'); },
    get about() { return t('Looks at the parts of the server you tick. Changes nothing.'); },
  },
  {
    id: 'operator',
    get label() { return t('Operator'); },
    get about() { return t('Looks at the parts you tick, and starts, stops and restarts containers and virtual machines. No terminal, no AI Chat, no settings changes.'); },
  },
  {
    id: 'admin',
    get label() { return t('Administrator'); },
    get about() { return t('Everything on the server: every page, the terminal, AI Chat, settings, and adding operators and viewers.'); },
  },
];

/** The parts of My Server a viewer or an operator can be given. The Dashboard is everyone's. */
export const AREA_LABELS: { id: Area; label: string }[] = [
  { id: 'docker', get label() { return t('Docker'); } },
  { id: 'vms', get label() { return t('Virtual Machines'); } },
  { id: 'files', get label() { return t('Files'); } },
  { id: 'storage', get label() { return t('Storage'); } },
  { id: 'smb', get label() { return t('SMB Shares'); } },
  { id: 'settings', get label() { return t('Server Settings'); } },
];

export const areaLabel = (id: string) => AREA_LABELS.find((a) => a.id === id)?.label ?? id;
export const defaultAreas = (role: Role): Area[] => [...DEFAULT_AREAS[role]];
