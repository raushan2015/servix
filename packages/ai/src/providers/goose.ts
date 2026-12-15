// Author: RAUSHAN KUMAR CHAUDHARY
import { defineProvider } from '../provider-types.js';

export default defineProvider({
  key: 'goose',
  name: 'Goose',
  kind: 'open_source',
  description: 'Open-source Apache-2.0 extensible AI coding and DevOps agent by Block / AAIF.',
  subtitle: 'Open-source · MCP-native agent',
  capabilities: ['Subscription', 'Code', 'Agents'],
  modelCount: 50,
  models: [],
  modelTypes: ['chat', 'code'],
  regions: ['global'],
  website: 'https://block.github.io/goose/',
  docs: 'https://block.github.io/goose/docs/quickstart/',
  popularity: 30,
  verified: '2026-12-03',
  subscription: {
    cli: 'goose',
    plans: ['Any provider Goose configures'],
    billing: 'Counted by the model provider you configure in Goose.',
    policy: {
      status: 'allowed',
      summary: 'Open-source Apache-2.0 Goose CLI using the provider credentials you configure.',
      source: 'https://github.com/aaif-goose/goose',
    },
  },
});
