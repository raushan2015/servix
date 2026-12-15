// Author: RAUSHAN KUMAR CHAUDHARY
import { defineProvider } from '../provider-types.js';

/**
 * Google Gemini — API + subscription via Antigravity CLI (Gemini CLI stopped
 * serving Google AI Pro/Ultra and free accounts on 18 June 2026).
 */
export default defineProvider({
  key: 'google',
  name: 'Google Gemini',
  kind: 'commercial',
  description:
    'Gemini 3.8 Flash and 3.1 Pro with 1M-token multimodal context, plus Nano Banana image generation, Live voice, TTS, Veo video and embeddings.',
  subtitle: 'Gemini 3.8 Flash, 3.1 Pro',
  capabilities: ['Multimodal', 'Vision', 'Code'],
  modelCount: 40,
  models: [
    { id: 'gemini-3.8-flash', name: 'Gemini 3.8 Flash', type: 'chat', context: 1_048_576, input: 0.75, output: 3.75 },
    { id: 'gemini-3.1-pro-preview', name: 'Gemini 3.1 Pro (preview)', type: 'chat', context: 1_048_576, input: 2, output: 12 },
    { id: 'gemini-3.5-flash', name: 'Gemini 3.5 Flash', type: 'chat', context: 1_048_576, input: 1.5, output: 9 },
    { id: 'gemini-3.5-flash-lite', name: 'Gemini 3.5 Flash-Lite', type: 'chat', context: 1_048_576, input: 0.3, output: 2.5 },
    { id: 'gemini-3.1-flash-lite', name: 'Gemini 3.1 Flash-Lite', type: 'chat', context: 1_048_576, input: 0.25, output: 1.5 },
    { id: 'gemini-3.1-flash-image', name: 'Nano Banana 2 (Gemini 3.1 Flash Image)', type: 'image', input: 0.5, output: 60 },
    { id: 'gemini-3-pro-image', name: 'Nano Banana Pro (Gemini 3 Pro Image)', type: 'image' },
    { id: 'gemini-3.8-live', name: 'Gemini 3.8 Live', type: 'audio' },
    { id: 'gemini-3.8-flash-tts', name: 'Gemini 3.8 Flash TTS', type: 'audio', input: 0.5, output: 9 },
    { id: 'gemini-3.5-transcribe', name: 'Gemini 3.5 Transcribe', type: 'audio' },
    { id: 'gemini-embedding-2-preview', name: 'Gemini Embedding 2 (preview)', type: 'embedding', input: 0.2 },
    { id: 'gemini-embedding-001', name: 'Gemini Embedding', type: 'embedding' },
  ],
  modelTypes: ['chat', 'vision', 'code', 'embedding', 'audio', 'image'],
  regions: ['global', 'us', 'eu', 'asia'],
  website: 'https://ai.google.dev',
  docs: 'https://ai.google.dev/gemini-api/docs',
  statusPage: 'https://aistudio.google.com/status',
  popularity: 3,
  verified: '2026-09-25',
  api: {
    protocol: 'google',
    auth: 'x-goog-api-key',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
    keyPrefix: 'AIza…',
    keyUrl: 'https://aistudio.google.com/apikey',
    pricingUrl: 'https://ai.google.dev/gemini-api/docs/pricing',
    test: { path: '/models?pageSize=1000', list: 'models' },
    modelList: { path: '/models?pageSize=1000', list: 'models', id: 'name', name: 'displayName', stripPrefix: 'models/' },
  },
  subscription: {
    cli: 'antigravity-cli',
    plans: ['Google account (free)', 'Google AI Pro', 'Google AI Ultra'],
    billing: 'Uses the Antigravity limits of your Google plan (Pro and Ultra get higher quotas and the Pro models).',
    policy: {
      status: 'allowed-with-conditions',
      summary:
        'Only the official Antigravity CLI may use your Google sign-in — tools that reuse its tokens get accounts suspended. Servix runs the official CLI and never touches the tokens.',
      source: 'https://github.com/google-gemini/gemini-cli/discussions/27274',
    },
  },
});
