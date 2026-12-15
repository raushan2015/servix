// Author: RAUSHAN KUMAR CHAUDHARY
import { execSync } from 'node:child_process';

/** Release version: APP_VERSION (set by deploys), else the latest git tag, else "dev". */
export const APP_VERSION: string = (() => {
  if (process.env.APP_VERSION) return process.env.APP_VERSION;
  try {
    return execSync("git describe --tags --abbrev=0 --match 'v[0-9]*'", { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
  } catch {
    return 'dev';
  }
})();
