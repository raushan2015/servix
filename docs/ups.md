<!-- Author: RAUSHAN KUMAR CHAUDHARY -->
# UPS monitoring and control

The UPS page connects to an existing Network UPS Tools (NUT) data server.
Discovery also runs `nut-scanner -U -N` on the managed host to identify USB UPS
hardware and show a suggested driver configuration, even before NUT exposes it.
Local USB discovery requires NUT with nut-scanner and USB support installed on
the host; unavailable scanners and USB permission failures are shown explicitly. USB,
serial and SNMP hardware must first be configured with the appropriate NUT driver
on that server. Servix manages connections, device labels, command credentials and
shutdown policies; it does not install drivers or overwrite NUT daemon files.

Acceptance criteria:

- Show only actual NUT devices, measurements, capabilities and recorded samples.
  Missing values are unknown, and disconnected devices are offline.
- Discover devices on the configured NUT server. Add remote devices by NUT name,
  host and port. Persist settings atomically; never return stored passwords.
- Run only advertised commands, with recent password confirmation and explicit
  confirmation for disruptive actions. An accepted command is not a completed test.
- Poll independently of the browser. Optional per-device shutdown protection
  requires fresh on-battery readings below a configured threshold for the full
  delay. Lost communications and restored utility power cancel the countdown.
- No fabricated schedules, battery health, logs, outlet groups or chart history.

Implementation order: NUT protocol and contracts; persisted monitoring and policy;
API and UI; isolated protocol/policy tests, type checks and browser verification.

Validation commands:
`pnpm --filter @servix/host-agent test -- test/server-ups.test.ts`
`pnpm --filter @servix/host-agent typecheck`
`pnpm --filter @servix/api typecheck`
`pnpm --filter @servix/web typecheck`

## Operation

Install the dependencies from **Settings → Server Tools → System → NUT UPS tools
(USB discovery)**, then choose **Install Selected**. This installs the NUT client,
server/USB drivers, scanner and USB runtime library using the host package manager.
The installed check verifies both the command tools and the scanner's USB
capability. The UPS page links to Server Tools when setup or discovery is unavailable.
Fresh Debian/Ubuntu installations defer NUT service startup until a UPS is
configured, avoiding an enumeration/startup dependency stall. Temporary service
masks are cleaned up when the installation finishes or fails. Existing NUT
installations and service masks are preserved. The installer does not change your
UPS definitions or enable a shutdown policy.

The host agent must be able to reach the NUT TCP port (3493 by default). The
container already uses host networking; localhost refers to the managed host.
NUT's plaintext protocol should be used only on a trusted network or through a
secure tunnel. A NUT user with narrowly scoped `instcmds` permissions is required
for tests, calibration and outlet control. Credentials are stored in the host
agent state directory in a file with mode 0600, and are never returned by the API.

Protection is disabled until explicitly enabled per device. It runs in the host
agent while the page is closed, and requires the host agent to remain running.
Each enabled device is treated as a power source whose failure requires shutting
down this host; do not enable it for an unrelated UPS or redundant power feeds.
After the delay, Servix invokes `/sbin/shutdown -h now`. The operating system's
shutdown services handle containers, VMs and filesystems. Configure those services
for graceful shutdown. Servix does not cut UPS output power. Existing native
`upsmon` protection remains independent and is recommended as a fallback.

A communication failure cancels Servix's countdown; it never treats absent data as
zero battery. A restart also starts a fresh delay. History is sampled once per
minute, retained for seven days, and persisted with recent events. Old mock state
is intentionally not imported. Remove a saved connection to stop its Servix policy;
discovered local devices remain visible until removed from NUT itself.

Protocol references: [NUT protocol](https://networkupstools.org/docs/developer-guide.chunked/ar01s09.html),
[NUT commands](https://networkupstools.org/docs/man/upscmd.html).
