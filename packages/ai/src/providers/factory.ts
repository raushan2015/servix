// Author: RAUSHAN KUMAR CHAUDHARY
import { defineProvider } from '../provider-types.js';

export default defineProvider({
  key: 'factory',
  name: 'Factory AI',
  kind: 'commercial',
  description: 'Factory Droid CLI for autonomous engineering workflows using your Factory plan.',
  subtitle: 'Factory Pro, Max, Enterprise',
  capabilities: ['Subscription', 'Code', 'Agents'],
  modelCount: 10,
  models: [],
  modelTypes: ['chat', 'code'],
  regions: ['global'],
  website: 'https://factory.ai',
  docs: 'https://docs.factory.ai/cli',
  popularity: 28,
  verified: '2026-12-03',
  subscription: {
    cli: 'droid',
    plans: ['Pro', 'Max', 'Enterprise'],
    billing: 'Draws standard tokens from your Factory plan or API key.',
    policy: {
      status: 'allowed-with-conditions',
      summary: 'Runs the official Factory Droid CLI with your own Factory sign-in.',
      source: 'https://factory.ai',
    },
  },
});
