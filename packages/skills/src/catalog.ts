// Author: RAUSHAN KUMAR CHAUDHARY
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { parse } from 'yaml';

/**
 * The skills library. Skills are folders with
 * a SKILL.md (agentskills.io open standard): YAML frontmatter + instructions,
 * plus optional scripts, references and assets. Imported sources live under
 * vendor/<source>; this module indexes them.
 */
export interface SkillEntry {
  /** "<source>/<name>", e.g. "hermes/arxiv", "archify/archify" — stable id used in settings and on agents. */
  key: string;
  name: string;
  description: string;
  source: 'hermes-agent' | 'archify';
  /** Hermes: bundled = active by default there; optional = niche/heavy; plugin = ships with a plugin. */
  tier: 'bundled' | 'optional' | 'plugin';
  category: string;
  license: string;
  author: string;
  version: string;
  platforms: string[];
  /** Usable in Servix runtimes (Linux). */
  linux: boolean;
  tags: string[];
  relatedSkills: string[];
  /** Python packages / commands / environment variables the skill expects. */
  pythonDeps: string[];
  commands: string[];
  envVars: string[];
  files: string[];
  scriptFiles: string[];
  /** Written for Hermes Agent: some steps name Hermes-only tools. */
  hermesSpecific: boolean;
  sizeBytes: number;
}

const VENDOR = new URL('../vendor/', import.meta.url);
const vendorPath = (...p: string[]) => join(VENDOR.pathname, ...p);

/**
 * Where newer copies of a source are kept once someone presses Update under Knowledge › Skills (update.ts):
 * outside the installed program, so they outlive an update of Servix itself. The API writes there; the
 * server agent, which installs skills into workspaces, reads the same folder.
 */
export const skillUpdatesDir = () => process.env.SERVIX_SKILLS_DIR || '/var/lib/servix/skills';
const STAMP = 'updated';

/** The folder a source is read from: its updated copy when there is a whole one, else the copy that ships with Servix. */
export function sourceRoot(id: SkillEntry['source']): string {
  const updated = join(skillUpdatesDir(), id);
  return existsSync(join(updated, 'SOURCE.md')) ? updated : vendorPath(id);
}

const SCRIPT = /\.(py|sh|bash|js|mjs|cjs|ts|rb|pl|ps1)$/i;
/** Tools that exist only inside Hermes Agent (its messaging, memory, delegation…). */
const HERMES_ONLY = /\b(send_message|skill_manage|skill_view|skills_list|delegate_task|session_search|execute_code|todo_write|clarify|memory_(save|search)|hermes (gateway|config|skills|cron|tools|chat)|~\/\.hermes)\b/i;

function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]));
}

export function splitFrontmatter(md: string): { meta: Record<string, any>; body: string } {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(md);
  if (!m) return { meta: {}, body: md };
  return { meta: (parse(m[1]!) as Record<string, any>) ?? {}, body: md.slice(m[0].length) };
}

const list = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : typeof v === 'string' ? [v] : []);

/** Where skills are imported from: a folder under vendor/, laid out as skills/<category>/<name> (scripts/import-*.mjs). */
export const SOURCES: { id: SkillEntry['source']; prefix: string; name: string; author: string }[] = [
  { id: 'hermes-agent', prefix: 'hermes', name: 'Hermes Agent (Nous Research)', author: 'Hermes Agent' },
  { id: 'archify', prefix: 'archify', name: 'Archify (tt-a1i)', author: 'tt-a1i' },
];

/** Keys that named a skill before a fuller copy of it took its place: they still find it. */
const moved = new Map<string, string>();

function load(): Map<string, SkillEntry & { dir: string }> {
  const out = new Map<string, SkillEntry & { dir: string }>();
  for (const source of SOURCES) {
    const before = [...out.values()];
    loadSource(source, out);
    // A skill imported whole from its own project takes the place of an entry of the same name in an earlier
    // source — Hermes lists Archify as a pointer to its repository ("catalog stub"), without the programs.
    for (const old of before) {
      const full = [...out.values()].find((e) => e.name === old.name && e.source === source.id);
      if (!full) continue;
      out.delete(old.key);
      moved.set(old.key, full.key);
    }
  }
  return out;
}

/** Reads every skill under `root` into `out`. A skill whose SKILL.md cannot be read is left out, so that one bad file never takes the library down. */
export function loadSource(source: (typeof SOURCES)[number], out: Map<string, SkillEntry & { dir: string }>, root = sourceRoot(source.id)): string[] {
  const broken: string[] = [];
  for (const file of walk(root).filter((f) => f.endsWith(`${sep}SKILL.md`))) {
    const dir = file.slice(0, -'/SKILL.md'.length);
    const rel = relative(root, dir).split(sep);
    const tier = rel[0] === 'skills' ? 'bundled' : rel[0] === 'optional-skills' ? 'optional' : 'plugin';
    const text = readFileSync(file, 'utf8');
    let meta: Record<string, any>;
    try {
      meta = splitFrontmatter(text).meta;
    } catch {
      broken.push(rel.join('/'));
      continue;
    }
    const hermes = (meta.metadata?.hermes ?? {}) as Record<string, any>;
    const files = walk(dir).map((f) => relative(dir, f).split(sep).join('/'));
    const name = String(meta.name ?? rel.at(-1));
    const platforms = list(meta.platforms);
    const prereq = (meta.prerequisites ?? {}) as Record<string, unknown>;
    out.set(`${source.prefix}/${name}`, {
      key: `${source.prefix}/${name}`,
      name,
      description: String(meta.description ?? '').trim(),
      source: source.id,
      tier,
      category: tier === 'plugin' ? 'plugins' : rel.slice(1, -1).join('/') || 'general',
      license: String(meta.license ?? 'MIT'),
      author: String(meta.author ?? meta.metadata?.author ?? source.author),
      version: String(meta.version ?? meta.metadata?.version ?? '1.0.0'),
      platforms,
      linux: platforms.length === 0 || platforms.includes('linux'),
      tags: list(hermes.tags ?? meta.tags),
      relatedSkills: list(hermes.related_skills),
      pythonDeps: list(meta.dependencies),
      commands: list(prereq.commands).filter((c) => c !== 'hermes'),
      envVars: [...new Set([...list(prereq.env_vars), ...list(meta.required_environment_variables).map(String)])],
      files,
      scriptFiles: files.filter((f) => SCRIPT.test(f)),
      hermesSpecific: HERMES_ONLY.test(text),
      sizeBytes: files.reduce((n, f) => n + statSync(join(dir, f)).size, 0),
      dir,
    });
  }
  return broken;
}

let cache: Map<string, SkillEntry & { dir: string }> | null = null;
let stamp = '';
let looked = 0;
/** The time of the last update, as the stamp file in the updates folder tells it ('' = never). */
function updateStamp(): string {
  try {
    return String(statSync(join(skillUpdatesDir(), STAMP)).mtimeMs);
  } catch {
    return '';
  }
}
/** Marks the library as changed: this process and the others (which look every few seconds) read it again. */
export function skillsChanged(write: (path: string) => void): void {
  write(join(skillUpdatesDir(), STAMP));
  cache = null;
  looked = 0;
}
const all = () => {
  // An update made by another process (the API updates, the server agent installs) shows up here within seconds.
  if (Date.now() - looked > 5_000) {
    looked = Date.now();
    const now = updateStamp();
    if (now !== stamp) {
      stamp = now;
      cache = null;
    }
  }
  return (cache ??= load());
};

/** Every imported skill, by category then name. */
export function skillCatalog(): SkillEntry[] {
  // Usable skills first (macOS/Windows-only ones at the end), then by category and name.
  return [...all().values()].map(({ dir: _d, ...e }) => e).sort((a, b) => Number(b.linux) - Number(a.linux) || a.category.localeCompare(b.category) || a.name.localeCompare(b.name));
}

const find = (key: string) => all().get(key) ?? all().get(moved.get(key) ?? '');

export function skillEntry(key: string): SkillEntry | undefined {
  const e = find(key);
  if (!e) return undefined;
  const { dir: _d, ...rest } = e;
  return rest;
}

/** Absolute folder of a skill (for reading its files). */
export const skillDir = (key: string) => find(key)?.dir;

/** SKILL.md of a skill, as imported. */
export function skillMarkdown(key: string): string | undefined {
  const dir = skillDir(key);
  return dir ? readFileSync(join(dir, 'SKILL.md'), 'utf8') : undefined;
}

/** Where the imported copy came from (repository, commit, licenses). */
export const skillSources = () => SOURCES.map((s) => ({ id: s.id, name: s.name, about: readFileSync(join(sourceRoot(s.id), 'SOURCE.md'), 'utf8') }));
