// Author: RAUSHAN KUMAR CHAUDHARY
import { defineProvider } from '../provider-types.js';

export default defineProvider({
  key: 'aider',
  name: 'Aider',
  kind: 'open_source',
  description: 'Open-source AI pair programming CLI in your terminal supporting OpenRouter and major LLM APIs.',
  subtitle: 'Open-source · git-native agent',
  capabilities: ['Subscription', 'Code', 'Agents'],
  modelCount: 100,
  models: [],
  modelTypes: ['chat', 'code'],
  regions: ['global'],
  website: 'https://aider.chat',
  docs: 'https://aider.chat/docs/',
  popularity: 32,
  verified: '2026-12-03',
  subscription: {
    cli: 'aider',
    plans: ['OpenRouter OAuth', 'Any LLM API key'],
    billing: 'Billed directly by OpenRouter or the API provider you configure.',
    policy: {
      status: 'allowed',
      summary: 'Open-source Apache-2.0 Aider CLI running with your own API keys.',
      source: 'https://aider.chat',
    },
  },
});
