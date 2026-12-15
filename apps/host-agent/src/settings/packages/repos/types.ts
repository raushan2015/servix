// Author: RAUSHAN KUMAR CHAUDHARY
import type { PackageRepo } from '@servix/types';

export interface RepoInput {
  url: string;
  name?: string;
  /** apt: "deb" | "deb-src". */
  type?: string;
  suites?: string[];
  components?: string[];
  /** apt Signed-By file, rpm gpgkey URL. */
  key?: string;
}

/** One package manager's repository configuration. */
export interface RepoBackend {
  list(): Promise<PackageRepo[]>;
  setEnabled(id: string, on: boolean): Promise<void>;
  update(id: string, input: RepoInput): Promise<void>;
  remove(id: string): Promise<void>;
  add(input: RepoInput): Promise<void>;
}

/** "file#3" → ["file", 3]. */
export function splitId(id: string): [string, number] {
  const i = id.lastIndexOf('#');
  return [id.slice(0, i), Number(id.slice(i + 1))];
}

export const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48) || 'repo';
