// Author: RAUSHAN KUMAR CHAUDHARY
import type { WorkspaceKind } from '@servix/types';
import { useMe } from '@/features/profile/api/queries';

/**
 * How this workspace is used. A personal workspace is one person with their
 * server, so the app says "workspace" where a company's says "company".
 */
export function useWorkspace(): { kind: WorkspaceKind; isCompany: boolean; noun: 'company' | 'workspace'; officeLabel: string } {
  const kind = useMe().data?.organization.kind ?? 'personal';
  const isCompany = kind === 'company';
  return { kind, isCompany, noun: isCompany ? 'company' : 'workspace', officeLabel: isCompany ? 'Company Workspace' : 'My Workspace' };
}
