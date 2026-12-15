// Author: RAUSHAN KUMAR CHAUDHARY
import type { Routes } from '../../http.js';
import { processDetail, processEnv, processFiles, processSockets } from './detail.js';
import { ProcessSampler } from './sampler.js';
import { renice, signalByName, signalPids } from './signal.js';

/** My Server › Settings › Processes. */
export function processRoutes(): Routes {
  const sampler = new ProcessSampler();
  return {
    'GET /v1/procs': () => sampler.list(),
    'GET /v1/procs/detail': ({ url }) => processDetail(sampler, url.searchParams.get('pid')),
    'GET /v1/procs/env': async ({ url }) => processEnv(url.searchParams.get('pid')),
    'GET /v1/procs/files': async ({ url }) => processFiles(url.searchParams.get('pid')),
    'GET /v1/procs/sockets': async ({ url }) => processSockets(url.searchParams.get('pid')),
    'POST /v1/procs/signal': ({ body }) => signalPids(sampler, body),
    'POST /v1/procs/signal-name': ({ body }) => signalByName(sampler, body),
    'POST /v1/procs/renice': ({ body }) => renice(sampler, body),
  };
}
