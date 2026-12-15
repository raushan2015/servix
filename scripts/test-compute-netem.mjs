#!/usr/bin/env node
// Author: RAUSHAN KUMAR CHAUDHARY
// Live Linux kernel network-namespace + `tc qdisc netem` integration verification
// proving real degraded WAN vs fast LAN measurement drives Servix Compute's
// adaptive network-aware scheduler without hardcoding fake link metrics.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { scoreCandidateNodes } from '../apps/api/dist/modules/compute/scheduler/shared/scheduler-engine.js';

const MiB = 1024 ** 2;
const nsA = `svxna-${process.pid}`;
const nsB = `svxnb-${process.pid}`;
const vA = `svxa${process.pid % 1000}`;
const vB = `svxb${process.pid % 1000}`;

const tmp = mkdtempSync(join(tmpdir(), 'servix-netem-'));
const serverScript = join(tmp, 'srv.mjs');
const clientScript = join(tmp, 'cli.mjs');

writeFileSync(
  serverScript,
  `import { createServer } from 'node:http';
import { randomBytes } from 'node:crypto';
const blob = randomBytes(256 * 1024);
const srv = createServer((req, res) => {
  if (req.url === '/probe') {
    res.writeHead(200, { 'content-type': 'application/octet-stream' });
    res.end(Buffer.alloc(16 * 1024, 0x7a));
    return;
  }
  res.writeHead(200, { 'content-type': 'application/octet-stream' });
  res.end(blob);
});
srv.listen(19876, '10.241.1.2', () => process.stdout.write('READY\\n'));
process.on('SIGTERM', () => srv.close(() => process.exit(0)));
`,
);

writeFileSync(
  clientScript,
  `import { performance } from 'node:perf_hooks';
const rtts = [];
for (let i = 0; i < 4; i++) {
  const t0 = performance.now();
  const r = await fetch('http://10.241.1.2:19876/probe');
  await r.arrayBuffer();
  rtts.push(performance.now() - t0);
}
const b0 = performance.now();
const br = await fetch('http://10.241.1.2:19876/blob');
const buf = Buffer.from(await br.arrayBuffer());
const dtSec = Math.max(0.001, (performance.now() - b0) / 1000);
const avgRtt = rtts.reduce((a, b) => a + b, 0) / rtts.length;
const bps = buf.length / dtSec;
console.log(JSON.stringify({ rttMs: Number(avgRtt.toFixed(2)), throughputBytesPerSec: Math.round(bps), mbps: Number(((bps * 8) / 1e6).toFixed(2)) }));
`,
);

function runIp(args) {
  execFileSync('ip', args, { stdio: 'pipe' });
}

function measureFromNsA() {
  const out = execFileSync('ip', ['netns', 'exec', nsA, process.execPath, clientScript], { encoding: 'utf8' });
  return JSON.parse(out.trim());
}

function evaluateSchedulingWithMeasuredLink(measured) {
  const req = {
    cpuMillicores: 500,
    memoryBytes: 64 * MiB,
    storageBytes: 64 * MiB,
    runtime: 'docker',
    requiredArch: process.arch,
    maxDurationSec: 8,
    priority: 50,
    inputBytes: 4 * MiB,
    outputBytes: 512 * 1024,
    capabilities: ['remotely_executable', 'independently_executable', 'stateless'],
    distributionStrategy: 'offload_single',
    sideEffects: 'none',
    idempotent: true,
    dataLocality: 'any',
    allowedDestinations: [],
    hopCount: 0,
    localQueueDepth: 6,
  };
  const connClass = measured.rttMs < 5 ? 'lan' : 'internet';
  const localCand = {
    resourceSharingEnabled: true,
    mode: 'balanced_execution',
    consumptionEnabled: true,
    allowedProviders: [],
    localOverloaded: true,
    minEstimatedBenefitMs: 250,
    minEstimatedImprovementPct: 10,
    node: {
      installationId: 'local',
      serverName: 'Local',
      isLocal: true,
      connectionState: 'online',
      stale: false,
      contributionEnabled: false,
      protectionState: 'normal',
      enforcementSupported: true,
      inventory: {
        arch: process.arch,
        capabilities: { dockerIsolationSupported: true },
        cpu: { utilizationPct: 92, psiSomeAvg10: 35, effectiveMillicores: 2000 },
        memory: { availableBytes: 1024 * MiB },
      },
      capacity: { eligible: false, eligibleCpuMillicores: 0, eligibleMemoryBytes: 0, eligibleStorageBytes: 0, activeWorkloadsCount: 4 },
    },
  };
  const remoteCand = {
    resourceSharingEnabled: true,
    mode: 'balanced_execution',
    consumptionEnabled: true,
    allowedProviders: [],
    localOverloaded: true,
    minEstimatedBenefitMs: 250,
    minEstimatedImprovementPct: 10,
    networkMetrics: {
      peerId: 'p-netem',
      peerInstallationId: 'peer-netem',
      displayName: 'Remote Kernel NS',
      connectionClass: connClass,
      rttMs: measured.rttMs,
      jitterMs: 2,
      packetLossPct: 0,
      throughputBytesPerSec: measured.throughputBytesPerSec,
      measurementSource: 'measured',
      measuredAt: new Date().toISOString(),
    },
    node: {
      installationId: 'peer-netem',
      serverName: 'Remote Kernel NS',
      isLocal: false,
      connectionState: 'online',
      stale: false,
      contributionEnabled: true,
      protectionState: 'normal',
      enforcementSupported: true,
      inventory: {
        arch: process.arch,
        capabilities: { dockerIsolationSupported: true },
        cpu: { utilizationPct: 10, psiSomeAvg10: 0, effectiveMillicores: 8000 },
        memory: { availableBytes: 8192 * MiB },
      },
      capacity: { eligible: true, eligibleCpuMillicores: 4000, eligibleMemoryBytes: 4096 * MiB, eligibleStorageBytes: 8192 * MiB, activeWorkloadsCount: 0 },
    },
  };
  return scoreCandidateNodes(req, [localCand, remoteCand]);
}

import { spawn } from 'node:child_process';
let srvProc;
try {
  runIp(['netns', 'add', nsA]);
  runIp(['netns', 'add', nsB]);
  runIp(['link', 'add', vA, 'type', 'veth', 'peer', 'name', vB]);
  runIp(['link', 'set', vA, 'netns', nsA]);
  runIp(['link', 'set', vB, 'netns', nsB]);
  runIp(['netns', 'exec', nsA, 'ip', 'addr', 'add', '10.241.1.1/24', 'dev', vA]);
  runIp(['netns', 'exec', nsB, 'ip', 'addr', 'add', '10.241.1.2/24', 'dev', vB]);
  runIp(['netns', 'exec', nsA, 'ip', 'link', 'set', 'lo', 'up']);
  runIp(['netns', 'exec', nsA, 'ip', 'link', 'set', vA, 'up']);
  runIp(['netns', 'exec', nsB, 'ip', 'link', 'set', 'lo', 'up']);
  runIp(['netns', 'exec', nsB, 'ip', 'link', 'set', vB, 'up']);

  srvProc = spawn('ip', ['netns', 'exec', nsB, process.execPath, serverScript], { stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise((resReady, rejReady) => {
    srvProc.stdout.on('data', (d) => {
      if (d.toString().includes('READY')) resReady();
    });
    srvProc.once('exit', (code) => rejReady(new Error(`Server exited early: ${code}`)));
  });

  // 1. Unshaped Fast LAN measurement
  const lanLink = measureFromNsA();
  const lanScore = evaluateSchedulingWithMeasuredLink(lanLink);
  assert.equal(lanScore.selected?.installationId, 'peer-netem', `Expected Fast LAN offload, got: ${JSON.stringify(lanScore)}`);

  // 2. Inject real kernel WAN degradation via tc qdisc netem (85ms one-way delay + 1.5 Mbit rate cap)
  execFileSync('ip', ['netns', 'exec', nsA, 'tc', 'qdisc', 'replace', 'dev', vA, 'root', 'netem', 'delay', '85ms', '10ms', 'rate', '1500kbit']);
  execFileSync('ip', ['netns', 'exec', nsB, 'tc', 'qdisc', 'replace', 'dev', vB, 'root', 'netem', 'delay', '85ms', '10ms', 'rate', '1500kbit']);
  const wanLink = measureFromNsA();
  const wanScore = evaluateSchedulingWithMeasuredLink(wanLink);
  const wanPeer = wanScore.all.find((c) => c.installationId === 'peer-netem');
  assert.equal(wanScore.selected?.installationId, 'local', `Expected Slow WAN to select local, got: ${JSON.stringify(wanScore)}`);
  assert.ok(wanPeer && !wanPeer.eligible);

  // 3. Remove tc qdisc netem -> recovers back to fast LAN offloading
  execFileSync('ip', ['netns', 'exec', nsA, 'tc', 'qdisc', 'del', 'dev', vA, 'root']);
  execFileSync('ip', ['netns', 'exec', nsB, 'tc', 'qdisc', 'del', 'dev', vB, 'root']);
  const recoveredLink = measureFromNsA();
  const recoveredScore = evaluateSchedulingWithMeasuredLink(recoveredLink);
  assert.equal(recoveredScore.selected?.installationId, 'peer-netem');

  console.log(JSON.stringify({
    fastLan: { measured: lanLink, offloaded: true, estRemoteMs: lanScore.selected.estimatedRemoteCompletionMs, estLocalMs: lanScore.selected.estimatedLocalCompletionMs },
    degradedWanNetem: { measured: wanLink, offloaded: false, reason: wanPeer.rejectionReason },
    recoveredLan: { measured: recoveredLink, offloaded: true, estRemoteMs: recoveredScore.selected.estimatedRemoteCompletionMs },
  }, null, 2));
} finally {
  try { srvProc?.kill('SIGTERM'); } catch { /* ignore */ }
  try { runIp(['netns', 'del', nsA]); } catch { /* ignore */ }
  try { runIp(['netns', 'del', nsB]); } catch { /* ignore */ }
  rmSync(tmp, { recursive: true, force: true });
}
