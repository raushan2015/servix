// Author: RAUSHAN KUMAR CHAUDHARY
import { defineProvider } from '../provider-types.js';

/** GitHub Copilot — subscription via copilot-cli. */
export default defineProvider({
  key: 'copilot',
  name: 'GitHub Copilot',
  kind: 'commercial',
  description:
    'Use your Copilot plan for agents through the official Copilot CLI — Claude Opus 5.5, GPT-6, Gemini 3.8, Grok 4.7, Kimi K3 and more, billed as AI credits.',
  subtitle: 'Copilot CLI · subscription',
  capabilities: ['Subscription', 'Code', 'Agents'],
  modelCount: 30,
  modelTypes: ['chat', 'code'],
  regions: ['global'],
  website: 'https://github.com/features/copilot',
  docs: 'https://docs.github.com/copilot',
  statusPage: 'https://www.githubstatus.com',
  // Model names as the Copilot CLI's /model picker shows them (docs.github.com/en/copilot/reference/ai-models/supported-models).
  models: [
    { id: 'claude-opus-5.5', name: 'Claude Opus 5.5', type: 'code' },
    { id: 'claude-sonnet-5', name: 'Claude Sonnet 5', type: 'code' },
    { id: 'gpt-6-sol', name: 'GPT-6 Sol', type: 'chat' },
    { id: 'gpt-6-astra', name: 'GPT-6 Astra', type: 'chat' },
    { id: 'gpt-5.3-codex', name: 'GPT-5.3 Codex', type: 'code' },
    { id: 'gemini-3.8-flash', name: 'Gemini 3.8 Flash', type: 'chat' },
    { id: 'grok-4.7', name: 'Grok 4.7', type: 'chat' },
    { id: 'kimi-k3', name: 'Kimi K3', type: 'chat' },
    { id: 'claude-haiku-4.5', name: 'Claude Haiku 4.5', type: 'chat' },
  ],
  popularity: 19,
  verified: '2026-09-25',
  subscription: {
    cli: 'copilot-cli',
    plans: ['Copilot Free', 'Pro', 'Pro+', 'Business', 'Enterprise'],
    billing: 'Draws the AI credits of your Copilot plan (usage-based since 1 June 2026).',
    policy: {
      status: 'allowed',
      summary: 'Runs the official Copilot CLI with your own GitHub sign-in.',
      source: 'https://docs.github.com/en/copilot/how-tos/set-up/install-copilot-cli',
    },
  },
});
