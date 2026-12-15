// Author: RAUSHAN KUMAR CHAUDHARY
import { createHash } from 'node:crypto';
import { HERMES_RUN_USER } from '@servix/ai';
import type { HermesConfigOverview, HermesConfiguredProvider, HermesProviderId, RuntimeDetection } from '@servix/types';
import type { ConfigureHermesProviderInput, SetHermesModelInput } from '@servix/validation';
import { AgentError } from '../http.js';
import { hermesBaseDir, runtimeEnv } from './paths.js';
import type { Target } from './target.js';

const q = (v: string) => `'${v.replace(/'/g, `'\\''`)}'`;

const PROVIDER_NAMES: Record<HermesProviderId, string> = {
  openrouter: 'OpenRouter',
  anthropic: 'Anthropic',
  'openai-api': 'OpenAI API',
  gemini: 'Google Gemini',
  deepseek: 'DeepSeek',
  nvidia: 'NVIDIA NIM',
  xai: 'xAI (Grok)',
  zai: 'Z.AI (GLM)',
  'kimi-coding': 'Kimi / Moonshot',
  minimax: 'MiniMax',
  huggingface: 'Hugging Face',
  'ai-gateway': 'Vercel AI Gateway',
  lmstudio: 'LM Studio',
  custom: 'Local / Custom OpenAI-compatible',
};

const ENV_ONLY_KEY: Partial<Record<HermesProviderId, string>> = {
  gemini: 'GEMINI_API_KEY',
  custom: 'OPENAI_API_KEY',
};

const SAFE_SLUG = /^u[0-9a-f]{16}$/;
const SAFE_SESSION_ID = /^[A-Za-z0-9._-]{1,128}$/;

/** Deterministic, collision-free profile directory slug per Servix (orgId, userId). */
export function hermesProfileSlug(orgId: string, userId: string): string {
  return `u${createHash('sha256').update(`${orgId}:${userId}`).digest('hex').slice(0, 16)}`;
}

function parseJsonScalar(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed || trimmed === 'null') return null;
  try {
    const parsed = JSON.parse(trimmed) as unknown;
    return typeof parsed === 'string' && parsed.trim() ? parsed.trim() : null;
  } catch {
    const clean = trimmed.replace(/^"|"$/g, '').trim();
    return clean && clean !== 'null' ? clean : null;
  }
}

/** Parses `hermes auth list` text without ever touching credential files or secret values. */
export function parseHermesAuthList(output: string, activeProvider: string | null): HermesConfiguredProvider[] {
  const providers: HermesConfiguredProvider[] = [];
  let current: HermesConfiguredProvider | null = null;
  for (const rawLine of output.split('\n')) {
    const line = rawLine.trimEnd();
    const header = /^([a-z0-9:_-]+)\s+\((\d+)\s+credentials?\):/.exec(line.trim());
    if (header) {
      const id = header[1]!;
      current = {
        provider: id,
        name: PROVIDER_NAMES[id as HermesProviderId] ?? id,
        credentialCount: Number(header[2]) || 0,
        labels: [],
        authType: 'api_key',
        active: activeProvider === id,
      };
      providers.push(current);
      continue;
    }
    if (!current) continue;
    const row = /^#\d+\s+(.+?)\s+(api_key|oauth|oauth_\w+)\s+id=[a-z0-9]+/i.exec(line.trim());
    if (row) {
      const label = row[1]!.trim();
      if (label) current.labels.push(label);
      current.authType = row[2]!.trim();
    } else if (!line.trim()) {
      current = null;
    }
  }
  return providers;
}

/** Resolves effective Hermes home (`eff_home`) and whether Servix owns the sandbox (`sandbox=1`) vs a pre-existing host install (`sandbox=0`). */
export function hermesLayoutVars(base: string, home: string, profileSlug?: string): string {
  const probe = profileSlug ? ` || [ -d ${q(`${base}/home/profiles/${profileSlug}`)} ]` : '';
  return `if [ -f ${q(`${base}/install/hermes_cli/main.py`)} ]${probe} || grep -qs ${HERMES_RUN_USER} "$(command -v hermes 2>/dev/null || true)" 2>/dev/null; then eff_home=${q(`${base}/home`)}; sandbox=1; else eff_home=${q(`${home}/.hermes`)}; sandbox=0; fi`;
}

function syncProfilesShell(base: string, home: string, modelProvider?: string, defaultModel?: string, baseUrl?: string | null): string {
  const lines = [
    hermesLayoutVars(base, home),
    `for p in "$eff_home/profiles"/u*; do`,
    `  [ -d "$p" ] || continue`,
    `  [ -f "$eff_home/auth.json" ] && cp -p "$eff_home/auth.json" "$p/auth.json" && chmod 600 "$p/auth.json" || rm -f "$p/auth.json"`,
    `  [ -f "$eff_home/.env" ] && cp -p "$eff_home/.env" "$p/.env" && chmod 600 "$p/.env" || rm -f "$p/.env"`,
    `  if [ "$sandbox" = 1 ] && [ "$(id -u)" = 0 ] && id -u ${HERMES_RUN_USER} >/dev/null 2>&1; then chown -R ${HERMES_RUN_USER} "$p"; fi`,
    `  slug=$(basename "$p")`,
    ...(modelProvider ? [`  hermes -p "$slug" config set model.provider ${q(modelProvider)} >/dev/null 2>&1 || true`] : []),
    ...(defaultModel ? [`  hermes -p "$slug" config set model.default ${q(defaultModel)} >/dev/null 2>&1 || true`] : []),
    ...(baseUrl === null
      ? [`  hermes -p "$slug" config unset model.base_url >/dev/null 2>&1 || true`]
      : baseUrl
        ? [`  hermes -p "$slug" config set model.base_url ${q(baseUrl)} >/dev/null 2>&1 || true`]
        : []),
    `done`,
  ];
  return lines.join('\n');
}

export async function getHermesConfig(target: Target, d: RuntimeDetection, home: string): Promise<HermesConfigOverview> {
  const base = hermesBaseDir(d.os.family);
  const env = runtimeEnv(d.toolsDir, home);
  const script = [
    `command -v hermes >/dev/null 2>&1 || { echo "NOT_INSTALLED"; exit 0; }`,
    `ver=$(hermes --version 2>&1 | head -n 1) || { echo "BROKEN"; exit 0; }`,
    hermesLayoutVars(base, home),
    `hermes_home="$eff_home"`,
    `if [ "$sandbox" = 1 ]; then`,
    `  hermes_inst=${q(`${base}/install`)}`,
    `  run_user=$(id -un ${HERMES_RUN_USER} 2>/dev/null || true)`,
    `else`,
    `  hermes_inst=${q(`${home}/.hermes/hermes-agent`)}`,
    `  run_user=$(id -un)`,
    `fi`,
    `commit=$(git -C "$hermes_inst" rev-parse --short=12 HEAD 2>/dev/null || true)`,
    `prov=$(hermes config get model.provider --json 2>/dev/null || true)`,
    `mod=$(hermes config get model.default --json 2>/dev/null || true)`,
    `burl=$(hermes config get model.base_url --json 2>/dev/null || true)`,
    `auth=$(hermes auth list 2>/dev/null || true)`,
    `has_gemini=$(grep -qs '^GEMINI_API_KEY=.' "$hermes_home/.env" && echo 1 || echo 0)`,
    `has_openai_env=$(grep -qs '^OPENAI_API_KEY=.' "$hermes_home/.env" && echo 1 || echo 0)`,
    `backups=$(find "$hermes_home/state-snapshots" "$hermes_home/backups" -maxdepth 2 -type f 2>/dev/null | wc -l | tr -d ' ')`,
    `sessions=$(node -e 'const fs=require("fs");try{const j=JSON.parse(fs.readFileSync(process.argv[1],"utf8"));console.log(Object.keys(j).length)}catch{console.log(0)}' ${q(`${base}/chat-sessions.json`)} 2>/dev/null || echo 0)`,
    `gw_info=$(node -e 'const fs=require("fs");try{const s=JSON.parse(fs.readFileSync(process.argv[1],"utf8"));const pid=Number(s.pid||0);let alive=false;if(pid>0){try{process.kill(pid,0);alive=true}catch{}}const con=alive&&s.platforms&&typeof s.platforms==="object"?Object.values(s.platforms).filter((p)=>p&&p.state==="connected").length:0;console.log((alive?"1":"0")+":"+con)}catch{console.log("0:0")}' "$hermes_home/gateway_state.json" 2>/dev/null || echo 0:0)`,
    `node -e 'console.log(JSON.stringify({home:process.argv[13],ver:process.argv[1],commit:process.argv[2]||null,runUser:process.argv[3]||null,prov:process.argv[4],mod:process.argv[5],burl:process.argv[6],auth:process.argv[7],hasGemini:process.argv[8]==="1",hasOpenAiEnv:process.argv[9]==="1",backups:Number(process.argv[10])||0,sessions:Number(process.argv[11])||0,gwRunning:(process.argv[12]||"").startsWith("1:"),gwConnected:Number((process.argv[12]||"").split(":")[1])||0}))' "$ver" "$commit" "$run_user" "$prov" "$mod" "$burl" "$auth" "$has_gemini" "$has_openai_env" "$backups" "$sessions" "$gw_info" "$hermes_home"`,
  ].join('\n');

  const r = await target.exec(script, { env, timeoutMs: 30_000 });
  const last = r.output.trim().split('\n').at(-1) ?? '';
  const hermesHome = `${base}/home`;
  if (last === 'NOT_INSTALLED' || last === 'BROKEN' || r.code !== 0) {
    return {
      installed: last === 'BROKEN',
      broken: last === 'BROKEN',
      version: null,
      commit: null,
      channel: 'stable',
      runAsUser: null,
      hermesHome,
      activeProvider: null,
      defaultModel: null,
      baseUrl: null,
      configuredProviders: [],
      backupsCount: 0,
      activeSessionsCount: 0,
    };
  }

  let data: {
    home?: string;
    ver: string;
    commit: string | null;
    runUser: string | null;
    prov: string;
    mod: string;
    burl: string;
    auth: string;
    hasGemini: boolean;
    hasOpenAiEnv: boolean;
    backups: number;
    sessions: number;
    gwRunning?: boolean;
    gwConnected?: number;
  };
  try {
    data = JSON.parse(last) as typeof data;
  } catch {
    throw new AgentError(500, 'HERMES_INSPECT_FAILED', 'Could not inspect Hermes configuration');
  }

  const activeProvider = parseJsonScalar(data.prov);
  const defaultModel = parseJsonScalar(data.mod);
  const baseUrl = parseJsonScalar(data.burl);
  const providers = parseHermesAuthList(data.auth, activeProvider);
  if (data.hasGemini && !providers.some((p) => p.provider === 'gemini')) {
    providers.push({
      provider: 'gemini',
      name: PROVIDER_NAMES.gemini,
      credentialCount: 1,
      labels: ['API key (.env)'],
      authType: 'api_key',
      active: activeProvider === 'gemini',
    });
  }
  const hasCustomUrl = !!baseUrl && baseUrl !== 'https://openrouter.ai/api/v1';
  if ((activeProvider === 'custom' || (data.hasOpenAiEnv && hasCustomUrl)) && !providers.some((p) => p.provider === 'custom')) {
    providers.push({
      provider: 'custom',
      name: PROVIDER_NAMES.custom,
      credentialCount: 1,
      labels: [baseUrl || 'Local endpoint'],
      authType: 'endpoint',
      active: activeProvider === 'custom',
    });
  }
  if (activeProvider === 'lmstudio' && !providers.some((p) => p.provider === 'lmstudio')) {
    providers.push({
      provider: 'lmstudio',
      name: PROVIDER_NAMES.lmstudio,
      credentialCount: 1,
      labels: [baseUrl || 'http://127.0.0.1:1234/v1'],
      authType: 'endpoint',
      active: true,
    });
  }

  return {
    installed: true,
    broken: false,
    version: data.ver.trim() || null,
    commit: data.commit,
    channel: 'stable',
    runAsUser: data.runUser,
    hermesHome: data.home ?? hermesHome,
    activeProvider,
    defaultModel,
    baseUrl,
    configuredProviders: providers,
    backupsCount: data.backups,
    activeSessionsCount: data.sessions,
    gatewayRunning: !!data.gwRunning,
    connectedPlatformsCount: data.gwConnected ?? 0,
  };
}

/**
 * Configures a provider credential or local endpoint using Hermes's own CLI (`hermes auth add` / `hermes config set`).
 * Secrets are passed exclusively on stdin (`ExecOptions.input`) — never on argv where `ps` could observe them.
 */
export async function configureHermesProvider(target: Target, d: RuntimeDetection, home: string, input: ConfigureHermesProviderInput): Promise<HermesConfigOverview> {
  const base = hermesBaseDir(d.os.family);
  const env = runtimeEnv(d.toolsDir, home);
  const check = await target.exec('command -v hermes >/dev/null 2>&1', { env, timeoutMs: 10_000 });
  if (check.code !== 0) throw new AgentError(422, 'HERMES_NOT_INSTALLED', 'Install Hermes Agent first under AI Agents');

  const provider = input.provider;
  const requiresKey = provider !== 'custom' && provider !== 'lmstudio';
  if (requiresKey && !input.apiKey) throw new AgentError(400, 'API_KEY_REQUIRED', `${PROVIDER_NAMES[provider]} requires an API key`);
  if (provider === 'custom' && !input.baseUrl) throw new AgentError(400, 'BASE_URL_REQUIRED', 'A local or custom endpoint requires a base URL');

  const label = input.label?.trim() || `${PROVIDER_NAMES[provider]} (Servix)`;
  const envKey = ENV_ONLY_KEY[provider];
  const commands: string[] = ['set -eu', hermesLayoutVars(base, home)];
  let stdinBuf: Buffer | undefined;

  if (input.apiKey) {
    stdinBuf = Buffer.from(`${input.apiKey}\n`, 'utf8');
    if (envKey) {
      commands.push(
        `env_file="$eff_home/.env"`,
        `mkdir -p "$eff_home"`,
        `touch "$env_file"`,
        `chmod 600 "$env_file"`,
        `node -e 'const fs=require("fs");const [f,k]=process.argv.slice(1);const v=fs.readFileSync(0,"utf8").replace(/[\\r\\n]+$/,"");const lines=fs.readFileSync(f,"utf8").split(/\\r?\\n/).filter((l)=>!l.startsWith(k+"=") && l!=="");lines.push(k+"="+v);fs.writeFileSync(f,lines.join("\\n")+"\\n",{mode:0o600})' "$env_file" ${q(envKey)}`,
        `if [ "$sandbox" = 1 ] && [ "$(id -u)" = 0 ] && id -u ${HERMES_RUN_USER} >/dev/null 2>&1; then chown ${HERMES_RUN_USER} "$env_file"; fi`,
      );
    } else {
      commands.push(`hermes auth add ${q(provider)} --type api-key --priority 0 --label ${q(label)}`);
    }
  }

  let syncBaseUrl: string | null | undefined;
  if (input.baseUrl) {
    commands.push(`hermes config set model.base_url ${q(input.baseUrl)} >/dev/null`);
    syncBaseUrl = input.baseUrl;
  } else if (input.makeDefault && provider === 'openrouter') {
    commands.push(`hermes config unset model.base_url >/dev/null 2>&1 || true`);
    syncBaseUrl = null;
  }

  if (input.makeDefault) {
    commands.push(`hermes config set model.provider ${q(provider)} >/dev/null`);
    if (input.defaultModel) {
      commands.push(`hermes config set model.default ${q(input.defaultModel)} >/dev/null`);
    }
  }

  commands.push(
    syncProfilesShell(base, home, input.makeDefault ? provider : undefined, input.makeDefault ? input.defaultModel : undefined, syncBaseUrl),
  );

  const r = await target.exec(commands.join('\n'), { env, ...(stdinBuf && { input: stdinBuf }), timeoutMs: 60_000 });
  if (r.code !== 0) {
    throw new AgentError(422, 'HERMES_CONFIG_FAILED', r.output.trim().split('\n').at(-1)?.slice(0, 300) || 'Failed to configure Hermes provider');
  }
  return getHermesConfig(target, d, home);
}

/** Switches active provider and default model via `hermes config set`, syncing isolated user profiles. */
export async function setHermesModel(target: Target, d: RuntimeDetection, home: string, input: SetHermesModelInput): Promise<HermesConfigOverview> {
  const base = hermesBaseDir(d.os.family);
  const env = runtimeEnv(d.toolsDir, home);
  const syncBaseUrl = input.baseUrl ?? (input.provider === 'openrouter' ? null : undefined);
  const script = [
    `set -eu`,
    `command -v hermes >/dev/null 2>&1`,
    `hermes config set model.provider ${q(input.provider)} >/dev/null`,
    `hermes config set model.default ${q(input.defaultModel)} >/dev/null`,
    ...(input.baseUrl
      ? [`hermes config set model.base_url ${q(input.baseUrl)} >/dev/null`]
      : input.provider === 'openrouter'
        ? [`hermes config unset model.base_url >/dev/null 2>&1 || true`]
        : []),
    syncProfilesShell(base, home, input.provider, input.defaultModel, syncBaseUrl),
  ].join('\n');

  const r = await target.exec(script, { env, timeoutMs: 45_000 });
  if (r.code !== 0) {
    throw new AgentError(422, 'HERMES_CONFIG_FAILED', r.output.trim().split('\n').at(-1)?.slice(0, 300) || 'Failed to update Hermes model');
  }
  return getHermesConfig(target, d, home);
}

/** Removes credentials / endpoint config for one Hermes provider and updates active selection if needed. */
export async function removeHermesProvider(target: Target, d: RuntimeDetection, home: string, provider: HermesProviderId): Promise<HermesConfigOverview> {
  const base = hermesBaseDir(d.os.family);
  const env = runtimeEnv(d.toolsDir, home);
  const envKey = ENV_ONLY_KEY[provider];
  const cmds: string[] = ['set -u', `command -v hermes >/dev/null 2>&1 || exit 1`, hermesLayoutVars(base, home)];
  if (envKey) {
    cmds.push(
      `env_file="$eff_home/.env"`,
      `if [ -f "$env_file" ]; then node -e 'const fs=require("fs");const [f,k]=process.argv.slice(1);const lines=fs.readFileSync(f,"utf8").split(/\\r?\\n/).filter((l)=>!l.startsWith(k+"=") && l!=="");fs.writeFileSync(f,lines.length?lines.join("\\n")+"\\n":"",{mode:0o600})' "$env_file" ${q(envKey)}; fi`,
    );
  }
  if (provider === 'custom' || provider === 'lmstudio') {
    cmds.push(`hermes config unset model.base_url >/dev/null 2>&1 || true`);
    cmds.push(`cur=$(hermes config get model.provider --json 2>/dev/null | tr -d '"\\r\\n ' || true); if [ "$cur" = ${q(provider)} ]; then hermes config set model.provider auto >/dev/null 2>&1 || true; fi`);
  }
  if (!envKey && provider !== 'lmstudio') {
    cmds.push(`hermes auth logout ${q(provider)} >/dev/null 2>&1 || true`);
    cmds.push(`for _ in 1 2 3 4 5 6 7 8 9 10; do hermes auth remove ${q(provider)} 1 >/dev/null 2>&1 || break; done`);
  }
  cmds.push(
    `cur=$(hermes config get model.provider --json 2>/dev/null | tr -d '"\\r\\n ' || true); if [ "$cur" = ${q(provider)} ]; then hermes config set model.provider auto >/dev/null 2>&1 || true; fi`,
    syncProfilesShell(base, home, undefined, undefined, provider === 'custom' || provider === 'lmstudio' ? null : undefined),
  );

  await target.exec(cmds.join('\n'), { env, timeoutMs: 45_000 });
  return getHermesConfig(target, d, home);
}

/** Ensures an isolated per-user Hermes profile exists and has current provider credentials without shared memories. */
export async function ensureHermesUserProfile(target: Target, d: RuntimeDetection, home: string, orgId: string, userId: string): Promise<string> {
  const base = hermesBaseDir(d.os.family);
  const slug = hermesProfileSlug(orgId, userId);
  const env = runtimeEnv(d.toolsDir, home);
  const script = [
    `set -eu`,
    hermesLayoutVars(base, home, slug),
    `pDir="$eff_home/profiles/${slug}"`,
    `if [ ! -d "$pDir" ]; then`,
    `  hermes profile create ${q(slug)} --clone --no-alias >/dev/null`,
    `  hermes -p ${q(slug)} config set auth.adopt_external_logins false >/dev/null 2>&1 || true`,
    `fi`,
    `rm -rf "$pDir/memories"`,
    `[ -f "$eff_home/auth.json" ] && cp -p "$eff_home/auth.json" "$pDir/auth.json" && chmod 600 "$pDir/auth.json" || true`,
    `[ -f "$eff_home/.env" ] && cp -p "$eff_home/.env" "$pDir/.env" && chmod 600 "$pDir/.env" || true`,
    `if [ "$sandbox" = 1 ] && [ "$(id -u)" = 0 ] && id -u ${HERMES_RUN_USER} >/dev/null 2>&1; then chown -R ${HERMES_RUN_USER} "$pDir"; fi`,
  ].join('\n');
  await target.exec(script, { env, timeoutMs: 30_000 });
  return slug;
}

const sessionKey = (orgId: string, userId: string, chatId: string) => `${orgId}:${userId}:${chatId}`;

export async function getHermesChatSession(target: Target, d: RuntimeDetection, orgId: string, userId: string, chatId: string): Promise<string | null> {
  const base = hermesBaseDir(d.os.family);
  const key = sessionKey(orgId, userId, chatId);
  const r = await target.exec(
    `node -e 'const fs=require("fs");try{const j=JSON.parse(fs.readFileSync(process.argv[1],"utf8"));const v=j[process.argv[2]];if(v&&typeof v.sessionId==="string")process.stdout.write(v.sessionId)}catch{}' ${q(`${base}/chat-sessions.json`)} ${q(key)}`,
    { timeoutMs: 10_000 },
  );
  const sid = r.output.trim();
  return r.code === 0 && SAFE_SESSION_ID.test(sid) ? sid : null;
}

export async function setHermesChatSession(target: Target, d: RuntimeDetection, orgId: string, userId: string, chatId: string, sessionId: string): Promise<void> {
  if (!SAFE_SESSION_ID.test(sessionId)) return;
  const base = hermesBaseDir(d.os.family);
  const key = sessionKey(orgId, userId, chatId);
  const slug = hermesProfileSlug(orgId, userId);
  await target.exec(
    `mkdir -p ${q(base)} && node -e 'const fs=require("fs");const [f,k,sid,p]=process.argv.slice(1);let j={};try{j=JSON.parse(fs.readFileSync(f,"utf8"))}catch{}j[k]={sessionId:sid,profile:p,updatedAt:new Date().toISOString()};fs.writeFileSync(f,JSON.stringify(j,null,2),{mode:0o600})' ${q(`${base}/chat-sessions.json`)} ${q(key)} ${q(sessionId)} ${q(slug)}`,
    { timeoutMs: 10_000 },
  );
}

export async function deleteHermesChatSession(target: Target, d: RuntimeDetection, chatId: string, orgId?: string, userId?: string): Promise<void> {
  const base = hermesBaseDir(d.os.family);
  const prefix = orgId && userId ? `${orgId}:${userId}:${chatId}` : `:${chatId}`;
  const exact = !!(orgId && userId);
  await target.exec(
    `[ -f ${q(`${base}/chat-sessions.json`)} ] || exit 0; node -e 'const fs=require("fs");const [f,needle,exact]=process.argv.slice(1);let j={};try{j=JSON.parse(fs.readFileSync(f,"utf8"))}catch{process.exit(0)}for(const k of Object.keys(j))if(exact==="1"?k===needle:k.endsWith(needle))delete j[k];fs.writeFileSync(f,JSON.stringify(j,null,2),{mode:0o600})' ${q(`${base}/chat-sessions.json`)} ${q(prefix)} ${exact ? '1' : '0'}`,
    { timeoutMs: 10_000 },
  );
}

/** Clears mapped Hermes chat sessions for one Servix user or the entire organization (`scope === 'all'`). */
export async function resetHermesSessions(target: Target, d: RuntimeDetection, orgId: string, userId: string | undefined, scope: 'mine' | 'all'): Promise<{ cleared: number }> {
  const base = hermesBaseDir(d.os.family);
  const prefix = scope === 'all' ? `${orgId}:` : `${orgId}:${userId ?? ''}:`;
  if (scope === 'mine' && (!userId || !SAFE_SLUG.test(hermesProfileSlug(orgId, userId)))) {
    return { cleared: 0 };
  }
  const r = await target.exec(
    `[ -f ${q(`${base}/chat-sessions.json`)} ] || { echo 0; exit 0; }; node -e 'const fs=require("fs");const [f,prefix]=process.argv.slice(1);let j={};try{j=JSON.parse(fs.readFileSync(f,"utf8"))}catch{console.log(0);process.exit(0)}let n=0;for(const k of Object.keys(j))if(k.startsWith(prefix)){delete j[k];n++}fs.writeFileSync(f,JSON.stringify(j,null,2),{mode:0o600});console.log(n)' ${q(`${base}/chat-sessions.json`)} ${q(prefix)}`,
    { timeoutMs: 10_000 },
  );
  return { cleared: Number(r.output.trim().split('\n').at(-1)) || 0 };
}
