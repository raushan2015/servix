// Author: RAUSHAN KUMAR CHAUDHARY
/** GET /updates — whether GitHub Releases has a newer version of the panel than the one running. */
export interface UpdateStatus {
  /** The version running, e.g. v1.0.262; "dev" for a copy run from source without a tag. */
  current: string;
  /** The newest version on GitHub Releases; null while it could not be asked. */
  latest: string | null;
  /** When the newest version came out. */
  releasedAt: string | null;
  /** The newest version is newer than the one running. */
  available: boolean;
  /** When GitHub Releases last answered; null when it never did since the panel started. */
  checkedAt: string | null;
  /** The panel can install the update itself (it runs next to its server agent). */
  canInstall: boolean;
}

/**
 * GET /updates/install — the update started from the panel (Software Update › Update now), as far as it got.
 * While the panel restarts itself there is no answer for a moment; the page keeps what it knew and asks again.
 */
export interface UpdateInstall {
  state: 'idle' | 'running' | 'done' | 'failed';
  /** 0–100, from the step the update has reached (and how much of the download is in). */
  percent: number;
  /** What it is doing now, in the installer's words; the last line it wrote when it failed. */
  step: string;
  /** The end of what the installer wrote. */
  log: string;
  startedAt: string | null;
  finishedAt: string | null;
}
