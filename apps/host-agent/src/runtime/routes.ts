// Author: RAUSHAN KUMAR CHAUDHARY
import { cliTool, type CliToolDefinition } from '@servix/ai';
import {
  applyHermesWhatsAppSchema,
  approveHermesPairingSchema,
  configureHermesProviderSchema,
  controlHermesGatewaySchema,
  hermesPlatformIdSchema,
  hermesProviderIdSchema,
  resetHermesSessionsSchema,
  revokeHermesPairingSchema,
  setHermesModelSchema,
  startHermesWhatsAppSchema,
  updateHermesPlatformSchema,
} from '@servix/validation';
import { AgentError, bad, notFound, type Routes } from '../http.js';
import {
  claimChatAttachments,
  cleanupChatAttachments,
  collectModifiedChatAttachments,
  downloadChatAttachment,
  getChatAttachmentMeta,
  prepareChatWorkspace,
  stageServerFileAttachment,
  uploadChatAttachment,
} from './chat-files.js';
import { server } from './detect.js';
import {
  applyWhatsAppOnboarding,
  approveHermesPairing,
  cancelWhatsAppOnboarding,
  controlHermesGateway,
  getHermesMessaging,
  getWhatsAppOnboardingStatus,
  installHermesCatalogPlatform,
  revokeHermesPairing,
  startWhatsAppOnboarding,
  testHermesPlatform,
  updateHermesPlatform,
} from './hermes-messaging.js';
import { configureHermesProvider, deleteHermesChatSession, getHermesConfig, removeHermesProvider, resetHermesSessions, setHermesModel } from './hermes.js';
import { startInstall, uninstall } from './install.js';
import { latestRelease } from './latest.js';
import { logout } from './logout.js';
import { runtimeEnv } from './paths.js';
import { answerRunCall, cancelAllRuns, cancelRun, runLines, startRun } from './runs.js';
import type { RelayTool } from './server-relay.js';
import { installSkills } from './skills.js';
import { listRuntimeTasks, runtimeTask } from './tasks.js';
import { toolStatus } from './tool-status.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** The organization a job or a run belongs to: only it reads them back. */
function orgOf(v: unknown): string {
  if (typeof v !== 'string' || !UUID.test(v)) throw new AgentError(400, 'INVALID_INPUT', 'Invalid organization');
  return v;
}

function toolsOf(v: unknown): CliToolDefinition[] {
  const keys = Array.isArray(v) ? v : typeof v === 'string' ? v.split(',') : [];
  const tools = keys.map((k) => (typeof k === 'string' ? cliTool(k.trim()) : undefined));
  if (!tools.length || tools.some((t) => !t)) throw bad('INVALID_INPUT', 'Unknown or missing CLI tool');
  return tools as CliToolDefinition[];
}

const SKILL_KEY = /^[a-z0-9-]{2,40}\/[a-z0-9._-]{1,80}$/;

/**
 * The AI agents on this server: what the server is (detected), the agent CLIs on it — installed, their version,
 * whether a newer one is out, signed in — installing, updating and removing them, the skills they all share,
 * and the answers of AI Chat, which one of them writes. All of it on the server itself, as root: the API decides
 * who may ask.
 */
export function runtimeRoutes(): Routes {
  return {
    // ── The server, the tools on it ──
    'GET /v1/runtime/detect': async () => (await server()).d,
    'GET /v1/runtime/tools': async ({ url }) => {
      const { target, home, d } = await server();
      const tools = toolsOf(url.searchParams.get('tools'));
      if (url.searchParams.get('fresh') === 'true') await Promise.all(tools.map((t) => latestRelease(t, true)));
      return toolStatus(target, d, tools, home);
    },
    'POST /v1/runtime/install': async ({ body }) => {
      const { target, home, d } = await server();
      return startInstall(orgOf(body.orgId), target, d, toolsOf(body.tools), home, body.update === true);
    },
    'POST /v1/runtime/uninstall': async ({ body }) => {
      const { target, home, d } = await server();
      return uninstall(target, d, toolsOf([body.tool])[0]!, home);
    },
    'POST /v1/runtime/logout': async ({ body }) => {
      const { target, home, d } = await server();
      return logout(target, d.toolsDir, toolsOf([body.tool])[0]!, home);
    },
    'GET /v1/runtime/tasks': async ({ url }) => listRuntimeTasks(orgOf(url.searchParams.get('orgId'))),
    'GET /v1/runtime/task': async ({ url }) => {
      const t = runtimeTask(url.searchParams.get('id') ?? '', orgOf(url.searchParams.get('orgId')));
      if (!t) throw notFound('Task');
      return t;
    },

    // ── The skills every agent on the server finds ──
    'POST /v1/runtime/skills': async ({ body }) => {
      const { target, home } = await server();
      const keys = Array.isArray(body.skills) ? body.skills.filter((k): k is string => typeof k === 'string' && SKILL_KEY.test(k)).slice(0, 300) : [];
      return { installed: await installSkills(target, home, keys, body.allowScripts === true) };
    },

    // ── AI Chat: an answer, and what it does to the server ──
    'POST /v1/runtime/runs': async ({ body }) => {
      const { target, home, d } = await server();
      const text = (v: unknown, max: number) => (typeof v === 'string' && v.length <= max ? v : undefined);
      const uuidOpt = (v: unknown) => (typeof v === 'string' && UUID.test(v) ? v : undefined);
      const prompt = text(body.prompt, 200_000);
      if (!prompt) throw bad('INVALID_INPUT', '"prompt" is required');
      return startRun({
        orgId: orgOf(body.orgId),
        userId: uuidOpt(body.userId),
        chatId: uuidOpt(body.chatId),
        turnPrompt: text(body.turnPrompt, 50_000),
        target,
        home,
        d,
        tool: toolsOf([body.tool])[0]!,
        headless: { prompt, systemPrompt: text(body.systemPrompt, 50_000), model: text(body.model, 100), maxTurns: typeof body.maxTurns === 'number' ? Math.min(500, Math.max(1, body.maxTurns)) : undefined },
        maxSeconds: Math.min(2 * 3600, Math.max(60, Number(body.maxSeconds) || 30 * 60)),
        tools: Array.isArray(body.tools)
          ? body.tools.filter((t): t is RelayTool => !!t && typeof t === 'object' && typeof (t as RelayTool).name === 'string' && /^[a-z_]{1,40}$/.test((t as RelayTool).name) && typeof (t as RelayTool).description === 'string' && typeof (t as RelayTool).parameters === 'object').slice(0, 40)
          : [],
      });
    },
    'GET /v1/runtime/runs/lines': async ({ url }) => runLines(url.searchParams.get('id') ?? '', orgOf(url.searchParams.get('orgId')), Number(url.searchParams.get('since') ?? 0)),
    'POST /v1/runtime/runs/tool-result': async ({ body }) => {
      if (typeof body.key !== 'string' || typeof body.text !== 'string') throw bad('INVALID_INPUT', '"key" and "text" are required');
      return answerRunCall(String(body.id ?? ''), orgOf(body.orgId), body.key, body.text.slice(0, 200_000), body.isError === true);
    },
    'POST /v1/runtime/runs/cancel': async ({ body }) => cancelRun(String(body.id ?? ''), orgOf(body.orgId)),
    /** The API asks this when it starts: no answer of before is followed any more. */
    'POST /v1/runtime/runs/cancel-all': async () => cancelAllRuns(),
    /** One shell command on the server, as root, with the agent CLIs on its PATH: what run_command does once the API has let it, and how a CLI's models are read. */
    'POST /v1/runtime/exec': async ({ body }) => {
      if (typeof body.command !== 'string' || !body.command.trim() || body.command.length > 100_000) throw bad('INVALID_INPUT', '"command" is required');
      const { target, home, d } = await server();
      const seconds = Math.min(3600, Math.max(5, Number(body.timeoutSeconds) || 120));
      const r = await target.exec(`cd "$HOME" 2>/dev/null || cd /\n${body.command}`, { env: runtimeEnv(d.toolsDir, home), timeoutMs: seconds * 1000 });
      return { code: r.code, output: r.output };
    },

    // ── AI Chat attachments: uploaded by the person, or created/modified by the agent ──
    'PUT /v1/runtime/chat-files/upload': async ({ req, url }) => {
      const { target, home } = await server();
      return uploadChatAttachment(req, target, home, url.searchParams.get('chatId'), url.searchParams.get('name'), url.searchParams.get('mime'));
    },
    'POST /v1/runtime/chat-files/from-server': async ({ body }) => {
      const { target, home } = await server();
      return stageServerFileAttachment(target, home, body.chatId, body.path);
    },
    'POST /v1/runtime/chat-files/prepare': async ({ body }) => {
      const { target, home } = await server();
      return prepareChatWorkspace(target, home, body.chatId);
    },
    'POST /v1/runtime/chat-files/claim': async ({ body }) => {
      const { home } = await server();
      return claimChatAttachments(body.chatId, body.ids, home);
    },
    'POST /v1/runtime/chat-files/collect': async ({ body }) => {
      const { target, home } = await server();
      return collectModifiedChatAttachments(target, home, body.chatId);
    },
    'GET /v1/runtime/chat-files/meta': async ({ url }) => getChatAttachmentMeta(url.searchParams.get('chatId'), url.searchParams.get('attachmentId')),
    'GET /v1/runtime/chat-files/download': async ({ url, res }) =>
      downloadChatAttachment(url.searchParams.get('chatId'), url.searchParams.get('attachmentId'), url.searchParams.get('inline') === '1', res),
    'POST /v1/runtime/chat-files/cleanup': async ({ body }) => {
      const { target, home, d } = await server();
      await cleanupChatAttachments(target, home, body.chatId);
      if (typeof body.chatId === 'string' && UUID.test(body.chatId)) {
        await deleteHermesChatSession(target, d, body.chatId).catch(() => undefined);
      }
      return { ok: true };
    },

    // ── Managed Hermes Agent configuration & per-user session isolation ──
    'GET /v1/runtime/hermes/config': async () => {
      const { target, home, d } = await server();
      return getHermesConfig(target, d, home);
    },
    'POST /v1/runtime/hermes/providers': async ({ body }) => {
      const parsed = configureHermesProviderSchema.safeParse(body);
      if (!parsed.success) throw bad('INVALID_INPUT', parsed.error.issues[0]?.message ?? 'Invalid provider configuration');
      const { target, home, d } = await server();
      return configureHermesProvider(target, d, home, parsed.data);
    },
    'POST /v1/runtime/hermes/model': async ({ body }) => {
      const parsed = setHermesModelSchema.safeParse(body);
      if (!parsed.success) throw bad('INVALID_INPUT', parsed.error.issues[0]?.message ?? 'Invalid model selection');
      const { target, home, d } = await server();
      return setHermesModel(target, d, home, parsed.data);
    },
    'POST /v1/runtime/hermes/providers/remove': async ({ body }) => {
      const parsed = hermesProviderIdSchema.safeParse(body.provider);
      if (!parsed.success) throw bad('INVALID_INPUT', 'Unknown Hermes provider');
      const { target, home, d } = await server();
      return removeHermesProvider(target, d, home, parsed.data);
    },
    'POST /v1/runtime/hermes/sessions/reset': async ({ body }) => {
      const parsed = resetHermesSessionsSchema.safeParse({ scope: body.scope });
      if (!parsed.success) throw bad('INVALID_INPUT', 'Invalid session reset scope');
      const userId = typeof body.userId === 'string' && UUID.test(body.userId) ? body.userId : undefined;
      const { target, d } = await server();
      return resetHermesSessions(target, d, orgOf(body.orgId), userId, parsed.data.scope);
    },

    // ── Managed Hermes Agent messaging gateway & platform configuration ──
    'GET /v1/runtime/hermes/messaging': async () => {
      const { target, home, d } = await server();
      return getHermesMessaging(target, d, home);
    },
    'POST /v1/runtime/hermes/messaging/platform': async ({ body }) => {
      const plat = hermesPlatformIdSchema.safeParse(body.platform);
      const parsed = updateHermesPlatformSchema.safeParse(body);
      if (!plat.success || !parsed.success) throw bad('INVALID_INPUT', parsed.success ? 'Invalid platform' : (parsed.error.issues[0]?.message ?? 'Invalid platform configuration'));
      const { target, home, d } = await server();
      return updateHermesPlatform(target, d, home, plat.data, parsed.data);
    },
    'POST /v1/runtime/hermes/messaging/platform/test': async ({ body }) => {
      const plat = hermesPlatformIdSchema.safeParse(body.platform);
      if (!plat.success) throw bad('INVALID_INPUT', 'Invalid platform');
      const { target, home, d } = await server();
      return testHermesPlatform(target, d, home, plat.data);
    },
    'POST /v1/runtime/hermes/messaging/catalog/install': async ({ body }) => {
      const name = hermesPlatformIdSchema.safeParse(body.name);
      if (!name.success) throw bad('INVALID_INPUT', 'Invalid catalog platform name');
      const { target, home, d } = await server();
      return installHermesCatalogPlatform(target, d, home, name.data);
    },
    'POST /v1/runtime/hermes/messaging/gateway': async ({ body }) => {
      const parsed = controlHermesGatewaySchema.safeParse(body);
      if (!parsed.success) throw bad('INVALID_INPUT', 'Invalid gateway action');
      const { target, home, d } = await server();
      return controlHermesGateway(target, d, home, parsed.data.action);
    },
    'POST /v1/runtime/hermes/messaging/pairing/approve': async ({ body }) => {
      const parsed = approveHermesPairingSchema.safeParse(body);
      if (!parsed.success) throw bad('INVALID_INPUT', parsed.error.issues[0]?.message ?? 'Invalid pairing approval');
      const { target, home, d } = await server();
      return approveHermesPairing(target, d, home, parsed.data);
    },
    'POST /v1/runtime/hermes/messaging/pairing/revoke': async ({ body }) => {
      const parsed = revokeHermesPairingSchema.safeParse(body);
      if (!parsed.success) throw bad('INVALID_INPUT', parsed.error.issues[0]?.message ?? 'Invalid pairing revocation');
      const { target, home, d } = await server();
      return revokeHermesPairing(target, d, home, parsed.data);
    },
    'POST /v1/runtime/hermes/messaging/whatsapp/start': async ({ body }) => {
      const parsed = startHermesWhatsAppSchema.safeParse(body);
      if (!parsed.success) throw bad('INVALID_INPUT', parsed.error.issues[0]?.message ?? 'Invalid WhatsApp onboarding input');
      const { target, home, d } = await server();
      return startWhatsAppOnboarding(target, d, home, parsed.data);
    },
    'GET /v1/runtime/hermes/messaging/whatsapp/status': async ({ url }) => {
      const pairingId = String(url.searchParams.get('pairingId') ?? '');
      if (!UUID.test(pairingId)) throw bad('INVALID_INPUT', 'Invalid pairing session ID');
      return getWhatsAppOnboardingStatus(pairingId);
    },
    'POST /v1/runtime/hermes/messaging/whatsapp/apply': async ({ body }) => {
      const pairingId = String(body.pairingId ?? '');
      const parsed = applyHermesWhatsAppSchema.safeParse(body);
      if (!UUID.test(pairingId) || !parsed.success) throw bad('INVALID_INPUT', 'Invalid WhatsApp apply input');
      const { target, home, d } = await server();
      return applyWhatsAppOnboarding(target, d, home, pairingId, parsed.data);
    },
    'POST /v1/runtime/hermes/messaging/whatsapp/cancel': async ({ body }) => {
      const pairingId = String(body.pairingId ?? '');
      if (!UUID.test(pairingId)) throw bad('INVALID_INPUT', 'Invalid pairing session ID');
      const { target } = await server();
      return cancelWhatsAppOnboarding(target, pairingId);
    },
  };
}
