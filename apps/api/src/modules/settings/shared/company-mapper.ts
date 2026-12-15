// Author: RAUSHAN KUMAR CHAUDHARY
import type { CompanyProfile, WorkspaceKind } from '@servix/types';

export function toCompany(o: {
  kind: WorkspaceKind;
  name: string;
  slug: string;
  tagline: string | null;
  industry: string | null;
  size: string | null;
  country: string | null;
  website: string | null;
  phone: string | null;
  timezone: string;
  createdAt: Date;
}): CompanyProfile {
  const { kind, name, slug, tagline, industry, size, country, website, phone, timezone } = o;
  return { kind, name, slug, tagline, industry, size, country, website, phone, timezone, createdAt: o.createdAt.toISOString() };
}
