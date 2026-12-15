// Author: RAUSHAN KUMAR CHAUDHARY
import { defineProvider } from '../provider-types.js';

export default defineProvider({
  key: 'opencode',
  name: 'OpenCode',
  kind: 'open_source',
  description: 'Open-source terminal coding agent supporting 75+ model providers, OpenCode Zen, and local models.',
  subtitle: 'OpenCode · multi-provider agent',
  capabilities: ['Subscription', 'Code', 'Agents'],
  modelCount: 75,
  models: [],
  modelTypes: ['chat', 'code'],
  regions: ['global'],
  website: 'https://opencode.ai',
  docs: 'https://opencode.ai/docs',
  popularity: 22,
  verified: '2026-12-03',
  subscription: {
    cli: 'opencode',
    plans: ['OpenCode Zen', 'Any provider OpenCode signs in to'],
    billing: 'Counted by OpenCode Zen or the provider you sign in to inside OpenCode.',
    policy: {
      status: 'allowed-with-conditions',
      summary: 'Runs the open-source OpenCode CLI with your own sign-in; subscription plans follow each provider’s terms.',
      source: 'https://opencode.ai/docs',
    },
  },
});
