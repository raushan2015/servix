// Author: RAUSHAN KUMAR CHAUDHARY
import {
  siAnthropic,
  siCloudflare,
  siCursor,
  siDeepseek,
  siDigitalocean,
  siDocker,
  siFigma,
  siGithub,
  siGithubcopilot,
  siGitlab,
  siGooglecloud,
  siGooglegemini,
  siHuggingface,
  siJira,
  siKimi,
  siKubernetes,
  siLangchain,
  siLinear,
  siMeta,
  siMinimax,
  siMistralai,
  siMoonshotai,
  siMongodb,
  siGrafana,
  siNotion,
  siNvidia,
  siOllama,
  siOpencode,
  siOpenrouter,
  siPaypal,
  siPerplexity,
  siPostgresql,
  siPostman,
  siQwen,
  siRedis,
  siReplicate,
  siSentry,
  siSquare,
  siStripe,
  siTemporal,
  siTrello,
  siVercel,
  type SimpleIcon,
} from 'simple-icons';
import { t } from '@/lib/i18n';

/**
 * Brand marks for integrations, AI providers and system components. Paths come
 * from simple-icons (CC0); OpenAI, Slack, Microsoft and Google's four-colour G
 * are drawn here. Near-black brand colours are lifted to white on the dark UI.
 */
const SIMPLE: Record<string, SimpleIcon> = {
  anthropic_mark: siAnthropic,
  cloudflare: siCloudflare,
  cursor: siCursor,
  deepseek: siDeepseek,
  digitalocean: siDigitalocean,
  docker: siDocker,
  figma: siFigma,
  github: siGithub,
  githubcopilot: siGithubcopilot,
  gitlab: siGitlab,
  googlecloud: siGooglecloud,
  gemini: siGooglegemini,
  huggingface: siHuggingface,
  jira: siJira,
  kimi: siKimi,
  kubernetes: siKubernetes,
  langchain: siLangchain,
  linear: siLinear,
  meta: siMeta,
  minimax: siMinimax,
  mistral: siMistralai,
  moonshot: siMoonshotai,
  mongodb: siMongodb,
  grafana: siGrafana,
  notion: siNotion,
  nvidia: siNvidia,
  ollama: siOllama,
  opencode: siOpencode,
  openrouter: siOpenrouter,
  paypal: siPaypal,
  perplexity: siPerplexity,
  postgresql: siPostgresql,
  postman: siPostman,
  qwen: siQwen,
  redis: siRedis,
  replicate: siReplicate,
  sentry: siSentry,
  square: siSquare,
  stripe: siStripe,
  temporal: siTemporal,
  trello: siTrello,
  vercel: siVercel,
};

const OPENAI =
  'M22.28 9.82a5.98 5.98 0 0 0-.52-4.91 6.05 6.05 0 0 0-6.51-2.9A6.07 6.07 0 0 0 4.98 4.18a5.98 5.98 0 0 0-4 2.9 6.05 6.05 0 0 0 .75 7.1 5.98 5.98 0 0 0 .51 4.91 6.05 6.05 0 0 0 6.51 2.9A5.98 5.98 0 0 0 13.26 24a6.06 6.06 0 0 0 5.77-4.21 5.99 5.99 0 0 0 4-2.9 6.06 6.06 0 0 0-.75-7.07zm-9.02 12.61a4.48 4.48 0 0 1-2.88-1.04l.14-.08 4.78-2.76a.79.79 0 0 0 .39-.68v-6.74l2.02 1.17a.07.07 0 0 1 .04.05v5.58a4.5 4.5 0 0 1-4.49 4.5zm-9.66-4.13a4.47 4.47 0 0 1-.53-3.01l.14.09 4.78 2.76a.77.77 0 0 0 .78 0l5.84-3.37v2.33a.08.08 0 0 1-.03.06L9.74 19.95a4.5 4.5 0 0 1-6.14-1.65zM2.34 7.9a4.49 4.49 0 0 1 2.37-1.97V11.6a.77.77 0 0 0 .39.68l5.81 3.35-2.02 1.17a.08.08 0 0 1-.07 0l-4.83-2.79A4.5 4.5 0 0 1 2.34 7.87zm16.6 3.86-5.83-3.39 2.02-1.16a.08.08 0 0 1 .07 0l4.83 2.79a4.49 4.49 0 0 1-.68 8.1v-5.68a.79.79 0 0 0-.41-.67zm2.01-3.02-.14-.09-4.77-2.78a.78.78 0 0 0-.79 0L9.41 9.23V6.9a.07.07 0 0 1 .03-.06l4.83-2.79a4.5 4.5 0 0 1 6.68 4.66zM8.31 12.86l-2.02-1.16a.08.08 0 0 1-.04-.06V6.07a4.5 4.5 0 0 1 7.38-3.45l-.14.08L8.7 5.46a.79.79 0 0 0-.39.68zm1.1-2.37 2.6-1.5 2.61 1.5v3l-2.6 1.5-2.61-1.5z';

function Svg({ size, children, label }: { size: string; children: React.ReactNode; label?: string }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      {children}
    </svg>
  );
}

const lift = (hex: string) => (parseInt(hex, 16) < 0x333333 ? '#ffffff' : `#${hex}`);

export type BrandKey = keyof typeof SIMPLE | 'openai' | 'google' | 'slack' | 'microsoft365' | 'anthropic';

export function BrandIcon({ brand, size = '1.5rem', label }: { brand: string; size?: string; label?: string }) {
  switch (brand) {
    case 'openai':
      return (
        <Svg size={size} label={label}>
          <path fill="#ffffff" d={OPENAI} />
        </Svg>
      );
    case 'anthropic':
      // Tile with "AI" as in the mockups (Claude / Anthropic).
      return (
        <Svg size={size} label={label}>
          <rect x="1" y="1" width="22" height="22" rx="4" fill="#f1ede4" />
          <text x="12" y="16.6" textAnchor="middle" fontSize="12" fontWeight="700" fontFamily="Arial, sans-serif" fill="#191919">
            {t('AI')}
          </text>
        </Svg>
      );
    case 'google':
      return (
        <Svg size={size} label={label}>
          <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47a5.53 5.53 0 0 1-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z" />
          <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09A11.99 11.99 0 0 0 12 24z" />
          <path fill="#FBBC05" d="M5.27 14.29A7.2 7.2 0 0 1 4.89 12c0-.8.14-1.57.38-2.29V6.62H1.29A11.99 11.99 0 0 0 0 12c0 1.94.47 3.76 1.29 5.38z" />
          <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42A11.5 11.5 0 0 0 12 0 11.99 11.99 0 0 0 1.29 6.62l3.98 3.09C6.22 6.86 8.87 4.75 12 4.75z" />
        </Svg>
      );
    case 'slack':
      return (
        <Svg size={size} label={label}>
          <rect x="6.9" y="1" width="3.6" height="10.5" rx="1.8" fill="#36C5F0" />
          <rect x="1" y="6.9" width="3.6" height="3.6" rx="1.8" fill="#36C5F0" />
          <rect x="12.5" y="6.9" width="10.5" height="3.6" rx="1.8" fill="#2EB67D" />
          <rect x="13.5" y="1" width="3.6" height="3.6" rx="1.8" fill="#2EB67D" />
          <rect x="13.5" y="12.5" width="3.6" height="10.5" rx="1.8" fill="#ECB22E" />
          <rect x="19.4" y="13.5" width="3.6" height="3.6" rx="1.8" fill="#ECB22E" />
          <rect x="1" y="13.5" width="10.5" height="3.6" rx="1.8" fill="#E01E5A" />
          <rect x="6.9" y="19.4" width="3.6" height="3.6" rx="1.8" fill="#E01E5A" />
        </Svg>
      );
    case 'microsoft365':
      return (
        <Svg size={size} label={label}>
          <path fill="#1c6fd6" d="M6 3.5 15.5 1 21 3v18l-5.5 2L6 20.5 15.5 22V2.4L8.2 4.6v13.2L6 20.5z" />
          <path fill="#41a5ee" d="M8.2 4.6 15.5 2.4V22l-7.3-4.2z" opacity=".55" />
        </Svg>
      );
    default: {
      const icon = SIMPLE[brand];
      if (!icon) return null;
      return (
        <Svg size={size} label={label ?? icon.title}>
          <path fill={lift(icon.hex)} d={icon.path} />
        </Svg>
      );
    }
  }
}
