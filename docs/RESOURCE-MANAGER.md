<!-- Author: RAUSHAN KUMAR CHAUDHARY -->
# Single-server resource management

Open **Compute → Protection → Resource manager** on the server you want to manage. The web panel and mobile app use the same policy. Connect directly to the server for this screen. The manager works with peer sharing turned off.

The default is **Monitor only**. Check the leading CPU and memory users, select the background services or development apps you want to manage, then enable automatic management and save. Changes require server management permission and a recent password confirmation. A stale policy revision is rejected. The agent stores the policy under its state directory and reports recent actions in the panel and its service log.

## Protecting production

The host agent samples every 15 seconds. It uses the existing CPU and network sampler, available RAM, and Linux memory and I/O pressure. It ranks processes by recent CPU time and resident memory when the screen is open and logs the leading consumers when pressure starts. It excludes command arguments. Process CPU is measured per core. Shared pages can appear in several resident memory figures.

| Signal | Default response |
| --- | --- |
| CPU at least 80%, memory stalls at least 3%, or I/O stalls at least 25% | Apply limits after two consecutive busy samples |
| Available RAM below 2048 MiB or memory stalls at least 10% | Apply limits on the first sample |
| Four consecutive samples with CPU below 70%, RAM at least 110% of the reserve, memory stalls below 1% and I/O stalls below 12% | Restore previous limits |

CPU recovery is ten percentage points below the configured threshold. Occupied swap alone does not trigger limits. The reserve is a threshold. It cannot guarantee free RAM or prevent every out-of-memory event.

On native Linux with writable cgroup v2 controllers, select a GitHub Actions runner, GitLab Runner, or a dedicated `servix-batch-*.service` in `system.slice`. The default pressure limits for **each** selected service are one core and a 2048 MiB soft memory ceiling. The agent lowers `cpu.max` and `memory.high` only when the existing ceilings are looser. It leaves `memory.max` alone. Jobs running outside the selected cgroup, such as separate Docker containers launched by a runner, have their own limits. Avoid selecting runners handling time-sensitive work.

On recovery, disablement or orderly agent shutdown, Servix restores values it still owns. The journal records the boot and cgroup identity for recovery after an interruption. Check the panel for unavailable services and failed actions.

## Quiet scheduling

Enable the option to delay one-time automations and select **Wait for quiet traffic** on a one-time automation. This sets the `low-traffic` tag. After the due time, the agent waits for four calm samples with CPU below 40% and combined network traffic below 1 MiB/s. It admits at most one tagged job per minute. A busy host can defer these jobs indefinitely. Disabling deferral releases due jobs to the normal scheduler. Manual runs, boot jobs and recurring cron schedules are unchanged.

## Sleep and wake for development apps

Only use this for disposable, stateless development web containers that can tolerate a Docker stop and a cold start. Keep databases, queues, production applications and test runners outside this feature.

1. Use a running, unprivileged container on a single private Docker bridge. Leave published ports and automatic removal off. Configure the application to listen on its container interface.
2. Add the label `servix.wake=22000:8080`. The first number is a unique loopback listener port from 20000 through 29999. The second number is the container's TCP port.
3. Select the container in Resource manager and save. Check that it shows **Listening**. Route the host reverse proxy to `127.0.0.1:22000` and allow for startup time. Keep existing access controls and TLS on the reverse proxy.
4. Send all client traffic through this listener. Servix checks for active connections, recent container network traffic and CPU use. A default 30-minute idle period permits a Docker stop with a 15-second grace period. The next connection wakes the instance that Servix stopped. The listener retries the app port for up to 20 seconds after startup.
5. Before removing an app or disabling management, move clients off its loopback listener. Disabling closes the listener and attempts to wake any managed sleeper. A recreated container has a new ID and requires selection again.

The agent checks the Docker network and the kernel route using `ip`. It refuses to forward through a VPN, gateway, or mismatched bridge. On a routing conflict choose a separate private bridge with a non-overlapping subnet. Proxy connections depend on the host agent and may disconnect when it restarts.
