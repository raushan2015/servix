<!-- Author: RAUSHAN KUMAR CHAUDHARY -->
# GitHub builds on this server

Open **Compute → Overview → GitHub builds** on the web or phone as the local server owner. Choose **Choose projects**, review the list, and select **Turn on builds**. Only projects you administer on the connected GitHub account are listed. Choose up to 50.

If you see **Switch to Servix**, the old runner list is preselected. Servix waits for the old guest to finish and tests the replacement before disabling the previous broker. Installation alone leaves the old broker running. **Stop new builds** lets the current job finish and preserves the list. The previous broker stays off after a successful switch.

Servix runs one build at a time. Check GitHub Actions for the job log and result. To use this server, a Linux x64 workflow must target `runs-on: servix-compute`. Existing compatible Servix labels also work. Choosing a project never edits its workflows, branch protections, secrets or releases.

## What happens automatically

- Servix checks available capacity, prepares an Ubuntu guest if necessary and checks network access, Docker, PostgreSQL and the runner before starting jobs.
- The server leases CPU, 8 GiB of memory and 50 GiB of storage through Compute. The guest can use idle CPU up to the server's approved limit. The protection policy can slow down, pause or stop work. On an untouched standalone server the setup offers automatic limits and turns on resource sharing. It creates no peer grants. Stopping builds leaves those server-wide settings unchanged.
- The host agent watches the GitHub queue and uses a new [just-in-time runner](https://docs.github.com/en/actions/reference/security/secure-use#using-just-in-time-runners) and disk overlay for each job. It removes the overlay after use. GitHub credentials stay on the host. The guest receives a single-use configuration and the job credentials provided by GitHub.
- Only select trusted repositories. Queue screening skips fork heads and public pull requests. GitHub may assign **any** matching queued job within the repository when the runner connects. Treat everyone who can start a matching workflow as trusted. Review public repository protections before enabling builds.

## Server requirements and recovery

Use a native x86-64 Linux installation with KVM, systemd, cgroup v2 and network filtering, at least two cores, and 63 GiB of free disk space. Ubuntu host packages include `gh`, `qemu-system-x86`, `qemu-utils`, `cloud-image-utils`, `ubuntu-cloudimage-keyring`, `curl` and `gpgv`. The host agent uses the root GitHub CLI login on github.com. Grant Actions read and self-hosted runner administration for the chosen repositories. No extra broker, dispatcher, lease helper or cron job is required.

If existing limits block builds, check **Compute → Advanced tools → Resource Policies** and the sharing switch. Allow batch work with the restricted host runtime, enough CPU and memory, and at least 28 tasks plus one per core. The guest runs inside the managed Compute slice. An emergency stop, an expired lease, an agent restart, sustained critical pressure or a three-hour runtime limit can end a job. Re-run interrupted jobs from GitHub.

The optional legacy import reads the local project list and reuses the trusted base in `/var/lib/servix-ci`. Keep its backing image in place. The host agent persists its own settings and runner identity separately. After a failed handover check the previous broker status before retrying. Never start both brokers together.
