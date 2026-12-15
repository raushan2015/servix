// Author: RAUSHAN KUMAR CHAUDHARY
import { createWriteStream } from 'node:fs';
import { mkdir, mkdtemp, readdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { Injectable, Logger } from '@nestjs/common';
import { assembleSource, checkSource, extractTarGz, installSource, SKILL_REPOS, skillUpdatesDir, sourceCommit } from '@servix/skills';
import type { SkillSourceUpdate } from '@servix/types';
import { currentActor, currentOrgId } from '../../../core/context/request-context.js';
import { badRequest, notFound } from '../../../core/errors/problem.js';
import { DomainEventBus } from '../../../core/events/domain-event-bus.js';
import { SkillSettingsStore } from '../shared/skill-settings.js';
import { SkillUpstream } from '../shared/skill-upstream.js';

const MAX_DOWNLOAD = 400 * 1024 * 1024;

/**
 * POST /skills/updates/:source — takes the newest published copy of a source of the library:
 * downloads that one commit from GitHub, keeps the parts that are skills, checks that the
 * catalog can read them, and only then puts them in place of the copy in use. A download that
 * fails or does not hold a library leaves everything as it was.
 *
 * The library belongs to the server, not to one organization: only who manages the server may update it.
 */
@Injectable()
export class UpdateSkillSourceCommand {
  private readonly log = new Logger('Skills');
  /** One update of a source at a time. */
  private readonly busy = new Set<string>();

  constructor(
    private readonly upstream: SkillUpstream,
    private readonly bus: DomainEventBus,
    private readonly settings: SkillSettingsStore,
  ) {}

  async execute(sourceId: string): Promise<SkillSourceUpdate[]> {
    const repo = SKILL_REPOS.find((r) => r.id === sourceId);
    if (!repo) throw notFound('Skill source');
    if (this.busy.has(repo.id)) throw badRequest('UPDATE_RUNNING', 'This source is being updated right now');
    this.busy.add(repo.id);
    // Beside the folder the copy goes into, so that putting it in place is a rename on one disk.
    await mkdir(skillUpdatesDir(), { recursive: true }).catch(() => {
      throw badRequest('SKILLS_FOLDER', `The folder for updated skills (${skillUpdatesDir()}) cannot be written by the panel`);
    });
    const work = await mkdtemp(join(skillUpdatesDir(), '.download-'));
    try {
      const latest = await this.upstream.latest(repo, true).catch((e: unknown) => {
        throw badRequest('UPSTREAM_UNREACHABLE', e instanceof Error ? e.message : String(e));
      });
      const before = sourceCommit(repo.id);
      if (before.commit !== latest.commit) {
        const tree = join(work, 'tree');
        try {
          const archive = join(work, 'source.tar.gz');
          const res = await fetch(`https://codeload.github.com/${repo.repo}/tar.gz/${latest.commit}`, { headers: { 'user-agent': 'servix' }, signal: AbortSignal.timeout(5 * 60_000) });
          if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);
          let size = 0;
          const limiter = new Transform({
            transform(chunk: Buffer, _encoding, callback) {
              size += chunk.length;
              if (size > MAX_DOWNLOAD) {
                callback(new Error('it is larger than a skill library can be'));
                return;
              }
              callback(null, chunk);
            },
          });
          await pipeline(Readable.fromWeb(res.body as Parameters<typeof Readable.fromWeb>[0]), limiter, createWriteStream(archive));
          await mkdir(tree);
          await extractTarGz(archive, tree);
        } catch (e) {
          const msg = (e instanceof Error ? e.message : String(e)).replace(/\s+/g, ' ').trim().slice(0, 300);
          throw badRequest('DOWNLOAD_FAILED', `The download from GitHub failed: ${msg}. The skills in use are unchanged.`);
        }
        const [top] = await readdir(tree);
        if (!top) throw new Error('The download is empty');
        const built = join(work, 'built');
        try {
          assembleSource(repo.id, join(tree, top), built, { repo: repo.repo, commit: latest.commit, date: latest.date });
          const { skills, broken } = checkSource(repo.id, built);
          installSource(repo.id, built);
          this.log.log(`${repo.id} updated to ${latest.commit.slice(0, 12)}: ${skills} skills${broken.length ? `, ${broken.length} left out as unreadable (${broken.slice(0, 5).join(', ')})` : ''}`);
        } catch (e) {
          throw badRequest('NOT_A_LIBRARY', `What was downloaded cannot be used as skills: ${e instanceof Error ? e.message : String(e)}. The skills in use are unchanged.`);
        }
        this.bus.emit('skills.updated', { orgId: currentOrgId(), actor: currentActor(), scope: 'library', source: repo.id, commit: latest.commit });
        // The skills on the server are copies: they follow the library. A server that cannot be reached now gets them at the next change.
        await this.settings.again().catch((e: unknown) => this.log.warn(`the skills on the server were not renewed: ${e instanceof Error ? e.message : String(e)}`));
      }
      return await this.upstream.state();
    } finally {
      this.busy.delete(repo.id);
      await rm(work, { recursive: true, force: true }).catch(() => undefined);
    }
  }
}
