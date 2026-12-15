<!-- Author: RAUSHAN KUMAR CHAUDHARY -->
# Servix Help — Reviewed Questions & Answers

Content draft based on the checked-out Servix UI, API and host-agent implementation (2026-11-04, repository HEAD `5fffe6ff`) and the supplied walkthrough. This is a source review, not a fresh test of a running deployment. All 744 original question IDs are covered across 33 sections; answers are kept short, with practical detail where it matters.

## Where to add this

Add a **Questions & Answers** area to the existing **Help & Documentation** page at `/help`, below its introductory guides. Its implementation is [apps/web/src/app/help/page.tsx](apps/web/src/app/help/page.tsx). The footer and sign-in page already link there.

For this many entries, use **search, category navigation and expandable answers**. Keep FAQ data separate from the route—for example, a new `apps/web/src/features/help/faq-content.ts` with stable IDs, category, question and answer fields. That is a proposed location, not an existing file. The original Markdown is not automatically loaded by Help.

| Help category | Sections from this draft |
| --- | --- |
| Getting started & platform | Dashboard, Systems, Server Tools |
| Containers & virtual machines | Docker, Virtual Machines |
| Files & storage | Files, SMB Shares, Storage, Backup & Recovery |
| AI | AI Chat, AI Agents, Skills |
| Account & access | Profile, Remote Access, Users & Groups, Security |
| Server administration | System, Network, Services, Packages & Updates, Boot & Kernel, Processes, Logs, Scheduled Jobs, DNS, Time Synchronization, Certificates, Monitoring & Alerts, UPS, Diagnostics, Advanced, Terminal, Configuration Files |

Keep the page-specific section names inside these categories so people can match Help to the sidebar. A contextual Help link on each feature page can open its category/anchor.

**Publication note:** the original includes historical observations and questions about controls that differ from current source. Their answers below explicitly correct those assumptions. Publish the practical how-to questions first; move historical UI discrepancies to internal notes rather than presenting obsolete controls as current features. Example readings, account names, IP addresses and installed versions are not platform defaults.

**Navigation distinction:** “My Server → Settings” manages Linux and host services. Workspace “Settings” manages Servix accounts, panel address, database backups and application updates. Availability also depends on role, installed tools and host capabilities.

## Important corrections before publishing

- Panel addresses: **workspace Settings → General Settings → Panel address**; changing the origin does not itself configure DNS or HTTPS.
- AI Chat: **Sandbox Mode** skips command approvals on the real host.
- Backup restore: requires a recent password confirmation; the confirmation lasts 10 minutes per session.
- Terminal: **tmux** persists after disconnecting; a plain shell does not. Its current interactive gateway checks access but does not enforce password step-up on opening.
- Certificates: renewal is supported for **Let’s Encrypt/Certbot and Tailscale**, not arbitrary local-CA certificates.
- Configuration Files: current route is `/server/settings/configuration-files`; history keeps **one previous backup per file**. The old Watched Files controls are absent.
- Monitoring, DNS, Time, UPS, Advanced and Terminal have changed layouts/options compared with the walkthrough; use the corrected answers below.

The source links under each section identify the relevant UI implementation. Behavioral corrections also use API handlers and host-agent code; selected references appear at the end.

---

## Dashboard (My Server)

*Implementation: [apps/web/src/features/server](apps/web/src/features/server).*

**Q1. What is this page for?**

The dashboard brings together the host agent’s readings for your server: CPU, memory, storage, network, operating system and recent activity.

**Q2. How do I know the server is up?**

Check Server Status and the latest metrics update. Use Systems to check individual Servix services; an Online badge alone does not verify every application running on the host.

**Q3. What hardware and OS facts are shown?**

System Overview shows the detected operating system, kernel, hostname, uptime and processor architecture. These values come from your server and vary between installations.

**Q4. How do I check CPU usage?**

Read the CPU card for current utilization, processor model, cores, threads and frequency. Use its graph to spot sustained load and Processes to identify the programs responsible.

**Q5. How do I check memory usage?**

The Memory card shows used, free and total RAM, swap usage and memory pressure. Compare these together; a high used-memory figure alone does not describe memory pressure.

**Q6. What does "Memory pressure: Low" mean?**

Low means Linux reports less than 1% memory pressure over its recent 10-second measurement. It measures time tasks stall for memory, rather than the percentage of RAM occupied.

**Q7. What is the Motherboard card?**

It displays motherboard and firmware information exposed by the host. On a virtual server, these may describe virtual hardware rather than the physical machine underneath.

**Q8. What does System Health check?**

System Health summarizes available hardware readings and services such as networking, Docker and virtualization. Missing sensors mean the reading is unavailable, not that the hardware passed a health check.

**Q9. What does "Backup Status: Not Configured" mean, and how do I fix it?**

Open My Server → Settings → Backup & Recovery, create a backup job with sources and a destination, and run it. Back up the Servix database separately under workspace Settings → Database & Backup.

**Q10. How do I see network details?**

The Network card shows detected interfaces, addresses, traffic rates, packet counts and errors. Open My Server → Settings → Network to manage interfaces and routing.

**Q11. What are Resource Trends?**

Resource Trends shows CPU, RAM, network traffic and disk I/O over the selected period. Choose 1 Hour, 6 Hours, 1 Day or 7 Days to compare current activity with earlier samples.

**Q12. What storage information is on the dashboard?**

Storage Devices summarizes detected drives, capacity, usage, filesystem, mounts and available health readings. Open Storage for partitions, SMART information and drive actions.

**Q13. How do I jump to Docker, VMs, or Files quickly?**

Use the Open Docker, Open Virtual Machines and Open Files quick actions to go directly to those pages.

**Q14. How do I open a terminal?**

Use Terminal / SSH or Open Terminal. The server terminal provides a root shell; the Files page also offers a separate, limited command runner in the current folder.

**Q15. How do I refresh the numbers?**

Click Refresh Metrics to fetch another set of readings. If they remain unavailable, check the Host Agent on the Systems page.

**Q16. What is System Details?**

System Details expands the detected OS, processor, memory, firmware, network and disk information. The host-agent version identifies the collector providing those readings.

**Q17. What is Recent Server Activity?**

It lists recent server-related events with timestamps. Use View All for the longer activity list; use Logs for detailed service or operating-system output.

**Q18. How does the top-bar search work?**

Type in the top-bar search and select a matching result to open its destination. Use a page’s own search when looking for a specific file, process or log entry.

**Q19. How do I switch servers?**

The server selector identifies the managed host. The current panel is designed around its local host agent; the selector does not provide a remote-server enrollment workflow.

**Q20. What does the bell (Notifications) show?**

The bell opens in-app notifications. You can mark notifications as read and open notification settings; an empty list means there are no notifications to display.

**Q21. What is in the profile menu?**

The profile menu links to your profile, account preferences, keyboard shortcuts, feedback, updates and sign-out. Organization switching is available only when your account has another organization to select.

**Q22. What do the footer links do?**

Help opens /help, and Privacy and Terms open their respective information pages. The footer also displays the installed version and system-status indicator.

**Q23. What does "No sensor" / "No SMART data" mean on health items?**

The host cannot obtain that measurement. Virtual machines and some disk adapters do not expose hardware sensors or SMART; installing the relevant Server Tools helps only when the hardware supports them.

---

## Docker

*Implementation: [apps/web/src/features/server-docker](apps/web/src/features/server-docker).*

**Q1. What is this page for?**

Docker manages containers, images, Compose stacks, networks, volumes and registry credentials on this server. Install Docker from Server Tools if it is missing.

**Q2. How do I run a container?**

Click Create Container, enter an image and container name, configure ports, storage and environment variables, then choose Create & Start. Servix pulls the image if needed.

**Q3. How do I write the Ports and Volumes lines?**

Use one mapping per line: ports such as 8080:80 or 127.0.0.1:8080:80; storage such as my-volume:/data or /srv/app:/data. The left side belongs to the host.

**Q4. What is the WebUI field?**

WebUI defines the address opened by the container’s menu. [IP] resolves to the server address and [PORT:80] to the host port mapped to container port 80.

**Q5. What restart policies can I choose?**

Choose Unless stopped, Always, On failure or Never. These control Docker’s automatic restart behavior; they do not replace an application health check or repair faulty configuration.

**Q6. What do the Network choices mean?**

Bridge uses an isolated container network with published port mappings; Host uses the server’s network directly. Name-based discovery is available on user-defined Docker networks, not automatically on the legacy default bridge.

**Q7. How do I deploy a multi-container app?**

Use Deploy Full Stack or Compose to deploy from a template, Git repository or your own Compose file. The resulting project appears under Stacks for ongoing management.

**Q8. How do I get an image onto the server?**

Choose Pull Image, enter the image reference and tag, and start the pull. Sign in under Registries first if the image requires private-registry credentials.

**Q9. How do I see only running (or stopped) containers?**

Use All, Running, Stopped or Paused. Additional filters distinguish stack members, standalone containers and containers that publish host ports.

**Q10. What does "Check for updates" do?**

It checks image registries for newer image versions and updates the displayed availability. Checking does not itself replace a running container.

**Q11. What does the engine card show?**

The engine card shows the detected Docker version, status and uptime. These describe the server’s Docker daemon, not the uptime of each container.

**Q12. What if the Docker engine is not running?**

Check Server Tools to confirm Docker is installed, then My Server → Settings → Services for its state and logs. Start it there when available and refresh Docker afterward.

**Q13. Which networks exist by default?**

Docker normally provides bridge, host and none networks. They are built-in networks and cannot be removed through the panel; their addresses depend on the host configuration.

**Q14. What columns does the containers table show?**

The table shows container name, image, state, CPU, memory, published ports, uptime and available actions. Resource readings depend on the container’s running state.

**Q15. What is the Stacks tab?**

Stacks groups applications deployed as Compose projects and shows their services, running count, folder and source. Select a stack to manage the application together.

**Q16. What is the Compose tab?**

Compose deploys applications described by a Compose file. Import a file, use a repository or choose a template, then manage the deployment under Stacks.

**Q17. What is the Registries tab?**

Registries manages Docker logins for private images. Public images generally work anonymously; configure credentials for each private registry you need.

**Q18. Where are registry sign-ins kept?**

Registry sign-ins are saved in the host’s Docker configuration, normally /root/.docker/config.json. The host’s Docker CLI uses them too; passwords are not returned to the page.

**Q19. What does "Clean up…" do?**

Clean up can delete stopped containers, unused images/networks, build cache and unused volumes. Select categories carefully: deleting unused volumes permanently removes their data, including volumes from stopped stacks.

**Q20. What is "More create options"?**

It collects creation and maintenance shortcuts for containers, images, stacks, Compose files, volumes, networks, registry sign-ins and cleanup.

**Q21. How do I manage a single container (start, stop, logs)?**

Use the container’s actions to start, stop, restart or pause it, inspect logs, and open a shell when supported by the image. Available actions depend on state and your permissions.

**Q22. What do the Filter options "In a stack", "Standalone", "Publishes ports" mean?**

In a stack means managed as part of a Compose project; Standalone excludes those containers; Publishes ports shows containers exposing ports through host mappings.

---

## Virtual Machines

*Implementation: [apps/web/src/features/server-vms](apps/web/src/features/server-vms).*

**Q1. What is this page for?**

Virtual Machines manages the host’s libvirt/KVM guests, including creation, power, consoles, snapshots, storage pools, networks and installation media.

**Q2. How do I create a VM?**

Click Create VM, choose a template, ISO or custom configuration, set resources, storage and networking, then create it. Installation behavior depends on the selected template and available host tools.

**Q3. Which operating systems can I install from templates?**

Use the current Templates catalog for supported choices and versions. Some Linux templates support automatic cloud-image installation; other systems require installation from an ISO and any applicable license.

**Q4. What do I need before creating a VM?**

Install KVM/libvirt under Server Tools and add an active storage location. The host also needs sufficient CPU, RAM, disk space and virtualization support for the selected guest.

**Q5. What does the Create VM dialog ask for?**

The form collects the VM name, installation source, CPU, memory, disk, storage pool and network. Automatic-install templates additionally expose guest credentials, SSH keys and cloud-init options.

**Q6. How do I start, stop, or restart a VM?**

Use the VM row or detail-pane power actions. Checkboxes enable supported bulk actions; Shutdown requests a graceful guest shutdown, while Force off stops it immediately.

**Q7. What is "Force off"?**

Force off cuts the VM’s power without letting its OS shut down. Unsaved work can be lost, so use it when a normal shutdown is unsuitable or unsuccessful.

**Q8. What is a snapshot?**

A snapshot records a restore point for the VM’s disk and, for supported running snapshots, memory. It enables rollback but should not be treated as an independent backup.

**Q9. How do I restore a snapshot?**

Open Snapshots, select the restore point and choose Revert. Review the confirmation: later disk changes and, for a live snapshot, the current memory state are replaced.

**Q10. How do I delete a VM?**

Shut the VM down, open its Settings and choose Delete VM. The definition and snapshots are removed; disk images are deleted only when you select the additional disk-deletion option.

**Q11. What are ISOs?**

ISOs are installation-media files stored in a VM storage location. Download an ISO from a URL or template, then attach it when creating or configuring a VM.

**Q12. What networks do VMs use?**

A NAT network lets guests reach external networks through the host and normally supplies DHCP addresses. Use Networks to inspect, create or manage the host’s virtual networks.

**Q13. What are storage locations?**

Storage locations are libvirt pools pointing to folders for disks and ISOs. Removing a pool unregisters the location; its underlying files are kept.

**Q14. How do I see only running VMs?**

Use the Running filter. Other filters include All, Stopped and Paused, plus operating-system and autostart filters.

**Q15. What does a VM row show?**

Rows summarize name, OS, status, CPU, memory, disk, IP and uptime. Selecting a VM exposes its identifiers, configuration, network information and management tabs.

**Q16. What is "Import VM"?**

Import VM creates a VM definition using an existing supported disk image. Choose the disk and configure the guest’s resources and network rather than starting a fresh OS installation.

**Q17. What does "Enable autostart" do?**

Autostart tells libvirt to start the VM automatically when the host’s virtualization service starts. It does not mean restarting the guest after every guest-side shutdown.

**Q18. How do I open a VM's console?**

Use Console or Open Console to interact with the guest display in the browser. It is useful during installation or when the guest’s network is unavailable.

**Q19. What does "Pause" do?**

Pause suspends guest execution while keeping its state and allocated memory on the host. Resume continues it; pausing does not free its RAM like shutting it down.

**Q20. What if a VM will not shut down gracefully?**

Check the console for a hung guest or shutdown prompt and allow time for its OS to respond. Force off is the fallback, with possible loss of unsaved data.

**Q21. What do the summary cards show?**

The cards count total, running, stopped and paused VMs and summarize resource usage. Actual values change with the host and its guests.

**Q22. What is the Templates tab?**

Templates is the catalog used to prefill a VM’s operating-system and installation settings. It does not mean every listed OS installs unattended.

---

## Files

*Implementation: [apps/web/src/features/server-files](apps/web/src/features/server-files).*

**Q1. What is this page for?**

Files browses the host’s allowed folders and supports file editing, uploads, downloads, copying, moving, renaming, sharing and version recovery.

**Q2. How do I upload a file?**

Open the destination folder and choose Upload or Upload Files, then select local files. Uploading a replacement changes the server’s existing file at that location.

**Q3. How do I create a folder or a file?**

Choose New Folder or New File, enter a name and create it in the current directory. The parent folder must allow writes.

**Q4. How do I open or edit a file?**

Double-click a supported file to open it, edit its contents and save. Preview-only or restricted files may not be editable.

**Q5. How do I move between folders?**

Use the folder tree, breadcrumb and Back/Forward controls. Clicking a breadcrumb segment opens that location directly.

**Q6. How do I find a file?**

Enter a name in Search in this folder. Use the returned path to distinguish files with the same name; clear the search to return to normal browsing.

**Q7. What can I do with a selected file or folder?**

Select an item to enable applicable actions such as Download, Copy, Move, Delete and Rename. More includes file sharing, versions and a terminal in the current folder.

**Q8. How do I share a file by link?**

Select a file, choose Share link, pick an expiry and create the link. Anyone holding that link can download the file until it expires or you revoke it.

**Q9. What does "Take back" do on a share link?**

Take back revokes the selected share link. Future downloads through that link stop working; it cannot retract copies already downloaded.

**Q10. What are Versions?**

Versions keeps up to 10 earlier copies of eligible files, up to 10 MB, before saves, replacements or deletion. Select a version and Restore; the current contents are preserved as another version.

**Q11. What does "Terminal here" do?**

Terminal here runs a command as root in the current folder. It has a 60-second limit, does not support interactive programs, and records commands in the audit log.

**Q12. What is the terminal pane at the bottom?**

It is the Files page’s command runner for the current directory. Use the separate Terminal page for an interactive shell or a persistent tmux session.

**Q13. What do the Preview tabs do?**

The preview area displays supported text, image, Markdown or JSON content for the selected file. Select a file first; a folder has no file preview.

**Q14. What does Storage Information show?**

It shows the filesystem containing the current location, including mount path and used, free and total space. It is not the size of the selected folder alone.

**Q15. What does the folder tree show?**

The tree provides shortcuts to allowed host locations. Read-only roots can be browsed but cannot be changed through Files.

**Q16. What happens when I delete a file or folder?**

Deleting a file removes it from the host, with version recovery available for eligible small files. Deleting a folder removes its contents too; do not assume every child receives a version backup.

**Q17. Can I download a folder?**

Direct folder downloads are not supported. Create an archive on the server and download that archive as a file.

**Q18. How do I rename something?**

Select the item, click Rename, enter the new name and confirm. Renaming changes its path; applications referring to the old path may need updating.

**Q19. What does "Select a file or folder to see its details." mean?**

Select a file or folder to populate its details pane. The pane shows information for the selected item, not a separate server-wide summary.

**Q20. What file types are shown?**

Types are inferred from the item and its filename, such as Folder, Text, Config, Image or Archive. A type label is a browsing aid, not a content validation result.

**Q21. How do I go to a parent folder?**

Click the parent segment in the breadcrumb. Back returns to the previous location, which is not necessarily the parent folder.

**Q22. What does the toolbar More menu contain?**

More provides Share link, Versions and Terminal here. File-specific options need a suitable selection; actions may also be limited by permissions.

---

## SMB Shares

*Implementation: [apps/web/src/features/server-smb](apps/web/src/features/server-smb).*

**Q1. What is this page for?**

SMB Shares publishes host folders to Windows, macOS and Linux clients using Samba. It manages shares, Samba users, access rules, connections and service settings.

**Q2. How do I create a share?**

Click Create Share, enter a share name and folder, add access rules and choose options such as browsing, recycling and activity logging. Review folder permissions, then save.

**Q3. What does "Full Control" mean?**

Full Control grants administrative access within that share and acts as root there. Assign it only to users who should have that level of access to the shared files.

**Q4. Who can access a share, and with what rights?**

Access rules can target guests, Samba users, and supported individual users or groups. Read Only prevents writes; Read/Write permits changes, subject to the folder’s filesystem permissions.

**Q5. How do I add users or groups?**

Use the Users and Groups areas or their Add actions. Samba users need a host account and Samba credentials; group membership helps assign access to several people together.

**Q6. What does the service card show?**

The service card shows whether Samba is running and its installed version. A running service does not imply that a share exists or every client can access it.

**Q7. How do I restart or stop the SMB service?**

Open Settings within SMB Shares and choose Restart or Stop. Stopping Samba interrupts access to the server’s SMB shares.

**Q8. What settings are on the Settings tab?**

Settings includes the workgroup, NetBIOS server name, description, minimum SMB protocol, encryption, logging and guest mapping. Save settings applies the changed configuration.

**Q9. How do I back up or restore the SMB configuration?**

Export Config downloads smb.conf. Import from Config accepts a Samba configuration for the server; review it because it changes the share/service configuration, not the underlying file contents.

**Q10. What does "Active Connections" show?**

Active Connections lists connected clients and their users, addresses and connection details. An empty table means no connections were reported at the latest refresh.

**Q11. What is "Storage Usage"?**

Select a share to see its storage usage. The figures describe storage associated with that share rather than the number of connected clients.

**Q12. What is "Access Summary"?**

Access Summary groups the selected share’s permissions. Use Manage to review the actual users or groups behind those permissions.

**Q13. What is "Share Settings"?**

Select a share and click Edit in Share Settings to change its configuration. No share-specific settings can be edited until one is selected.

**Q14. What is "Recent Activity"?**

Recent Activity shows recorded share file operations. Enable Activity log on a share to collect those events; an unlogged share will not have a complete operation history here.

**Q15. How do I filter the share list?**

Use Search shares and filters for active, disabled, guest-access or in-use shares. Clear filters if a share you expect is missing.

**Q16. What columns does the shares table have?**

The table summarizes name, host path, description, state, connection count, size, permissions and actions.

**Q17. What do the summary cards show?**

The cards summarize active connections, share counts, storage usage, read/write activity and Samba uptime. All counts and rates reflect the current server.

**Q18. Can I see share row actions when there are no shares?**

No. Create or import a share first; its row then provides the actions available for that share and your permissions.

**Q19. What are the Users, Groups, Permissions, Access Control, and Logs tabs for?**

Users and Groups manage Samba identities and membership; Permissions and Access Control manage share access; Logs displays available Samba activity and service information.

**Q20. What does "Hide from people without access" do?**

It hides a share from clients who lack access when shares are listed. It supplements access permissions rather than granting or revoking them.

**Q21. What does the Recycle bin option do?**

For shares with recycling enabled, Samba places eligible deleted files in .recycle/<user>. This applies to deletions through that share, not every deletion on the server.

**Q22. What does "Set folder permissions to match" do?**

Servix adjusts host-folder permissions using ACLs or group ownership so the selected users can access the files. SMB permissions alone cannot override a filesystem permission denial.

---

## Storage

*Implementation: [apps/web/src/features/server-storage](apps/web/src/features/server-storage).*

**Q1. What is this page for?**

Storage manages detected disks, partitions, filesystems, mounts, health information, encrypted drives, network mounts and NFS exports.

**Q2. What drives are shown?**

The list reflects disks detected on your host, including capacity, type, partition count, mount state and reported health. Device names and counts are installation-specific.

**Q3. What does the healthy-drive count mean?**

It counts drives positively reported healthy. A drive with Unknown health or unavailable SMART is excluded; that alone does not establish a drive failure.

**Q4. How do I rescan for drives?**

Click Rescan Drives or Scan for Drives, then review the refreshed list. A drive must be visible to the host before Servix can manage it.

**Q5. How do I see a drive's details?**

Select the drive or choose View details. Its details include hardware identity, interface, capacity, partition table and available temperature or power-on-hour readings.

**Q6. What partitions are on /dev/sda?**

Select /dev/sda to inspect its actual partition table. Names, sizes, filesystems and boot partitions depend on how that server was installed; the example layout is not a Servix requirement.

**Q7. Why are most partition actions disabled?**

Servix protects drives and partitions used by the running system. Other actions require a suitable filesystem, unmounted state, installed tools and management permission.

**Q8. How do I rename a drive?**

Choose Rename drive from its menu and save the display name. This is distinct from changing a partition’s filesystem label or its Linux device path.

**Q9. What is Benchmark?**

Benchmark measures drive performance. Check the selected target and task result; one measurement reflects the host’s workload and storage conditions at that time.

**Q10. What is SMART info?**

SMART reports drive-provided health information and supported tests. Virtual disks and some USB bridges do not expose it, so the panel may show unavailable or unknown.

**Q11. What does Disk Usage show?**

Choose a mounted filesystem to see its used, free and total space. Different partitions on the same disk have separate capacity and usage figures.

**Q12. What is File System Info?**

It shows the selected filesystem’s mount, capacity, usage and inode information. Exhausted inodes can prevent new files even when some byte capacity remains.

**Q13. What is "Mount Point Contents"?**

It lists files, folders and links immediately inside the selected mount point. Use Open in Files for fuller browsing and editing.

**Q14. What does "Check Disk" do?**

Check Disk runs the filesystem’s checking tool where supported. Unmount the target first when required; the running system’s filesystem cannot be treated as an ordinary offline data volume.

**Q15. What does "Wipe Drive" do?**

Wipe Drive removes filesystem/partition signatures from an eligible drive. Treat it as destructive; it is not a guaranteed secure erasure of every data block.

**Q16. How do I search drives?**

Use the drive search to match a device, partition or filesystem. Clear the search and rescan if the expected device is absent.

**Q17. What does "View options" control?**

View options control whether loop devices and unallocated space appear. Hiding an item changes the display, not the disk itself.

**Q18. What is in the "More" menu?**

More opens storage-pool/RAID management, encrypted drives, network drives, NFS shares and swap controls, plus SMART refresh and Files shortcuts.

**Q19. What does the Partitions visual bar show?**

The bar visualizes how the disk is divided among partitions and free space. Select a partition to inspect its filesystem and mount information.

**Q20. What actions exist on a single partition row?**

Supported actions include mounting/unmounting, editing a filesystem label and deleting a partition. System protection, filesystem support and mount state determine availability.

**Q21. What does the drive row's Actions column hold?**

The menu collects details, renaming, mounting, partition creation, benchmarking, SMART, formatting and wiping. Disabled actions explain why the selected drive cannot be changed that way.

**Q22. What is "Mount Point Contents" used for?**

Use it to inspect the contents of the chosen mounted filesystem. The listing includes item kind, name, size, type and modification time.

---

## Systems

*Implementation: [apps/web/src/features/systems](apps/web/src/features/systems).*

**Q1. What is this page for?**

Systems monitors the services Servix depends on, including its API, database, queue, worker and host agent. It complements the host’s general Services page.

**Q2. What do the top health cards say?**

The cards summarize service health, online-service count, alerts and measured availability. Values reflect recent checks; the example’s 100% and 7/7 are not fixed platform guarantees.

**Q3. What is the System Topology?**

System Topology visualizes Servix components and their connections. Online, Warning and Offline describe each node’s reported state; selecting a component leads to further information.

**Q4. What do the Services / Containers / Databases / Storage / Network tabs do?**

The tabs filter the service inventory by category. Counts depend on the services reported by this installation.

**Q5. What columns does the services table show?**

Columns identify the service, type, state, version, CPU/memory use, uptime and available actions. A dash means a value is not available for that component.

**Q6. Which services are listed?**

The inventory includes the API, PostgreSQL, Redis, worker, host agent and API-internal authentication/audit components. Installed versions and runtime states are read from the current installation.

**Q7. What is the System Inspector?**

Select a service to inspect its status, version, endpoint, uptime, measured traffic and dependencies. Metrics, Logs and Config provide further detail.

**Q8. What do the Inspector's buttons do?**

Restart requests a service restart after confirmation, View Logs opens its output, and Health Check runs a fresh check. Some components cannot be restarted independently.

**Q9. What is in a service row's ⋯ menu?**

The row menu offers Inspect, View Logs and Health Check. Service restart, when supported, is available in the Inspector.

**Q10. What does "View Full Diagram" do?**

It expands the topology so its components and connections are easier to inspect. It does not create or reconfigure infrastructure.

**Q11. What does the Fullscreen toggle do?**

Fullscreen enlarges the topology view; use the toggle again or Escape to leave fullscreen.

**Q12. What does "API docs" do?**

API docs opens Swagger at /api/docs, describing the platform’s routes, request fields and authentication requirements.

**Q13. What is "More API links"?**

The menu links to the OpenAPI JSON document at /api/docs-json and the readiness result at /api/v1/health/ready.

**Q14. What do Infrastructure Resources show?**

The resource cards summarize host CPU, memory, disk and network measurements. They describe the infrastructure supporting Servix rather than a single selected process.

**Q15. What is Recent System Activity?**

It records platform events such as health checks, deployments and settings operations with timestamps. View All opens the longer event history.

**Q16. What does "in API process" mean for Authentication and Audit Service?**

Authentication and audit functionality run inside the API process. They are logical components, not separate services with independent processes to restart.

**Q17. What does the topology's "AI Chat (Not connected)" node mean?**

That node is a connection indicator, not an explanation of an agent failure. Open AI Agents to check installation/sign-in, then AI Chat for its current availability or error.

**Q18. What does the topology's "AI Agents (Other Agents)" node mean?**

It points to the AI Agents area for installing and managing supported tools. Installing an agent does not automatically sign it in.

**Q19. What does Error Rate mean in the Inspector?**

Error Rate is the API’s recorded error percentage for its measurement window. Treat 0.3% as an example reading; inspect logs to understand the actual failures.

**Q20. What does "Requests (24h)" mean?**

It counts recorded requests during the last 24 hours. The Metrics tab provides an hourly breakdown where traffic measurement is available.

**Q21. What do the Inspector's Metrics / Logs / Config tabs show?**

Metrics shows recorded traffic and resource/latency readings; Logs shows service output; Config shows non-secret runtime settings. Missing traffic measurement is identified explicitly.

**Q22. How do I know if a service is down?**

Check its Status, the topology and Services Online count, then run Health Check and inspect logs. A warning may indicate partial degradation rather than a complete outage.

---

## Tools (Server Tools)

*Implementation: [apps/web/src/features/server/settings/tools](apps/web/src/features/server/settings/tools).*

**Q1. What is this page for?**

Server Tools checks the host programs that Servix features depend on and installs selected missing tools. It is available at My Server → Settings → Server Tools.

**Q2. How many tools are installed?**

Read the header’s installed/total count. It is calculated for your server; the original 41 of 41 was an observation, not a required installed count.

**Q3. How do I install a missing tool?**

Select the missing tool and click Install Selected. Servix uses the host’s supported package manager, shown on the page; it is not always apt.

**Q4. How do I refresh the list?**

Click Refresh to detect installed programs and versions again, including tools installed outside the panel.

**Q5. What tool groups are there?**

The catalog groups tools by Storage, File sharing, Network, Security, Backup, Containers, Virtual machines and System.

**Q6. What storage tools are listed?**

Storage tools include SMART/NVMe utilities, partitioning and filesystem tools, mdadm, LVM, Btrfs, ZFS and cryptsetup. Availability depends on the host distribution.

**Q7. What file-sharing tools are listed?**

File-sharing tools include Samba, NFS server/client support, SMB client utilities and ACL support. Install the tools required by your chosen sharing method.

**Q8. What network tools are listed?**

Network tools include WireGuard, Tailscale, Bluetooth utilities, ethtool and network diagnostic utilities such as traceroute and mtr.

**Q9. What security tools are listed?**

Security tools include the supported firewall, Fail2ban, OpenSSH, sudo and Certbot. Installed software may still need configuration or service activation.

**Q10. What backup tools are listed?**

The backup catalog includes rsync, rclone, restic, BorgBackup and Timeshift. Installing a tool does not by itself create a backup schedule.

**Q11. What container and VM tools are listed?**

Docker supports containers; KVM/libvirt supports virtual machines. Their host requirements and service configuration still apply after installation.

**Q12. What system tools are listed?**

System tools include UPS support, time synchronization, sensors, cron, archive utilities and firmware-boot tools where supported.

**Q13. What does "Used by" mean on a tool?**

Used by identifies the Servix feature depending on that tool. It helps explain why a page asks you to install a package.

**Q14. What does "installed switched off" mean for the Firewall?**

The firewall program exists but is inactive. Open My Server → Settings → Security to configure and enable it while preserving the access you need.

**Q15. What packages does a tool install?**

Expand or inspect the tool’s package information. Package names vary with the host’s distribution and package manager.

**Q16. How do I know a tool is really installed?**

The Installed badge means Servix detected the relevant program or package. Refresh after installing; use the feature’s service/status view to check that it is working.

**Q17. What happens if a tool is missing?**

The affected feature shows a missing-tool notice and an installation route. Install the dependency, then return to the feature and refresh.

**Q18. Can I install only one tool?**

Yes. Select only that tool and choose Install Selected; its required dependency packages may be installed along with it.

**Q19. What does "Tick All Missing" do?**

It selects every catalog item currently detected as missing. Review the selection before starting a potentially large installation.

**Q20. Does this page install Servix itself?**

No. Server Tools installs host dependencies. Update Servix through workspace Settings → System Updates or the servix update command.

**Q21. What does the installed/total count include?**

It compares installed catalog tools with the catalog total across all groups. It counts tool entries, not every individual package installed on Linux.

---

## AI Chat

*Implementation: [apps/web/src/features/chat](apps/web/src/features/chat).*

**Q1. What is this page for?**

AI Chat lets you ask a signed-in CLI agent to inspect or manage this server. Commands and results appear in the conversation, with approvals governed by the workspace’s policy.

**Q2. How do I start a conversation?**

Click New chat, type a request and send it. Ensure at least one supported agent is installed and signed in under AI Agents.

**Q3. How do I ask the assistant to do something?**

Describe the outcome in the composer and press Enter or Send. Shift+Enter adds a line; include relevant container, service or file names to make the request precise.

**Q4. What does "Who answers" do?**

Who answers selects a signed-in agent and an available model for the conversation. Model choices come from that agent’s supported list or account, depending on the integration.

**Q5. What does "What the assistant may do without asking" do?**

It controls the workspace’s command-approval policy: Asks before changes permits inspection and requests approval for changes; Sandbox Mode lets commands run without those approvals.

**Q6. What does a command look like when it runs?**

A command card shows the command, its classified risk, execution state and output or failure. Review the actual result before assuming the requested change succeeded.

**Q7. What is the difference between "looks" and "changes" commands?**

Looks identifies commands classified as inspection; Changes identifies commands classified as modifying the host. The classification determines approval behavior under Asks before changes.

**Q8. Why would a command say "ran on your approval"?**

It means the command needed approval under the current policy and ran after approval was granted. A denied or pending command has not completed the requested change.

**Q9. How do I find an old conversation?**

Use Search conversations or select a conversation from the sidebar. Saved titles and previews help identify earlier work.

**Q10. How do I rename or delete a conversation?**

Use the conversation’s Rename or Delete action in the sidebar. Renaming changes its title; deleting removes it from the active conversation list.

**Q11. What does an answer look like?**

Replies contain the agent’s explanation and may include command results or a summary. Their wording varies by agent and request; a fixed report template is not guaranteed.

**Q12. Can the chat run commands that fail?**

Yes. A command may return a nonzero exit status, which is shown in the conversation. Read its output and the agent’s explanation before retrying.

**Q13. What did the example conversation ask?**

The example asked which containers were running and how much memory they used. Ask that same question to get your server’s current result; the earlier empty result is not a default.

**Q14. What did the older conversation show?**

It was a saved failure from an earlier attempt to start an agent. Read the full conversation for its error, check the agent’s current sign-in and retry after resolving the cause.

**Q15. What is "plan default" in "Antigravity CLI (plan default)"?**

Plan default lets the selected agent use its default model rather than an explicit model override. It describes model selection, not a separate Servix subscription.

**Q16. Does the chat change the server by itself?**

With Asks before changes, changes wait for approval. With Sandbox Mode, commands can run without approval; this setting does not make the real host disposable or isolate changes from it.

**Q17. What agents can answer in AI Chat?**

Supported signed-in agents appear in Who answers. Installing a tool alone is insufficient; its authentication and chat integration must also be usable.

**Q18. Is there a suggestion list on this page?**

Use the new-chat view or composer for any examples shown. You can always type your own request; suggestions are optional prompts, not a limit on supported tasks.

**Q19. What does the left panel show?**

The sidebar provides New chat, conversation search and saved conversations with titles, times and previews.

**Q20. Can I use AI Chat without signing an agent in?**

An answering agent must be installed and signed in. If none is available, go to AI Agents, install a supported tool, finish its sign-in and return to chat.

**Q21. What happens to the conversation if I leave the page?**

Messages are stored on the server and remain in the conversation list when you return. Leaving the page is not the same as deleting a conversation or explicitly stopping a reply.

---

## AI Agents

*Implementation: [apps/web/src/features/ai-agents](apps/web/src/features/ai-agents).*

**Q1. What is this page for?**

AI Agents installs and manages supported CLI agents on the host. Signed-in agents with chat support can also answer requests in AI Chat.

**Q2. Which agents are listed?**

The catalog includes Claude Code, Codex CLI, Antigravity CLI, Gemini CLI, Copilot CLI, Pi, Hermes Agent and Orca. Orca is managed as its own service.

**Q3. Which agent is installed and signed in here?**

Read each card’s Installed and sign-in status. The original Antigravity-only setup was specific to that server; your installed agents can differ.

**Q4. How do I install an agent?**

Click Install on the chosen card and follow the task output until it finishes. The card then shows the detected installed version and available sign-in action.

**Q5. How do I sign an agent in?**

Choose Sign in and follow the agent’s own terminal/link flow. Open the provider’s sign-in page and complete any code exchange requested by that agent.

**Q6. What plans do agents accept?**

Each card lists the account or plan types supported by its integration. Actual access and usage limits belong to the provider; do not treat the catalog text as a pricing guarantee.

**Q7. What do Open, Update, Sign out, and Remove do?**

Open launches the installed tool; Update installs its available update; Sign out clears its authentication; Remove uninstalls the program while retaining its settings and sign-in data.

**Q8. What does "Check for updates" do?**

It refreshes the catalog’s available-version checks. The host platform line identifies the operating system, architecture and package manager used for installation.

**Q9. What does "Search agents" do?**

Search agents narrows the catalog. Clear the search to see every supported agent and its installation/sign-in status.

**Q10. What does the Terminal button do?**

Terminal opens a shell on the managed server. Agent-specific Open and Sign in actions launch that agent’s corresponding command flow.

**Q11. Do agents run as root?**

Yes. The supported CLI agents run as root on the host, using the host’s installed programs and credentials.

**Q12. Are agents usable outside AI Chat?**

Yes. They are installed on the host and can be launched from its terminal using the same account configuration. AI Chat is an additional integration.

**Q13. Does using a plan through its agent cost extra?**

Servix does not add per-token billing for using a signed-in agent. Provider plan limits and any provider-side API or usage charges still apply.

**Q14. What does "Newest not announced" mean (Antigravity CLI)?**

Servix has no published latest-version value for that tool. It does not mean the installed version is necessarily current; use the tool’s supported update action.

**Q15. What does "Signed in" vs "Sign-in needed" mean?**

Signed in means usable authentication was detected. Sign-in needed means the program is present but needs authentication before account-based use.

**Q16. Can I install more than one agent?**

Yes. Install and sign in to multiple supported agents, then select an available one in AI Chat. Each tool keeps its own installation and authentication state.

**Q17. What happens to my sign-in if I remove an agent?**

Removal keeps its settings and sign-in data. Use Sign out first if you want to remove that authentication as well.

**Q18. What does the "Not installed" badge mean?**

Servix has not detected the tool’s executable on the host. Choose Install to add it.

**Q19. How do I know an agent's newest version?**

Check the card’s Newest field after Check for updates. If no version is announced or a check fails, the panel cannot give a confirmed latest version.

**Q20. What is "Orca (Stably AI)" with plan "Service —"?**

Orca is an application/service for working with agents. Service identifies its deployment type rather than a model subscription; it is not itself a provider plan to select in AI Chat.

**Q21. Does Servix see my password or token when I sign in?**

You enter your password on the provider’s sign-in page. The agent stores authentication material on the server; that does not mean credentials are absent from the host.

---

## Skills

*Implementation: [apps/web/src/features/skills](apps/web/src/features/skills).*

**Q1. What is this page for?**

Skills supplies reusable instructions to agents on this server. Agents read relevant skill instructions to guide tasks in AI Chat or their own terminal sessions.

**Q2. How many skills are there, and how many are on this server?**

The header shows the current catalog size and installed count. These change as the catalog is updated or you enable and remove skills.

**Q3. How do I put a skill on the server?**

Open a skill and enable On this server. Servix writes its files into the supported agent skill locations so agents can discover it.

**Q4. How do I find a skill?**

Use search, a category or the All, On this server, Core and Optional filters. Clear filters when a known skill is missing from the results.

**Q5. What categories exist?**

Categories cover areas such as development, DevOps, research, security, productivity, media and communication. The dropdown reflects the current catalog rather than a fixed list of categories.

**Q6. What does a skill card show?**

Cards show the name, purpose, category, source-related markers, license, script information and declared prerequisites such as API keys.

**Q7. What does "Hermes-flavoured" mean?**

It was written for Hermes and may name Hermes-specific tools. Other agents receive guidance to use their own equivalents, but some instructions may still require adaptation.

**Q8. What does "Includes scripts" mean?**

The skill includes executable helper files. Their installation is controlled by Allow skill scripts; having scripts available does not mean they run automatically.

**Q9. What is "Skill scripts" and the "Allow skill scripts" switch?**

Allow skill scripts controls whether helper scripts are included in installed skills. When off, Servix omits them and adds a notice to the installed instructions.

**Q10. What happens if scripts are off?**

Instruction text remains available, but script-dependent steps cannot run those omitted helpers. Enable scripts only when you intend those helpers to be available on the host.

**Q11. What does the detail pane show for a skill?**

The detail pane shows the purpose, source, license, installation switch, compatibility information, file count and full skill instructions, including any prerequisites.

**Q12. Where do skills live on the server?**

Servix installs skills in the agents’ home-folder discovery paths, including .agents/skills and .claude/skills. They are shared host resources, not files in each chat conversation.

**Q13. What does "Core" vs "Optional" mean?**

Core and Optional are classifications inherited from the source catalog. Both require explicit installation through On this server; Core does not mean automatically enabled.

**Q14. What does "Update" do?**

Update refreshes the imported source to the available version and updates managed skill content. Review the upstream/version notice to see which source changes.

**Q15. What does "Imported from Hermes Agent by Nous Research and Archify by tt-a1i (MIT / Apache-2.0), pinned versions" mean?**

The catalog is imported from those upstream repositories at recorded revisions. Each skill’s Source identifies its origin; the catalog is not an unversioned live mirror.

**Q16. What does "Needs TENOR_API_KEY" mean?**

The skill declares an external credential prerequisite. Read its Prerequisites section for the required environment variable or provider setup; the Skills page does not issue that credential.

**Q17. How do I remove a skill from the server?**

Open the skill and switch On this server off. This removes its managed installation; it does not undo changes an agent previously made while following it.

**Q18. Do skills work for every agent?**

Installed skills are exposed through supported agent discovery paths. Whether every step works depends on that agent’s tools and the skill’s platform/API prerequisites.

**Q19. What is "On this server" filter?**

It shows only skills currently enabled on the managed host. An empty result means none are installed or another filter is excluding them.

**Q20. What does a skill's SKILL.MD contain?**

SKILL.md contains the skill’s purpose, when to use it and instructions. Sections vary by source; read prerequisites and verification steps before relying on it.

**Q21. Can I read a skill without installing it?**

Yes. Open a catalog card to read its full instructions without enabling On this server.

---

## Profile

*Implementation: [apps/web/src/features/profile](apps/web/src/features/profile).*

**Q1. What is this page for?**

Profile manages your Servix account details, preferences, authentication methods, sessions, API keys and personal activity. It does not edit the host’s Linux user accounts.

**Q2. What does the Profile tab show?**

The Profile tab shows personal and professional details, your picture and account status. Unset optional fields appear empty or as a dash.

**Q3. How do I edit my profile?**

Choose Edit Profile or the section’s Edit action, change the relevant fields and save. Preferences such as language and timezone are associated with your account.

**Q4. What are the profile picture rules?**

Use a JPG or PNG image up to 5 MB; 400 × 400 pixels is the suggested size. Remove returns the profile to its default picture.

**Q5. What does Account Status show?**

Account Status displays your account state, workspace role, organization, membership date, recent login and authentication/password information. The values belong to the signed-in user.

**Q6. What are the Profile tab's Quick Actions?**

Quick Actions link to password changes, authenticator setup, API-key management and your personal-data export.

**Q7. How do I change my password?**

Open Security, enter your current password and matching new-password fields, then Update Password. The option to sign out other devices is selected by default.

**Q8. What are the password rules?**

Use at least eight characters, including uppercase and lowercase letters, a number and a symbol. These are Servix account rules; Linux account policy is configured separately.

**Q9. What is a passkey here?**

A passkey lets you sign in using a device authenticator, phone or security key. Choose Add a passkey and complete your browser/device’s registration prompt.

**Q10. How do I turn on two-factor authentication?**

Open Security → Set up authenticator app, scan the setup code with your authenticator, and verify a generated code. Save the backup codes for recovery.

**Q11. What does "Sign-in & Access" show?**

It summarizes recent sign-in, password changes, active sessions and active API keys, with links to manage sessions and keys.

**Q12. What date format options exist?**

Choose the displayed month-name, ISO-style or day/month/year format. The choice is saved to your account and applies across devices.

**Q13. What languages and timezones can I choose?**

Select a supported panel language and timezone under Preferences. Timezone offsets can change with daylight saving; choose the named zone rather than relying on an example UTC offset.

**Q14. What does the Language choice affect?**

Language controls panel text and the language requested for agent reports. Your profile timezone controls displayed dates; it does not change the host’s system clock timezone.

**Q15. What notification channels exist?**

In-app notifications use the bell. Email requires server SMTP configuration, and Telegram requires connecting your own bot/account through the provided flow.

**Q16. What can I be notified about?**

System alerts cover outages, failed jobs and security events according to available integrations and preferences. Certain account-security notices are always delivered through the applicable notification mechanism.

**Q17. How do I create an API key?**

Open API Access, enter a name, choose an expiry and access level, then Create Key. Copy the secret when shown and store it securely; your account can have up to 20 keys.

**Q18. What is the difference between Read only and Full access keys?**

Read only permits viewer-level reads without changes. Full access allows actions within your own role’s permissions; it never grants a higher role or bypasses required confirmations.

**Q19. How do I use an API key?**

Send Authorization: Bearer <key> to your panel’s /api/v1 endpoints. Use the API documentation for each route; the key acts as its owner within its configured access level.

**Q20. What if an API key leaks?**

Revoke it immediately in API Access, then create a replacement and update its consumers. Creation and revocation are recorded in the audit log.

**Q21. What does the Sessions tab show?**

Sessions lists devices, IP addresses, sign-in and activity times. Revoke another session or sign out other devices to invalidate their access.

**Q22. What does the Activity tab show?**

My Activity shows your recent recorded actions with timestamps. Workspace-wide auditing is available separately under Settings → Audit Logs to authorized users.

**Q23. What does "Download My Data" do?**

Download My Data exports JSON containing profile, memberships, session metadata, API-key metadata, notifications and personal activity. Password hashes, key secrets and session tokens are excluded.

---

## Remote Access

*Implementation: [apps/web/src/features/server/settings/remote-access](apps/web/src/features/server/settings/remote-access).*

**Q1. What is this page for?**

Remote Access manages the host’s SSH service, login methods, authorized keys, sessions, SFTP and SSH-specific restrictions. Panel sign-in and panel URLs are configured separately.

**Q2. Is SSH running, and on which port?**

Read the SSH Service status and configured port. Port 22 is common, but use the value actually shown for your host.

**Q3. Which addresses does SSH listen on?**

The listen-address control selects all interfaces or a specific available host address. It controls the SSH daemon, not the Servix web listener.

**Q4. How do I stop or restart SSH?**

Use Restart SSH, Stop Service or the service switch where enabled. Stopping SSH prevents new SSH connections; check the service logs if a restart fails.

**Q5. What login methods are allowed?**

Authentication Settings controls password and public-key login, empty passwords, challenge-response authentication and PAM. Review the current toggles, then Apply Changes.

**Q6. Can root log in over SSH?**

Permit Root Login controls this: Prohibit blocks it, Keys only excludes passwords, Allow permits configured methods, and Forced commands only limits eligible key-based access.

**Q7. How do I connect over SSH?**

Copy the command from Connection Information and use an SSH client. Supply a permitted Linux username and the correct host/port; its password or authorized key must also be valid.

**Q8. What is the server's hostname shown here?**

Connection Information shows the host’s detected name. To change the operating-system hostname, use My Server → Settings → System; panel addresses have their own workspace setting.

**Q9. How do I add an SSH key?**

Choose Add Key under Authorized Keys, select the Linux user and paste the public key. Keep the private key on the client; it is not what this form needs.

**Q10. Who can use SSH?**

SSH Users lists host accounts and their SSH access state. A listed account still needs an allowed authentication method and must satisfy SSH/IP restrictions.

**Q11. Is anyone logged in over SSH right now?**

Check Active SSH Sessions and click Refresh for current login details. Its count does not include everyone signed into the Servix web panel.

**Q12. What is SFTP here?**

SFTP transfers files through SSH. Its settings include enabling SFTP, write access, session limits and a chroot path; %u expands to the Linux username.

**Q13. What does Fail2ban do here?**

Fail2ban watches authentication failures and temporarily bans matching addresses after the configured retry threshold within the find-time window. Ban duration is configurable.

**Q14. How many failed logins and blocked IPs are there?**

The summary reports failures during its displayed window and currently/recently blocked addresses as labeled. These are live counts, not the example’s fixed 181 failures and one block.

**Q15. Which IP is blocked, and why?**

Open Blocked IPs to inspect the current addresses and reasons. A Fail2ban entry can be lifted using Unban; repeated failures may cause it to be banned again.

**Q16. How do I allow an IP for SSH?**

Open Allowed / Blocked IP Addresses → Add IP, choose Allowed IPs, enter an address or CIDR range and confirm. Include your own access source before restricting SSH.

**Q17. What happens once I allow the first IP?**

SSH becomes restricted to the allowed addresses and the server itself. This restriction applies to SSH, not directly to browser access to Servix.

**Q18. How do I block an IP?**

Choose Blocked IPs in Add IP and enter the address or range. Use the corresponding removal or Unban action to lift the relevant restriction.

**Q19. Can I set a custom URL or domain for the Servix panel here?**

Use workspace Settings → General Settings → Panel address instead. Enter the full http(s) origin and any additional access origins; DNS and HTTPS must also be configured to reach that address.

**Q20. Can I change the Servix panel's port here?**

No. Its port field changes SSH only. Changing a panel address does not itself reconfigure the web listener or forward a new port.

**Q21. Does this page mention Tailscale?**

Tailscale is managed from My Server → Settings → Network → VPN. Server Tools can install it; Remote Access focuses on SSH and SFTP.

**Q22. How do I edit the raw SSH configuration?**

Use View File or Edit File for /etc/ssh/sshd_config. The configuration editor checks SSH syntax when the validation tool is available; review the result before relying on a change.

**Q23. What does the SFTP Users and chroot summary mean?**

It describes dedicated SFTP configuration/users and whether a chroot is configured. It does not prove that ordinary SSH users cannot transfer files over SFTP.

---

## System

*Implementation: [apps/web/src/features/server/settings/system](apps/web/src/features/server/settings/system).*

**Q1. What does this page manage?**

System manages host identity, OS information, clock, locale, environment and power actions. These settings affect Linux, not just your Servix profile preferences.

**Q2. What does the System Information card show?**

It shows the detected OS, kernel, hostname, architecture, uptime, machine identity and firmware/boot information. No particular Ubuntu or kernel version is required by this display.

**Q3. What does Edit Hostname do?**

Edit Hostname takes you to the server hostname control. Changing it updates host identity; it does not register a DNS name or configure the panel’s public URL.

**Q4. What does Reboot Server do, exactly?**

Reboot restarts the host after confirmation. Servix and running workloads become unavailable during the restart; startup policies determine what starts again.

**Q5. What does Shutdown Server do, exactly?**

Shutdown powers the server off after confirmation. Servix cannot turn an offline host back on; use its physical, hosting-provider or supported out-of-band controls.

**Q6. What do Update System and View System Logs do?**

Update System opens Packages & Updates for OS packages. View System Logs opens Logs for host and service output.

**Q7. What is Generate Report?**

Generate Report downloads a text report assembled from detected system information. It describes the host at generation time, not a continuously updated diagnostic record.

**Q8. How do I change the hostname?**

Change Hostname under Hostname & Identity and click Apply. Use an accepted hostname format and refresh dependent clients if they rely on the old name.

**Q9. What is the Domain Name field for?**

Domain Name configures the host’s domain identity. It does not buy a domain, publish public DNS records or replace Settings → General Settings → Panel address.

**Q10. What does "Show hostname in terminal prompt" do?**

It controls whether the hostname appears in the configured shell prompt. This is a prompt-display setting, not a network-name change.

**Q11. What does the Operating System card show?**

It shows distribution/version, kernel, architecture, available installation/boot dates and detected virtualization type. Missing facts may appear as unknown.

**Q12. What does the Time & Date card show?**

The card shows host date/time, timezone and available NTP status. The host timezone is separate from the timezone used to display dates in your profile.

**Q13. What does Sync Now do?**

Sync Now requests synchronization through the configured time service. Confirm the resulting status; a request alone does not prove the upstream time source was reachable.

**Q14. Which NTP servers are listed?**

The list comes from the host’s time-service configuration. Manage it in Time Synchronization; the original Ubuntu server names are examples, not a universal Servix list.

**Q15. What does the Kernel Management card show?**

Kernel Management identifies the running kernel and installed alternatives, with supported installation/default/removal controls. Installing a kernel does not immediately switch the running one.

**Q16. Why are "Set as Default" and "Remove" disabled?**

A kernel already selected as default needs no default change. The running kernel is protected from removal; other controls also depend on supported boot tooling and permissions.

**Q17. What do the Locale & Language controls offer?**

Locale settings configure host language/locale, keyboard and console-related preferences. Some selected locales need generation; these settings are separate from the panel’s interface language.

**Q18. What is the Environment Variables card?**

It reads and edits system-wide variables in /etc/environment. New processes or sessions may be needed to see changes; editing it does not rewrite every running process’s environment.

**Q19. What is the System Configuration Files card?**

The card opens common host configuration files such as hostname, hosts, timezone, locale and environment. Use Configuration Files for broader editing and backup history.

**Q20. What should I check if an Apply button is disabled?**

Apply is normally disabled when there is no changed value, an operation is pending or you lack permission. Change a supported field and resolve any validation error.

**Q21. What does "System is up to date" mean here?**

Treat it as an update-status summary, not proof of a fresh package scan. Open Packages & Updates and check again for current OS package availability.

**Q22. What does Boot Mode "Legacy BIOS" and Secure Boot "Unknown" mean?**

Legacy BIOS describes the detected boot method. Unknown Secure Boot means Servix could not establish its state; firmware settings are changed outside this ordinary system-information card.

---

## Network

*Implementation: [apps/web/src/features/server/settings/network](apps/web/src/features/server/settings/network).*

**Q1. What does this page show at a glance?**

Network summarizes connectivity, interfaces, routes, DNS and live traffic. It also manages supported interface configuration, virtual interfaces, VPN connections and diagnostic tools.

**Q2. Which interfaces exist and what state are they in?**

The interface list comes from the host and can include Ethernet, Wi-Fi, bridges and VPN/tunnel devices. Names such as eth0, docker0 and tailscale0 depend on installed software.

**Q3. What does the eth0 ⋯ menu offer?**

Interface actions include details, IP configuration, disable/restart and logs where supported. Availability depends on the device’s owner, backend and current state.

**Q4. Why are some tailscale0 menu items disabled?**

Tailscale owns that virtual interface’s configuration. Manage it through the VPN/Tailscale controls instead of applying ordinary Ethernet settings to tailscale0.

**Q5. What does the interface Overview tab show for eth0?**

Overview shows the selected interface’s identity, driver, state, addresses, gateway, DNS, MAC, link properties and traffic. Unsupported hardware properties appear unavailable.

**Q6. What does the Configuration tab show for eth0?**

Configuration identifies the network backend and saved configuration where available, including address, DNS, MTU and routes. Your server may use a backend other than netplan.

**Q7. What do the IPv4 and IPv6 detail tabs show?**

They list addresses with prefixes, scope and assignment information. A link-local IPv6 address is limited to its local link; it is not a public access address.

**Q8. What does the DNS detail tab show?**

It shows the interface’s DNS servers and search domains, including their origin where detected. System-wide resolver settings are managed separately from interface overrides.

**Q9. What does the Advanced detail tab show?**

Advanced includes supported MTU settings, interface/driver details, traffic totals, packets, errors and dropped packets. Error counters help investigate connectivity problems.

**Q10. What do the Interface Actions do?**

The actions operate on the selected interface. Supported connectivity-changing operations use a temporary change/confirmation flow; keep the change only after confirming access still works.

**Q11. How do I change eth0's IP settings?**

Select the interface, choose DHCP or static IPv4, fill the required address/mask/gateway and apply. Follow any Keep/Undo confirmation before its rollback timer expires.

**Q12. What IPv6 modes does the IP Configuration card offer?**

Supported modes include router-advertisement autoconfiguration, DHCPv6, static IPv6 and disabling IPv6. The available options depend on the interface’s configuration backend.

**Q13. What does the DNS sub-tab in IP Configuration say?**

Those DNS addresses apply to the selected interface. Leaving the list empty can allow DHCP-provided DNS; use DNS settings for system-wide resolver configuration.

**Q14. How do I add a static route for an interface?**

Use the interface’s Routing configuration to add destination, gateway and metric, then save/apply. This differs from adding a temporary live route in Routing Table.

**Q15. What does DNS Settings show?**

DNS Settings shows detected resolver addresses, their interfaces/origins, search domains and available resolver information. Values reflect your network and VPN configuration.

**Q16. What does the Add DNS Server dialog say?**

Enter an IPv4 or IPv6 DNS-server address. Servix saves it using the supported resolver backend; the systemd-resolved drop-in path applies only when that backend is used.

**Q17. What does the Add Route dialog (Routing Table) offer?**

Add Route changes the live routing table using destination, optional gateway, interface and metric. If persistence is unavailable, use the interface’s saved Routing settings for a durable route.

**Q18. What does the route ⋯ menu offer?**

The route menu can copy a command representation or delete the route. Deleting a route can interrupt traffic that depends on it.

**Q19. What does the Add Interface dialog offer?**

Add Interface supports VLANs, bridges and bonds where the network backend permits them. Select parent/member interfaces and addressing appropriate to the requested virtual interface.

**Q20. What do the Network Diagnostics tools do?**

Diagnostics runs host-side checks such as ping, traceroute, DNS lookup, port checks and interface tests. A blocked ICMP reply alone does not prove the server has no network connectivity.

**Q21. What does the VPN modal offer?**

VPN manages Tailscale and WireGuard. Tailscale uses its account/tailnet flow; WireGuard requires a configured tunnel, peer configuration and a reachable server endpoint.

**Q22. What does Default Route mean?**

The default route is used when no more specific route matches a destination. The gateway and interface shown are your host’s current route, not fixed platform values.

**Q23. What should I check if an interface shows Disconnected?**

Inspect its type and owner first. An unused Docker or libvirt bridge can appear disconnected without breaking the host’s external network; check attached workloads before changing it.

**Q24. Does this page offer a Servix panel URL or custom-domain setting?**

Use workspace Settings → General Settings → Panel address. Network configures the host’s connectivity; it does not replace the panel-origin setting.

---

## Users & Groups

*Implementation: [apps/web/src/features/server/settings/accounts](apps/web/src/features/server/settings/accounts).*

**Q1. What does this page manage?**

Users & Groups manages Linux accounts, groups, sudo and host login policy. Add people to the Servix panel under workspace Settings → Users & Roles instead.

**Q2. What do the summary cards say?**

The cards summarize detected Linux users/groups, sudo membership, host login sessions and password policy. Counts depend on filters and the host’s account database.

**Q3. Which users exist?**

The list reflects accounts on your server, including system/service accounts and regular users. Servix does not require the example account names shown in the walkthrough.

**Q4. What do the user table columns show?**

Rows show username, account type, name, groups, home, shell, state, last login and management actions.

**Q5. What does the User Details pane show?**

Select a user to see UID, primary group, home, shell, login information, sudo membership and password/account state. These are Linux credentials, separate from Servix sign-in.

**Q6. What does a user’s action menu offer?**

The user menu includes details, editing, password changes, sudo changes, disable/enable and deletion when permitted. Protected system accounts restrict some actions.

**Q7. How do I add a user?**

Click Create New User, enter a valid username and configure name, shell, groups and optional password. Choose administrator access only when the account should be able to use sudo.

**Q8. What does "Password (optional)" mean in Add User?**

Leaving the password empty avoids assigning a password for login. Set up an SSH key and permitted authentication path if the account needs remote access.

**Q9. Can I rename a user?**

The user-edit form does not rename usernames. It supports fields such as full name, shell and group/sudo membership.

**Q10. How do I change a user's password?**

Choose Change password, enter matching new-password fields and save. You can require a password change at the next login when the supported control is available.

**Q11. What does the Group Members pane do?**

Select a group to inspect its members, then add or remove membership. Membership changes may require a new login before existing sessions see them.

**Q12. What does Manage Sudo Access do?**

Manage Sudo Access selects the relevant administrator group for membership management. Sudo configuration controls whether and how those members can elevate privileges.

**Q13. How do I create a group?**

Choose Create New Group, enter its name, optionally specify a GID and select members. Leaving GID empty lets the host allocate one.

**Q14. What does a group ⋯ menu offer?**

Menus support showing members, adding a member and deleting eligible groups. Protected system groups cannot be deleted through this control.

**Q15. What does Import Users (CSV) accept?**

Import accepts username, full name and space-separated groups in CSV rows. Imported accounts start without passwords; configure the intended authentication before expecting login to work.

**Q16. What does View Login Sessions show?**

It shows current host login sessions and available recent-login history. These are separate from browser sessions shown in Profile → Sessions.

**Q17. What does the Sudo Configuration card show?**

It shows sudo availability, administrator groups, password requirements, authentication-cache timeout, optional log path and an editor for sudoers.

**Q18. What does Edit sudoers (visudo) open?**

It opens /etc/sudoers for editing. When visudo is installed, Servix validates candidate content before replacing the file, and keeps a backup of the prior version.

**Q19. What does the Login & Authentication card offer?**

It configures supported host password length/complexity, expiration, lockout and login-display settings. The host’s PAM/tooling determines which policies can be applied.

**Q20. Why is Lockout Duration disabled?**

Lockout Duration applies only when a failed-attempt threshold is enabled. Set the attempt limit first if you intend to use timed account lockouts.

**Q21. What does "Show only my processes" have to do with this page?**

That switch belongs to Processes. Use it there to hide service accounts and kernel threads; it does not change user-account permissions.

**Q22. What does "Password Policy Basic (No length rule)" mean?**

No minimum-length rule is enforced through the detected PAM policy. Basic is a summary label, not a guarantee that the host meets a particular security standard.

**Q23. What happens if I disable a user?**

Disabling locks the password and expires the account to prevent further normal logins. It does not terminate existing processes or sessions; root cannot be disabled through this action.

**Q24. How do I export the user list?**

Click Export User List to download the currently filtered list as CSV. It contains account information, not passwords or password hashes.

---

## Security

*Implementation: [apps/web/src/features/server/settings/security](apps/web/src/features/server/settings/security).*

**Q1. What does this page cover?**

Security manages supported host firewall rules, Fail2ban, application confinement, SSH/login controls, security updates and audit information.

**Q2. What do the summary cards say?**

The cards summarize current audit findings and detected protection tools. Counts and states are live host results; the walkthrough’s issue and profile counts are not platform defaults.

**Q3. What firewall rules exist?**

Read the Firewall table for this server’s rules. Existing rules may come from installation, VPN software or previous administration; do not assume every server has the example three rules.

**Q4. What does the Firewall card warn about Docker?**

Docker manages published ports through its own forwarding rules, which can bypass the firewall rules shown here. Review published-port bindings when deciding what is reachable externally.

**Q5. How do I add a firewall rule?**

Choose Add Rule, set action, direction, protocol, port/range and optional source, then confirm. A rule needs a valid port or source; an empty port means all ports for a source-specific rule.

**Q6. What do Reset and Reload do on the firewall card?**

Reload reapplies the firewall configuration. Reset clears the supported firewall configuration and changes its state; review the confirmation and keep/rollback flow because existing access rules are affected.

**Q7. What does Fail2ban do here?**

Fail2ban watches configured service logs and bans addresses matching repeated failures. Each jail has its own monitoring state and ban counters.

**Q8. How do I add a Fail2ban jail?**

Click Add Jail, select an available jail and enable it. The corresponding service and log source must exist for that jail to start successfully.

**Q9. What do the Fail2ban Settings do?**

Defaults set ban duration, the failure-counting window, retries and never-ban addresses. Saving defaults affects supported jail configuration; inspect actual jail state afterward.

**Q10. What does the AppArmor card show?**

AppArmor displays detected confinement profiles and their modes. Enforce applies restrictions; Complain logs violations without enforcing those restrictions.

**Q11. What does an AppArmor profile ⋯ menu offer?**

Eligible profiles can switch to Enforce, Complain or Disable. Profiles loaded by applications may be read-only here and must be managed by the owning application.

**Q12. What does the Login Security card control?**

Login Security controls supported SSH authentication options and host lockout policy. Use the current settings rather than copying the example’s enabled/disabled values.

**Q13. Why is Account Lockout Duration disabled?**

The duration only applies when a login-attempt limit is active. Enable a supported limit before configuring how long its lockout lasts.

**Q14. What does the Security Audit card check?**

The audit checks detected firewall, brute-force protection, confinement, SSH/root-login policy, password rules, open ports and security updates. Read each finding’s detail and use View to investigate.

**Q15. How do I allow or block an IP?**

Choose Add IP and select a firewall Allow/Block or a temporary Fail2ban Ban, enter a valid address/range and confirm. Each choice affects a different protection mechanism.

**Q16. What is the difference between Block and Ban here?**

Block creates a firewall restriction that remains until removed. Ban uses Fail2ban and its jail/ban duration; it can expire automatically.

**Q17. What does the Security Updates card show?**

It shows known pending security-package updates and the last package-update information. Check for Updates refreshes availability; installing updates is a separate action.

**Q18. What does the Audit Logs card show?**

Audit Logs displays relevant authentication, sudo, Fail2ban or firewall output. View Full Logs opens the broader log viewer for filtering and investigation.

**Q19. What do the issue and warning counts refer to?**

The count summarizes audit findings classified as issues or warnings. Read the audit rows for the actual reasons; a specific count cannot identify them on another server.

**Q20. What should I check if Add Rule's button is disabled?**

Enter a valid port/range or a valid source address/range. The current form supports source-only rules; it does not require a port when a source is supplied.

**Q21. Why can there be failed logins but no current bans?**

It means no addresses are currently banned in that displayed count. Historical failed-login totals can remain high after bans expire or when attempts never meet a jail’s criteria.

**Q22. What do the firewall rule ⋯ menus offer?**

The current firewall table provides a Delete rule action rather than the walkthrough’s unspecified menu. Manageable rules depend on the detected firewall backend and your permissions.

**Q23. Can I import or export IP lists?**

Export downloads firewall/IP-ban information as CSV. Import accepts individual IP addresses separated by whitespace or commas to ban through Fail2ban; it is not a full firewall-rule restore.

---

## Services

*Implementation: [apps/web/src/features/server/settings/services](apps/web/src/features/server/settings/services).*

**Q1. What does this page manage?**

Services manages host services, including status, startup, logs and supported configuration. Operations use the host’s detected service manager; systemd-specific features require systemd.

**Q2. What do the summary cards say?**

The summary counts detected services by running, stopped, failed and startup state. Total services need not equal enabled plus disabled because other startup states exist.

**Q3. How do I find a service?**

Search by name, description or unit file, then narrow by kind, status and startup type. Clear filters if the expected service is missing.

**Q4. What does each service row offer?**

Rows offer supported Start, Stop, Restart and menu actions. Availability depends on state, permissions and protection of services needed to keep the host/panel usable.

**Q5. What does a service’s action menu offer?**

Menus can include details, logs, reload, startup changes and override editing. Exact choices depend on the selected service; application-specific examples are not universal.

**Q6. What does "Mask (never start)" mean?**

Mask prevents systemd from starting a unit, including through dependencies. It is stronger than disabling boot startup; locally defined units may not support masking through this operation.

**Q7. What does Reload Services do?**

Reload Services runs systemd daemon-reload to re-read unit definitions. It does not restart every service or automatically reload each application’s configuration.

**Q8. What does the Service Details pane show?**

The pane shows the selected unit’s description, state, startup type, active time, process, resource use and unit path. Inspect the actual SSH unit because ssh and sshd naming varies.

**Q9. What do the details tabs show?**

Overview summarizes state/resources; Configuration shows the unit and overrides; Logs shows service output; Dependencies explains which units it requires or starts alongside.

**Q10. Why are some service details buttons disabled?**

A stopped service cannot be stopped again, a service without reload support cannot reload, and a static unit has no normal enable/disable installation target. Protected services have further restrictions.

**Q11. What is Startup Configuration?**

Startup Configuration controls whether the selected service starts through normal boot configuration. Disabling startup does not necessarily stop an already running service.

**Q12. What is Service Commands?**

Enter a supported service subcommand such as status, restart, reload or is-active. The box targets the selected service and is not an unrestricted shell-command input.

**Q13. How do I create a custom service?**

Click Create Service, set a name and executable command, then optional working directory, user, restart policy and environment. Review the generated unit and Start now/Start at boot choices before creation.

**Q14. What service templates are offered?**

Templates prefill service settings for supported workloads such as Node, Python, Docker, web/database services, Java, PHP, Podman, shell scripts and binaries. Missing runtimes can disable their templates.

**Q15. What does the System Service Health widget show?**

It summarizes selected important host services and links to their details. A service marked Exited may have completed a one-shot task successfully rather than failed.

**Q16. What do the statuses mean?**

Running is active; Stopped is inactive; Failed indicates failure; Exited can mean a completed one-shot unit. Enabled, Disabled, Static and Masked describe startup behavior separately.

**Q17. How do I page through the service list?**

Use the page controls and Rows per page to browse the current result set. Changing filters changes the number of rows and pages.

**Q18. What does the Custom service filter mean?**

Custom narrows the inventory to custom service entries. Its count reflects this server, not a limit of zero services.

**Q19. What should I check if Start is disabled for a service?**

Check whether it is already running, masked, unsupported or restricted by your role. Read any disabled-control explanation and inspect service logs for start failures.

**Q20. What happens when I click a service row?**

It selects the service and loads its detail tabs. Selecting alone does not start, stop or change it.

**Q21. How do Enabled at Boot and Total Services differ?**

Enabled at Boot is the enabled subset of all services. Static, masked and other unit states explain why enabled and disabled counts may not add up to the total.

**Q22. Can I stop SSH, Docker, or Servix services from here?**

Some critical services are protected from stopping/restarting or disabling through this page because doing so would cut off Servix or host access. Read the action’s protection message.

---

## Packages & Updates

*Implementation: [apps/web/src/features/server/settings/packages](apps/web/src/features/server/settings/packages).*

**Q1. What does this page do?**

Packages & Updates manages Linux packages, repositories, signing keys, updates and supported automatic-update settings. Servix application updates use a separate workspace setting.

**Q2. What do the summary cards say?**

The cards summarize available/security updates, installed packages, detected package manager/version and free disk space. The host distribution determines the package manager.

**Q3. What does the System Update card say?**

System Update summarizes known pending upgrades and recent checks/operations. Check again to refresh repository metadata before relying on an older up-to-date result.

**Q4. What does Check for Updates do?**

It refreshes package availability through the host’s package manager. It does not install every update just by checking.

**Q5. What does View Changelog show?**

Pending Upgrades lists installed and available versions and update classification, with available changelog information. Select packages to upgrade when the list contains updates.

**Q6. What does Update Settings do?**

Use the Automatic Updates area to configure the supported update policy. If Update Settings does not open a separate dialog in your build, the inline settings remain the relevant controls.

**Q7. What does Dry Run do?**

Dry Run asks the package manager to simulate the upgrade and shows its proposed changes. It does not carry out the package installation/removal plan.

**Q8. How do I install a package?**

Open Search & Install, search for a package and choose Install on the matching result. Confirm its name and review the task output for success or dependency errors.

**Q9. What does the Installed Packages tab show?**

It lists packages installed on the host with name filtering and pagination/loading controls. Installed includes dependencies, not just applications you added manually.

**Q10. What does the Upgrade tab show?**

Upgrade lists packages with a newer available version and provides supported upgrade actions. An empty list means no updates are known from the current package metadata.

**Q11. What does the Remove tab show?**

Remove lists installed packages with removal actions where permitted. Review the package manager’s result because removing a dependency can affect other software.

**Q12. What does Recent Package Operations record?**

Recent Package Operations records requested package changes, results and timestamps. Use history/task output to investigate failed installs or updates.

**Q13. What repositories are configured?**

The list reflects repository configuration on this host, grouped by source/type. Ubuntu, Docker or Tailscale repositories appear only when configured there.

**Q14. How do I add a repository?**

Click Add Repository and enter the fields required by your package manager. For APT, these include URL, suites/components and a signing-key file already available on the host.

**Q15. Why can't I delete some repositories?**

Distribution-managed repository entries may be protected from deletion. Disable supported entries instead; custom repository entries have the management actions permitted by the backend.

**Q16. What does the Repository Keys tab show?**

It lists package-signing keys with fingerprints and expiry information. Add/remove controls depend on whether a key is custom or distribution-managed.

**Q17. What does Automatic Updates offer?**

Automatic Updates configures supported scheduling and update categories, such as security updates. Options depend on the host’s update tooling; disabled notification controls do not enable delivery.

**Q18. What does APT Cache & Cleanup offer?**

Cleanup removes cached downloads, residual configuration or unused dependency packages through distinct actions. Review each operation; they do not all remove the same kind of data.

**Q19. What does Package Statistics show?**

Statistics summarizes installed, residual and known available package records. These figures depend on the package manager’s current database and repository metadata.

**Q20. What should I check if Upgrade All is disabled?**

There may be no pending upgrades, an operation may already be running, or your role may lack management permission. Refresh package availability if the information is stale.

**Q21. What does Free Disk Space mean?**

It is free capacity on the filesystem containing the reported mount, typically /. It is not the entire raw disk’s advertised capacity.

**Q22. Does this page update Servix itself?**

No. Use workspace Settings → System Updates or the servix update command to update the Servix application itself.

---

## Boot & Kernel

*Implementation: [apps/web/src/features/server/settings/boot](apps/web/src/features/server/settings/boot).*

**Q1. What does this page manage?**

Boot & Kernel manages supported bootloader settings, installed kernels, boot entries, modules and one-time recovery/firmware actions on the host.

**Q2. What do the summary cards say?**

The cards identify the running kernel, distribution, boot method, default boot entry, boot partition and uptime. These values describe your host’s current boot.

**Q3. Which kernels are installed?**

The installed-kernel list comes from the host. Current marks the kernel running now; Default identifies the configured normal boot choice.

**Q4. What does a kernel row ⋯ menu offer?**

Supported actions include viewing kernel configuration, choosing a one-time boot and removing eligible unused kernels. The running kernel cannot be removed through this page.

**Q5. What does "Reboot into this kernel once" do?**

It selects that kernel for a single boot and requests a restart through the confirmation flow. Subsequent normal boots retain the configured default.

**Q6. What does the Current Kernel tab show?**

It shows the running version, architecture, build/compiler information, boot parameters, loaded modules and detected kernel features, plus relevant inspection shortcuts.

**Q7. What does Hardware Compatibility show?**

It reports detected CPU/virtualization capabilities and kernel support. A VPS may hide hardware virtualization or passthrough capabilities even when the physical host supports them.

**Q8. How do I install another kernel?**

Choose Install Kernel, select a supported package and install it through the host package manager. Reboot into the new kernel to use it.

**Q9. What does the GRUB Configuration card show?**

For a GRUB host, it shows relevant /etc/default/grub settings such as default entry, timeout and kernel command line. Other bootloaders may expose different capabilities.

**Q10. How do I change the default boot entry?**

Select an available entry in Default Boot Entry and save. Changing the default affects later boots; it does not immediately replace the running kernel.

**Q11. What does the GRUB Timeout field do?**

It sets the boot-menu wait in seconds. Save applies changes; Reset restores the saved pre-Servix configuration when that recovery copy exists.

**Q12. What does Edit Configuration open?**

Edit Configuration opens the bootloader configuration editor. On the GRUB flow, Servix saves/checks the file and regenerates the boot menu; review any failure output.

**Q13. What does Update GRUB do?**

Update GRUB regenerates the GRUB boot menu from its configuration and detected entries. It does not by itself reboot the host.

**Q14. What does Boot Order offer?**

Boot-order management depends on firmware support. On a legacy BIOS host, boot-device order is managed in firmware rather than through UEFI entry controls.

**Q15. What does Initramfs Management do?**

It regenerates initial RAM filesystem images used during early boot. This is useful after relevant driver/configuration changes; it does not switch the running kernel immediately.

**Q16. What does Load/Unload Module do?**

It runs modprobe to load or unload a named module. Unloading a driver used by storage or networking can disrupt the host, so verify its role first.

**Q17. What does Boot to Recovery Mode do?**

It selects a one-time recovery boot and restarts the host after confirmation. Recovery may lack networking, so ensure you can access the host’s local/provider console.

**Q18. What does Advanced Options offer?**

Advanced boot actions include a normal restart, supported firmware setup and one-time boot entries. Each restart interrupts Servix and running workloads.

**Q19. What does Boot Logs show?**

Boot Logs shows startup-related messages and links to the full boot log. Use them to investigate failed services, drivers or boot-time mounts.

**Q20. What does Kernel Parameters do?**

It edits the boot-time kernel command line for the supported bootloader. With a global configuration, those parameters apply to all affected kernels after boot-menu regeneration and reboot.

**Q21. Why is the firmware setup option disabled?**

Firmware-setup reboot requires supported UEFI firmware. A legacy BIOS host cannot use that UEFI-specific action.

**Q22. What should I check if Save Changes is disabled in GRUB Configuration?**

There must be a changed supported field and permission to save it. Returning fields to their original values removes the pending change.

**Q23. What does GRUB_TIMEOUT=0 mean?**

A zero timeout requests immediate selection of the default boot entry. The exact menu visibility also depends on other GRUB settings such as timeout style.

---

## Processes

*Implementation: [apps/web/src/features/server/settings/processes](apps/web/src/features/server/settings/processes).*

**Q1. What does this page show?**

Processes shows the host’s running tasks, resource use and load, with inspection, signals and priority changes for eligible processes.

**Q2. What do the summary cards say?**

The cards summarize current CPU, RAM, swap, load averages and process-state counts. They reflect the sampling interval and change as programs run.

**Q3. How do I find a process?**

Search by process name, PID, user or command and filter by user, state and process kind. Clear filters to restore the broader process list.

**Q4. What does "Show only my processes" do?**

Despite its name, this filter keeps root and login-user processes and hides kernel threads/service accounts. It is not a mapping from your Servix account to a Linux UID.

**Q5. What columns does the Process List show?**

Rows show PID, user, CPU/memory percentages, virtual/resident memory, state, command and actions. Selection checkboxes enable applicable bulk operations.

**Q6. What does the Process Details pane show?**

Select a process to inspect its identity, parent, start time, resources, command, executable and working directory. Other tabs show environment, open files, sockets and child processes.

**Q7. What does a process row ⋯ menu offer?**

The menu offers details/logs, graceful termination, forced kill, pause/resume and priority changes when allowed. Critical processes such as PID 1 are protected.

**Q8. What does Send signal offer?**

Signals include reload/interruption, termination, forced kill, pause/continue and application-defined signals. Their effect depends on the program; SIGKILL provides no opportunity for cleanup.

**Q9. Why are Terminate and signal actions disabled for PID 1?**

PID 1 is the host’s init process. Servix blocks management signals/priority changes to protect the operating system’s service supervision.

**Q10. What does Kill by Name do?**

Kill by Name signals every process whose name matches exactly. Review the name carefully; selecting Force uses SIGKILL instead of graceful SIGTERM.

**Q11. What does Kill by PID do?**

Enter one or more PIDs separated by spaces or commas. The normal action sends SIGTERM; Force sends SIGKILL to eligible targets.

**Q12. What does Terminate (top of the list) do?**

It sends termination to the checked eligible processes. Select targets first and prefer graceful termination when the programs can shut down normally.

**Q13. What does CPU Usage by Process show?**

It ranks the current highest CPU consumers. The list changes between samples; use the process details to inspect a particular workload.

**Q14. What does Memory Usage by Process show?**

It ranks processes by resident memory usage. These are process readings, not a direct breakdown of every byte included in host-wide used memory.

**Q15. What does Process States show?**

It counts tasks by execution state, such as running, sleeping, stopped and zombie. A sleeping task is usually waiting normally, not necessarily broken.

**Q16. What are VSZ and RSS?**

VSZ is the process’s virtual address-space size. RSS is memory currently resident in RAM; shared pages mean simply summing RSS can overcount host memory.

**Q17. What do the Quick Process Actions do?**

Find Process focuses search, Show Tree displays parent/child relationships, and Export List downloads filtered processes as CSV. Kill actions select targets by name or PID.

**Q18. What does Open in Terminal do in Process Details?**

It opens the host terminal for further investigation. It does not attach a debugger or make the shell become the selected process.

**Q19. What does View Logs do in Process Details?**

It opens relevant process/service logs where available. A process may produce no journal output, so an empty result is not proof that it never failed.

**Q20. What should I check if a process I expect is missing?**

Clear search and user/state/kind filters, disable Show only my processes, and refresh. The task may also have exited between samples.

**Q21. What does "No swap" mean?**

No swap space is currently available in the reported host statistics. Configure swap through Storage → More → Swap if you need it.

**Q22. What do the three Load Average numbers mean?**

The three values are load averages over 1, 5 and 15 minutes: runnable tasks plus tasks in uninterruptible waits. Compare them with CPU count and I/O activity.

**Q23. Can I change a process's priority from here?**

Yes. Choose Change priority and set its nice value within the offered range. Lower numbers get greater CPU scheduling priority; protected processes cannot be changed here.

---

## Logs

*Implementation: [apps/web/src/features/server/settings/logs](apps/web/src/features/server/settings/logs).*

**Q1. What does this page do?**

Logs reads host system, service, application, security, container and kernel output, with searching, filtering and export.

**Q2. What do the summary cards say?**

The cards count available entries by severity for the displayed period and chart volume. Counts are read from the host, not fixed examples from the walkthrough.

**Q3. What log categories exist?**

Categories include System, Service, Application, Security, Docker and Kernel logs, plus supported custom log files. Each category lists the sources found on this host.

**Q4. What does the System Logs tab list as sources?**

System sources include the journal and detected files such as syslog, package-manager logs or cloud-init logs. The actual list depends on installed software and logging configuration.

**Q5. What does the Service Logs tab list as sources?**

Service sources are detected host services with available log access. Select the specific service to avoid mixing unrelated output.

**Q6. What does the Docker Logs tab show?**

It lists available Docker/container log sources. If none exist, there is no current container-log source to select; check container state and logging configuration.

**Q7. How do I search logs?**

Combine search text with level, source and time-range filters. For Custom range, set From and To; Clear Filters restores the default filter state.

**Q8. What do Auto Refresh (5s), Show Timestamps, Highlight Errors, and Follow Latest Logs do?**

Auto Refresh fetches periodically; Show Timestamps changes display; Highlight Errors emphasizes error lines; Follow Latest scrolls with incoming output. Pause helps inspect a stable view.

**Q9. What does the Log Viewer show?**

The viewer displays the returned matching entries and marks limits/truncation. Narrow the range or search when older matching output falls outside the returned limit.

**Q10. What does clicking a log line do?**

It populates Log Details, Raw Log Entry and applicable related actions. Copy uses the selected entry’s raw text.

**Q11. What are Related Actions?**

Related Actions can search similar lines and open the associated service or terminal. Availability depends on what context the selected entry contains.

**Q12. What is the Log Files pane?**

It identifies the underlying log location and provides a file-browser shortcut where applicable. Journal data is not an ordinary editable plain-text log.

**Q13. What does Custom Logs do?**

Add a supported host log-file path to follow an application outside the usual log locations. The file must exist in an allowed location and be readable to the host agent.

**Q14. What does Delete Logs do?**

For the system journal, Delete Logs vacuums archived journal data after confirmation. This cannot be undone; new log entries can still be written afterward.

**Q15. Why is Delete Logs disabled on some tabs?**

Some sources, such as container logs, cannot be deleted through this page. Deletion also depends on source support and management permission.

**Q16. What does Export Logs do?**

Export Logs downloads matching raw entries as a .log text file. The export uses the selected query; it is not a complete archive of all server logs.

**Q17. What do the log levels mean?**

Critical and Error indicate serious problems, Warning calls for attention, Info records normal events and Debug provides extra detail. Severity comes from the source/parser and needs context.

**Q18. What kinds of lines appear in the viewer?**

Lines can include service startup, authentication, firewall, scheduled-job and application messages. Their content depends on enabled logging and the selected source/time range.

**Q19. What should I check if older entries are missing?**

Check the result-limit notice, time filters and source. Narrow the time window around the event or search a distinctive term to retrieve older matching entries.

**Q20. What does "Follow Latest Logs" do?**

It keeps the viewer at the latest output as new entries arrive. Turn it off or pause refresh when reading earlier lines.

**Q21. What is the difference between Live View and Newest First?**

Live View presents entries in chronological reading order; Newest First reverses them so recent entries appear first. Following/refresh settings control movement independently.

**Q22. Can I view logs for a specific service only?**

Yes. Choose the service under Service Logs or use its View Logs action elsewhere. Confirm the source filter before interpreting the results.

---

## Scheduled Jobs

*Implementation: [apps/web/src/features/server/settings/jobs](apps/web/src/features/server/settings/jobs).*

**Q1. What does this page manage?**

Scheduled Jobs manages Servix-created cron tasks and displays detected system cron entries. It includes schedules, commands, status and recorded runs.

**Q2. What do the summary cards say?**

The cards count detected jobs and tracked successful/failed executions, plus upcoming schedules. Execution-history totals cover recorded jobs, not every historical system cron run.

**Q3. Which jobs exist?**

Jobs come from system cron files and those created through Servix. The original ten jobs were that host’s inventory, not jobs every Servix server creates.

**Q4. What schedules do they use?**

Read each row’s cron expression and next-run calculation. A five-field expression sets minute, hour, day, month and weekday; @reboot runs at startup.

**Q5. What does each job row offer?**

Rows provide Run now, Edit, Duplicate and Delete where allowed. System-owned entries are normally read-only through this management flow.

**Q6. Why are Edit and Delete disabled for these jobs?**

They belong to system cron files rather than Servix’s managed job store. Duplicate to create an editable managed job; doing so does not remove the original schedule.

**Q7. What does Duplicate do?**

Duplicate creates a managed copy of the selected job. Review its enabled state and schedule to avoid unintentionally running both the original and its copy.

**Q8. What does Run now do?**

Run now executes the selected job immediately without changing its normal schedule. For managed jobs, review the recorded output and exit status afterward.

**Q9. What does the Job Details pane show?**

It shows the selected job’s name, source, enabled state, description and command. System-file entries explain why their editing controls are disabled.

**Q10. How do I add a job?**

Choose Add Job, enter a name and shell command, select category and cron schedule, and set Enabled. Managed jobs run as root through /bin/sh and record output/exit status.

**Q11. What presets does the Schedule field offer?**

Presets provide common minute, hourly, daily, weekly, monthly and startup schedules. Review the generated expression before saving.

**Q12. What does the Cron Expression tab show?**

It shows the expression and its field meanings. Edit supported managed jobs there; system-file entries remain read-only.

**Q13. What does the Visual Editor tab show?**

The Visual Editor builds common schedules from frequency/time fields. Use the cron expression for cases the visual controls do not cover.

**Q14. What does Execution History show?**

Execution History lists tracked runs with time, status, duration and output. Select a managed job to inspect its recorded executions.

**Q15. Why does Execution History show nothing for these jobs?**

Servix cannot reconstruct output from system jobs it did not run through its wrapper. A managed copy records its own future runs, not past runs of the original.

**Q16. How do I filter the job list?**

Search name, description or command, then filter by status and category. System identifies detected system-file jobs.

**Q17. What do Import and Export do?**

Export downloads job definitions as JSON. Import reads supported job JSON; inspect schedules, commands and enabled states before activating imported jobs.

**Q18. What does "Runs as root" mean for a job?**

The command has the Linux root account’s authority. It does not run as the person’s Servix account or automatically inherit an interactive shell’s environment.

**Q19. What does "@reboot" mean for the ip job?**

@reboot schedules execution when the cron service processes startup jobs. It is not a repeating timed interval.

**Q20. What should I check if a job's Edit button is disabled?**

Look for a system-file source such as /etc/crontab or /etc/cron.d. Use Duplicate for a managed copy, or deliberately edit the owning configuration through the appropriate editor.

**Q21. What does pagination show?**

Pagination shows the current filtered results and provides page-size choices. The number of jobs depends on the host and active filters.

**Q22. What happens to a job's output when it runs?**

For managed jobs, Servix records command output and exit status in execution history. Use those records to distinguish a successful process exit from the intended task actually producing its result.

---

## DNS & Host Resolution (Settings)

*Implementation: [apps/web/src/features/server/settings/dns](apps/web/src/features/server/settings/dns).*

**Q1. What is this page for?**

This page manages host DNS servers, search domains, supported resolver options, /etc/hosts entries, resolution tests and available cache/query information.

**Q2. What do the summary cards show?**

The current cards show DNS status, active servers, local host entries, search-domain count and query rate when logging is enabled. Addresses and counts come from your host.

**Q3. Which DNS servers are configured and how were they set?**

Review DNS Server Configuration and detected interface information. Servers may originate from DHCP, a VPN or saved configuration; the walkthrough’s four addresses are not fixed defaults.

**Q4. How do I add a DNS server?**

In the current page, enter addresses in Primary, Secondary and optional Fallback DNS Server, then Apply Changes. The detected resolver backend determines where they are saved.

**Q5. How do I remove a DNS server?**

Edit the configured server fields and apply the revised list. DHCP/VPN-provided addresses may return unless you change the owning interface or VPN configuration.

**Q6. What do "Test Servers" and "Test" do?**

Test DNS Servers performs a real name-resolution check and reports its result. A successful lookup confirms that test, not every domain or every possible upstream path.

**Q7. What are Search Domains and how do I add one?**

Search domains expand short names during resolution. Add the intended domain in DNS Resolver Settings and apply; they do not publish your own domain on the internet.

**Q8. How do I remove a search domain?**

Remove it from the configured search-domain list and apply. A domain supplied by DHCP or VPN may need to be changed at that source.

**Q9. Which DNS security options exist and can I change them?**

With systemd-resolved, DNSSEC offers Off, allow-downgrade and strict validation; DNS over TLS offers Off, Opportunistic or Always. Unsupported resolver backends disable these options.

**Q10. What extra DNS options are listed?**

Resolver Settings includes caching, LLMNR, mDNS and single-label resolution where supported. These govern local name lookup; the current UI does not expose the walkthrough’s separate Read /etc/hosts toggle.

**Q11. What does "Test Resolution" do?**

DNS Resolution Test queries the entered name and displays returned records, timing and resolver information. Use it to compare the host’s observed lookup with the result you expect.

**Q12. Why does an upstream row have no Delete button?**

Detected resolver information is not always an independently editable record. Change DHCP/VPN settings at their owner, or edit supported system-wide DNS fields.

**Q13. What is /etc/hosts used for here?**

/etc/hosts supplies local name-to-address mappings used by the host’s resolver configuration. It does not create public DNS records or configure another computer’s lookup.

**Q14. How do I add an entry to /etc/hosts?**

Choose Add Entry, provide an IPv4/IPv6 address, hostname and optional aliases/comment, then save. The entry is written to the host’s /etc/hosts file.

**Q15. Can I edit or delete an /etc/hosts entry?**

Eligible entries have edit/delete actions. Essential localhost entries are protected; changing other mappings can affect applications that resolve those names.

**Q16. How do I work with the raw /etc/hosts file?**

Open /etc/hosts through Configuration Files to inspect or edit its text. Reload before saving if it changed on disk; use the kept backup to recover an earlier version.

**Q17. What cache statistics are shown?**

Cache information includes available entry/query/hit/miss statistics from the detected resolver. Unsupported or unreported statistics should not be interpreted as measured zeros.

**Q18. What does "Clear Cache" do and what should I check if it looks disabled?**

Clear Cache flushes cached answers when the resolver supports it. Check resolver support, permissions and pending actions if the control is unavailable.

**Q19. Where do "From packages" host entries come from?**

They are entries added by software or the host installation. Inspect their comments and owning service before editing, since that software may recreate them.

**Q20. How does the Interface DNS card relate to this page?**

Interface DNS belongs to individual network interfaces and may come from DHCP. The Network page manages those interface settings; this page also offers system-wide resolver settings.

**Q21. What is the Hostname Resolution Test?**

It checks how a name resolves from this host’s perspective. Local hosts entries, caches and configured upstreams can make that result differ from a direct public DNS query.

**Q22. Why does the page show "All DNS servers responding" yet 0 cache queries?**

Reachability and cache counters measure different things. Upstreams can respond while the local cache is empty, recently reset or bypassed by applications; examine resolver details instead of treating that as a contradiction.

---

## Time Synchronization (Settings)

*Implementation: [apps/web/src/features/server/settings/time](apps/web/src/features/server/settings/time).*

**Q1. What is this page for?**

Time Synchronization manages the host’s NTP configuration and timezone and displays clock, source-health and synchronization information.

**Q2. What do the summary cards show?**

The summary shows current time/synchronization and timezone information from your host. A displayed Europe/Berlin value is an example, not Servix’s required timezone.

**Q3. How do I know whether NTP is on and which service provides it?**

Check the Time Synchronization toggle and Time Information → NTP Service. The detected daemon may be chrony, timesyncd or another supported host time service.

**Q4. What sync details are shown?**

Available fields include last/next synchronization and offset information. A dash means the daemon has not supplied a usable value, not perfect synchronization.

**Q5. What does "Sync Now" do?**

Synchronize Now requests an immediate synchronization from the host’s configured time service. Check the resulting status and logs if the clock remains unsynchronized.

**Q6. What does the NTP toggle's help text say?**

Enabling it allows the configured daemon to keep correcting the host clock. Disabling it stops that automatic synchronization flow.

**Q7. Which NTP servers are listed and what do "System"/"Custom" mean?**

The current NTP Servers table shows configured addresses and measured status/offset information. NTP Configuration → Reset to Defaults restores the daemon’s detected default list where available.

**Q8. How do I add an NTP server?**

Choose Add Server and enter a valid hostname or IP, or edit the one-server-per-line list and Apply Changes. The current editor does not offer the old primary-server checkbox.

**Q9. What does "Test Servers" do here?**

Use NTP Server Health and source status to check responses and offsets. The current layout replaces the walkthrough’s simple Test Servers dialog.

**Q10. How do I remove an NTP server?**

Use the server row’s delete action, or remove its line in NTP Configuration and apply. Keep reachable sources configured if automatic synchronization should continue.

**Q11. How do I change the timezone?**

Choose Change Time Zone or Time Information → Time Zone → Change, select the zone and Apply. This changes the host timezone, not just your account’s display preference.

**Q12. What timezone information is displayed before I change anything?**

Time Information shows the host’s current named zone, system clock, hardware clock and synchronization state. Choose a zone name so daylight-saving rules are applied correctly.

**Q13. How do I find the timezone list quickly?**

Use Change Time Zone to open the current timezone selector. The current page uses the detected zone list rather than the walkthrough’s separate Region and City controls.

**Q14. What are the manual time fields?**

The current Time Synchronization page does not include the old Date/Time manual-setting form. It focuses on synchronization, source configuration and timezone selection.

**Q15. Why can't I set the time manually?**

That manual-setting form belongs to the earlier walkthrough. It is not exposed in the current page; disabling NTP does not reveal it in this implementation.

**Q16. What does the RTC section show?**

Hardware Clock (RTC) shows the hardware clock reading when available. A virtual host may not expose a usable RTC.

**Q17. What does "Sync RTC" do?**

The current page shows the RTC but does not expose the old Sync RTC button. Its Synchronize Now action concerns host time synchronization.

**Q18. What is the difference between "Sync Now" and "Sync RTC"?**

NTP synchronization obtains time from configured sources; an RTC write copies system time to the hardware clock. Only the synchronization action is exposed in the current page.

**Q19. What should I check if times in logs look wrong?**

Check host synchronization and timezone, then your Profile timezone used for panel display. A correct clock can still be displayed in a different zone.

**Q20. What do "Time Drift" and "Next Sync" show?**

They show timing data available from the host time service. Missing values mean unavailable data; do not assume a specific interval or zero drift.

**Q21. Which NTP server is primary?**

The current editor does not designate a primary server through a checkbox. Inspect source status and the daemon’s configuration to determine which source it selected.

**Q22. What does the page say NTP uses on the network?**

NTP normally communicates with time servers over UDP port 123. Network/firewall access to the configured sources is required for synchronization.

**Q23. What is "Sync Accuracy"?**

It describes a reported clock offset/accuracy estimate from the time service. Read the actual measured units and source; it is not a guarantee that every timestamp is accurate to that bound.

---

## Certificates (Settings)

*Implementation: [apps/web/src/features/server/settings/certificates](apps/web/src/features/server/settings/certificates).*

**Q1. What is this page for?**

Certificates discovers and manages supported host TLS certificates, including import/export, details, ACME issuance/renewal, authorities and certificate-signing requests.

**Q2. What do the summary cards show?**

The cards count detected certificates by validity/expiry state. Counts depend on this host’s certificate inventory, not the three files shown in the earlier walkthrough.

**Q3. Which certificates are installed?**

Inspect the current certificate list for installed names, issuers and sources. Servix Local CA files from the example are not a complete inventory for every installation.

**Q4. How do I read the certificate table?**

Use name, type, issuer, validity/expiry, status and source/service information to identify a certificate. Select it to inspect details before renewing or deleting.

**Q5. What does "Valid" mean here?**

Valid describes the recorded validity/expiry state. It does not prove that a browser trusts the issuer, the hostname matches, or the certificate is installed on the intended service.

**Q6. Which actions does each certificate row offer?**

Select a certificate for details, viewing and download. Renewal is supported for Certbot/Let’s Encrypt and Tailscale sources; deletion is limited to Let’s Encrypt and imported certificates.

**Q7. What does View show?**

Details shows name, issuer, type, serial, validity dates, days remaining, subject, SANs and storage path. View Certificate opens the PEM text.

**Q8. What does Renew do?**

Renew dispatches to Certbot or Tailscale for those supported sources. The current backend does not renew arbitrary local-CA/client certificates; replace or import those through their owning workflow.

**Q9. Does a client certificate need alternative names to renew?**

The current renewal action does not support arbitrary client certificates. The old successful client.pem renewal is not a supported promise for this implementation.

**Q10. What does Download offer?**

Download (PEM) saves the certificate text. Use the available import/export controls for supported formats; do not assume a certificate download includes its private key.

**Q11. Why is Delete disabled on every row?**

Only Let’s Encrypt and imported certificates can be deleted here. Files managed by other services, including internal certificates, remain protected from this action.

**Q12. How do I import a certificate?**

Open the import controls and provide the PEM certificate and matching private key. Complete any required name/chain fields, then import and check the resulting list entry.

**Q13. Why is "Import Certificate" disabled?**

Required certificate/key content must be provided and valid before import can proceed. Check field errors and whether an import is already in progress.

**Q14. What does the Let's Encrypt card offer?**

The ACME/Let’s Encrypt area requests certificates using Certbot. Provide the required domain and challenge settings; issuing a certificate alone does not configure every web service to use it.

**Q15. Why is "Issue with Certbot" disabled?**

Complete the required domain/request fields and ensure Certbot and the selected challenge method are usable. A disabled button can also indicate an operation in progress or missing permission.

**Q16. Where do imported and Let's Encrypt certificates appear?**

They appear in the discovered certificate list with their source information. Their source determines supported renewal, auto-renew and deletion actions.

**Q17. What is the "Servix Local CA"?**

It is the issuer name on internal certificates in the supplied example. A local CA is not automatically trusted by browsers or external clients.

**Q18. Why does client.pem expire in the year 10000?**

That unusually distant expiry was a property of the example certificate. It is not a Servix default or a substitute for managing trust and credentials; inspect your actual certificate dates.

**Q19. What should I check if a certificate is about to expire?**

Check its source and expiry. Renew through the supported Let’s Encrypt/Tailscale action, or obtain and import/replace a certificate from its actual issuer.

**Q20. What does "days left" mean for ca.pem?**

Days remaining is calculated from that certificate’s expiry relative to now. It changes daily; the walkthrough’s 3,646 days must not be published as a current value.

**Q21. Is there a certificate for the control plane itself?**

An installation can have certificates for internal control-plane communication. Inspect the current name, path and owning service; those are distinct from the certificate serving your public panel address.

**Q22. Can I see a certificate's fingerprint or key details on this page?**

The current detail pane shows serial, subject, issuer, dates and SANs, and can display/download PEM. It does not provide dedicated fingerprint or private-key-detail fields.

---

## Backup & Recovery (Settings)

*Implementation: [apps/web/src/features/server/settings/backup](apps/web/src/features/server/settings/backup).*

**Q1. What is this page for?**

Backup & Recovery manages host-folder archives and supported snapshot/storage recovery tools. Workspace Settings → Database & Backup separately protects the Servix database.

**Q2. What does the Overview status show?**

Overview summarizes detected backups, size, recent activity and job state. Healthy is a coarse status based on available tools/backups and failures; it does not prove a restore has been tested.

**Q3. How do I create a backup job?**

Choose Create Backup Job, enter a name, absolute source paths, destination, schedule and retention count, then save. Choose a destination suitable for protecting those sources.

**Q4. Which schedules can a job have?**

Current schedules include Manual only, Hourly, Daily, Weekly and Monthly. Set server-local time and, for weekly jobs, the weekday where offered.

**Q5. What does "Archives to keep" do?**

It keeps the configured number of archives for that job, from 1 to 365. After a successful run, older archives beyond that limit are deleted.

**Q6. What does "Run now" do?**

Run now starts an immediate backup task. Follow its output and final result; starting the task does not guarantee that the archive completed successfully.

**Q7. Where do finished backups appear?**

Completed archives appear in Recent Backups with their size, time and status/source. The list may also include supported backups created by other host tools.

**Q8. How do I restore a backup?**

Choose Restore, review the preview of affected paths/data and confirm the operation. A recent password confirmation is required; restoration can overwrite current data.

**Q9. What exactly does restore overwrite?**

A folder archive restores stored paths over their current versions. It is not necessarily a mirror operation that removes all newer files; inspect the restore plan for the chosen backup source.

**Q10. How do I delete a backup archive?**

Choose the archive’s Delete action and confirm. This removes that recovery copy; deleting the job itself is a different action.

**Q11. How do I delete a backup job, and what happens to its archives?**

Delete the job to stop its schedule. Its existing archives remain and must be deleted separately if no longer needed.

**Q12. What does the job's status show while it runs?**

The job/task displays progress and a final result. Check task output and the archive list together rather than treating a stale Running label as conclusive.

**Q13. What does "Create Snapshot" do?**

The general backup/snapshot action uses available configured jobs or supported snapshot tooling such as Timeshift. Set up a backup route first if the host has nothing usable.

**Q14. What is the difference between a backup job and a snapshot?**

Folder jobs write selected paths into archives. Snapshot tools capture restore points for supported system/storage configurations; neither automatically includes the Servix database in a consistent database dump.

**Q15. Where is the workspace's own backup?**

Workspace backup/export actions are separate from host-folder jobs. Use workspace Settings → Database & Backup for the database and workspace export tools for their stated data scope.

**Q16. What is "Database & Backup" in workspace Settings?**

It creates and lists Servix PostgreSQL database backups and provides the restore command. It does not include every host folder, container volume or VM disk.

**Q17. Why did /server/settings/backup show "This page does not exist."?**

Use /server/settings/backup-recovery, matching the actual application route. /server/settings/backup is not the page route.

**Q18. What were the pre-filled sources in the Create Job dialog?**

The dialog’s suggested sources include /etc and /home. Replace or extend them with the folders you actually intend to protect.

**Q19. How is a backup file named?**

Managed archives use the job name and timestamp with a .tar.gz extension. Read the completed task’s output for the exact saved path.

**Q20. What does the size column show for a tiny backup?**

A tiny archive can round to 0.0 MB in a display using one decimal place. Inspect task output or the file’s size to confirm that it is not actually empty.

**Q21. What does "Last Backup" show after everything is cleaned up?**

It reflects the newest remaining detected backup. Removing a job or archive can make an older remaining backup become the displayed latest one.

**Q22. What should I check if "Run now" seems stuck on "Running"?**

Refresh and inspect the running task and newest archive. An archive marked successful indicates completion, but read task errors rather than assuming every delayed status is harmless.

**Q23. Does restoring need the "Confirm it's you" step-up?**

Yes. Restore requires a password confirmation valid for the current session’s 10-minute step-up window, plus the restore confirmation. An already valid window explains why another password prompt may not appear.

---

## Monitoring & Alerts (Settings)

*Implementation: [apps/web/src/features/server/settings/monitoring](apps/web/src/features/server/settings/monitoring).*

**Q1. What is this page for?**

Monitoring & Alerts shows host resources, monitored services, recent alerts, threshold rules and notification channels. The current layout separates these into tabs.

**Q2. What do the overview numbers show?**

The cards show current CPU, memory, root-filesystem disk usage and network I/O, plus health information. Use Processes for the programs behind high resource use.

**Q3. What is the disk total shown here?**

Monitoring reads the root filesystem, whereas Storage also shows physical-disk capacity. Binary unit conversion, partitions and filesystem overhead can explain differing totals; these figures measure different scopes.

**Q4. What history ranges exist?**

The current Monitoring charts show the last 24 hours. The 1 Hour/6 Hours/1 Day/7 Days selector belongs to the dashboard history, not this current Monitoring layout.

**Q5. What does the CPU history card show?**

CPU is a percentage series in the combined CPU, Memory & Disk chart. The current page does not provide the old separate Average/Peak/Current CPU card.

**Q6. What does the Memory history card show?**

Memory is a percentage series in the combined resource chart. Current used/total memory is available in the summary; the old separate GB history card is absent.

**Q7. What does the Disk history card show?**

Disk is shown as root-filesystem usage percentage in the combined chart, with capacity/usage information in the summary.

**Q8. What does the Network history card show?**

The current network chart shows download and upload rates in Mbps over 24 hours. It does not show the walkthrough’s accumulated MB totals.

**Q9. What does the Temperature card show when there are no sensors?**

Unavailable sensors cannot supply a valid temperature reading. Use dashboard/diagnostic sensor information; the current Monitoring layout does not have the old separate temperature-history card.

**Q10. What can an alert rule watch?**

Rules support CPU, memory, swap, load, root/fullest filesystem usage, temperature, certificate expiry, failed services, exited containers, failed backups and SMART failures. Each metric has its own units or state condition.

**Q11. How do I create an alert rule?**

In Alert Rules, add a rule, enter its name, metric, comparison, threshold and duration, then save its active state. The current form has no separate severity selector.

**Q12. What does the rule list show?**

The list shows configured rules, conditions, thresholds, durations and active states. Default/example rules should be reviewed against your host’s actual workload and capacity.

**Q13. How do I turn a rule off without deleting it?**

Switch the rule’s active/enabled control off. Its definition remains available to re-enable later.

**Q14. How do I delete an alert rule?**

Use the rule’s Delete action and confirm if prompted. Deleting stops future evaluation of that rule; it does not erase the underlying system condition.

**Q15. What does Duration mean in a rule?**

The condition must remain breached across evaluations for the configured duration before firing. Checks run periodically, so a very brief spike may not create an alert.

**Q16. What severities exist?**

The current rule form does not let you choose Info/Warning/Critical. The evaluator assigns Warning or Critical according to the detected condition; notification tests can use Info.

**Q17. Where do fired alerts appear?**

Recent Alerts appears on the Monitoring page, with alert summaries and configured notification channels. Systems has separate service/platform health information.

**Q18. What does "Resource History" add over the live cards?**

History reveals sustained load and trends that a single current sample cannot. The current charts aggregate recent samples over the last 24 hours.

**Q19. What should I check if a threshold field is empty?**

Complete the rule name and the threshold appropriate to its metric, then resolve validation errors. State-based metrics may use a fixed condition instead of a free numeric value.

**Q20. Why can usable memory differ from the server’s advertised RAM?**

Monitoring reads Linux’s reported usable memory and formats it using binary units labeled GB. That can differ from nominal installed RAM and decimal capacity figures.

**Q21. Does the page name which processes use the resources?**

No. Use My Server → Settings → Processes for per-process CPU/memory; Monitoring provides host-level resource and service information.

**Q22. What network units are used?**

The live summary uses B/s, KB/s or MB/s as appropriate. The network-history chart uses Mbps; rates in bits and bytes are not directly interchangeable.

---

## UPS (Settings)

*Implementation: [apps/web/src/features/server/settings/ups](apps/web/src/features/server/settings/ups).*

**Q1. What is this page for?**

UPS monitors devices exposed by Network UPS Tools (NUT), shows measurements/events, sends supported hardware commands and can protect the host with configured automatic shutdown.

**Q2. What does the page say when no UPS exists?**

The current page shows No UPS devices connected. Configure the NUT server in Global Settings, then use Add / Discover UPS; detecting USB hardware alone does not enable monitoring.

**Q3. What monitoring modes are offered?**

The current page connects to a NUT server by host and port rather than the old Standalone/Network mode selector. That NUT server may be local or remote.

**Q4. What battery thresholds can I set?**

Each device has optional shutdown protection with battery-percentage and remaining-runtime thresholds. The current defaults are 20% and 5 minutes; the old 50% warning field is absent.

**Q5. What notification options exist?**

The current UPS form does not expose the old email-address and panel-notification switches. Review Recent Events and use the available platform notification configuration for supported delivery.

**Q6. Where do I save UPS settings?**

Save Configuration stores per-device connection/protection settings. Save Settings in Global Settings stores discovery-server, polling interval and shutdown-delay configuration.

**Q7. What does the UPS Status card show with no UPS?**

Without a selected connected device, live device details are unavailable. Do not interpret missing measurements as a full battery or zero load.

**Q8. What status fields will exist when a UPS is connected?**

Depending on the UPS, details include power/battery state, charge, runtime, load, voltage and further device measurements. Unsupported fields remain unavailable.

**Q9. What test-related controls does the page show?**

Device Commands lists supported test, calibration, beeper and outlet commands reported by the UPS. Controls require device connectivity, operation permission and valid NUT command credentials.

**Q10. Why is the page fully usable with no UPS attached?**

Global Settings can be configured before a device is available. Actual measurements, hardware controls and effective protection require a usable NUT connection and selected device.

**Q11. What does "Critical Level" do at 20%?**

With protection enabled, a qualifying low-battery/runtime condition while on battery starts the configured shutdown countdown. Recovery or communication loss cancels it; thresholds alone do not enable protection.

**Q12. What does "Warning Level" do at 50%?**

The current implementation does not have the old 50% warning-level setting. Configure supported per-device shutdown thresholds and inspect device events instead.

**Q13. What is the difference between the two monitoring modes?**

NUT can monitor locally connected or remote UPS hardware. Servix connects to the configured NUT endpoint; USB/serial/SNMP driver setup happens on the NUT server.

**Q14. What does "not set" mean next to Monitoring Mode?**

The old Monitoring Mode label is not present in the current form. Set a valid NUT server and device connection rather than looking for that selector.

**Q15. What e-mail does the UPS page send to?**

There is no UPS-specific warning-email field in the current implementation. Do not promise email delivery based on the earlier walkthrough’s form.

**Q16. What does the "Test alarm" actually test?**

A beeper command operates the audible alarm, not battery health. The current page can also expose battery-test commands if the UPS reports them.

**Q17. How would I know the server is on battery?**

Select the device and inspect its power state, battery charge, runtime and recent events. Active protection also shows relevant shutdown/countdown information.

**Q18. Does this page show UPS event history?**

Yes. The current device detail includes Recent Events and a monitor-log action. These are recorded observations, not a guarantee of history from before monitoring was enabled.

**Q19. What happens to "Save Configuration" if values are invalid?**

Validation rejects invalid fields. Battery threshold is 5–95%, runtime threshold 1–120 minutes, polling 2–60 seconds and shutdown delay 0–3600 seconds; connection/name fields must also be valid.

**Q20. Which tool provides UPS support in Servix?**

NUT provides the protocol and hardware support. Install relevant host tools under Server Tools and configure the NUT daemon/drivers on the machine connected to the UPS.

**Q21. What load figure does the Status card expect?**

Load is the UPS-reported percentage of its rated output capacity. It is not the host’s CPU utilization.

**Q22. Can I manage more than one UPS?**

Yes. Add or discover multiple devices and select one to inspect its details. Per-device settings determine which UPS connections enable host shutdown protection.

**Q23. Why does Input voltage read "—"?**

The UPS is unavailable or does not expose that measurement. Check its connection and supported variables rather than treating a dash as a measured voltage.

---

## Diagnostics (Settings)

*Implementation: [apps/web/src/features/server/settings/diagnostics](apps/web/src/features/server/settings/diagnostics).*

**Q1. What is this page for?**

Diagnostics runs real host checks, shows resource/storage information and saves reports you can inspect or download. Findings help investigate problems rather than certify the entire server.

**Q2. Which test groups exist?**

The current tabs are Overview, System Checks, Hardware Diagnostics, Network Diagnostics, Storage Diagnostics, Service Diagnostics and Report & Export. Each exposes the relevant tools and information.

**Q3. What does a finished run look like?**

A completed check produces findings and a stored report. The current report table shows date/time, type, status and size, with View/Download actions.

**Q4. Why does the banner say "Completed with findings" while the row says "Failed"?**

Completion means the checking process finished; Failed means its findings did not meet its success criteria. A report can complete successfully as a task while identifying host problems.

**Q5. What does the summary of the stored report say?**

That 3 failed/40 passed/3 warnings result belongs to the supplied walkthrough. Open or download your current report for its actual findings; test counts are not fixed.

**Q6. Which tests failed in the stored report?**

The quoted disk, routing and process-count failures are historical examples. Read the current report’s finding details before treating any of them as present on your host.

**Q7. Which tests warned?**

Warnings identify conditions the check considers worth attention without classifying them as a hard failure. Use each finding’s detail rather than the old example’s warning count.

**Q8. What does a passing test row look like?**

A passing finding identifies the checked item, success status and evidence/detail. It confirms that check’s observation, not every related feature.

**Q9. What other tests appear in the report?**

Tools cover system health, hardware, networking, storage, services and performance. Available evidence depends on installed programs and hardware visibility.

**Q10. What does "Download bundle" do?**

The current Download action saves the stored report as JSON. It is not a full archive of every host log or configuration file.

**Q11. How do I run diagnostics again?**

Choose the relevant diagnostic tool’s run action, or the full-run action where offered. Wait for completion, then inspect its new report.

**Q12. How long does a run take?**

Duration depends on the checks, host workload and tool timeouts. The walkthrough’s two-minute run is an example, not a fixed expected duration.

**Q13. What does "SMART reported a problem" mean for this disk?**

It means the check interpreted the drive’s SMART result as a failure. Inspect actual SMART output in Storage; virtual/unavailable SMART data must not be confused with confirmed physical damage.

**Q14. Why did "Routing table" fail?**

The check could not obtain the default-route result it expected. Inspect Network → Routing Table and the diagnostic details; this message alone does not establish loss of all connectivity.

**Q15. Why did "Process count" fail?**

The diagnostic failed to obtain its expected process count. Compare with Processes and current command/tool errors; a failed measurement is different from the host having no processes.

**Q16. Where are old reports kept?**

Reports are saved in the host agent’s state directory under reports and listed by the panel. Download a report if you need to retain/share a copy separately.

**Q17. Can I delete a diagnostics report?**

The current report UI/API provides viewing and downloading, without a report-delete control. There is no panel workflow to promise for deleting one.

**Q18. What does the warning count mean?**

It counts warning findings in that particular run. Review them individually; a warning summary is not equivalent to the server being offline.

**Q19. Do the group tabs filter past reports or the next run?**

Current tabs choose which diagnostic tools and sections are visible. They are not a filter that rewrites the findings of an already saved report.

**Q20. What should I check first in a report?**

Start with failed findings and their detail text, then warnings. Cross-check the relevant feature page and logs before making corrective changes.

**Q21. What does the disk test use?**

Drive-health checks use available SMART tooling/data; other storage checks inspect filesystem capacity and mounts. Missing tooling or virtual hardware can limit what can be concluded.

**Q22. Is a "Failed" report the same as the server being down?**

No. Report status summarizes diagnostic findings. The host and Servix can remain online while one or more diagnostic checks fail.

**Q23. What does "Journal has 100+ error-level entries" refer to?**

It is a warning based on the journal entries the check inspected. Open Logs around the reported time to identify the actual errors and whether they remain relevant.

**Q24. What is in a diagnostics bundle?**

The current download contains report ID, timestamp, type, overall result and findings with item, status and detail. It does not automatically include every raw log or sensitive host file.

---

## Advanced (Settings)

*Implementation: [apps/web/src/features/server/settings/advanced](apps/web/src/features/server/settings/advanced).*

**Q1. What is this page for?**

Advanced edits supported live kernel parameters and persistent sysctl settings, plus transparent huge pages and cache maintenance. Related Settings links to other low-level configuration pages.

**Q2. What does the Kernel Parameters card show?**

The current page groups parameters into Memory, Network, File System, Kernel and Custom. Rows show live values and persisted overrides with explanatory text.

**Q3. What does "Apply Preset" offer?**

The current implementation has no Balanced/Web Server/Database/High Performance/Low Latency presets. Use individual parameter edits or supported configuration import instead.

**Q4. How do I change one parameter, e.g., swappiness?**

Find vm.swappiness in Memory, change its value and click Apply Changes. Servix validates and applies the value, then keeps the accepted override across reboots.

**Q5. What does the Network Parameters card show?**

Network lists net.* parameters such as forwarding and TCP behavior. Changes apply to the host kernel and can affect containers, VMs and host connectivity.

**Q6. How do I reach fstab, sysctl config, and limits?**

Use Related Settings → Configuration Files to open the relevant file under /etc. The current Advanced page does not have the old fstab/sysctl/limits tab group.

**Q7. What does the fstab tab show?**

There is no current fstab tab here. Open /etc/fstab in Configuration Files to inspect persistent mounts; Storage shows the live device/mount state.

**Q8. What does "Add Mount" do?**

The old Add Mount control is absent from Advanced. Use supported Storage mount controls or edit /etc/fstab deliberately through Configuration Files.

**Q9. What is in the sysctl tab?**

The current page shows persisted sysctl overrides and their configuration path. Related Settings → Configuration Files can open the underlying file when needed.

**Q10. What is in the limits tab?**

There is no current limits tab in Advanced. Use Configuration Files for /etc/security/limits.conf and supported limits.d files.

**Q11. What does the search field filter?**

The current layout groups parameters rather than exposing the old single Kernel Parameters search. Use the relevant group or browser find to locate a known parameter name.

**Q12. What do the info icons do?**

Parameter descriptions explain the kernel setting’s purpose. Read them before changing values, especially settings affecting memory allocation or networking.

**Q13. What value does swappiness have here?**

Read the current vm.swappiness value on your host. The earlier value 60 was an example; current policy can differ by distribution and prior configuration.

**Q14. What does "Balanced (current)" mean?**

Balanced (current) is from the earlier walkthrough, not a state computed by the current Advanced implementation. It should not be presented as an active preset.

**Q15. What should I check before applying a preset?**

Presets are not currently offered. Before applying multiple edits or importing values, review each parameter and retain the prior configuration for recovery.

**Q16. Are sysctl changes persistent?**

Yes. Accepted sysctl changes are written to Servix’s sysctl.d configuration. Removing an override stops persisting it but leaves the current live value until another change or reboot.

**Q17. What does net.core.somaxconn control?**

It limits the socket listen backlog the kernel permits. Applications also set their own backlog requests, so changing this alone does not guarantee higher service capacity.

**Q18. Why are there two parameter cards?**

The current layout has five groups: Memory, Network, File System, Kernel and Custom. Grouping improves navigation without changing the underlying sysctl mechanism.

**Q19. What does the fstab tab have to do with the Storage page?**

/etc/fstab defines persistent mount configuration; Storage reports current devices and mounts. Editing fstab alone does not necessarily perform an immediate mount operation.

**Q20. What can go wrong with "Add Mount"?**

A wrong persistent mount can prevent expected storage from mounting or disrupt boot. The Configuration Files editor checks fstab syntax with findmnt when available, but that cannot guarantee every future device is reachable.

**Q21. Does this page need a step-up to save?**

Yes. Applying/resetting protected advanced settings requires management permission and a recent password confirmation. A confirmation remains valid for 10 minutes in that session.

**Q22. What does "Apply Preset" change at once?**

There is no current Apply Preset action. Apply Changes applies your changed parameter values; supported imports can supply several explicit values together.

**Q23. Where else does swappiness appear?**

It also appears in Storage → More → Swap. Both controls affect the same host vm.swappiness setting; the Monitoring page observes resources rather than tuning it.

**Q24. What is the difference between the sysctl tab and the parameter cards?**

Parameter cards provide structured live-value editing and persisted-override status. Editing a sysctl file is raw configuration work; merely saving it does not necessarily apply every value immediately.

---

## Terminal (Settings)

*Implementation: [apps/web/src/features/server/settings/terminal](apps/web/src/features/server/settings/terminal).*

**Q1. What is this page for?**

Terminal provides an interactive host shell plus tmux connections, snippets, scheduled commands, command history, file access and environment information.

**Q2. What shell do I get?**

The local terminal starts the host’s root login shell, normally bash with sh as a fallback. The working directory initially uses the configured root home.

**Q3. How do I open a new session?**

New session starts a fresh local shell connection. For a persistent named session, create/select a tmux session in Connections; install tmux through the offered action if missing.

**Q4. What does the View menu offer?**

The current page has Sessions, Snippets, Scheduled Commands, Command History, File Manager and Environment tabs. It does not have the old View dropdown.

**Q5. What does Disconnect do, and how do I get back?**

For a local shell, ending/disconnecting closes that session. For a tmux connection, it detaches while the tmux session remains; select that named session to reconnect.

**Q6. What does "Clear" do?**

Clear removes visible terminal scrollback. It does not stop a process or delete the host’s files, audit events or command-history records.

**Q7. What is the font-size control?**

The minus/plus controls adjust the terminal text size. They change browser rendering, not the host’s shell configuration.

**Q8. What is in terminal Settings?**

The current toolbar offers output copy/clear, font-size, fullscreen and session controls. The old Courier/theme/Ask settings panel is absent.

**Q9. Which themes are offered?**

The current terminal uses a fixed dark theme. The six named themes in the supplied walkthrough are not exposed in the checked implementation.

**Q10. What is "Session logging"?**

The current gateway records session-open/close metadata rather than a complete keystroke/output transcript. Command History is separate; do not describe the terminal as recording every interactive command reliably.

**Q11. What are Snippets?**

Snippets provides reusable commands that can be sent to the shell. Review commands and fill any placeholders before running; they execute with the shell’s root authority.

**Q12. What do Split Right and Split Down do?**

The current UI does not have Split Right/Down buttons. For multiple panes, use tmux’s own pane features inside a persistent session.

**Q13. Why do buttons repeat (New session / Disconnect / Reconnect / Clear in two groups)?**

That duplicated toolbar describes the earlier walkthrough. The current Terminal implementation uses a single terminal toolbar with a Connections sidebar and tabs.

**Q14. Is this the same terminal as elsewhere in Servix?**

It is a full interactive host shell. Files has a separate short command runner; Docker terminals target a container, and a VM console interacts with its guest.

**Q15. What is the 60-second limit about?**

Files limits each command to 60 seconds. The interactive gateway instead limits an attachment to eight hours; tmux work can survive detaching and reconnecting.

**Q16. Can I run interactive programs here?**

Yes. Programs can interact with a real terminal in the browser. Use a tmux session if work must continue when you leave or reconnect.

**Q17. What user am I in this terminal?**

The host shell runs as root. Your Servix role controls whether you may open it; it does not change the Linux user inside the shell.

**Q18. What happens to a long-running command if I close the page?**

Use tmux for this. Closing the page disconnects an ordinary shell, while a named tmux session continues on the host and can be reattached.

**Q19. What does the "Ask" control in Settings do?**

The current Terminal UI has no Ask setting. AI Chat’s approval mode is configured separately and does not govern commands typed into a root terminal.

**Q20. How many sessions can I have?**

The current tmux workflow can create multiple named sessions and lists them in Connections. No fixed session-count limit is declared in this flow; host resources remain a practical constraint.

**Q21. What is the difference between Disconnect and closing the tab?**

Both close the browser’s terminal connection. A plain shell ends; a tmux session detaches and continues until it is explicitly ended or the host stops.

**Q22. Does this terminal need a step-up?**

The current interactive WebSocket gateway requires an authenticated permitted session and server-management permission, and does not enforce the separate password step-up check on opening.

**Q23. What does "About this terminal" contain?**

The old About this terminal expander is absent. The current page exposes the shell and its supporting tabs directly.

**Q24. Where is the session's working directory?**

A fresh session starts in the host root home. Running cd changes it; reconnecting to tmux retains that session’s existing shell state and directory.

**Q25. What fonts are offered?**

There is no font-family selector in the current page. It uses the browser’s configured monospace fallback stack; font size remains adjustable.

**Q26. How do I change the theme?**

The current page has no theme picker. The named theme choices in the original walkthrough should not be published as current controls.

---

## Configuration Files (Settings)

*Implementation: [apps/web/src/features/server/settings/configuration-files](apps/web/src/features/server/settings/configuration-files).*

**Q1. What is this page for?**

Configuration Files browses and edits supported text files under /etc, with templates, permissions, comparison and backup recovery. It is not a general unlimited file editor.

**Q2. How do I open this page?**

Open My Server → Settings → Configuration Files at /server/settings/configuration-files. The original /server/settings/config-files path is not the current page route.

**Q3. Which files are listed first?**

The page offers curated configuration locations, file browsing and recent files. Listed sizes and modification times come from the host, not the old walkthrough’s fixed examples.

**Q4. How do I find a file?**

Use the file explorer/search and configuration category tabs, or enter a supported /etc path. Select the file to load its current contents.

**Q5. What does the editor show when a file is opened?**

The editor shows the selected path and text, with file information, save/discard actions and available backup/diff controls. It warns before abandoning unsaved edits for another file.

**Q6. How do I save an edit?**

Edit and Save. Existing content is copied to a .servix-bak file before replacement; a concurrent disk change can require you to reload first.

**Q7. What is the History for a file?**

History lists the kept pre-edit backup for each file. It is one .servix-bak copy per path, not an unlimited sequence of historical revisions.

**Q8. What does "Template" do?**

Choose a template, select its target /etc path and save. Creating a new file has no previous version to back up; replacing an existing file keeps its prior content.

**Q9. What are "Watched Files"?**

The current page does not implement the old Watched Files list. Backup history records managed edits, not continuous monitoring of every external file change.

**Q10. How do I stop watching a file?**

There is no Watching toggle in the current implementation. Do not present file monitoring as a configurable feature of this page.

**Q11. What does "+ Add" do in Watched Files?**

The old Watched Files → Add control is absent. Opening or editing a file does not enroll it into a background change-alert service.

**Q12. What does the "System Files" expander contain?**

Use the current System Configs tab and file explorer for system configuration. The old System Files expander is not the current navigation structure.

**Q13. What does "New File" do?**

Open a permitted /etc path that does not exist, enter content and save to create it, or use Templates. Path, text-size and permission restrictions still apply.

**Q14. What does "Upload File" do?**

The current Configuration Files page does not expose the old Upload File action. Use the supported editor/template workflow for configuration text and Files for uploads in its allowed locations.

**Q15. How do I delete a file from here?**

Use Delete for an eligible selected file and confirm. Servix keeps a recovery copy, while essential system files are protected from deletion.

**Q16. Why can a configuration file’s displayed size change?**

Size is the file’s current on-disk byte count. Changes to whitespace/comments also change size; the walkthrough’s 475 B is not an expected default for that file.

**Q17. What does "Changed" tell me?**

Changed is the file’s last modification time. It can change because of another administrator or service, not only edits made through Servix.

**Q18. Can I edit /etc/ssh/sshd_config here and in Remote Access?**

Yes. Both routes can reach the same host file. The Configuration Files editor checks SSH syntax with sshd when available; follow the owning service’s apply/reload workflow as needed.

**Q19. What is the difference between this page and the System page's "System Configuration Files" card?**

System’s shortcuts open selected common files. Configuration Files provides the broader /etc browser, editing, templates, file information and recovery tools.

**Q20. What happens if I save a broken config?**

Servix validates sudoers, sshd_config and fstab with their tools when available and rejects detected errors before replacement. Other files do not have universal syntax validation; use the kept backup if needed.

**Q21. Why is "Save" disabled when I open a file?**

Save requires a content change and permitted operation. A pending request or validation/conflict error can also prevent saving.

**Q22. What categories do the chips represent?**

The current categories include Configuration Files, Application Configs, Service Configs and System Configs, alongside Templates, History and Environment Variables tabs.

**Q23. Does editing here need a step-up?**

Yes. Writing/restoring configuration requires management permission and a recent password confirmation. The 10-minute session window can avoid repeated prompts for subsequent protected actions.

---

## Selected behavioral references

| Topic | Source |
| --- | --- |
| Panel address | [Panel address form](apps/web/src/features/settings/sections/panel-address-card.tsx) |
| AI command policy / default model | [Chat policy](apps/api/src/modules/chats/shared/chat-policy.ts), [model selection](apps/api/src/modules/chats/shared/chat-models.ts) |
| Memory pressure | [Host memory collector](apps/host-agent/src/collectors/memory.ts) |
| Docker cleanup | [Cleanup choices](apps/web/src/features/server-docker/components/dialogs/cleanup-dialog.tsx) |
| File versions / folder downloads | [Version retention](apps/host-agent/src/files/versions.ts), [file operations](apps/host-agent/src/files/ops.ts) |
| Account-data export | [Export query](apps/api/src/modules/me/queries/export-my-data.query.ts) |
| Disabled Linux accounts | [Host user operations](apps/host-agent/src/settings/accounts/users.ts) |
| Protected service actions | [Service actions](apps/host-agent/src/settings/services/actions.ts) |
| DNS backend support | [Resolver detection](apps/host-agent/src/settings/dns/resolver.ts) |
| Certificate renewal | [Certificate actions](apps/host-agent/src/settings/certificates/actions.ts) |
| Backup restore protection | [Backup controller](apps/api/src/modules/server/settings/backup/server-backup.controller.ts), [step-up window](apps/api/src/core/auth/step-up.ts) |
| Monitoring rules / chart units | [Rule editor](apps/web/src/features/server/settings/monitoring/components/settings-row.tsx), [charts](apps/web/src/features/server/settings/monitoring/components/charts-row.tsx), [evaluator](apps/host-agent/src/settings/monitoring/evaluate.ts) |
| UPS validation | [UPS schemas](packages/validation/src/server-ups.ts) |
| Diagnostic report contents | [Checks and stored reports](apps/host-agent/src/settings/diagnostics/checks.ts) |
| Persistent kernel settings | [Kernel parameter actions](apps/host-agent/src/settings/advanced/kernel.ts) |
| Terminal access / disconnect behavior | [WebSocket gateway](apps/api/src/modules/ai-agents/terminal/terminal.gateway.ts), [host terminal](apps/host-agent/src/runtime/terminal.ts), [tmux sessions](apps/host-agent/src/settings/terminal/sessions.ts) |
| Configuration validation and backup | [Configuration file operations](apps/host-agent/src/settings/config-files/ops.ts) |
