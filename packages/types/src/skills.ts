// Author: RAUSHAN KUMAR CHAUDHARY
/** Skills library (AI › Skills). Mirrors @servix/skills SkillEntry. */
export interface SkillItem {
  key: string;
  name: string;
  description: string;
  source: string;
  tier: 'bundled' | 'optional' | 'plugin';
  category: string;
  license: string;
  author: string;
  version: string;
  platforms: string[];
  linux: boolean;
  tags: string[];
  relatedSkills: string[];
  pythonDeps: string[];
  commands: string[];
  envVars: string[];
  files: string[];
  scriptFiles: string[];
  hermesSpecific: boolean;
  sizeBytes: number;
  /** On the server: every AI agent there finds it. */
  installed: boolean;
}

export interface SkillLibrary {
  skills: SkillItem[];
  settings: SkillSettings;
  sources: { id: string; name: string; about: string }[];
}

/** One place the library's skills come from, and whether a newer copy is published there. */
export interface SkillSourceUpdate {
  id: string;
  name: string;
  repository: string;
  /** The copy this server uses. */
  current: { commit: string; date: string | null };
  /** The newest published copy; null when it could not be asked (see error). */
  latest: { commit: string; date: string } | null;
  available: boolean;
  /** The copy in use was updated on this server (not the one that ships with Servix). */
  updatedHere: boolean;
  error: string | null;
}

export interface SkillSettings {
  /** Skill scripts (py/sh/js…) are installed with the skills. Off by default. */
  allowScripts: boolean;
  /** The skills on the server, for every AI agent there. */
  installed: string[];
}

export interface SkillDetail extends SkillItem {
  markdown: string;
}
