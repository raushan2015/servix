// Author: RAUSHAN KUMAR CHAUDHARY
import type { CliKey } from './cli-types.js';

/** AI provider registry. One file per provider in ./providers. */
export type ProviderKind = 'commercial' | 'open_source' | 'local' | 'aggregator' | 'infrastructure';

/** Wire format of the provider's inference API (what an API-key runner speaks). */
export type ProviderProtocol = 'openai' | 'anthropic' | 'google' | 'ollama' | 'cohere' | 'bedrock' | 'replicate';

/**
 * How the key is sent:
 * bearer = `Authorization: Bearer <key>` · x-api-key = Anthropic style ·
 * api-key = Azure style · x-goog-api-key = Gemini style · none = no key (local servers).
 */
export type ProviderAuth = 'bearer' | 'x-api-key' | 'api-key' | 'x-goog-api-key' | 'none';

export type ModelType = 'chat' | 'vision' | 'code' | 'embedding' | 'audio' | 'image';

/** A model from the vendor's own model list, with its list price. */
export interface ProviderModel {
  /** Exact id the API expects. */
  id: string;
  name: string;
  type: ModelType;
  /** Context window in tokens. */
  context?: number;
  /** USD per 1M input tokens (standard tier). */
  input?: number;
  /** USD per 1M output tokens. */
  output?: number;
}

/** An extra value a connection needs besides the key (region, account id, API version…). */
export interface ProviderField {
  key: string;
  label: string;
  placeholder?: string;
  /** Pre-filled value. */
  default?: string;
  required?: boolean;
  /** Offer these values in a select instead of a text box. */
  options?: string[];
  /** Display names for `options` (value → label). */
  optionLabels?: Record<string, string>;
}

/** The cheap authenticated request behind Test Connection. */
export interface ProviderTest {
  /** Appended to the base URL. Default '/models'. */
  path?: string;
  method?: 'GET' | 'POST';
  /** JSON body for POST probes. */
  body?: unknown;
  /** Where the list lives in the JSON answer, e.g. 'data' (default) or 'models'. */
  list?: string;
  /** What the listed items are called in the success line. Default 'models'. */
  noun?: string;
  /** JSON path of an account name in the answer — the success line becomes "Connected as <name>". */
  account?: string;
  /**
   * The key is proven by the provider accepting the request — a 400/422 after
   * authentication also counts. For APIs whose list endpoint is public.
   */
  authOnly?: boolean;
}

/**
 * The endpoint that lists the models the key can use — pulled after every
 * save/test and on a timer, so the Models tab shows what this account has.
 */
export interface ProviderModelList {
  /** Appended to the base URL. Default '/models'. */
  path?: string;
  /** Where the list lives in the JSON answer. Default 'data'. */
  list?: string;
  /** Field holding the model id. Default 'id'. */
  id?: string;
  /** Field holding a display name, when the API has one. */
  name?: string;
  /** Strip this prefix from ids (Gemini answers 'models/gemini-…'). */
  stripPrefix?: string;
  /** The list is public: pull it without the key. */
  public?: boolean;
  /** Field holding the context window, when the API reports it. */
  context?: string;
  /** Fields holding list prices; `perToken` = USD per token (converted to per 1M). */
  price?: { input: string; output: string; perToken?: boolean };
  /**
   * The list is the provider's whole catalogue, not what this key may use:
   * each listed model is checked with a request that cannot run (no inference,
   * no cost) — `body` with '$model' filled in — and dropped when the provider
   * answers 404 with a body matching `denied`. Timeouts and other errors keep it.
   */
  access?: { path: string; body: Record<string, unknown>; denied: string };
}

/** Pay-per-token access with the company's API key (org-level connection). */
export interface ApiAccess {
  protocol: ProviderProtocol;
  auth: ProviderAuth;
  /**
   * Default API base; `{field}` placeholders are filled from `fields`
   * (e.g. `https://bedrock-runtime.{region}.amazonaws.com`). Local providers
   * point at their usual localhost port. Absent = the user must enter it.
   */
  baseUrl?: string;
  /** Label of the secret, e.g. 'API Key', 'Access Token'. Default 'API Key'. */
  keyLabel?: string;
  /** How keys start, shown as the placeholder (e.g. 'sk-…'). */
  keyPrefix?: string;
  /** Local servers run without a key unless one is configured. */
  keyOptional?: boolean;
  /** Where the user creates a key. */
  keyUrl?: string;
  pricingUrl?: string;
  /** Extra connection settings besides the key and base URL. */
  fields?: ProviderField[];
  /** Headers every request needs (e.g. anthropic-version). */
  headers?: Record<string, string>;
  test: ProviderTest;
  /** Requests name one of the user's deployments, not a model id (Azure) — Default Model is free text. */
  deployments?: boolean;
  /** Model list endpoint; absent = the provider has none (the registry list is shown). */
  modelList?: ProviderModelList;
  /** The same models behind an Anthropic Messages-compatible endpoint (lets Claude Code run on this key). */
  anthropicBaseUrl?: string;
}

/**
 * Use of the user's own plan through the vendor's official CLI (per-user
 * connection). Servix never sees the plan's credentials: the user signs in
 * inside the CLI, and the login stays in that user's runtime volume.
 */
export interface SubscriptionAccess {
  cli: CliKey;
  plans: string[];
  /** How usage is counted/billed when agents use the plan. */
  billing: string;
  policy: {
    /** 'verify' hides Connect until the vendor's terms are checked. */
    status: 'allowed' | 'allowed-with-conditions' | 'verify';
    summary: string;
    source: string;
  };
}

export interface ProviderDefinition {
  key: string;
  name: string;
  kind: ProviderKind;
  description: string;
  /** One line under the name on the Integrations page, e.g. "GPT-6, Image, Realtime". */
  subtitle: string;
  capabilities: string[];
  /** Size of the vendor's catalogue (the card's "25+ models"); `models` lists the current highlights. */
  modelCount: number;
  models: ProviderModel[];
  modelTypes: ModelType[];
  regions: ('global' | 'us' | 'eu' | 'asia' | 'self-hosted')[];
  website: string;
  docs: string;
  statusPage?: string;
  /** Lower = more popular (Sort: Popularity). */
  popularity: number;
  /** When the details were last checked against the vendor's site (YYYY-MM-DD). */
  verified: string;
  api?: ApiAccess;
  subscription?: SubscriptionAccess;
}

export const defineProvider = (d: ProviderDefinition) => d;

export const KIND_LABEL: Record<ProviderKind, string> = {
  commercial: 'Commercial',
  open_source: 'Open Source',
  local: 'Local LLM',
  aggregator: 'Aggregator',
  infrastructure: 'Infrastructure',
};

/** Fills `{field}` placeholders of a base URL; undefined when a value is missing. */
export function resolveBaseUrl(template: string, fields: Record<string, string | undefined>): string | undefined {
  let missing = false;
  const url = template.replace(/\{(\w+)\}/g, (_, k: string) => {
    const v = fields[k]?.trim();
    if (!v) missing = true;
    // Values may hold a host or a path ('coding/paas/v4'); anything else is escaped.
    return encodeURIComponent(v ?? '').replaceAll('%2F', '/');
  });
  return missing ? undefined : url;
}
