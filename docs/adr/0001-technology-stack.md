<!-- Author: RAUSHAN KUMAR CHAUDHARY -->
> A record of a decision as it was taken (September 2026). The product has changed since — the mockups it speaks of are gone and the AI office was removed; what is built today is in [SYSTEM-DESIGN.md](../SYSTEM-DESIGN.md).

Recommended foundation

Primary language: TypeScript

And I would build the platform around this stack:


| Layer          | Technology              | Stable choice         |
| -------------- | ----------------------- | --------------------- |
| Language       | **TypeScript**          | **6.0**               |
| Runtime        | **Node.js**             | **24 LTS**            |
| Web            | **Next.js**             | **16.3.6**            |
| UI             | **React**               | **19.3**              |
| CSS            | **Tailwind CSS**        | **4.3**               |
| Backend        | **NestJS**              | **12**                |
| Database       | **PostgreSQL**          | **18.x**              |
| ORM            | **Prisma**              | **7.x stable**        |
| Cache          | **Redis**               | **8.10**              |
| Realtime       | WebSocket               | Socket.IO / native WS |
| Workflow       | **Temporal**            | Current stable        |
| AI layer       | **Vercel AI SDK**       | Current stable        |
| Mobile         | **React Native + Expo** | **Expo SDK 58**       |
| Testing        | **Vitest 5**            | Current stable        |
| E2E            | **Playwright**          | Current stable        |
| Monorepo       | **pnpm + Turborepo**    | pnpm 12.x             |
| Containers     | **Docker 29.x**         | Current stable        |
| Observability  | OpenTelemetry           | Current stable        |
| Error tracking | Sentry                  | Current stable        |
| Auth           | Better Auth             | **1.7.x**             |
| Validation     | Zod                     | Current stable        |
| API state      | TanStack Query          | Current stable        |




Project Structure
techshan-ai-office/
│
├── apps/
│   ├── web/
│   ├── api/
│   ├── agent-runtime/
│   ├── worker/
│   ├── realtime/
│   └── mobile/
│
├── packages/
│   ├── ui/
│   ├── database/
│   ├── auth/
│   ├── ai/
│   ├── agents/
│   ├── workflows/
│   ├── integrations/
│   ├── permissions/
│   ├── validation/
│   ├── events/
│   ├── types/
│   └── config/
│
├── infrastructure/
│   ├── docker/
│   ├── postgres/
│   ├── redis/
│   └── temporal/
│
├── docs/
│
├── scripts/
│
├── turbo.json
├── pnpm-workspace.yaml
└── package.json

technology

                    LANGUAGE
                   TypeScript 6
                        │
             ┌──────────┴──────────┐
             │                     │
          FRONTEND              BACKEND
             │                     │
       React 19.3              NestJS 12
       Next.js 16              Node 24 LTS
       Tailwind 4.3                │
             │                     │
             └──────────┬──────────┘
                        │
                  DOMAIN LAYER
                        │
          ┌─────────────┼─────────────┐
          │             │             │
      PostgreSQL      Redis        Temporal
         18           8.10
          │             │             │
          └─────────────┼─────────────┘
                        │
                   AI PLATFORM
                        │
             ┌──────────┼──────────┐
             │          │          │
          AI SDK      Agents     Tools
             │          │          │
             └──────────┼──────────┘
                        │
                 AI PROVIDERS
           OpenAI / Claude / Gemini
                        │
              ┌─────────┴─────────┐
              │                   │
          2D OFFICE          3D OFFICE
          React UI       React Three Fiber
                               │
                            Three.js
                               │
                           GLB/GLTF
                               │
                         AI ROBOTS



build order

PHASE 1
Foundation
├── Monorepo
├── Auth
├── Organizations
├── RBAC
├── PostgreSQL
└── API

PHASE 2
Core Office
├── Users
├── Tasks
├── Projects
├── Knowledge
└── Notifications

PHASE 3
AI Platform
├── AI Gateway
├── Model providers
├── Agent definitions
├── Tool registry
├── Agent runtime
└── Cost tracking

PHASE 4
Automation
├── Temporal
├── Workflows
├── Approvals
└── Background workers

PHASE 5
Realtime
├── WebSockets
├── Events
├── Presence
└── Live activity

PHASE 6
3D Office
├── Office model
├── Robot model
├── Agent positions
├── Animations
└── Live agent synchronization

PHASE 7
Mobile
└── Expo / React Native

PHASE 8
Production
├── Observability
├── Security
├── Backup
├── Rate limits
├── Billing
└── Deployment