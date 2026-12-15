#!/usr/bin/env node
// Author: RAUSHAN KUMAR CHAUDHARY
/**
 * SERVIX COMPUTE — Real 3-VM Full Servix Multi-Kernel Integration Validation (Scenario I)
 *
 * Boots THREE independent Ubuntu 26.04 QEMU/KVM virtual machines from read-only COW
 * overlays backed by /var/lib/libvirt/images/ubuntu-26.04.qcow2.
 * Each VM runs on its own Linux kernel with:
 *   - Independent systemd cgroups v2 hierarchy (cpu, memory, io, pids) & Delegate=yes
 *   - Independent PostgreSQL 18 cluster & Redis instance
 *   - Independent Servix Host Agent & Servix NestJS API (mounted read-only from host via virtio-9p)
 *   - Private Layer-2 virtual LAN (10.77.0.11, 10.77.0.12, 10.77.0.13) via QEMU socket mcast
 *
 * Proves:
 *   1. Host kernel + VM-A kernel + VM-B kernel + VM-C kernel have 4 distinct /proc/sys/kernel/random/boot_id values.
 *   2. Real Servix Connect pairing & mutual peer trust operate across separate VM kernels over L2 IP.
 *   3. Real cgroups v2 enforcement & policy sync succeed on each independent guest kernel.
 *   4. Real distributed workload execution & scientific/dataset partitioning run across VMs with verified outputs.
 *   5. Reciprocal assistance (VM-B receiving compute help from VM-A & VM-C) works symmetrically with no master/worker hierarchy.
 */
import { execFile, spawn } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { access, copyFile, mkdir, mkdtemp, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { promisify } from 'node:util';

const execAsync = promisify(execFile);

const REPO_ROOT = resolve(import.meta.dirname, '..');
const BASE_IMAGE = process.env.SERVIX_FULL_VM_BASE_IMAGE ?? '/var/lib/libvirt/images/ubuntu-26.04.qcow2';
const NODE_DIR = '/usr/local/lib/nodejs/node-v24.22.2-linux-x64';
const OWNER_PASS = 'ServixMultiVm#2026!';

function freePort() {
  return new Promise((resolvePort, reject) => {
    const srv = createServer();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      srv.close(() => resolvePort(port));
    });
  });
}

class VmHttpClient {
  cookie = '';
  constructor(baseUrl) {
    this.baseUrl = baseUrl;
  }

  async req(method, path, body, extraHeaders = {}, timeoutMs = 120_000) {
    let res;
    try {
      res = await fetch(`${this.baseUrl}${path}`, {
        method,
        headers: {
          origin: 'http://localhost:3210',
          ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
          ...(this.cookie ? { cookie: this.cookie } : {}),
          ...extraHeaders,
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (err) {
      throw new Error(`${method} ${this.baseUrl}${path} timed out/failed (${timeoutMs}ms): ${err instanceof Error ? err.message : String(err)}`);
    }
    const jar = new Map(this.cookie ? this.cookie.split('; ').map((c) => [c.slice(0, c.indexOf('=')), c]) : []);
    for (const c of res.headers.getSetCookie()) {
      const pair = c.split(';')[0];
      const name = pair.slice(0, pair.indexOf('='));
      if (/max-age=0|expires=thu, 01 jan 1970/i.test(c) || pair.endsWith('=')) jar.delete(name);
      else jar.set(name, pair);
    }
    this.cookie = [...jar.values()].join('; ');
    const text = await res.text();
    const isJson = res.headers.get('content-type')?.includes('json');
    return {
      status: res.status,
      headers: Object.fromEntries(res.headers.entries()),
      body: text ? (isJson ? JSON.parse(text) : text) : undefined,
    };
  }

  get = (p, timeoutMs) => this.req('GET', `/api/v1${p}`, undefined, {}, timeoutMs);
  post = (p, b, timeoutMs) => this.req('POST', `/api/v1${p}`, b ?? {}, {}, timeoutMs);
  put = (p, b, timeoutMs) => this.req('PUT', `/api/v1${p}`, b ?? {}, {}, timeoutMs);
  patch = (p, b, timeoutMs) => this.req('PATCH', `/api/v1${p}`, b ?? {}, {}, timeoutMs);
  rawGet = (fullPath) => this.req('GET', fullPath);
}

async function buildConcatenatedSchemaSql() {
  const migDir = join(REPO_ROOT, 'packages/database/prisma/migrations');
  const entries = (await readdir(migDir, { withFileTypes: true }))
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort();
  const chunks = [];
  for (const name of entries) {
    const sqlPath = join(migDir, name, 'migration.sql');
    const content = await readFile(sqlPath, 'utf8').catch(() => '');
    if (content) chunks.push(`-- Migration: ${name}\n${content}\n`);
  }
  return chunks.join('\n');
}

function buildGuestSeedScript() {
  return `
import { createRequire } from 'node:module';
import { randomUUID } from 'node:crypto';

const require = createRequire('/opt/servix/apps/api/package.json');
const { createPrismaClient } = await import('/opt/servix/packages/database/dist/index.js');
const { hashPassword } = await import('/opt/servix/apps/api/node_modules/better-auth/dist/crypto/index.mjs');

const [dbUrl, orgName, email, password] = process.argv.slice(2);
const prisma = createPrismaClient(dbUrl);
try {
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    const mem = await prisma.member.findFirst({ where: { userId: existing.id } });
    console.log(JSON.stringify({ userId: existing.id, orgId: mem?.organizationId ?? null }));
    process.exit(0);
  }
  const orgId = randomUUID();
  const userId = randomUUID();
  await prisma.organization.create({
    data: { id: orgId, name: orgName, slug: 'vm-' + orgId.slice(0, 8), hostOwner: true, kind: 'company' },
  });
  const pwHash = await hashPassword(password);
  await prisma.user.create({
    data: { id: userId, name: orgName, email, emailVerified: true },
  });
  await prisma.account.create({
    data: { id: randomUUID(), userId, accountId: userId, providerId: 'credential', password: pwHash },
  });
  await prisma.member.create({
    data: {
      id: randomUUID(),
      organizationId: orgId,
      userId,
      role: 'owner',
      areas: ['docker', 'vms', 'files', 'storage', 'smb', 'settings'],
    },
  });
  console.log(JSON.stringify({ userId, orgId }));
} finally {
  await prisma.$disconnect();
}
`;
}

async function prepareVmOverlay(workDir, cfgDir, spec, mcastPort) {
  const overlayPath = join(workDir, `${spec.name}.qcow2`);
  await execAsync('qemu-img', ['create', '-f', 'qcow2', '-F', 'qcow2', '-b', BASE_IMAGE, overlayPath]);

  const bootSh = `#!/bin/bash
set -euo pipefail
exec > >(tee -a /var/log/servix-vm-boot.log /dev/console) 2>&1
echo "[servix-vm-boot] starting node=${spec.name} ip=${spec.lanIp}"

modprobe 9p 2>/dev/null || true
modprobe 9pnet 2>/dev/null || true
modprobe 9pnet_virtio 2>/dev/null || true
modprobe overlay 2>/dev/null || true
modprobe br_netfilter 2>/dev/null || true
modprobe nf_nat 2>/dev/null || true
modprobe xt_nat 2>/dev/null || true
modprobe iptable_nat 2>/dev/null || true

mkdir -p /opt/servix /opt/node /opt/vmcfg /run/servix /var/lib/servix/compute /var/lib/servix-host-agent /var/lib/servix/stacks
chmod 0755 /var/lib/servix /var/lib/servix/compute
mountpoint -q /opt/servix || mount -t 9p -o trans=virtio,version=9p2000.L,ro,cache=loose,msize=1048576 servix /opt/servix
mountpoint -q /opt/node   || mount -t 9p -o trans=virtio,version=9p2000.L,ro,cache=loose,msize=1048576 nodebin /opt/node
mountpoint -q /opt/vmcfg  || mount -t 9p -o trans=virtio,version=9p2000.L,ro,cache=loose,msize=1048576 vmcfg /opt/vmcfg
systemctl stop techshan-api techshan-web techshan-worker unattended-upgrades apt-daily.timer apt-daily-upgrade.timer apt-daily.service apt-daily-upgrade.service snapd.service snapd.socket packagekit.service 2>/dev/null || true

export PATH="/opt/node/bin:/usr/local/bin:\$PATH"

# Provision isolated Docker + containerd inside guest kernel and preload verified runner image
ln -sf /opt/vmcfg/dockerbin/* /usr/local/bin/
mkdir -p /etc/docker
cat > /etc/docker/daemon.json <<'DEOF'
{
  "exec-opts": ["native.cgroupdriver=systemd"]
}
DEOF
if ! docker info >/dev/null 2>&1; then
  nohup /usr/local/bin/containerd >/var/log/servix-containerd.log 2>&1 &
  sleep 2
  nohup /usr/local/bin/dockerd --containerd=/run/containerd/containerd.sock --host=unix:///var/run/docker.sock >/var/log/servix-dockerd.log 2>&1 &
  for _ in \$(seq 1 40); do
    docker info >/dev/null 2>&1 && break
    sleep 0.5
  done
  docker load -i /opt/vmcfg/runner-image.tar >/var/log/servix-docker-load.log 2>&1 || true
fi

# Configure isolated Layer-2 peer interface by MAC
for ifdir in /sys/class/net/*; do
  if [ "\$(cat "\$ifdir/address" 2>/dev/null || true)" = "${spec.mac}" ]; then
    IFACE="\$(basename "\$ifdir")"
    ip link set dev "\$IFACE" up
    ip addr flush dev "\$IFACE" 2>/dev/null || true
    ip addr add "${spec.lanIp}/24" dev "\$IFACE"
  fi
done
ufw disable 2>/dev/null || true

# Start dedicated local Redis (:16379) and PostgreSQL 18 on this VM kernel
redis-server --bind 127.0.0.1 --port 16379 --save "" --appendonly no --daemonize yes --dir /tmp
pg_ctlcluster 18 main status >/dev/null 2>&1 || pg_ctlcluster 18 main start

su - postgres -c "psql -tc \\"SELECT 1 FROM pg_roles WHERE rolname='servix'\\" | grep -q 1 || psql -c \\"CREATE ROLE servix WITH LOGIN SUPERUSER PASSWORD 'servix';\\""
su - postgres -c "psql -tc \\"SELECT 1 FROM pg_database WHERE datname='servix'\\" | grep -q 1 || psql -c \\"CREATE DATABASE servix OWNER servix;\\""
PGPASSWORD=servix psql -h 127.0.0.1 -U servix -d servix -q -v ON_ERROR_STOP=0 -f /opt/vmcfg/schema.sql >/tmp/schema.log 2>&1 || true

/opt/node/bin/node /opt/vmcfg/seed.mjs "postgresql://servix:servix@127.0.0.1:5432/servix" "${spec.displayName}" "${spec.email}" "${OWNER_PASS}"

cat > /etc/systemd/system/servix-agent.service <<'EOF'
[Unit]
Description=Servix Host Agent (${spec.name})
After=network-online.target

[Service]
Type=simple
Delegate=yes
Environment=PATH=/opt/node/bin:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
Environment=HOST_ROOT=/
Environment=LIBVIRT_URI=qemu:///system
Environment=HOST_AGENT_SOCKET=/run/servix/host-agent.sock
Environment=HOST_AGENT_STATE=/var/lib/servix-host-agent
Environment=HOST_AGENT_TOKEN=servix-vm-agent-token-0001-${spec.tag}
Environment=HOST_STACKS_DIR=/var/lib/servix/stacks
Environment=HOST_FILES_ROOTS=/var/lib/servix,/tmp
StandardOutput=append:/var/log/servix-host-agent.log
StandardError=append:/var/log/servix-host-agent.log
ExecStart=/opt/node/bin/node /opt/servix/apps/host-agent/dist/main.js
Restart=on-failure

[Install]
WantedBy=multi-user.target
EOF

cat > /etc/systemd/system/servix-api.service <<'EOF'
[Unit]
Description=Servix API (${spec.name})
After=servix-agent.service

[Service]
Type=simple
WorkingDirectory=/opt/servix/apps/api
Environment=PATH=/opt/node/bin:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
Environment=NODE_ENV=production
Environment=LOG_LEVEL=warn
Environment=API_PORT=3100
Environment=API_HOST=0.0.0.0
Environment=DATABASE_URL=postgresql://servix:servix@127.0.0.1:5432/servix
Environment=REDIS_URL=redis://127.0.0.1:16379/0
Environment=BETTER_AUTH_SECRET=servix-vm-auth-secret-${spec.tag}-0123456789abcdef
Environment=BETTER_AUTH_URL=http://${spec.lanIp}:3100
Environment=WEB_URL=http://${spec.lanIp}:3100
Environment=PUBLIC_URL=http://${spec.lanIp}:3100
Environment=TRUSTED_ORIGINS=http://localhost:3210
Environment=WEB_PORT=3100
Environment=HOST_AGENT_SOCKET=/run/servix/host-agent.sock
Environment=HOST_AGENT_TOKEN=servix-vm-agent-token-0001-${spec.tag}
Environment=SERVIX_CONNECT_ADVERTISED_URLS=http://${spec.lanIp}:3100
Environment=SERVIX_SKILLS_DIR=/nonexistent/servix-skills
Environment=API_RATE_LIMIT_PER_MIN=100000
StandardOutput=append:/var/log/servix-api.log
StandardError=append:/var/log/servix-api.log
ExecStart=/opt/node/bin/node /opt/servix/apps/api/dist/main.js
Restart=on-failure

[Install]
WantedBy=multi-user.target
EOF

systemctl daemon-reload
systemctl start servix-agent.service
systemctl start servix-api.service

# Expose VM kernel boot_id proof & service debug via shared /opt/vmcfg/probe.cjs on :3199
nohup /opt/node/bin/node /opt/vmcfg/probe.cjs >/var/log/servix-probe.log 2>&1 &
sleep 12
if ! curl -fsS http://127.0.0.1:3100/api/v1/health >/dev/null 2>&1; then
  echo "=== servix-host-agent.log ==="
  tail -n 30 /var/log/servix-host-agent.log 2>/dev/null || true
  echo "=== servix-api.log ==="
  tail -n 30 /var/log/servix-api.log 2>/dev/null || true
fi
echo "[servix-vm-boot] services launched cleanly"
`;

  const serviceUnit = `[Unit]
Description=Bootstrap Real Servix Node inside VM
After=network-online.target
Wants=network-online.target

[Service]
Type=oneshot
RemainAfterExit=yes
ExecStart=/usr/local/sbin/servix-vm-boot.sh

[Install]
WantedBy=multi-user.target
`;

  const bootLocal = join(workDir, `${spec.name}-boot.sh`);
  const unitLocal = join(workDir, `${spec.name}.service`);
  await writeFile(bootLocal, bootSh, { mode: 0o755 });
  await writeFile(unitLocal, serviceUnit, { mode: 0o644 });

  await new Promise((resolveGf, rejectGf) => {
    const gf = spawn('guestfish', ['-a', overlayPath, '-i'], { stdio: ['pipe', 'pipe', 'pipe'] });
    let errBuf = '';
    gf.stderr.on('data', (d) => { errBuf += d.toString(); });
    gf.on('exit', (code) => {
      if (code === 0) resolveGf();
      else rejectGf(new Error(`guestfish failed (${code}): ${errBuf}`));
    });
    gf.stdin.end([
      `write /etc/hostname "${spec.name}\\n"`,
      `upload ${bootLocal} /usr/local/sbin/servix-vm-boot.sh`,
      `chmod 0755 /usr/local/sbin/servix-vm-boot.sh`,
      `upload ${unitLocal} /etc/systemd/system/servix-vm-boot.service`,
      `ln-sf /etc/systemd/system/servix-vm-boot.service /etc/systemd/system/multi-user.target.wants/servix-vm-boot.service`,
      `exit`,
    ].join('\n') + '\n');
  });

  const serialLog = join(workDir, `${spec.name}-serial.log`);
  const proc = spawn('qemu-system-x86_64', [
    '-enable-kvm',
    '-machine', 'pc-q35-10.2,accel=kvm',
    '-cpu', 'host',
    '-smp', String(spec.smp),
    '-m', String(spec.memoryMb),
    '-drive', `file=${overlayPath},if=virtio,format=qcow2`,
    '-netdev', `user,id=net0,hostfwd=tcp:127.0.0.1:${spec.apiPort}-:3100,hostfwd=tcp:127.0.0.1:${spec.probePort}-:3199`,
    '-device', 'virtio-net-pci,netdev=net0',
    '-netdev', `socket,id=lan0,mcast=230.0.0.1:${mcastPort}`,
    '-device', `virtio-net-pci,netdev=lan0,mac=${spec.mac}`,
    '-virtfs', `local,path=${REPO_ROOT},mount_tag=servix,security_model=none,readonly=on`,
    '-virtfs', `local,path=${NODE_DIR},mount_tag=nodebin,security_model=none,readonly=on`,
    '-virtfs', `local,path=${cfgDir},mount_tag=vmcfg,security_model=none,readonly=on`,
    '-display', 'none',
    '-serial', `file:${serialLog}`,
  ], { stdio: 'ignore' });

  return { ...spec, proc, overlayPath, serialLog };
}

async function waitForServixVm(vm, timeoutMs = 300_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`http://127.0.0.1:${vm.apiPort}/api/v1/health`, { signal: AbortSignal.timeout(2_500) });
      if (res.ok) return;
    } catch {
      // Booting
    }
    await new Promise((r) => setTimeout(r, 1_500));
  }
  const dbg = await fetch(`http://127.0.0.1:${vm.probePort}/debug`, { signal: AbortSignal.timeout(3_000) }).then((r) => r.text()).catch(() => '(no probe)');
  const tail = await readFile(vm.serialLog, 'utf8').catch(() => '(no serial log)');
  throw new Error(`Servix VM ${vm.name} did not expose :3100 within ${timeoutMs}ms. Probe=${dbg}\nSerial tail:\n${tail.slice(-1500)}`);
}

async function signInVm(vm) {
  const client = new VmHttpClient(`http://127.0.0.1:${vm.apiPort}`);
  const r = await client.req('POST', '/api/auth/sign-in/email', { email: vm.email, password: OWNER_PASS });
  if (r.status !== 200) throw new Error(`VM ${vm.name} sign-in failed (${r.status}): ${JSON.stringify(r.body)}`);
  const step = await client.post('/me/step-up', { password: OWNER_PASS });
  if (step.status !== 200) throw new Error(`VM ${vm.name} step-up failed (${step.status}): ${JSON.stringify(step.body)}`);
  const me = await client.get('/me');
  const ident = await client.get('/connect/identity');
  const inv = await client.get('/compute/inventory');
  return {
    vm,
    client,
    userId: me.body?.user?.id ?? me.body?.id,
    installationId: ident.body.installationId,
    fingerprint: ident.body.fingerprint,
    inventory: inv.body,
  };
}

async function pairVms(src, dst, scopes) {
  const addr = `http://${dst.vm.lanIp}:3100`;
  const codeRes = await dst.client.post('/connect/pairing-code', { ttlMinutes: 10 });
  if (![200, 201].includes(codeRes.status) || !codeRes.body?.code) {
    throw new Error(`Pairing code on ${dst.vm.name} failed (${codeRes.status}): ${JSON.stringify(codeRes.body)}`);
  }
  const reqRes = await src.client.post('/connect/requests', {
    address: addr,
    expectedFingerprint: dst.fingerprint,
    authMethod: 'pairing_code',
    pairingCode: codeRes.body.code,
    requestedScopes: scopes,
  });
  if (![200, 201].includes(reqRes.status)) {
    throw new Error(`Pair request ${src.vm.name} -> ${dst.vm.name} failed (${reqRes.status}): ${JSON.stringify(reqRes.body)}`);
  }

  let incoming;
  let lastRequestsBody;
  for (let i = 0; i < 30; i++) {
    const list = await dst.client.get('/connect/requests');
    lastRequestsBody = list.body;
    const arr = Array.isArray(list.body) ? list.body : (list.body?.incoming ?? []);
    incoming = arr.find((x) => x.direction === 'incoming' && x.peerInstallationId === src.installationId && x.status === 'pending_approval');
    if (incoming) break;
    await new Promise((r) => setTimeout(r, 300));
  }
  if (!incoming) throw new Error(`Incoming pair request from ${src.vm.name} never appeared on ${dst.vm.name}; requests=${JSON.stringify(lastRequestsBody)}`);

  const acc = await dst.client.post(`/connect/requests/${incoming.id}/accept`, {
    grantedScopes: scopes,
    delegatedUserId: dst.userId,
  });
  if (![200, 201].includes(acc.status)) throw new Error(`Accept failed: ${JSON.stringify(acc.body)}`);

  let peerOnSrc;
  for (let i = 0; i < 30; i++) {
    await src.client.get('/connect/requests');
    const peers = await src.client.get('/connect/peers');
    const pArr = Array.isArray(peers.body) ? peers.body : [];
    peerOnSrc = pArr.find((x) => x.peerInstallationId === dst.installationId && x.trustStatus === 'trusted');
    if (peerOnSrc) break;
    await new Promise((r) => setTimeout(r, 300));
  }
  if (!peerOnSrc) throw new Error(`Trusted peer ${dst.vm.name} not visible on ${src.vm.name}`);

  await src.client.patch(`/connect/peers/${peerOnSrc.id}`, {
    delegatedUserId: src.userId,
    inboundPermissions: scopes,
  });
  await dst.client.patch(`/connect/peers/${acc.body.id}`, {
    delegatedUserId: dst.userId,
    inboundPermissions: scopes,
  });
  await dst.client.post(`/connect/peers/${acc.body.id}/reconnect`, {});
  return { peerOnSrc, peerOnDst: acc.body };
}

async function main() {
  await stat('/dev/kvm');
  await access(BASE_IMAGE);
  const hostBootId = (await readFile('/proc/sys/kernel/random/boot_id', 'utf8')).trim();

  const workDir = await mkdtemp(join(tmpdir(), 'servix-full-multivm-'));
  const cfgDir = join(workDir, 'vmcfg');
  await mkdir(cfgDir, { recursive: true, mode: 0o755 });
  await writeFile(join(cfgDir, 'schema.sql'), await buildConcatenatedSchemaSql(), 'utf8');
  await writeFile(join(cfgDir, 'seed.mjs'), buildGuestSeedScript(), 'utf8');

  // Stage Docker engine binaries & pinned servix/compute-runner:v1 tarball for real isolated containers on every VM kernel
  const dockerBinDir = join(cfgDir, 'dockerbin');
  await mkdir(dockerBinDir, { recursive: true, mode: 0o755 });
  for (const bin of ['docker', 'dockerd', 'containerd', 'containerd-shim-runc-v2', 'runc', 'docker-proxy']) {
    await copyFile(`/usr/bin/${bin}`, join(dockerBinDir, bin));
  }
  const { stdout: runnerDigestRaw } = await execAsync('docker', ['image', 'inspect', 'servix/compute-runner:v1', '--format', '{{.Id}}']);
  const runnerDigest = runnerDigestRaw.trim();
  if (!/^sha256:[0-9a-f]{64}$/.test(runnerDigest)) {
    throw new Error(`Expected built servix/compute-runner:v1 digest on host, got: ${runnerDigest}`);
  }
  const { stdout: nodeDigestRaw } = await execAsync('docker', ['image', 'inspect', 'node:24-alpine', '--format', '{{.Id}}']);
  const nodeDigest = nodeDigestRaw.trim();
  if (!/^sha256:[0-9a-f]{64}$/.test(nodeDigest)) {
    throw new Error(`Expected node:24-alpine digest on host, got: ${nodeDigest}`);
  }
  await execAsync('docker', ['save', '-o', join(cfgDir, 'runner-image.tar'), 'servix/compute-runner:v1', 'node:24-alpine']);

  await writeFile(
    join(cfgDir, 'probe.cjs'),
    `const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const { execSync } = require('node:child_process');
http.createServer((req, res) => {
  res.writeHead(200, { 'content-type': 'application/json' });
  if (req.url === '/debug') {
    const readTail = (p) => (fs.existsSync(p) ? fs.readFileSync(p, 'utf8').slice(-2500) : '(missing)');
    let procs = '';
    try { procs = execSync('ps -eo pid,stat,cmd | grep -E "servix|node|docker"', { encoding: 'utf8' }); } catch {}
    return res.end(JSON.stringify({ apiLog: readTail('/var/log/servix-api.log'), agentLog: readTail('/var/log/servix-host-agent.log'), dockerLog: readTail('/var/log/servix-dockerd.log'), procs }));
  }
  if (req.url === '/docker-state') {
    let psAll = '';
    let images = '';
    let cgroupDriver = '';
    try { psAll = execSync('/usr/local/bin/docker ps -a --format "{{.Names}}|{{.State}}"', { encoding: 'utf8' }).trim(); } catch {}
    try { images = execSync('/usr/local/bin/docker images --format "{{.Repository}}:{{.Tag}}|{{.ID}}"', { encoding: 'utf8' }).trim(); } catch {}
    try { cgroupDriver = execSync('/usr/local/bin/docker info --format "{{.CgroupDriver}}"', { encoding: 'utf8' }).trim(); } catch {}
    return res.end(JSON.stringify({ psAll: psAll ? psAll.split('\\n') : [], images: images ? images.split('\\n') : [], cgroupDriver }));
  }
  res.end(JSON.stringify({
    hostname: os.hostname(),
    kernel: os.release(),
    bootId: fs.readFileSync('/proc/sys/kernel/random/boot_id', 'utf8').trim(),
    controllers: fs.existsSync('/sys/fs/cgroup/cgroup.controllers') ? fs.readFileSync('/sys/fs/cgroup/cgroup.controllers', 'utf8').trim() : 'none',
  }));
}).listen(3199, '0.0.0.0');
`,
    'utf8',
  );

  const vms = [];
  try {
    const [portA, portB, portC, probeA, probeB, probeC, mcastPort] = await Promise.all([
      freePort(), freePort(), freePort(), freePort(), freePort(), freePort(), freePort(),
    ]);
    const specs = [
      { tag: 'A', name: 'servix-vm-a', displayName: 'VM Node Alpha', email: 'alpha@servix-vm.test', smp: 2, memoryMb: 2560, apiPort: portA, probePort: probeA, lanIp: '10.77.0.11', mac: '52:54:00:77:00:01' },
      { tag: 'B', name: 'servix-vm-b', displayName: 'VM Node Beta',  email: 'beta@servix-vm.test',  smp: 2, memoryMb: 2560, apiPort: portB, probePort: probeB, lanIp: '10.77.0.12', mac: '52:54:00:77:00:02' },
      { tag: 'C', name: 'servix-vm-c', displayName: 'VM Node Gamma', email: 'gamma@servix-vm.test', smp: 2, memoryMb: 2560, apiPort: portC, probePort: probeC, lanIp: '10.77.0.13', mac: '52:54:00:77:00:03' },
    ];

    console.log(`Booting 3 real full Servix KVM nodes (PostgreSQL + Redis + HostAgent + API) from ${BASE_IMAGE}...`);
    for (const s of specs) {
      vms.push(await prepareVmOverlay(workDir, cfgDir, s, mcastPort));
    }

    await Promise.all(vms.map((v) => waitForServixVm(v)));
    console.error('[multi-vm] All 3 VMs exposed :3100, signing in...');
    const [nodeA, nodeB, nodeC] = await Promise.all(vms.map(signInVm));

    // Verify 4 completely distinct Linux kernel boot_ids (Host + VM-A + VM-B + VM-C)
    const kernelProbes = await Promise.all(
      vms.map((v) => fetch(`http://127.0.0.1:${v.probePort}/boot-id`).then((r) => r.json())),
    );
    const allBootIds = [hostBootId, ...kernelProbes.map((k) => k.bootId)];
    if (new Set(allBootIds).size !== 4) {
      throw new Error(`Expected 4 distinct Linux kernel boot_id values, got: ${JSON.stringify(allBootIds)}`);
    }

    if (new Set([nodeA.installationId, nodeB.installationId, nodeC.installationId]).size !== 3) {
      throw new Error('Expected 3 distinct Servix Connect installationIds across the 3 VMs');
    }

    const scopes = [
      'monitoring:read',
      'systems:read',
      'compute:inventory:read',
      'compute:capacity:read',
      'compute:policy:read',
      'compute:policy:manage',
      'compute:reservations:read',
      'compute:diagnostics:run',
      'compute:workloads:submit',
      'compute:workloads:execute',
      'compute:workloads:read',
      'compute:workloads:cancel',
      'compute:artifacts:transfer',
      'compute:assistance:request',
      'compute:assistance:monitor',
      'compute:plans:manage',
      'compute:services:manage',
      'compute:services:route',
      'compute:migrations:read',
      'compute:migrations:manage',
    ];

    const pairAB = await pairVms(nodeA, nodeB, scopes);
    const pairAC = await pairVms(nodeA, nodeC, scopes);
    const pairBC = await pairVms(nodeB, nodeC, scopes);
    console.error('[multi-vm] Paired A-B, A-C, B-C. Checking defaults...');

    // Scenario 1: Verify fresh installations keep Resource Sharing OFF by default & reject GPU sharing
    for (const node of [nodeA, nodeB, nodeC]) {
      const sCfg = await node.client.get('/compute/scheduler');
      if (sCfg.status !== 200 || sCfg.body?.resourceSharingEnabled !== false) {
        throw new Error(`Expected resourceSharingEnabled=false by default on ${node.vm.name}, got ${JSON.stringify(sCfg.body)}`);
      }
      const gpuReject = await node.client.put('/compute/policy', { gpuEnabled: true });
      if (gpuReject.status !== 400) {
        throw new Error(`Expected GPU policy opt-in to reject fail-closed (400) on ${node.vm.name}, got ${gpuReject.status}`);
      }
      const dockerState = await fetch(`http://127.0.0.1:${node.vm.probePort}/docker-state`).then((r) => r.json());
      if (
        !dockerState.images?.some((x) => x.startsWith('servix/compute-runner:v1|')) ||
        !dockerState.images?.some((x) => x.startsWith('node:24-alpine|'))
      ) {
        throw new Error(`Expected preloaded servix/compute-runner:v1 and node:24-alpine on ${node.vm.name}, got ${JSON.stringify(dockerState)}`);
      }
    }

    // Scenario 2: Configure contribution policies + enable resourceSharingEnabled explicitly on all 3 VMs
    for (const [node, grants] of [
      [nodeA, [pairAB.peerOnSrc, pairAC.peerOnSrc]],
      [nodeB, [pairAB.peerOnDst, pairBC.peerOnSrc]],
      [nodeC, [pairAC.peerOnDst, pairBC.peerOnDst]],
    ]) {
      const pol = await node.client.put('/compute/policy', {
        enabled: true,
        mode: 'fixed',
        maxCpuMillicores: 1400,
        maxMemoryBytes: 1280 * 1024 * 1024,
        maxStorageBytes: 512 * 1024 * 1024,
        maxConcurrentWorkloads: 6,
        minCpuHeadroomPct: 5,
        minAvailableMemoryBytes: 128 * 1024 * 1024,
        protectionMode: 'conservative',
        cpuPressureThresholdPct: 99,
        memoryPressureThresholdPct: 99,
        ioPressureThresholdPct: 99,
        recoveryStabilizationSec: 5,
        allowedWorkloadCategories: ['general', 'batch', 'data_processing', 'scientific', 'diagnostic', 'service_replica'],
        allowedRuntimes: ['restricted_host', 'docker'],
        approvedStoragePaths: ['/var/lib/servix/compute'],
      });
      if (pol.status !== 200) throw new Error(`Policy update failed on ${node.vm.name}: ${JSON.stringify(pol.body)}`);
      for (const p of grants) {
        await node.client.put(`/compute/peer-grants/${p.id}`, {
          enabled: true,
          allowedWorkloadCategories: ['general', 'batch', 'data_processing', 'scientific', 'diagnostic', 'service_replica'],
          allowedRuntimes: ['restricted_host', 'docker'],
        });
      }
      await node.client.put('/compute/scheduler', {
        resourceSharingEnabled: true,
        mode: 'balanced_execution',
        automaticSchedulingEnabled: true,
        consumptionEnabled: true,
        assistanceEnabled: true,
        workStealingEnabled: true,
        partitioningEnabled: true,
        serviceReplicationEnabled: true,
        serviceLoadBalancingEnabled: true,
        migrationEnabled: true,
        minEstimatedBenefitMs: 0,
        minEstimatedImprovementPct: 0,
      });
    }

    async function waitForAllVmsReady(minCpu = 600) {
      for (const node of [nodeA, nodeB, nodeC]) {
        let lastProt;
        let lastCap;
        for (let i = 0; i < 45; i++) {
          const [prot, cap] = await Promise.all([
            node.client.get('/compute/protection'),
            node.client.get('/compute/capacity'),
          ]);
          lastProt = prot.body;
          lastCap = cap.body;
          const eligibleCpu = cap.body?.capacity?.eligibleCpuMillicores ?? cap.body?.eligibleCpuMillicores ?? 0;
          if (prot.status === 200 && prot.body?.state === 'normal' && eligibleCpu >= minCpu) {
            break;
          }
          await new Promise((r) => setTimeout(r, 2_000));
        }
        const finalEligibleCpu = lastCap?.capacity?.eligibleCpuMillicores ?? lastCap?.eligibleCpuMillicores ?? 0;
        if (lastProt?.state !== 'normal' || finalEligibleCpu < minCpu) {
          throw new Error(`VM ${node.vm.name} not ready (prot=${lastProt?.state}, eligibleCpu=${finalEligibleCpu}): ${JSON.stringify({ lastProt, lastCap })}`);
        }
      }
    }

    // Wait for post-boot PSI/protection & eligible CPU stabilization so all 3 VMs are calm and ready
    await waitForAllVmsReady(600);

    await new Promise((r) => setTimeout(r, 3_000));

    // Refresh pools sequentially across 3-VM L2 network & verify real peer visibility + stability
    const poolA = await nodeA.client.get('/compute/pool?refresh=1');
    const poolB = await nodeB.client.get('/compute/pool?refresh=1');
    const poolC = await nodeC.client.get('/compute/pool?refresh=1');
    await waitForAllVmsReady(500);
    if (poolA.status !== 200 || (poolA.body?.onlineNodeCount ?? 0) < 3) {
      throw new Error(`Expected >=3 online nodes in VM-A pool, got: ${JSON.stringify(poolA.body)}`);
    }

    async function runCrossVmDiag(label, srcNode, peerId, expectedDest, dstNode, body) {
      let lastRes;
      for (let attempt = 0; attempt < 2; attempt++) {
        await waitForAllVmsReady(400);
        lastRes = await srcNode.client.post(`/connect/peers/${peerId}/operations/post.compute.diagnostics.run`, {
          operationUuid: randomUUID(),
          body,
        });
        const view = lastRes.body?.data;
        if (
          lastRes.status === 200 &&
          view?.destinationInstallationId === expectedDest &&
          view?.status === 'passed' &&
          view?.cleanupStatus === 'verified'
        ) {
          return lastRes;
        }
        const errCode = view?.errorMessage ?? '';
        if (attempt === 0 && /PROTECTION_CRITICAL|INSUFFICIENT_CPU|throttling|PROTECTION_RESTRICTED/i.test(errCode)) {
          console.error(`[multi-vm] Transient KVM pressure on ${label} (${errCode}), waiting for recovery...`);
          await new Promise((r) => setTimeout(r, 4_000));
          continue;
        }
        const protSnap = await dstNode.client.get('/compute/protection').catch(() => null);
        throw new Error(`Cross-VM cgroups diagnostic ${label} failed (expectedDest=${expectedDest}): (${lastRes.status}) ${JSON.stringify(lastRes.body)} | dstProtection=${JSON.stringify(protSnap?.body)}`);
      }
      return lastRes;
    }

    console.error('[multi-vm] Pools ready, running cross-VM diagnostics A->B, A->C, B->A...');
    // Seed fast L2 peer network telemetry via diagnostic traffic and verify real cgroups v2 diagnostics across VMs
    const diagAB = await runCrossVmDiag('A->B', nodeA, pairAB.peerOnSrc.id, nodeB.installationId, nodeB, {
      template: 'cpu_quota_verify',
      runtime: 'restricted_host',
      cpuMillicores: 200,
      memoryBytes: 128 * 1024 * 1024,
      durationSec: 4,
    });
    const diagAC = await runCrossVmDiag('A->C', nodeA, pairAC.peerOnSrc.id, nodeC.installationId, nodeC, {
      template: 'pids_limit_verify',
      runtime: 'restricted_host',
      cpuMillicores: 200,
      memoryBytes: 128 * 1024 * 1024,
      durationSec: 4,
    });
    const diagRecipBA = await runCrossVmDiag('B->A', nodeB, pairAB.peerOnDst.id, nodeA.installationId, nodeA, {
      template: 'memory_limit_verify',
      runtime: 'restricted_host',
      cpuMillicores: 200,
      memoryBytes: 128 * 1024 * 1024,
      durationSec: 8,
    });

    // Wait for all VMs to return to calm 'normal' protection state after diagnostic stress before measuring links & planning
    await waitForAllVmsReady(600);

    // Measure L2 peer network links sequentially so network-aware planner has fresh 'measured' confidence across all VMs
    await nodeA.client.get('/compute/pool?refresh=1');
    await nodeB.client.get('/compute/pool?refresh=1');
    await nodeC.client.get('/compute/pool?refresh=1');
    await waitForAllVmsReady(500);
    console.error('[multi-vm] Launching real distributed dataset plan on VM-A...');

    // 2. ACTUAL Multi-VM Distributed Partitioned Application Execution (Scenario 4, 5 & Defect 3.A)
    const records = Array.from({ length: 60 }, (_, i) => ({ id: i, value: (i % 10) + 1 }));
    const expectedSum = records.reduce((s, r) => s + r.value, 0); // 330
    const rawNdjson = records.map((r) => JSON.stringify(r)).join('\n');
    const distPlanA = await nodeA.client.post('/compute/plans', {
      name: 'multivm-real-distributed-dataset',
      adapterId: 'dataset_processing',
      category: 'data_processing',
      operation: 'sum',
      input: {
        format: 'ndjson',
        field: 'value',
        schema: [{ name: 'id', type: 'number' }, { name: 'value', type: 'number' }],
        recordCount: records.length,
        data: rawNdjson,
      },
      capabilities: ['remotely_executable', 'independently_executable', 'partitionable', 'parallelizable', 'stateless', 'restartable'],
      distributionStrategy: 'parallel_batch',
      sideEffects: 'none',
      idempotent: true,
      duplicateExecutionTolerant: true,
      stateOwnership: 'shared_stateless',
      dataLocality: 'any',
      networkSensitivity: 'low',
      perItemMs: 120,
      maxPartitions: 3,
      cpuMillicores: 150,
      memoryBytes: 96 * 1024 * 1024,
      image: 'servix/compute-runner:v1',
      imageDigest: runnerDigest,
      waitForCompletion: true,
    }, 180_000);
    console.error(`[multi-vm] distPlanA done: status=${distPlanA.status}, state=${distPlanA.body?.state}, mode=${distPlanA.body?.executionMode}`);
    if (distPlanA.status !== 200 || distPlanA.body?.state !== 'completed') {
      const childDetails = await Promise.all(
        (distPlanA.body?.partitions ?? []).map((p) =>
          p.childWorkloadId ? nodeA.client.get(`/compute/workloads/${p.childWorkloadId}`).then((r) => r.body).catch(() => null) : null,
        ),
      );
      const vmLogs = await Promise.all(
        vms.map(async (vm) => {
          const dbg = await fetch(`http://127.0.0.1:${vm.probePort}/debug`, { signal: AbortSignal.timeout(4000) })
            .then((r) => r.json())
            .catch(() => null);
          return { vm: vm.name, agentLog: dbg?.agentLog?.slice(-1200), apiLog: dbg?.apiLog?.slice(-800) };
        }),
      );
      throw new Error(`Real multi-VM partitioned execution failed on VM-A: (${distPlanA.status}) ${JSON.stringify(distPlanA.body)}\nChild workloads:\n${JSON.stringify(childDetails, null, 2)}\nVM logs:\n${JSON.stringify(vmLogs, null, 2)}`);
    }
    if (distPlanA.body.executionMode !== 'distributed_isolated' || distPlanA.body.chosenPlan === 'local_only') {
      throw new Error(`Expected distributed_isolated multi-VM execution on VM-A, got chosenPlan=${distPlanA.body.chosenPlan}, mode=${distPlanA.body.executionMode}: ${distPlanA.body.reason}`);
    }
    const actualSum = distPlanA.body.outputSummary?.value ?? distPlanA.body.outputSummary?.result;
    if (actualSum !== expectedSum || !distPlanA.body.outputChecksumSha256) {
      throw new Error(`Unexpected aggregated sum on VM-A (expected=${expectedSum}): ${JSON.stringify(distPlanA.body.outputSummary)}`);
    }
    const remotePartsA = (distPlanA.body.partitions ?? []).filter(
      (p) => p.actualInstallationId && p.actualInstallationId !== nodeA.installationId && p.executionOrigin === 'actual_isolated',
    );
    if (remotePartsA.length === 0) {
      const childDetails = await Promise.all(
        (distPlanA.body.partitions ?? []).map((p) =>
          p.childWorkloadId ? nodeA.client.get(`/compute/workloads/${p.childWorkloadId}`).then((r) => r.body).catch(() => null) : null,
        ),
      );
      const vmLogs = await Promise.all(
        vms.map(async (vm) => {
          const dbg = await fetch(`http://127.0.0.1:${vm.probePort}/debug`, { signal: AbortSignal.timeout(4000) })
            .then((r) => r.json())
            .catch(() => null);
          return { vm: vm.name, agentLog: dbg?.agentLog?.slice(-1200), apiLog: dbg?.apiLog?.slice(-1500) };
        }),
      );
      throw new Error(`Expected >=1 partition actually executed on remote VM-B/VM-C: ${JSON.stringify({ partitions: distPlanA.body.partitions, childDetails, vmLogs }, null, 2)}`);
    }

    // Collect independent destination-side evidence directly from VM-B / VM-C APIs
    const destEvidence = [];
    for (const peerNode of [nodeB, nodeC]) {
      const resvs = await peerNode.client.get('/compute/reservations?limit=25');
      const peerResvs = (Array.isArray(resvs.body) ? resvs.body : []).filter(
        (r) => r.requestingInstallationId === nodeA.installationId && r.workloadCategory === 'data_processing',
      );
      const peerAllocs = peerResvs.map((r) => r.allocation).filter(Boolean);
      if (peerResvs.length > 0 || peerAllocs.length > 0) {
        for (const r of peerResvs) {
          if (r.state !== 'released') {
            throw new Error(`Expected released reservation on ${peerNode.vm.name}, got ${JSON.stringify(r)}`);
          }
        }
        for (const a of peerAllocs) {
          if (a.cleanupStatus !== 'verified' || ['preparing', 'running', 'reconciling'].includes(a.state)) {
            throw new Error(`Unverified allocation cleanup on ${peerNode.vm.name}: ${JSON.stringify(a)}`);
          }
        }
        destEvidence.push({
          vm: peerNode.vm.name,
          installationId: peerNode.installationId,
          reservationsCount: peerResvs.length,
          allocationsCount: peerAllocs.length,
          measuredUsageSample: peerAllocs.map((a) => ({
            measuredCpuUsageUsec: a.measuredCpuUsageUsec,
            measuredMemoryPeakBytes: a.measuredMemoryPeakBytes,
            cgroupPath: a.cgroupPath,
            containerId: a.containerId,
          })),
          cleanupStatuses: [...new Set(peerAllocs.map((a) => a.cleanupStatus))],
        });
      }
    }
    if (destEvidence.length === 0) {
      throw new Error('Missing destination-side reservation/allocation evidence for distributed dataset partitions');
    }

    await waitForAllVmsReady(500);
    await nodeA.client.get('/compute/pool?refresh=1');
    await nodeB.client.get('/compute/pool?refresh=1');
    await nodeC.client.get('/compute/pool?refresh=1');
    await waitForAllVmsReady(500);
    console.error('[multi-vm] Launching reciprocal scientific plan on VM-B...');

    // 3. Reciprocal Distributed Execution: VM-B submits scientific Monte Carlo & offloads to VM-A / VM-C (Scenario 6)
    const distPlanB = await nodeB.client.post('/compute/plans', {
      name: 'multivm-reciprocal-scientific',
      adapterId: 'scientific_processing',
      category: 'scientific',
      operation: 'monte_carlo_pi',
      input: { unitCount: 6, iterationsPerUnit: 800, seed: 99 },
      capabilities: ['remotely_executable', 'independently_executable', 'partitionable', 'parallelizable', 'stateless', 'restartable'],
      distributionStrategy: 'parallel_batch',
      sideEffects: 'none',
      idempotent: true,
      duplicateExecutionTolerant: true,
      stateOwnership: 'shared_stateless',
      dataLocality: 'any',
      networkSensitivity: 'low',
      perItemMs: 120,
      maxPartitions: 3,
      cpuMillicores: 150,
      memoryBytes: 96 * 1024 * 1024,
      image: 'servix/compute-runner:v1',
      imageDigest: runnerDigest,
      waitForCompletion: true,
    }, 180_000);
    console.error(`[multi-vm] distPlanB done: status=${distPlanB.status}, state=${distPlanB.body?.state}, mode=${distPlanB.body?.executionMode}`);
    if (distPlanB.status !== 200 || distPlanB.body?.state !== 'completed' || distPlanB.body?.executionMode !== 'distributed_isolated') {
      const vmLogs = await Promise.all(
        vms.map(async (vm) => {
          const dbg = await fetch(`http://127.0.0.1:${vm.probePort}/debug`, { signal: AbortSignal.timeout(4000) })
            .then((r) => r.json())
            .catch(() => null);
          return { vm: vm.name, agentLog: dbg?.agentLog?.slice(-1200), apiLog: dbg?.apiLog?.slice(-800) };
        }),
      );
      throw new Error(`Reciprocal multi-VM scientific execution failed on VM-B: (${distPlanB.status}) ${JSON.stringify(distPlanB.body)}\nVM logs:\n${JSON.stringify(vmLogs, null, 2)}`);
    }
    const piEstimate = Number(distPlanB.body.outputSummary?.result);
    if (!Number.isFinite(piEstimate) || piEstimate < 2.8 || piEstimate > 3.5) {
      throw new Error(`Unexpected reciprocal pi aggregate on VM-B: ${JSON.stringify(distPlanB.body.outputSummary)}`);
    }

    await waitForAllVmsReady(400);
    console.error('[multi-vm] Starting Step 4: Service replication & L7 ingress...');
    // 4. Autonomous Service Replication & Real L7 HTTP Ingress Traffic Reaching Remote VM Container (Scenario 11 & Section 7)
    const svcRes = await nodeA.client.post('/compute/services', {
      name: 'multivm-http-echo',
      image: 'node:24-alpine',
      imageDigest: nodeDigest,
      servicePort: 8089,
      healthCheckPath: '/health',
      command: [
        'node',
        '-e',
        `require('http').createServer((req,res)=>{res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify({ok:true,hostname:require('os').hostname(),path:req.url}))}).listen(8089,'0.0.0.0')`,
      ],
      cpuMillicores: 150,
      memoryBytes: 96 * 1024 * 1024,
      minReplicas: 1,
      maxReplicas: 3,
      routingStrategy: 'weighted_health',
      stateOwnership: 'shared_stateless',
    });
    if (svcRes.status !== 200) {
      throw new Error(`Service registration failed on VM-A: (${svcRes.status}) ${JSON.stringify(svcRes.body)}`);
    }
    const scaledSvc = await nodeA.client.post(`/compute/services/${svcRes.body.id}/scale`, {
      demandLatencyMs: 600,
      desiredRemoteReplicas: 1,
      drainAction: 'drain',
    });
    const remoteReplica = scaledSvc.body?.replicas?.find((r) => !r.isLocal && r.state === 'healthy');
    if (scaledSvc.status !== 200 || !remoteReplica) {
      throw new Error(`Expected healthy remote replica across VMs, got: (${scaledSvc.status}) ${JSON.stringify(scaledSvc.body)}`);
    }
    const expectedRemoteVmName = remoteReplica.installationId === nodeB.installationId ? nodeB.vm.name : nodeC.vm.name;
    let sawRemoteIngress = null;
    let sawLocalIngress = null;
    for (let i = 0; i < 16; i++) {
      const ing = await nodeA.client.rawGet(`/api/v1/compute/services/${svcRes.body.id}/ingress/health`);
      if (ing.status === 200 && ing.body?.ok === true) {
        if (ing.headers?.['x-servix-installation-id'] === remoteReplica.installationId) {
          sawRemoteIngress = {
            status: ing.status,
            servedByInstallationId: ing.headers['x-servix-installation-id'],
            remoteVm: expectedRemoteVmName,
            containerHostname: ing.body?.hostname,
          };
        } else if (ing.headers?.['x-servix-installation-id'] === nodeA.installationId) {
          sawLocalIngress = {
            status: ing.status,
            servedByInstallationId: ing.headers['x-servix-installation-id'],
            containerHostname: ing.body?.hostname,
          };
        }
        if (sawRemoteIngress && sawLocalIngress) break;
      }
    }
    if (!sawRemoteIngress || !sawRemoteIngress.containerHostname) {
      throw new Error(`Real HTTP L7 ingress did not reach remote VM container (${expectedRemoteVmName}): ${JSON.stringify({ sawRemoteIngress, sawLocalIngress })}`);
    }
    const scaleZeroRes = await nodeA.client.post(`/compute/services/${svcRes.body.id}/scale`, { desiredRemoteReplicas: 0, drainAction: 'drain' });
    if (scaleZeroRes.status !== 200) {
      throw new Error(`Service scale-down failed on VM-A: (${scaleZeroRes.status}) ${JSON.stringify(scaleZeroRes.body)}`);
    }
    const disableSvcRes = await nodeA.client.put(`/compute/services/${svcRes.body.id}`, { enabled: false });
    if (disableSvcRes.status !== 200 || disableSvcRes.body?.enabled !== false || (disableSvcRes.body?.activeReplicaCount ?? 0) > 0) {
      throw new Error(`Expected service disable to stop all replicas on VM-A: (${disableSvcRes.status}) ${JSON.stringify(disableSvcRes.body)}`);
    }

    await waitForAllVmsReady(400);
    console.error('[multi-vm] Starting Step 5: Fenced restart relocation migration...');
    // 5. Supported Fenced Restart Migration + Unsupported CRIU Rejection (Scenario 12 & Defects 3.B, 3.C)
    const srcWl = await nodeA.client.post('/compute/workloads', {
      name: 'multivm-relocate-task',
      category: 'batch',
      runtime: 'docker',
      image: 'node:24-alpine',
      imageDigest: nodeDigest,
      command: ['node', '-e', 'setTimeout(() => console.log("vm-mig-ok"), 15000)'],
      cpuMillicores: 200,
      memoryBytes: 64 * 1024 * 1024,
      storageBytes: 16 * 1024 * 1024,
      maxDurationSec: 30,
      capabilities: ['remotely_executable', 'independently_executable', 'restartable', 'stateless'],
      distributionStrategy: 'local_only',
      sideEffects: 'none',
      idempotent: true,
      duplicateExecutionTolerant: true,
      stateOwnership: 'shared_stateless',
      dataLocality: 'any',
    });
    if (srcWl.status !== 200) throw new Error(`Migration source workload submit failed: ${JSON.stringify(srcWl.body)}`);
    const dryCriu = await nodeA.client.post('/compute/migrations/dry-run', {
      targetKind: 'workload',
      targetId: srcWl.body.id,
      destinationPeerId: pairAB.peerOnSrc.id,
      strategy: 'checkpoint_relocation',
      live: true,
    });
    if (dryCriu.status !== 200 || dryCriu.body?.compatible !== false) {
      throw new Error(`Expected checkpoint_relocation dry-run to fail closed, got: ${JSON.stringify(dryCriu.body)}`);
    }
    const migExec = await nodeA.client.post('/compute/migrations', {
      targetKind: 'workload',
      targetId: srcWl.body.id,
      destinationPeerId: pairAB.peerOnSrc.id,
      strategy: 'restart_relocation',
      stopSourceAfterSuccess: true,
    });
    if (
      migExec.status !== 200 ||
      migExec.body?.state !== 'completed' ||
      migExec.body?.destinationInstallationId !== nodeB.installationId ||
      !migExec.body?.newWorkloadId
    ) {
      const vmLogs = await Promise.all(
        vms.map(async (vm) => {
          const dbg = await fetch(`http://127.0.0.1:${vm.probePort}/debug`, { signal: AbortSignal.timeout(4000) })
            .then((r) => r.json())
            .catch(() => null);
          return { vm: vm.name, agentLog: dbg?.agentLog?.slice(-1200), apiLog: dbg?.apiLog?.slice(-800) };
        }),
      );
      throw new Error(`Cross-VM restart_relocation migration failed: (${migExec.status}) ${JSON.stringify(migExec.body)}\nVM logs:\n${JSON.stringify(vmLogs, null, 2)}`);
    }
    // Cancel relocated workload cleanly after verification
    await nodeA.client.post(`/compute/workloads/${migExec.body.newWorkloadId}/cancel`, {});

    // Scenario 10 & 16: Disable sharing cleanly on VM-B, verify Connect stays online and zero leaked containers remain
    await nodeB.client.put('/compute/sharing', { resourceSharingEnabled: false, drainAction: 'reclaim' });
    const peersCheckB = await nodeB.client.get('/connect/peers');
    if (peersCheckB.status !== 200 || (peersCheckB.body ?? []).length < 2) {
      throw new Error('Expected Servix Connect peers to stay functional after disabling sharing');
    }

    await new Promise((r) => setTimeout(r, 1_500));
    const finalDockerState = {};
    for (const node of [nodeA, nodeB, nodeC]) {
      const ds = await fetch(`http://127.0.0.1:${node.vm.probePort}/docker-state`).then((r) => r.json());
      const remainingRunning = (ds.psAll ?? []).filter((line) => line.includes('servix-workload-') && !line.endsWith('|exited'));
      if (remainingRunning.length > 0) {
        const [resvs, wls, svcs, dbg] = await Promise.all([
          node.client.get('/compute/reservations?limit=25').catch(() => null),
          node.client.get('/compute/workloads?limit=25').catch(() => null),
          node.client.get('/compute/services').catch(() => null),
          fetch(`http://127.0.0.1:${node.vm.probePort}/debug`, { signal: AbortSignal.timeout(4000) }).then((r) => r.json()).catch(() => null),
        ]);
        throw new Error(`Orphaned running Compute containers detected on ${node.vm.name}: ${JSON.stringify({ remainingRunning, psAll: ds.psAll, resvs: resvs?.body, workloads: wls?.body, services: svcs?.body, agentLog: dbg?.agentLog?.slice(-1500), apiLog: dbg?.apiLog?.slice(-1000) }, null, 2)}`);
      }
      finalDockerState[node.vm.name] = { cgroupDriver: ds.cgroupDriver, totalContainersRemaining: (ds.psAll ?? []).length };
    }

    console.log(
      JSON.stringify(
        {
          ok: true,
          scenario: 'Scenario I — 3-VM Full Servix Multi-Kernel Cooperative Execution',
          distinctKernelsVerified: allBootIds.length,
          hostBootId,
          kernelProbes,
          nodes: [
            { name: nodeA.vm.name, lanIp: nodeA.vm.lanIp, installationId: nodeA.installationId, onlineSeen: poolA.body?.onlineNodeCount },
            { name: nodeB.vm.name, lanIp: nodeB.vm.lanIp, installationId: nodeB.installationId, onlineSeen: poolB.body?.onlineNodeCount },
            { name: nodeC.vm.name, lanIp: nodeC.vm.lanIp, installationId: nodeC.installationId, onlineSeen: poolC.body?.onlineNodeCount },
          ],
          crossVmDiagnostics: {
            aToB_cpuQuota: { dest: diagAB.body?.data?.destinationServerName, status: diagAB.body?.data?.status, cleanup: diagAB.body?.data?.cleanupStatus },
            aToC_pidsLimit: { dest: diagAC.body?.data?.destinationServerName, status: diagAC.body?.data?.status, cleanup: diagAC.body?.data?.cleanupStatus },
            reciprocal_bToA_memLimit: { dest: diagRecipBA.body?.data?.destinationServerName, status: diagRecipBA.body?.data?.status, cleanup: diagRecipBA.body?.data?.cleanupStatus },
          },
          distributedDatasetPlanA: {
            id: distPlanA.body.id,
            chosenPlan: distPlanA.body.chosenPlan,
            executionMode: distPlanA.body.executionMode,
            partitions: (distPlanA.body.partitions ?? []).map((p) => ({
              partitionId: p.partitionId,
              planned: p.plannedInstallationId,
              actual: p.actualInstallationId,
              origin: p.executionOrigin,
              durationMs: p.actualDurationMs,
              checksum: p.partialChecksumSha256,
            })),
            remotePartitionsExecuted: remotePartsA.length,
            totalTransferredBytes: distPlanA.body.totalTransferredBytes,
            outputSummary: distPlanA.body.outputSummary,
            outputChecksumSha256: distPlanA.body.outputChecksumSha256,
            destinationEvidence: destEvidence,
          },
          reciprocalScientificPlanB: {
            id: distPlanB.body.id,
            chosenPlan: distPlanB.body.chosenPlan,
            executionMode: distPlanB.body.executionMode,
            remotePartitions: (distPlanB.body.partitions ?? []).filter((p) => p.actualInstallationId !== nodeB.installationId).length,
            outputSummary: distPlanB.body.outputSummary,
          },
          serviceIngressRemoteProof: sawRemoteIngress,
          crossVmRestartMigration: {
            id: migExec.body.id,
            state: migExec.body.state,
            newWorkloadId: migExec.body.newWorkloadId,
            destinationInstallationId: migExec.body.destinationInstallationId,
          },
          finalDockerState,
        },
        null,
        2,
      ),
    );
  } finally {
    for (const vm of vms) {
      try { vm.proc.kill('SIGKILL'); } catch { /* ignored */ }
    }
    await rm(workDir, { recursive: true, force: true }).catch(() => undefined);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
