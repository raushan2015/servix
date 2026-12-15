// Author: RAUSHAN KUMAR CHAUDHARY
import { spawn } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { dockerCommand, dockerCommandOk } from './docker-inspect.js';

const DIGEST_RE = /^sha256:[a-f0-9]{64}$/;

export interface ImagePreparationPolicy {
  allowImagePull: boolean;
  approvedRegistries: string[];
  approvedImagePatterns: string[];
  maxImageCacheBytes: number;
  maxConcurrentImagePulls: number;
}

export const DEFAULT_IMAGE_PREP_POLICY: ImagePreparationPolicy = {
  allowImagePull: false,
  approvedRegistries: [],
  approvedImagePatterns: [],
  maxImageCacheBytes: 4 * 1024 ** 3,
  maxConcurrentImagePulls: 1,
};

export interface ImagePullStatus {
  imageRef: string;
  repository: string;
  digest: string;
  state: 'pulling' | 'verifying' | 'ready' | 'failed' | 'cancelled';
  source: 'preloaded' | 'pulled';
  bytesDownloaded: number;
  sizeBytes: number | null;
  startedAt: string;
  completedAt: string | null;
  error: string | null;
  waiters: number;
}

interface CachedPulledImageRecord {
  imageRef: string;
  imageId: string;
  sizeBytes: number;
  pulledAt: number;
  lastUsedAt: number;
}

export function extractRegistryAndRepo(repository: string): { registry: string; repoPath: string } {
  const parts = repository.split('/');
  const first = parts[0] ?? '';
  if (parts.length > 1 && (first.includes('.') || first.includes(':') || first === 'localhost')) {
    return { registry: first.toLowerCase(), repoPath: parts.slice(1).join('/') };
  }
  return { registry: 'docker.io', repoPath: repository };
}

function matchesPattern(repository: string, pattern: string): boolean {
  const normalized = pattern.trim();
  if (!normalized) return false;
  if (normalized.endsWith('*')) {
    return repository.startsWith(normalized.slice(0, -1));
  }
  const { repoPath } = extractRegistryAndRepo(repository);
  return repository === normalized || repoPath === normalized || `library/${repoPath}` === normalized;
}

/**
 * Policy-controlled Docker execution environment preparer.
 * Validates preloaded digest matches, honors allowlists & pull prohibitions,
 * deduplicates concurrent pulls, bounds disk cache, and supports cancellation.
 */
export class DockerImagePreparer {
  private policy: ImagePreparationPolicy = { ...DEFAULT_IMAGE_PREP_POLICY };
  private readonly inFlight = new Map<string, { promise: Promise<{ localId: string; source: 'preloaded' | 'pulled' }>; status: ImagePullStatus; abort: AbortController; allocIds: Set<string> }>();
  private readonly recentPulls: ImagePullStatus[] = [];
  private cacheRecords: CachedPulledImageRecord[] = [];
  private activePullCount = 0;
  private readonly cacheMetaPath: string;

  constructor(stateDir: string) {
    this.cacheMetaPath = join(stateDir, 'compute-image-cache.json');
  }

  async init(): Promise<void> {
    try {
      const raw = await readFile(this.cacheMetaPath, 'utf8');
      const parsed = JSON.parse(raw) as CachedPulledImageRecord[];
      if (Array.isArray(parsed)) this.cacheRecords = parsed;
    } catch {
      // Fresh state
    }
  }

  updatePolicy(next: Partial<ImagePreparationPolicy>): void {
    this.policy = {
      ...this.policy,
      ...next,
      approvedRegistries: (next.approvedRegistries ?? this.policy.approvedRegistries).map((r) => r.trim().toLowerCase()).filter(Boolean),
      approvedImagePatterns: (next.approvedImagePatterns ?? this.policy.approvedImagePatterns).map((p) => p.trim()).filter(Boolean),
    };
  }

  getPolicy(): ImagePreparationPolicy {
    return { ...this.policy };
  }

  listStatuses(): ImagePullStatus[] {
    const active = [...this.inFlight.values()].map((v) => ({ ...v.status }));
    return [...active, ...this.recentPulls].slice(0, 32);
  }

  async inspectLocalImage(imageRef: string, expectedDigest: string): Promise<{ localId: string; sizeBytes: number; matched: boolean } | null> {
    const res = await dockerCommand(['image', 'inspect', '--format', '{{.Id}}|{{json .RepoDigests}}|{{.Size}}', imageRef], 6_000).catch(() => null);
    if (res?.code === 1 && /No such (image|object):/i.test(res.err)) return null;
    const unavailable = new Error('IMAGE_INSPECTION_UNAVAILABLE: Cannot verify the local Docker image');
    if (!res || res.code !== 0) throw unavailable;
    const [localId, raw, size, extra] = res.out.trim().split('|');
    if (!localId || !DIGEST_RE.test(localId) || !raw || !size || extra !== undefined) throw unavailable;
    let repoDigests: unknown;
    try {
      repoDigests = JSON.parse(raw) ?? [];
    } catch {
      throw unavailable;
    }
    const sizeBytes = Number(size);
    if (!Array.isArray(repoDigests) || repoDigests.some((rd) => typeof rd !== 'string') ||
        !Number.isSafeInteger(sizeBytes) || sizeBytes < 0) throw unavailable;
    const matched = localId === expectedDigest || repoDigests.some((rd) => rd.endsWith(`@${expectedDigest}`));
    return { localId, sizeBytes, matched };
  }

  cancelByAllocation(allocationId: string): boolean {
    let cancelled = false;
    for (const entry of this.inFlight.values()) {
      if (entry.allocIds.has(allocationId)) {
        entry.allocIds.delete(allocationId);
        if (entry.allocIds.size === 0) {
          entry.abort.abort(new Error('Image preparation cancelled'));
          entry.status.state = 'cancelled';
          cancelled = true;
        }
      }
    }
    return cancelled;
  }

  /**
   * Ensure a pinned `repository@sha256:...` image is present and verified locally.
   * Deduplicates concurrent pulls for the same immutable ref.
   */
  async ensureImage(imageRef: string, allocationId: string): Promise<{ localId: string; source: 'preloaded' | 'pulled' }> {
    const [repository, expectedDigest] = imageRef.split('@');
    if (!repository || !expectedDigest || !DIGEST_RE.test(expectedDigest)) {
      throw new Error('Immutable pinned sha256 image reference required');
    }

    const existing =
      (await this.inspectLocalImage(imageRef, expectedDigest)) ??
      (await this.inspectLocalImage(repository, expectedDigest));
    if (existing?.matched) {
      this.touchCacheRecord(imageRef, existing.localId, existing.sizeBytes);
      return { localId: existing.localId, source: 'preloaded' };
    }

    if (!this.policy.allowImagePull) {
      throw new Error('IMAGE_PULL_PROHIBITED: Pinned image is absent locally and automatic image downloads are prohibited by destination policy');
    }

    const { registry } = extractRegistryAndRepo(repository);
    if (!this.policy.approvedRegistries.length || !this.policy.approvedRegistries.includes(registry)) {
      throw new Error(`IMAGE_REGISTRY_DENIED: Registry "${registry}" is not in destination approvedRegistries`);
    }
    if (
      this.policy.approvedImagePatterns.length > 0 &&
      !this.policy.approvedImagePatterns.some((pat) => matchesPattern(repository, pat))
    ) {
      throw new Error(`IMAGE_PATTERN_DENIED: Repository "${repository}" does not match destination approvedImagePatterns`);
    }

    const inflightExisting = this.inFlight.get(imageRef);
    if (inflightExisting) {
      inflightExisting.allocIds.add(allocationId);
      inflightExisting.status.waiters = inflightExisting.allocIds.size;
      return inflightExisting.promise;
    }

    if (this.activePullCount >= this.policy.maxConcurrentImagePulls) {
      throw new Error(`IMAGE_PULL_BUSY: Maximum concurrent image pulls (${this.policy.maxConcurrentImagePulls}) active`);
    }

    const abort = new AbortController();
    const status: ImagePullStatus = {
      imageRef,
      repository,
      digest: expectedDigest,
      state: 'pulling',
      source: 'pulled',
      bytesDownloaded: 0,
      sizeBytes: null,
      startedAt: new Date().toISOString(),
      completedAt: null,
      error: null,
      waiters: 1,
    };
    const allocIds = new Set<string>([allocationId]);

    const promise = (async (): Promise<{ localId: string; source: 'pulled' }> => {
      this.activePullCount += 1;
      try {
        await this.runPull(imageRef, abort.signal, status);
        status.state = 'verifying';
        const inspected = await this.inspectLocalImage(imageRef, expectedDigest);
        if (!inspected || !inspected.matched) {
          await dockerCommand(['image', 'rm', imageRef], 5_000).catch(() => undefined);
          throw new Error('IMAGE_DIGEST_VERIFICATION_FAILED: Pulled image did not verify against expected sha256 digest');
        }
        status.state = 'ready';
        status.sizeBytes = inspected.sizeBytes;
        status.bytesDownloaded = inspected.sizeBytes;
        status.completedAt = new Date().toISOString();
        this.touchCacheRecord(imageRef, inspected.localId, inspected.sizeBytes);
        await this.enforceCacheBudget(imageRef).catch(() => undefined);
        return { localId: inspected.localId, source: 'pulled' };
      } catch (err) {
        status.state = abort.signal.aborted ? 'cancelled' : 'failed';
        status.error = err instanceof Error ? err.message : String(err);
        status.completedAt = new Date().toISOString();
        throw err;
      } finally {
        this.activePullCount = Math.max(0, this.activePullCount - 1);
        this.inFlight.delete(imageRef);
        this.recentPulls.unshift({ ...status });
        if (this.recentPulls.length > 32) this.recentPulls.length = 32;
      }
    })();

    this.inFlight.set(imageRef, { promise, status, abort, allocIds });
    return promise;
  }

  private runPull(imageRef: string, signal: AbortSignal, status: ImagePullStatus): Promise<void> {
    return new Promise((resolve, reject) => {
      const child = spawn('docker', ['pull', imageRef], {
        stdio: ['ignore', 'pipe', 'pipe'],
        env: { PATH: process.env.PATH },
      });
      let errBuf = '';
      const timer = setTimeout(() => {
        child.kill('SIGKILL');
        reject(new Error('IMAGE_PULL_TIMEOUT: Docker image pull exceeded time limit'));
      }, 180_000);
      timer.unref();

      const onAbort = () => {
        child.kill('SIGKILL');
        reject(new Error('IMAGE_PULL_CANCELLED: Image preparation aborted'));
      };
      signal.addEventListener('abort', onAbort, { once: true });

      child.stdout?.on('data', (chunk: Buffer) => {
        // Track rough progress pulse from Docker daemon pull output without buffering unbounded logs
        status.bytesDownloaded += chunk.length;
      });
      child.stderr?.on('data', (chunk: Buffer) => {
        errBuf = (errBuf + chunk.toString('utf8')).slice(-1024);
      });
      child.once('error', (err) => {
        clearTimeout(timer);
        signal.removeEventListener('abort', onAbort);
        reject(err);
      });
      child.once('close', (code) => {
        clearTimeout(timer);
        signal.removeEventListener('abort', onAbort);
        if (code === 0) resolve();
        else reject(new Error(`Docker pull failed (${code}): ${errBuf.trim() || 'registry error'}`));
      });
    });
  }

  private touchCacheRecord(imageRef: string, imageId: string, sizeBytes: number): void {
    const now = Date.now();
    const existing = this.cacheRecords.find((r) => r.imageRef === imageRef);
    if (existing) {
      existing.lastUsedAt = now;
      existing.imageId = imageId;
      existing.sizeBytes = sizeBytes;
    } else {
      this.cacheRecords.push({ imageRef, imageId, sizeBytes, pulledAt: now, lastUsedAt: now });
    }
    void this.saveCacheMeta();
  }

  private async enforceCacheBudget(preserveRef: string): Promise<void> {
    let total = this.cacheRecords.reduce((s, r) => s + r.sizeBytes, 0);
    if (total <= this.policy.maxImageCacheBytes) return;
    const sorted = [...this.cacheRecords].sort((a, b) => a.lastUsedAt - b.lastUsedAt);
    for (const rec of sorted) {
      if (total <= this.policy.maxImageCacheBytes) break;
      if (rec.imageRef === preserveRef) continue;
      // Only remove if no active/stopped containers use it (docker image rm fails safely without -f!)
      const res = await dockerCommand(['image', 'rm', rec.imageRef], 8_000).catch(() => ({ code: 1, out: '', err: '' }));
      if (res.code === 0) {
        total = Math.max(0, total - rec.sizeBytes);
        this.cacheRecords = this.cacheRecords.filter((r) => r.imageRef !== rec.imageRef);
      }
    }
    await this.saveCacheMeta();
  }

  private async saveCacheMeta(): Promise<void> {
    try {
      await mkdir(dirname(this.cacheMetaPath), { recursive: true });
      await writeFile(this.cacheMetaPath, JSON.stringify(this.cacheRecords.slice(-128), null, 2));
    } catch {
      // Non-fatal in ephemeral test dirs
    }
  }
}

export async function isImageDigestLocal(imageRef: string): Promise<boolean> {
  try {
    const out = (await dockerCommandOk(['image', 'inspect', '--format', '{{.Id}}', imageRef], 4_000)).trim();
    return DIGEST_RE.test(out);
  } catch {
    return false;
  }
}
