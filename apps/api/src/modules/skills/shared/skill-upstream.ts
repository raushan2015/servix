// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import { SKILL_REPOS, sourceCommit, SOURCES, type SkillSourceRepo } from '@servix/skills';
import type { SkillSourceUpdate } from '@servix/types';

const LOOK_AGAIN_MS = 10 * 60_000;

/**
 * What the places the skills come from (GitHub) hold now, compared with the copy this server uses.
 * Asked without a sign-in: GitHub allows sixty questions an hour to one address, so an answer is
 * kept for ten minutes.
 */
@Injectable()
export class SkillUpstream {
  private readonly seen = new Map<string, { at: number; commit: string; date: string }>();

  /** The newest commit of a source's branch. */
  async latest(repo: SkillSourceRepo, fresh = false): Promise<{ commit: string; date: string }> {
    const have = this.seen.get(repo.id);
    if (have && !fresh && Date.now() - have.at < LOOK_AGAIN_MS) return have;
    const res = await fetch(`https://api.github.com/repos/${repo.repo}/commits/${repo.branch}`, { headers: { accept: 'application/vnd.github+json', 'user-agent': 'servix' }, redirect: 'error', signal: AbortSignal.timeout(20_000) });
    if (!res.ok) throw new Error(res.status === 403 || res.status === 429 ? 'GitHub answers no more questions from this address for now; try again in an hour' : `GitHub answered HTTP ${res.status}`);
    const j = (await res.json()) as { sha?: string; commit?: { committer?: { date?: string } } };
    if (!j.sha || !/^[0-9a-f]{40}$/.test(j.sha)) throw new Error('GitHub gave an answer that could not be read');
    const now = { at: Date.now(), commit: j.sha, date: j.commit?.committer?.date ?? new Date().toISOString() };
    this.seen.set(repo.id, now);
    return now;
  }

  /** Every source: what is in use, what is published, and whether they differ. */
  async state(fresh = false): Promise<SkillSourceUpdate[]> {
    return Promise.all(
      SKILL_REPOS.map(async (repo): Promise<SkillSourceUpdate> => {
        const name = SOURCES.find((s) => s.id === repo.id)!.name;
        const current = sourceCommit(repo.id);
        const base = { id: repo.id, name, repository: `https://github.com/${repo.repo}`, current: { commit: current.commit, date: current.date }, updatedHere: current.updated };
        try {
          const latest = await this.latest(repo, fresh);
          return { ...base, latest: { commit: latest.commit, date: latest.date }, available: !!current.commit && latest.commit !== current.commit, error: null };
        } catch (e) {
          return { ...base, latest: null, available: false, error: e instanceof Error ? e.message : String(e) };
        }
      }),
    );
  }
}
