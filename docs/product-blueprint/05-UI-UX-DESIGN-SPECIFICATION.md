<!-- Author: RAUSHAN KUMAR CHAUDHARY -->
# Servix UI/UX Design Specification

## 1. Design goal
Servix is a technical server-management panel. Make complex host state understandable while keeping powerful actions deliberate and traceable. The live product is the visual source of truth. Historical mockups were intentionally removed; do not recreate old screens or controls.

## 2. Visual identity
Source: docs/design/DESIGN-SYSTEM.md and packages/ui/src/styles.css.
| Element | Current direction |
|---|---|
| Brand | SERVIX wordmark, by TECHSHAN |
| Typeface | Space Grotesk |
| Theme | Dark navy |
| Reference canvas | 1536 x 1024 |
| Sizing | Viewport-based root scaling; use rem |
| Primary accent | Blue gradient |
| Healthy | Green |
| Information | Blue |
| Warning/pending | Amber |
| Error/destructive | Red |
| Surfaces | Layered dark panels and restrained borders |

Use shared tokens/components. Avoid isolated hex values or a second design system.

## 3. Application shell
Provide consistent brand/navigation, current server context, page title/description, main work area, loading/empty/unavailable/error states and profile controls. Navigation reflects effective permissions, but API enforces authorization.

## 4. Information architecture
| Area | User tasks |
|---|---|
| Dashboard | Host identity, health, load, trends, activity |
| Docker | Containers, images, volumes, networks, stacks |
| Virtual Machines | VM lifecycle, console, snapshots, pools |
| Files | Files within allowed roots |
| Storage | Disks, pools, filesystems, RAID, network storage |
| SMB Shares | Shares, users, connections |
| Server Settings | OS, network, accounts, security, services, updates, logs, backup |
| AI Chat | Questions and guarded host operations |
| AI Agents | Install/update/authenticate vendor CLIs |
| Skills | Shared agent skill files |
| Systems | Servix service health, alerts and events |
| Panel Settings | Users, email, security, keys, license, panel data |
| Profile | Password, 2FA, passkeys, sessions, language |

This is a reference to existing product areas, not an instruction to recreate missing routes. Check live route tree before implementation.

## 5. Dashboard
Prioritize host identity, health/alerts, CPU/memory/temperature/storage, network and disk I/O, SMART warnings, historical trends and recent activity. Metrics need units, time range and freshness. Distinguish zero from unavailable. Never display placeholder data as real measurements.

## 6. Data presentation
- Tables for operational inventories with status and concise actions.
- Detail panels for secondary metadata and logs.
- Charts for time series, not decoration.
- Show timestamps and stale-data state.
- Provide filters and pagination for growing lists.
- Separate destructive actions from inspect/read actions.

## 7. Action safety
Every change should explain what changes, exact target, expected impact, reversibility, user permission, approval/step-up needs and timeout consequences. Storage, filesystem, RAID, VM deletion and network actions need target-specific confirmation. Generic "Are you sure?" is insufficient.

## 8. AI Chat
Distinguish user message, assistant response, command step, pending approval, approved/denied, running, success, failure and timeout. Show exact command or safe representation before approval. Explain Sandbox Mode clearly. Never hide command steps inside a generic paragraph.

## 9. Responsive design
Roadmap identifies mobile layout work as incomplete. Do not assume desktop screens are phone-ready. Ensure no page overflow, usable touch targets, compact tables or controlled scrolling, readable confirmation dialogs, readable chart labels and deliberate terminal/VM-console mobile interactions. Validate desktop, tablet and phone widths.

## 10. Accessibility
- Semantic headings and landmarks.
- Keyboard access and visible focus.
- Labels and field-level errors.
- Status not conveyed by color alone.
- Readable contrast and reduced-motion support.
- Accessible destructive confirmation dialogs.
- Text alternatives for charts and hardware status.

## 11. Localization
All user-visible web text uses t('English text') from @/lib/i18n. English text is the translation key. Do not compare API values to translated labels. Run ./lang-sync.sh after text changes; do not hand-edit generated locale dictionaries.

## 12. Design workflow
1. Inspect live target route and existing screens.
2. Read docs/design/DESIGN-SYSTEM.md.
3. Reuse packages/ui components.
4. Follow docs/CONVENTIONS.md feature structure.
5. Implement loading, empty, error, permission-denied and unsupported states.
6. Capture standard and smaller viewport screenshots.
7. Compare spacing, typography, colour and density to an existing page.
8. Verify keyboard, touch and destructive action behaviour.
9. Do not invent features because a design pattern suggests them.

## 13. Acceptance checklist
- [ ] Current tokens/components used.
- [ ] Consistent with live Servix screens.
- [ ] No retired mockup or AI-office patterns.
- [ ] No horizontal overflow at supported widths.
- [ ] Loading/unavailable states are clear.
- [ ] Data units and freshness are visible.
- [ ] Actions are permission-aware.
- [ ] Destructive actions explain target and impact.
- [ ] Text uses existing i18n.
- [ ] Screenshots and interaction tests reviewed.
