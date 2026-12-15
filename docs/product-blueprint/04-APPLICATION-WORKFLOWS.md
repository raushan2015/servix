<!-- Author: RAUSHAN KUMAR CHAUDHARY -->
# Servix Application Workflows

## 1. Install and first-owner setup
```mermaid
flowchart TD
 A[Run installer] --> B[Detect Linux environment]
 B --> C[Install dependencies and Servix services]
 C --> D[Start DB, Redis, agent, API and web]
 D --> E[Print panel address]
 E --> F[Owner opens panel]
 F --> G[Create first owner account]
 G --> H[Initialize workspace and policy]
 H --> I[Dashboard]
```
Installer must validate architecture/init support, verify release signatures, protect configuration and prevent an untrusted remote user from claiming first-owner status. Explain HTTP/HTTPS state and safe remote access.

## 2. Sign-in and permissions
1. User signs in through Better Auth.
2. API resolves membership, role and allowed server areas.
3. Client uses effective permissions to shape navigation.
4. Every protected API route independently enforces access.
5. Direct API calls without permission are denied, regardless of visible UI.

## 3. Add a team member
1. Owner/admin opens Users & Roles.
2. Enters member details and selects role.
3. Assigns server areas for operator/viewer.
4. API validates actor authority and role assignment.
5. Membership is created and audited.
6. New member receives supported onboarding path.
7. New member sees only permitted sections.

## 4. Docker management
```mermaid
flowchart TD
 A[Open Docker] --> B[API authorizes and requests inventory]
 B --> C[Host agent queries Docker Engine]
 C --> D[Render containers and stacks]
 D --> E[User selects operation]
 E --> F[API checks role, area and input]
 F --> G[Agent performs bounded operation]
 G --> H[Audit result and refresh view]
```
Support container lifecycle, image/volume/network inspection, Compose stacks, logs, statistics and authorized shell. Volume deletion and stack removal require exact-target confirmation.

## 5. Virtual machines
1. API authorizes VM-area access.
2. Agent queries libvirt and returns VM inventory.
3. User inspects VM, network, pool or snapshot.
4. API validates create/start/stop/snapshot parameters.
5. Agent invokes libvirt tooling.
6. API records result and refreshes state.
7. Console access uses protected browser console/session flow.
Do not imply KVM is available on every host.

## 6. File management
1. User navigates an allowed root.
2. API checks Files permission.
3. Agent canonicalizes and validates path within configured roots.
4. Metadata/content is returned.
5. Mutations validate path, size and operation.
6. Action is audited.
Symlinks, mount boundaries and path traversal require server-side policy.

## 7. Storage operations
Storage is high risk. Load inventory, identify exact target, explain impact, check system-disk/mount dependencies, require confirmation, revalidate target immediately before execution, run bounded operation, audit outcome and refresh inventory. Wipe, format, RAID changes, pool destruction, rollback and encryption need stronger safeguards than reads.

## 8. Network and system settings
Load current state, validate proposed settings, warn if the change may disconnect the session, use staged or rollback-capable apply where possible, verify reachability and record outcome. Boot/kernel changes must preserve originals and validate generated configuration before applying.

## 9. AI Chat
```mermaid
sequenceDiagram
 actor User
 participant Chat as Servix Chat
 participant CLI as Vendor CLI
 participant API
 participant Agent as Host Agent
 User->>Chat: Ask question/action
 Chat->>CLI: Start restricted CLI
 CLI->>API: Request run_command
 API->>API: Evaluate command and policy
 alt Change needs approval
  API-->>User: Show pending action
  User->>API: Approve or deny
 end
 API->>Agent: Execute permitted command
 Agent-->>API: Result
 API-->>CLI: Tool result
 CLI-->>Chat: Answer and steps
 Chat-->>User: Response
```
Default policy asks before changes. Sandbox Mode is an explicit higher-risk setting. Record command, approval, denial, execution and failure. Telegram must bind private messages to the correct user and have consistent approval semantics.

## 10. AI Agents and Skills
Owner/admin chooses a supported CLI install, update, sign-in or removal action. Servix runs a bounded task and displays progress. AI Chat may use configured signed-in CLIs. Skills are installed in the shared location. Do not copy vendor credentials unnecessarily.

## 11. Backup and restore
Create a consistent backup of Servix-owned database/state, store it in protected location, show timestamp/result, verify integrity, check compatibility before restore, explain replacement impact, coordinate services, restore and run health checks. Archive creation alone does not prove restore works.

## 12. Update and rollback
Check release metadata, download bundle/signature, verify authenticity and version, back up database, preserve current application, apply files/migrations, restart in readiness order, run health checks, restore prior compatible state on failure and report final state. Avoid mixed-version installations.

## 13. Uninstall
Explain services/packages to be removed. Ask separately whether Servix data should be retained or purged. Do not delete user containers, VMs, shares or files outside Servix ownership. Remove only installer-owned resources after dependency checks.

## 14. Error handling
Show actionable errors, not stack traces. Distinguish permission denial, unsupported platform, missing dependency, host failure and timeout. Check partial effects before retrying timed-out non-idempotent actions. If agent is offline, fail safely.
