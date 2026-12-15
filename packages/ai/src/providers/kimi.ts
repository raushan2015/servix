// Author: RAUSHAN KUMAR CHAUDHARY
import { defineProvider } from '../provider-types.js';

export default defineProvider({
  key: 'kimi',
  name: 'Moonshot AI',
  kind: 'commercial',
  description: 'Kimi Code CLI powered by Moonshot AI long-context coding models.',
  subtitle: 'Kimi Code & Moonshot API',
  capabilities: ['Subscription', 'Code', 'Agents'],
  modelCount: 8,
  models: [],
  modelTypes: ['chat', 'code'],
  regions: ['global', 'asia'],
  website: 'https://www.kimi.com/code',
  docs: 'https://moonshotai.github.io/kimi-cli/',
  popularity: 27,
  verified: '2026-12-03',
  subscription: {
    cli: 'kimi-cli',
    plans: ['Allegretto', 'Moderato', 'Vivace', 'API Key'],
    billing: 'Draws from your Kimi membership coding quota or Moonshot API key.',
    policy: {
      status: 'allowed-with-conditions',
      summary: 'Runs the official Kimi Code CLI with your own Kimi sign-in.',
      source: 'https://www.kimi.com/code',
    },
  },
});
