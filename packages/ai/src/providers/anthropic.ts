// Author: RAUSHAN KUMAR CHAUDHARY
import { defineProvider } from '../provider-types.js';

/**
 * Anthropic — API + subscription via Claude Code.
 * Models and prices: platform.claude.com/docs/en/about-claude/models/overview.
 */
export default defineProvider({
  key: 'anthropic',
  name: 'Anthropic',
  kind: 'commercial',
  description:
    'Claude Fable 5.1, Opus 5.5, Sonnet 5 and Haiku 4.5 — 1M-token context, adaptive thinking, vision and tool use. Built for agentic coding and knowledge work.',
  subtitle: 'Claude Opus 5.5, Sonnet 5',
  capabilities: ['Chat', 'Code', 'Vision'],
  modelCount: 13,
  models: [
    { id: 'claude-fable-5-1', name: 'Claude Fable 5.1', type: 'chat', context: 1_000_000, input: 10, output: 50 },
    { id: 'claude-opus-5-5', name: 'Claude Opus 5.5', type: 'code', context: 1_000_000, input: 4, output: 20 },
    { id: 'claude-sonnet-5', name: 'Claude Sonnet 5', type: 'chat', context: 1_000_000, input: 2, output: 10 },
    { id: 'claude-haiku-4-5-20251001', name: 'Claude Haiku 4.5', type: 'chat', context: 200_000, input: 1, output: 5 },
  ],
  modelTypes: ['chat', 'vision', 'code'],
  regions: ['global', 'us', 'eu'],
  website: 'https://www.anthropic.com/api',
  docs: 'https://platform.claude.com/docs',
  statusPage: 'https://status.claude.com',
  popularity: 2,
  verified: '2026-09-25',
  api: {
    protocol: 'anthropic',
    auth: 'x-api-key',
    baseUrl: 'https://api.anthropic.com/v1',
    keyPrefix: 'sk-ant-api03-…',
    keyUrl: 'https://platform.claude.com/settings/keys',
    pricingUrl: 'https://platform.claude.com/docs/en/about-claude/pricing',
    headers: { 'anthropic-version': '2023-06-01' },
    test: { path: '/models?limit=1000' },
    modelList: { path: '/models?limit=1000', name: 'display_name' },
  },
  subscription: {
    cli: 'claude-code',
    plans: ['Pro', 'Max 5x', 'Max 20x', 'Team', 'Enterprise'],
    billing:
      "Agents run Claude Code headless, which draws your plan's monthly credit for programmatic use (Pro $20 · Max 5x $100 · Max 20x $200, at API rates). Your normal chat limits are untouched.",
    policy: {
      status: 'allowed-with-conditions',
      summary:
        'Runs the unmodified Claude Code; you sign in yourself through Anthropic. Servix never sees, stores or resells your login or usage.',
      source: 'https://code.claude.com/docs/en/legal-and-compliance',
    },
  },
});
