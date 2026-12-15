// Author: RAUSHAN KUMAR CHAUDHARY
import { defineCliTool, type ParsedOutput } from '../cli-types.js';
import { clip, json, plain, toolLine } from './parse-util.js';

/**
 * The Hermes Servix was tried with (v1.0.4): what an install brings when Hermes's newest release cannot be
 * asked for. Otherwise an install brings that newest release — the one the card names — so a Hermes just installed
 * is not shown as out of date.
 */
export const HERMES_COMMIT = '3158e0779add50282a6fa69e16e4eb2a26a9a623';

/** Unprivileged OS account that owns and runs the Servix-managed Hermes runtime. */
export const HERMES_RUN_USER = 'servix-hermes';

/**
 * What an answer in AI Chat may use of Hermes: only its task list (`todo`), alongside Servix's `run_command` MCP tool.
 * Terminal, file editing, code execution, web fetch/search, and self-modifying skills are turned off so untrusted
 * pages cannot drive `run_command` or persist instructions across sessions.
 */
const TOOLSETS = ['todo'];

/** "provider:model" as Servix names a model for Hermes ("nvidia:openai/gpt-oss-20b"); a model alone leaves the provider to Hermes. */
export function hermesModel(model: string | undefined): { provider?: string; model?: string } {
  if (!model) return {};
  const at = model.indexOf(':');
  const provider = at > 0 ? model.slice(0, at) : '';
  return /^[a-z0-9-]+$/.test(provider) ? { provider, model: model.slice(at + 1) || undefined } : { model };
}

/** Hermes's tools answer in JSON ({"output": …, "exit_code": 0}, {"content": …}): what a person wants to see of it is the text inside. */
function resultText(output: unknown): string {
  if (typeof output !== 'string') return '';
  const j = json(output);
  if (!j) return output;
  const text = [j.error, j.output, j.result, j.content, j.diff].find((v) => typeof v === 'string' && v);
  return typeof text === 'string' ? (typeof j.exit_code === 'number' && j.exit_code !== 0 ? `${text}\n(exit ${j.exit_code})` : text) : output;
}

const INSTALL_COMMAND = [
  `repo=https://github.com/NousResearch/hermes-agent`,
  `base="\${HOST_HERMES_DIR:-$([ -d /mnt/user/appdata/servix ] && [ -f /etc/unraid-version ] && echo /mnt/user/appdata/servix/hermes || echo /var/lib/servix/hermes)}"`,
  `tag=$(curl -fsSL --max-time 20 https://api.github.com/repos/NousResearch/hermes-agent/releases/latest 2>/dev/null | sed -n 's/.*"tag_name": *"\\([A-Za-z0-9._-]*\\)".*/\\1/p' | head -n 1)`,
  // A tag with a note of its own answers twice: itself, then ("^{}") the commit it stands for.
  `commit=$([ -n "$tag" ] && git ls-remote "$repo.git" "refs/tags/$tag" "refs/tags/$tag^{}" 2>/dev/null | tail -n 1 | cut -f 1) || true`,
  `case "$commit" in *[!0-9a-f]* | "") commit=${HERMES_COMMIT}; echo "Hermes's newest release could not be asked for: installing the one Servix was tried with" ;; *) echo "Installing Hermes $tag ($commit)" ;; esac`,
  `if [ "$(id -u)" = 0 ]; then`,
  `  id -u ${HERMES_RUN_USER} >/dev/null 2>&1 || useradd -r -M -d "$base" -s /usr/sbin/nologin ${HERMES_RUN_USER} 2>/dev/null || useradd -r -M -d "$base" -s /sbin/nologin ${HERMES_RUN_USER} 2>/dev/null || adduser -S -D -h "$base" -s /sbin/nologin ${HERMES_RUN_USER} 2>/dev/null || true`,
  `fi`,
  `mkdir -p "$base/install" "$base/home" "$base/.local/bin" "$base/chat" "$HOME/.local/bin"`,
  `chmod 700 "$base/home" "$base/chat"`,
  `if [ "$(id -u)" = 0 ] && id -u ${HERMES_RUN_USER} >/dev/null 2>&1; then chown -R ${HERMES_RUN_USER} "$base"; fi`,
  `tmp_inst=$(mktemp /tmp/servix-hermes-install.XXXXXX.sh)`,
  `trap 'rm -f "$tmp_inst"' EXIT`,
  `curl -fsSL --max-time 30 "https://raw.githubusercontent.com/NousResearch/hermes-agent/$commit/scripts/install.sh" -o "$tmp_inst"`,
  `chmod 755 "$tmp_inst"`,
  `run_cmd="env HOME='$base' HERMES_HOME='$base/home' HERMES_INSTALL_DIR='$base/install' HERMES_REPO_URL='$repo.git' UV_NO_CONFIG=1 PATH='$base/.local/bin:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin' bash '$tmp_inst' --channel stable --commit '$commit' --non-interactive --skip-browser --skip-computer-use"`,
  `if [ "$(id -u)" = 0 ] && id -u ${HERMES_RUN_USER} >/dev/null 2>&1; then`,
  `  if command -v setpriv >/dev/null 2>&1; then`,
  `    setpriv --reuid=${HERMES_RUN_USER} --regid=${HERMES_RUN_USER} --init-groups -- sh -c "$run_cmd"`,
  `  else`,
  `    su -s /bin/sh ${HERMES_RUN_USER} -c "$run_cmd"`,
  `  fi`,
  `else`,
  `  sh -c "$run_cmd"`,
  `fi`,
  `rm -f "$tmp_inst"`,
  `cat > "$HOME/.local/bin/hermes" <<WRAPPER`,
  `#!/bin/sh`,
  `set -eu`,
  `base="\\\${HOST_HERMES_DIR:-$base}"`,
  `bin="$base/.local/bin/hermes"`,
  `[ -x "$bin" ] || bin="$base/install/venv/bin/hermes"`,
  `export HOME="$base" HERMES_HOME="$base/home" HERMES_INSTALL_DIR="$base/install" UV_NO_CONFIG=1`,
  `export PATH="$base/.local/bin:/usr/local/bin:/usr/bin:/bin"`,
  `if [ "\\$(id -u)" = 0 ]; then`,
  `  id -u ${HERMES_RUN_USER} >/dev/null 2>&1 || useradd -r -M -d "$base" -s /usr/sbin/nologin ${HERMES_RUN_USER} 2>/dev/null || useradd -r -M -d "$base" -s /sbin/nologin ${HERMES_RUN_USER} 2>/dev/null || adduser -S -D -h "$base" -s /sbin/nologin ${HERMES_RUN_USER} 2>/dev/null || true`,
  `  if id -u ${HERMES_RUN_USER} >/dev/null 2>&1; then`,
  `    if command -v setpriv >/dev/null 2>&1; then`,
  `      exec setpriv --reuid=${HERMES_RUN_USER} --regid=${HERMES_RUN_USER} --init-groups -- "$bin" "\\$@"`,
  `    elif command -v runuser >/dev/null 2>&1; then`,
  `      exec runuser -u ${HERMES_RUN_USER} -- "$bin" "\\$@"`,
  `    else`,
  `      exec su -s /bin/sh ${HERMES_RUN_USER} -c 'exec "$0" "$@"' "$bin" "\\$@"`,
  `    fi`,
  `  fi`,
  `fi`,
  `exec "$bin" "\\$@"`,
  `WRAPPER`,
  `chmod 755 "$HOME/.local/bin/hermes"`,
  `"$HOME/.local/bin/hermes" config set auth.adopt_external_logins false`,
].join('\n');

const STATUS_SCRIPT = [
  `set -u`,
  `auth_out=$(hermes auth list 2>/dev/null || true)`,
  `prov=$(hermes config get model.provider --json 2>/dev/null | tr -d "\\"\\r\\n " || true)`,
  `mod=$(hermes config get model.default --json 2>/dev/null | tr -d "\\"\\r\\n " || true)`,
  `burl=$(hermes config get model.base_url --json 2>/dev/null | tr -d "\\"\\r\\n " || true)`,
  `[ "$prov" != "null" ] || prov=""`,
  `[ "$mod" != "null" ] || mod=""`,
  `[ "$burl" != "null" ] || burl=""`,
  `pool_prov=$(printf "%s\\n" "$auth_out" | awk "/^[a-z0-9:_-]+ \\([1-9][0-9]* credentials?\\):/ { p=\\$1; sub(/\\(.*/, \\"\\", p); print p; exit }")`,
  `has_pool=0`,
  `if [ -n "$pool_prov" ] && ! printf "%s\\n" "$auth_out" | grep -q "signed out"; then has_pool=1; fi`,
  `has_local=0`,
  `case "$prov" in`,
  `  lmstudio) has_local=1 ;;`,
  `  custom|ollama|vllm|llamacpp) [ -n "$burl" ] && [ "$burl" != "https://openrouter.ai/api/v1" ] && has_local=1 ;;`,
  `esac`,
  `has_env=0`,
  `if [ "$has_pool" = 0 ] && [ "$has_local" = 0 ]; then`,
  `  status_out=$(hermes status 2>/dev/null || true)`,
  `  if printf "%s\\n" "$status_out" | grep -qE "API Key|GEMINI_API_KEY|OPENAI_API_KEY|OPENROUTER_API_KEY|ANTHROPIC_API_KEY" && printf "%s\\n" "$status_out" | grep -q "configured"; then has_env=1; fi`,
  `fi`,
  `[ "$has_pool" = 1 ] || [ "$has_local" = 1 ] || [ "$has_env" = 1 ] || exit 1`,
  `acct="$prov"`,
  `[ -n "$acct" ] && [ "$acct" != "auto" ] || acct="$pool_prov"`,
  `[ -n "$acct" ] || acct="configured"`,
  `node -e "console.log(JSON.stringify({account:process.argv[1],plan:process.argv[2]||null}))" "$acct" "$mod"`,
].join('\n');

const CHAT_MODELS_COMMAND = [
  `auth_out=$(hermes auth list 2>/dev/null || true);`,
  `prov=$(hermes config get model.provider --json 2>/dev/null | node -e 'try{console.log(JSON.parse(require("fs").readFileSync(0,"utf8"))||"")}catch{}' || true);`,
  `mod=$(hermes config get model.default --json 2>/dev/null | node -e 'try{console.log(JSON.parse(require("fs").readFileSync(0,"utf8"))||"")}catch{}' || true);`,
  `burl=$(hermes config get model.base_url --json 2>/dev/null | node -e 'try{console.log(JSON.parse(require("fs").readFileSync(0,"utf8"))||"")}catch{}' || true);`,
  `local_models="";`,
  `case "$prov" in custom|ollama|vllm|llamacpp|lmstudio) [ -n "$burl" ] && local_models=$(curl -fsS --max-time 3 "\${burl%/}/models" 2>/dev/null || true) ;; esac;`,
  `node -e '`,
  `const [auth, prov, mod, localRaw] = process.argv.slice(1);`,
  `const seen = new Set();`,
  `const emit = (id, label) => { if (!id || seen.has(id)) return; seen.add(id); console.log(id + "\\t" + label); };`,
  `if (mod) { const p = prov && prov !== "auto" ? prov + ":" : ""; emit(p + mod, mod + (prov && prov !== "auto" ? " · " + prov : "")); }`,
  `try { const j = JSON.parse(localRaw); for (const m of j.data || []) if (m && m.id) emit((prov || "custom") + ":" + m.id, m.id + " · Local"); } catch {}`,
  `const catalog = {`,
  `  openrouter: [["anthropic/claude-sonnet-4.6","Claude Sonnet 4.6 · OpenRouter"],["openai/gpt-5","GPT-5 · OpenRouter"],["google/gemini-2.5-pro","Gemini 2.5 Pro · OpenRouter"],["deepseek/deepseek-chat-v3","DeepSeek V3 · OpenRouter"]],`,
  `  anthropic: [["claude-sonnet-4-6","Claude Sonnet 4.6 · Anthropic"],["claude-opus-4-6","Claude Opus 4.6 · Anthropic"],["claude-haiku-4-5-20251001","Claude Haiku 4.5 · Anthropic"]],`,
  `  "openai-api": [["gpt-5","GPT-5 · OpenAI"],["gpt-4.1","GPT-4.1 · OpenAI"],["o3","o3 · OpenAI"]],`,
  `  gemini: [["gemini-2.5-pro","Gemini 2.5 Pro · Gemini"],["gemini-2.5-flash","Gemini 2.5 Flash · Gemini"]],`,
  `  deepseek: [["deepseek-chat","DeepSeek Chat · DeepSeek"],["deepseek-reasoner","DeepSeek Reasoner · DeepSeek"]],`,
  `  nvidia: [["openai/gpt-oss-120b","GPT-OSS 120B · NVIDIA"],["meta/llama-3.3-70b-instruct","Llama 3.3 70B · NVIDIA"]],`,
  `  xai: [["grok-4","Grok 4 · xAI"],["grok-3","Grok 3 · xAI"]],`,
  `  zai: [["glm-4.7","GLM-4.7 · Z.AI"]],`,
  `  "kimi-coding": [["kimi-for-coding","Kimi Coding · Moonshot"]],`,
  `  minimax: [["MiniMax-M2.5","MiniMax M2.5 · MiniMax"]],`,
  `};`,
  `const configured = new Set();`,
  `for (const line of auth.split("\\n")) { const m = /^([a-z0-9:_-]+)\\s+\\(\\d+\\s+credentials?\\):/.exec(line); if (m) configured.add(m[1]); }`,
  `if (prov && prov !== "auto") configured.add(prov);`,
  `for (const p of configured) for (const [m, label] of catalog[p] || []) emit(p + ":" + m, label);`,
  `' "$auth_out" "$prov" "$mod" "$local_models"`,
].join(' ');

/**
 * Direct in-process runner on Hermes's `run_agent.AIAgent` + `StreamJsonEmitter`.
 * Bypasses `hermes chat --format stream-json`'s `tui_gateway` RPC hop (Hermes v0.23.6+), which routes
 * turns into a long-lived gateway daemon that does not carry per-run `SERVIX_RUN_ID` for MCP relay calls.
 * Receives only non-secret run metadata in `sys.argv[2]`; the prompt arrives strictly on stdin.
 */
const DIRECT_PY = [
  'import json, logging, os, sys, uuid',
  'from datetime import datetime',
  'sys.path.insert(0, sys.argv[1])',
  'import hermes_bootstrap',
  'from agent.ssl_verify import install_truststore',
  'install_truststore()',
  'from hermes_cli.config import load_config',
  'from hermes_cli.runtime_provider import resolve_runtime_provider',
  'from hermes_cli.mcp_startup import set_mcp_server_filter, ensure_mcp_discovery_before_agent_build',
  'from hermes_cli.stream_json import StreamJsonEmitter',
  'from persistence_assembly import open_persistence, profile_scope',
  'from run_agent import AIAgent',
  'try:',
  '    from tools.mcp.runtime import shutdown_mcp_servers',
  'except ImportError:',
  '    from tools.mcp.lifecycle import shutdown_mcp_servers',
  'meta = json.loads(sys.argv[2])',
  'query = sys.stdin.read()',
  'cfg = load_config() or {}',
  'mcfg = cfg.get("model") or {}',
  'model = meta.get("model") or mcfg.get("default") or ""',
  'prov = meta.get("provider") or mcfg.get("provider") or "auto"',
  'runtime = resolve_runtime_provider(requested=prov, target_model=model)',
  'model = model or runtime.get("default_model") or ""',
  'toolsets = [t.strip() for t in (meta.get("toolsets") or "todo").split(",") if t.strip()]',
  'set_mcp_server_filter(toolsets)',
  'ensure_mcp_discovery_before_agent_build(logger=logging.getLogger("servix"), single_query=True, thread_name="servix-mcp")',
  'persistence = open_persistence(profile_scope(), eager=True)',
  'sid = meta.get("resumeSessionId") or (datetime.now().strftime("%Y%m%d_%H%M%S") + "_" + uuid.uuid4().hex[:6])',
  'history = None',
  'if meta.get("resumeSessionId") and persistence:',
  '    try:',
  '        persistence.sessions.reopen(sid)',
  '        rows = persistence.messages.read_conversation(sid)',
  '        history = [m.as_openai_message() for m in rows] or None',
  '    except Exception:',
  '        history = None',
  'if not history and persistence:',
  '    try:',
  '        persistence.sessions.create_exclusive(sid, source="tool", model=model or None)',
  '    except Exception:',
  '        pass',
  'emitter = StreamJsonEmitter(model=model, session_id=sid)',
  'rc = 1',
  'try:',
  '    agent = AIAgent(',
  '        model=model,',
  '        base_url=runtime.get("base_url"),',
  '        api_key=runtime.get("api_key"),',
  '        provider=runtime.get("provider"),',
  '        requested_provider=runtime.get("requested_provider"),',
  '        api_mode=runtime.get("api_mode"),',
  '        acp_command=runtime.get("command"),',
  '        acp_args=list(runtime.get("args") or []),',
  '        credential_pool=runtime.get("credential_pool"),',
  '        max_iterations=meta.get("maxTurns") or 60,',
  '        enabled_toolsets=toolsets,',
  '        quiet_mode=True,',
  '        tool_progress_mode="off",',
  '        skip_context_files=True,',
  '        load_soul_identity=False,',
  '        skip_memory=True,',
  '        skip_background_review=True,',
  '        session_id=sid,',
  '        platform="tool",',
  '        session_db=persistence,',
  '        persistence=persistence,',
  '    )',
  '    emitter.attach(agent)',
  '    res = agent.run_conversation(query, conversation_history=history)',
  '    rc = emitter.emit_result(res, session_id=getattr(agent, "session_id", None) or sid)',
  'except Exception as e:',
  '    rc = emitter.emit_result({"failed": True, "error": str(e)}, session_id=sid, exit_code=1)',
  'finally:',
  '    try:',
  '        shutdown_mcp_servers()',
  '    except Exception:',
  '        pass',
  '    try:',
  '        persistence.close()',
  '    except Exception:',
  '        pass',
  'sys.exit(rc)',
].join('\n');

const HEADLESS_SCRIPT = [
  `set -eu`,
  `bin=$(command -v hermes)`,
  `rc=$("$bin" --print-runtime-command --module cli)`,
  `py=$(node -e 'process.stdout.write(JSON.parse(process.argv[1])[0]||"")' "$rc")`,
  `inst=$(node -e 'const j=JSON.parse(process.argv[1]);const s=j.join(" ");const k="sys.path.insert(0, ";const i=s.indexOf(k);if(i<0)process.exit(1);const q=s[i+k.length];const e=s.indexOf(q,i+k.length+1);process.stdout.write(s.slice(i+k.length+1,e))' "$rc")`,
  `base="\${HOST_HERMES_DIR:-$([ "$(uname -s)" = Darwin ] && echo /usr/local/var/servix/hermes || { [ -d /mnt/user/appdata/servix ] && [ -f /etc/unraid-version ] && echo /mnt/user/appdata/servix/hermes || echo /var/lib/servix/hermes; })}"`,
  `if [ -f "$base/install/hermes_cli/main.py" ] || grep -qs ${HERMES_RUN_USER} "$bin" 2>/dev/null; then`,
  `  eh="$base/home"; sandbox=1`,
  `else`,
  `  eh="\${HOME:-/root}/.hermes"; sandbox=0`,
  `fi`,
  `prof=$(node -e 'process.stdout.write(JSON.parse(process.argv[1]).profile||"")' "$1")`,
  `[ -n "$prof" ] && export HERMES_HOME="$eh/profiles/$prof" || export HERMES_HOME="$eh"`,
  `export HERMES_IGNORE_RULES=1 HERMES_SESSION_SOURCE=tool HERMES_SESSION_SOURCE_EXPLICIT=1 HERMES_SINGLE_QUERY_SESSION=1`,
  `py_code='${DIRECT_PY}'`,
  `if [ "$sandbox" = 1 ] && [ "$(id -u)" = 0 ] && id -u ${HERMES_RUN_USER} >/dev/null 2>&1; then`,
  `  export HOME="$base" HERMES_INSTALL_DIR="$base/install" UV_NO_CONFIG=1`,
  `  if command -v setpriv >/dev/null 2>&1; then`,
  `    exec setpriv --reuid=${HERMES_RUN_USER} --regid=${HERMES_RUN_USER} --init-groups -- "$py" -I -c "$py_code" "$inst" "$1"`,
  `  elif command -v runuser >/dev/null 2>&1; then`,
  `    exec runuser -u ${HERMES_RUN_USER} -- "$py" -I -c "$py_code" "$inst" "$1"`,
  `  else`,
  `    exec su -s /bin/sh ${HERMES_RUN_USER} -c 'exec env HERMES_HOME="$0" SERVIX_RUN_ID="\${1:-}" HERMES_IGNORE_RULES=1 HERMES_SESSION_SOURCE=tool HERMES_SESSION_SOURCE_EXPLICIT=1 HERMES_SINGLE_QUERY_SESSION=1 "$2" -I -c "$3" "$4" "$5"' "$HERMES_HOME" "\${SERVIX_RUN_ID:-}" "$py" "$py_code" "$inst" "$1"`,
  `  fi`,
  `fi`,
  `exec "$py" -I -c "$py_code" "$inst" "$1"`,
].join('\n');

/**
 * Hermes Agent (`hermes`) — Nous Research, MIT. Servix-managed open runtime isolated under an unprivileged
 * `servix-hermes` OS account (`HERMES_RUN_USER`). Works with any API-key provider or local OpenAI-compatible
 * endpoint (`Ollama`, `vLLM`, `LM Studio`), configured through Servix forms or `hermes model`.
 * https://hermes-agent.nousresearch.com/docs · one-shot runs: reference/cli-commands.md, hermes_cli/stream_json.py.
 */
export default defineCliTool({
  key: 'hermes',
  name: 'Hermes Agent',
  vendor: 'Hermes Agent',
  providerKey: 'hermes',
  binary: 'hermes',
  homepage: 'https://hermes-agent.nousresearch.com',
  docs: 'https://hermes-agent.nousresearch.com/docs',
  install: [
    {
      kind: 'script',
      command: INSTALL_COMMAND,
      binDir: '$HOME/.local/bin',
    },
  ],
  prerequisites: ['curl', 'ca-certificates', 'bash', 'git', 'ripgrep', 'tar', 'xz'],
  configDir: '.hermes',
  commands: {
    version: ['hermes', '--version'],
    status: { kind: 'command', argv: ['sh', '-c', STATUS_SCRIPT], json: true },
    login: ['hermes', 'model'],
    logout: null,
  },
  chatModels: { command: CHAT_MODELS_COMMAND },
  latest: { github: 'NousResearch/hermes-agent' },
  update: 'hermes update --backup --yes --channel stable',
  headless: (o) => {
    const m = hermesModel(o.model);
    const meta = {
      // Only `todo` + Servix's `servix` MCP server (`run_command`); web, skills, terminal, file, and code_execution stay disabled.
      toolsets: [...TOOLSETS, ...(o.mcpServers ?? [])].join(','),
      ...(o.profile ? { profile: o.profile } : {}),
      ...(m.provider ? { provider: m.provider } : {}),
      ...(m.model ? { model: m.model } : {}),
      ...(o.maxTurns ? { maxTurns: o.maxTurns } : {}),
      ...(o.resumeSessionId ? { resumeSessionId: o.resumeSessionId } : {}),
    };
    return ['sh', '-c', HEADLESS_SCRIPT, '_', JSON.stringify(meta)];
  },
  headlessInput: (o) => (o.resumeSessionId ? o.prompt : o.systemPrompt ? `${o.systemPrompt}\n\n${o.prompt}` : o.prompt),
  streamsJson: true,
  // --format stream-json as Hermes writes it (hermes_cli/stream_json.py): {"type":"system","subtype":"init",model,session_id},
  // then the answer in small pieces ({"type":"text"}), every tool call ({"type":"tool_use",name,input}) and its end
  // ({"type":"tool_result",name,output,is_error}), and one {"type":"result",exit_code,text,tokens,error,session_id} that closes the run.
  createParser: () => {
    let said = '';
    const flush = (out: ParsedOutput) => {
      // Some models leave their own tool-call markers in the text ("<｜DSML｜ calls>").
      const text = said.replace(/<｜[^>\n]{0,80}>/g, '').trim();
      said = '';
      if (text) out.events.push({ kind: 'text', text: clip(text, 4000) });
    };
    return (line) => {
      const e = json(line);
      // Its session's name, written for whoever wants to continue it by hand: not something the agent said.
      if (!e) return /^session_id: \S+$/.test(line.trim()) ? { events: [] } : plain(line);
      const out: ParsedOutput = { events: [] };
      switch (e.type) {
        case 'system':
          if (e.subtype === 'init') {
            out.events.push({ kind: 'system', text: 'Hermes Agent started' });
            if (typeof e.model === 'string' && e.model) out.model = e.model;
            if (typeof e.session_id === 'string' && e.session_id) out.sessionId = e.session_id;
          }
          break;
        case 'text':
          // One event per thing said, not per piece: what was said is complete when a tool is called or the run ends.
          if (typeof e.text === 'string') said += e.text;
          break;
        case 'thinking':
        case 'reasoning':
          if (typeof e.text === 'string' && e.text.trim()) out.events.push({ kind: 'thinking', text: clip(e.text, 1000) });
          break;
        case 'tool_use':
          flush(out);
          out.events.push({ kind: 'tool', text: toolLine(String(e.name ?? 'tool'), e.input) });
          break;
        case 'tool_result':
          flush(out);
          out.events.push({ kind: e.is_error ? 'error' : 'tool_result', text: clip(resultText(e.output) || 'done', 800) });
          break;
        case 'result': {
          flush(out);
          const t: Record<string, any> = e.tokens ?? {};
          out.usage = { inputTokens: (t.input ?? 0) + (t.cache_read ?? 0) + (t.cache_write ?? 0), outputTokens: t.output ?? 0, costUsd: null };
          if (typeof e.session_id === 'string' && e.session_id) out.sessionId = e.session_id;
          const failed = e.exit_code !== 0 || !!e.error;
          if (e.error) out.events.push({ kind: 'error', text: clip(e.error, 800) });
          out.final = { ok: !failed, summary: clip(e.text || e.error || '', 8000) };
          break;
        }
        default:
          break;
      }
      return out;
    };
  },
});
