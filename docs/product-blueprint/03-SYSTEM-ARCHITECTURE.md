<!-- Author: RAUSHAN KUMAR CHAUDHARY -->
# Servix System Architecture

## 1. System context
Servix is installed on the Linux server it manages. Users access its web panel and supported mobile client. It manages the existing host using local system tools and APIs. It does not replace the host distribution, kernel or boot process.

```mermaid
flowchart TB
  U[Owner / Admin / Operator / Viewer] --> W[Web Panel]
  M[Mobile App] --> API[NestJS API]
  W -->|/api proxy| API
  API --> DB[(PostgreSQL)]
  API --> R[(Redis)]
  R --> JOB[Worker]
  API -->|Authenticated Unix socket| HA[Privileged Host Agent]
  HA --> HOST[Linux host resources and services]
  AI[Vendor CLI] -->|run_command| API
  TG[Private Telegram bot] --> API
```

## 2. Trust boundaries
### Web panel
Network-facing UI. It must not contain database credentials, agent tokens or root privileges. It proxies API requests and renders API data.

### API
Authenticates users, resolves memberships and permissions, validates input, applies domain rules, coordinates operations and records audit events. Runs without root.

### Host agent
Privileged local component. It listens only on a Unix socket accessible to API. It knows no end-user roles and receives no database credentials.

### Persistence
PostgreSQL stores durable application data. Redis supports queues, rate limits and ephemeral state. Both remain local and private.

### AI execution
Vendor CLI must not gain an independent unrestricted route for host changes. Servix-provided run_command is the controlled path. Commands are evaluated, approved when required, executed, displayed and audited.

## 3. Component responsibilities
| Component | Responsibility | Must not do |
|---|---|---|
| Web | Pages, forms, charts, browser sessions | Direct host commands or DB access |
| API | Auth, RBAC, validation, domain logic, audit | Run as root |
| Host agent | Host inspection and operations | Decide user permissions or expose TCP API |
| Worker | Email and queued jobs | Arbitrary host administration |
| PostgreSQL | Durable app data | Public network exposure |
| Redis | Queue and ephemeral coordination | Become business source of truth |
| Mobile | Native client workflows | Bypass API authorization |
| AI CLI | Generate responses and request tool calls | Uncontrolled host changes |

## 4. API structure
One modular NestJS API is used rather than many network services. Core modules provide auth, request context, database, RBAC, validation, errors, host-agent client, licensing, Redis, queues and metrics. Domain modules cover server settings, Docker, VMs, files, storage, SMB, AI, systems, audit, activity and panel settings. Controllers are HTTP adapters; queries and commands hold domain operations.

## 5. Host operation flow
```mermaid
sequenceDiagram
  actor User
  participant Web
  participant API
  participant Auth as Auth/RBAC
  participant Agent as Host Agent
  participant Host as Linux Host
  participant Audit
  User->>Web: Request operation
  Web->>API: API request
  API->>Auth: Authenticate and authorize
  Auth-->>API: Allow or deny
  API->>Agent: Validated request over socket
  Agent->>Host: Bounded host command
  Host-->>Agent: Result
  Agent-->>API: Typed result
  API->>Audit: Record actor and outcome
  API-->>Web: Response
  Web-->>User: Status
```

All host-changing operations must use HostActions.run. A direct agent call that bypasses audit is an architectural defect.

## 6. AI command flow
```mermaid
flowchart TD
  A[User request] --> B[Vendor CLI starts with restricted tools]
  B --> C[run_command request]
  C --> D[API evaluates command and policy]
  D --> E{Change or ambiguous?}
  E -->|Yes| F[Request approval unless Sandbox Mode]
  E -->|No| G[Execute permitted read]
  F --> H{Approved?}
  H -->|No| I[Record denial]
  H -->|Yes| J[Host agent executes]
  G --> J
  J --> K[Show result and audit]
  I --> K
```
Command classification is not a formal sandbox. Tool restrictions, approval binding, output handling and audit integrity need independent tests.

## 7. Deployment
### Development
Docker Compose runs PostgreSQL, Redis, API, worker, host agent and web with live reload. Development ports are bound locally where appropriate.

### Production
The native installer places application files in /opt/servix, configuration in /etc/servix and state in /var/lib/servix. It provisions dependencies and dedicated users, creates systemd/OpenRC services and starts the database, Redis, agent, API, worker and web. Docker is managed as a host capability, not required to run Servix.

## 8. Workspace data
The installation centers on one managed server and its owner workspace. The data model retains organization/workspace scoping. Derive tenant context from authenticated membership, not request payload. Use unscoped DB access only for documented system operations.

## 9. Failure domains
| Failure | Expected containment |
|---|---|
| Web down | Host continues; panel unavailable |
| API down | Host continues; management requests unavailable |
| Agent down | API remains up; host operations fail safely |
| Worker down | Email/background jobs delayed |
| Redis down | Queue/rate-limit features degrade |
| PostgreSQL down | Persistent/authenticated operations fail |
| Internet down | Local management continues; online checks delayed |
| Vendor CLI down | AI Chat affected; normal management remains |

## 10. Invariants
1. No public TCP listener for host agent.
2. Web and API are not root.
3. No host/database secrets in web process.
4. No host action bypasses API authorization and audit.
5. Client tenant context is never trusted as authorization.
6. No unbounded host process execution.
7. File operations cannot escape allowed roots.
8. AI host changes use guarded command route.
9. Release integrity is verified.
10. Distribution support requires target-environment tests.
