// Author: RAUSHAN KUMAR CHAUDHARY
import { defineProvider } from '../provider-types.js';

export default defineProvider({
  key: 'mistral',
  name: 'Mistral AI',
  kind: 'commercial',
  description: 'Mistral Vibe terminal coding agent running with your Mistral account or API key.',
  subtitle: 'Le Chat Pro & Mistral API',
  capabilities: ['Subscription', 'Code', 'Agents'],
  modelCount: 10,
  models: [],
  modelTypes: ['chat', 'code'],
  regions: ['global', 'eu'],
  website: 'https://mistral.ai',
  docs: 'https://github.com/mistralai/mistral-vibe',
  popularity: 31,
  verified: '2026-12-03',
  subscription: {
    cli: 'mistral-vibe',
    plans: ['Le Chat Pro', 'Mistral API'],
    billing: 'Uses your Mistral Le Chat plan or Mistral API key.',
    policy: {
      status: 'allowed',
      summary: 'Official Apache-2.0 Mistral Vibe CLI with your own Mistral account or API key.',
      source: 'https://github.com/mistralai/mistral-vibe',
    },
  },
});
