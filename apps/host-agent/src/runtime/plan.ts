// Author: RAUSHAN KUMAR CHAUDHARY
import type { CliToolDefinition, InstallMethod, Prerequisite } from '@servix/ai';
import type { RuntimeDetection } from '@servix/types';
import { officialNodeScript, refreshOfficialNodeScript, nodeMajor } from './node.js';
import { packageManager } from './package-managers/index.js';

export interface PlannedStep {
  title: string;
  script: string;
  /** A failure is reported but does not stop the install. */
  optional?: boolean;
}

export interface InstallPlan {
  steps: PlannedStep[];
  /** Chosen install method per tool. */
  methods: Record<string, InstallMethod['kind']>;
  /** Reasons the plan cannot work at all (shown instead of running). */
  blockers: string[];
  notes: string[];
}

/** Command that proves a prerequisite is present (ca-certificates: a CA bundle file). */
const PRESENT: Record<Prerequisite, string> = { curl: 'curl', 'ca-certificates': 'ca-certificates', git: 'git', bash: 'bash', tar: 'tar', xz: 'xz', gzip: 'gzip', unzip: 'unzip', ripgrep: 'rg', procps: 'ps' };
/** Nice to have: installed when the OS packages them, skipped otherwise. */
const OPTIONAL = new Set<Prerequisite>(['git', 'ripgrep', 'procps', 'unzip', 'gzip']);

const canRunOfficialNode = (d: RuntimeDetection) => d.libc === 'glibc' && /^(x86_64|amd64|aarch64|arm64)$/.test(d.arch);

/**
 * Install steps for `tools` on the detected system: prerequisites → Node.js (if needed) → each CLI.
 * `update`: a tool that is there is brought to its newest release instead of being left alone.
 */
export function planInstall(d: RuntimeDetection, tools: CliToolDefinition[], update = false): InstallPlan {
  const pm = packageManager(d.packageManager);
  const blockers: string[] = [];
  const notes: string[] = [];
  const methods: Record<string, InstallMethod['kind']> = {};

  // Node: what's there, and whether we can provide a new one.
  const nodeHave = nodeMajor(d.nodeVersion);
  const nodeInstallable = canRunOfficialNode(d) || !!pm?.node;

  const chosen = tools.map((t) => {
    // The tool's own preference order; npm only where a new-enough Node exists or can be installed.
    const m = t.install.find((i) => i.kind === 'script' || nodeHave >= i.minNode || nodeInstallable);
    if (!m) blockers.push(`${t.name}: no install method works on ${d.os.name} (${d.arch}, ${d.libc}).`);
    else methods[t.key] = m.kind;
    return { tool: t, method: m };
  });
  const npmNeeded = Math.max(0, ...chosen.map((c) => (c.method?.kind === 'npm' ? c.method.minNode : 0)));
  const installNode = npmNeeded > 0 && nodeHave < npmNeeded;
  const officialNode = installNode && canRunOfficialNode(d);

  // Prerequisites the plan needs, split into essential and optional.
  const wanted = new Set<Prerequisite>(['curl', 'ca-certificates', 'tar']);
  for (const c of chosen) {
    for (const p of c.tool.prerequisites) wanted.add(p);
    if (c.method?.kind === 'script') wanted.add('bash');
  }
  if (officialNode) wanted.add('xz');
  const missing = [...wanted].filter((p) => !d.commands[PRESENT[p]]);
  const essential = missing.filter((p) => !OPTIONAL.has(p));
  const optional = missing.filter((p) => OPTIONAL.has(p));

  const steps: PlannedStep[] = [];
  if (missing.length && pm) {
    const essentialPkgs = essential.flatMap((p) => pm.names[p] ?? []);
    const unpackaged = essential.filter((p) => !pm.names[p]);
    if (unpackaged.length) blockers.push(`${d.os.name} does not package: ${unpackaged.join(', ')}.`);
    if (pm.refresh) steps.push({ title: `Refresh ${pm.key} package index`, script: pm.refresh, optional: essentialPkgs.length === 0 });
    // Installed is not enough — each command must also run (slackpkg, for one, skips dependencies).
    const runs = essential
      .map((p) => PRESENT[p])
      .filter((c) => c !== 'ca-certificates')
      .map((c) => `${c} --version >/dev/null 2>&1 || { echo "${c} was installed but does not run:"; ldd "$(command -v ${c})" 2>/dev/null | grep 'not found'; exit 1; }`);
    if (essentialPkgs.length) steps.push({ title: `Install ${essential.join(', ')} with ${pm.key}`, script: [pm.install(essentialPkgs), ...runs].join('\n') });
    const optionalPkgs = optional.map((p) => [p, pm.names[p]] as const).filter((x): x is readonly [Prerequisite, string | string[]] => !!x[1]);
    if (optionalPkgs.length) {
      steps.push({
        title: `Install ${optionalPkgs.map(([p]) => p).join(', ')} (optional)`,
        script: optionalPkgs.map(([p, n]) => `${pm.install([n].flat())} || echo "${p} is not available here — skipped"`).join('\n'),
        optional: true,
      });
    }
  } else if (essential.length) {
    blockers.push(
      d.immutableRoot
        ? `${d.os.name} has no package manager Servix may use, and ${essential.join(', ')} ${essential.length > 1 ? 'are' : 'is'} missing. Install ${essential.length > 1 ? 'them' : 'it'} with the OS's own plugin/app system first.`
        : `No supported package manager found and ${essential.join(', ')} ${essential.length > 1 ? 'are' : 'is'} missing.`,
    );
  }
  // Every later step downloads over HTTPS; prove it works (and rebuild a missing CA bundle) before relying on it.
  steps.push({
    title: 'Check secure downloads (HTTPS)',
    script: `probe() { curl -fsS -o /dev/null --max-time 20 https://nodejs.org/dist/index.json; }
probe && { echo "HTTPS works"; exit 0; }
if command -v update-ca-certificates >/dev/null 2>&1; then echo "Rebuilding the CA certificate bundle"; update-ca-certificates --fresh >/dev/null 2>&1 || update-ca-certificates >/dev/null 2>&1; fi
if command -v update-ca-trust >/dev/null 2>&1; then update-ca-trust >/dev/null 2>&1; fi
probe && { echo "HTTPS works"; exit 0; }
# Hash links missing in /etc/ssl/certs (e.g. minimal Slackware): rebuild them.
if [ -d /etc/ssl/certs ]; then echo "Rebuilding certificate hash links"; openssl rehash /etc/ssl/certs >/dev/null 2>&1 || c_rehash /etc/ssl/certs >/dev/null 2>&1; fi
probe && { echo "HTTPS works"; exit 0; }
echo "HTTPS downloads fail on this system — check the CA certificates, proxy or firewall."; exit 1`,
  });
  if (optional.includes('git') && !pm) notes.push('git is missing — agents need it to work with repositories.');

  if (installNode) {
    if (officialNode) steps.push({ title: 'Install Node.js LTS (official build)', script: officialNodeScript() });
    else if (pm?.node) steps.push({ title: `Install Node.js with ${pm.key}`, script: `${pm.install(pm.node)}\nnode --version` });
    else blockers.push(`Node.js ${npmNeeded}+ is needed but cannot be installed on ${d.os.name} (${d.arch}, ${d.libc}).`);
  } else if (update && npmNeeded > 0 && canRunOfficialNode(d)) {
    steps.push({ title: 'Update Node.js LTS (official build)', script: `set -e\n${refreshOfficialNodeScript()}`, optional: true });
  }

  for (const { tool, method } of chosen) {
    if (!method) continue;
    const verCmd = tool.commands.version.join(' ');
    const verArgs = tool.commands.version.slice(1).join(' ') || '--version';
    const already = `if command -v ${tool.binary} >/dev/null 2>&1 && ${verCmd} >/dev/null 2>&1; then echo "${tool.name} is already installed: $(${verCmd} 2>&1 | head -n1)"; exit 0; fi`;
    const npmAlt = tool.install.find((i): i is Extract<InstallMethod, { kind: 'npm' }> => i.kind === 'npm');
    const scriptAlt = tool.install.find((i): i is Extract<InstallMethod, { kind: 'script' }> => i.kind === 'script');
    const cleanStaleNpm = npmAlt
      ? `if [ -e "$TOOLS/npm/bin/${tool.binary}" ] || [ -L "$TOOLS/npm/bin/${tool.binary}" ]; then npm uninstall -g ${npmAlt.package} >/dev/null 2>&1 || rm -f "$TOOLS/npm/bin/${tool.binary}"; fi`
      : '';
    const scriptBody = (m: Extract<InstallMethod, { kind: 'script' }>) =>
      [
        `mkdir -p "$HOME"`,
        m.command,
        ...(update && cleanStaleNpm ? [cleanStaleNpm] : []),
        `"${m.binDir}/${tool.binary}" ${verArgs}`,
      ].join('\n');
    const npmBody = (m: Extract<InstallMethod, { kind: 'npm' }>, pkg: string) => {
      const core = `mkdir -p "$TOOLS/npm" && npm install -g --include=optional --no-fund --no-audit ${m.flags ? `${m.flags} ` : ''}${pkg} && "$TOOLS/npm/bin/${tool.binary}" ${verArgs}`;
      if (scriptAlt) {
        return [
          `if ${core}; then`,
          ...(update ? [`  rm -f "$HOME/.local/bin/${tool.binary}"`] : []),
          `  true`,
          `else`,
          `  echo "${tool.name} npm package failed — trying official installer"`,
          `  npm uninstall -g ${m.package} >/dev/null 2>&1 || rm -f "$TOOLS/npm/bin/${tool.binary}"`,
          `  mkdir -p "$HOME"`,
          `  ${scriptAlt.command}`,
          `  "${scriptAlt.binDir}/${tool.binary}" ${verArgs}`,
          `fi`,
        ].join('\n');
      }
      return [core, ...(update ? [`rm -f "$HOME/.local/bin/${tool.binary}"`] : [])].join('\n');
    };

    if (!update) {
      const install = method.kind === 'script' ? scriptBody(method) : npmBody(method, method.package);
      steps.push({ title: `Install ${tool.name}`, script: `set -e\n${already}\n${install}` });
      continue;
    }
    // Its own update command where it has one and is installed; else the install again, which brings the newest.
    const newest = method.kind === 'script' ? scriptBody(method) : npmBody(method, `${method.package}@latest`);
    // A failed Hermes update must never replace an existing host launcher with a sandbox install.
    if (tool.key === 'hermes' && tool.update) {
      const script = ['set -e', 'if command -v hermes >/dev/null 2>&1; then', `  ${tool.update}`, `  ${verCmd}`, '  exit 0', 'fi', newest].join('\n');
      steps.push({ title: `Update ${tool.name}`, script });
      continue;
    }
    const own = tool.update
      ? `if command -v ${tool.binary} >/dev/null 2>&1; then\n  if (${tool.update}) && ${verCmd}; then exit 0; fi\n  echo "${tool.name}'s own update did not work — installing it again"\nfi`
      : '';
    steps.push({ title: `Update ${tool.name}`, script: `set -e\n${own ? `${own}\n` : ''}${newest}` });
  }
  // The same programs in every terminal of the server, not only in Servix's: one line for login shells. Left alone where /etc is not kept.
  if (!d.immutableRoot && chosen.some((c) => c.method))
    steps.push({
      title: 'Make the agents available in every terminal',
      optional: true,
      script: `[ -d /etc/profile.d ] || { echo "no /etc/profile.d here — skipped"; exit 0; }\nprintf '%s\\n' '# Servix: the AI agents installed from the panel' 'export PATH="$PATH:'"$TOOLS"'/npm/bin:'"$TOOLS"'/node/bin:/opt/servix/node/bin:'"$HOME"'/.local/bin"' > /etc/profile.d/servix-agents.sh\necho "written: /etc/profile.d/servix-agents.sh"`,
    });
  return { steps, methods, blockers, notes };
}
