// Author: RAUSHAN KUMAR CHAUDHARY
// Cloud-init data, executed only inside the disposable Ubuntu image.
export const guestInit = String.raw`#!/bin/bash
# Author: RAUSHAN KUMAR CHAUDHARY
set -euo pipefail
exec >/dev/ttyS0 2>&1
trap 'echo "BUILD FAILED $LINENO"; poweroff' ERR
echo VM-PROVISION
export DEBIAN_FRONTEND=noninteractive
systemctl disable --now apt-daily.timer apt-daily-upgrade.timer
cat >/etc/netplan/98-ci.yaml <<'NET'
network:
  version: 2
  ethernets:
    ci:
      match:
        driver: virtio_net
      dhcp4: true
      dhcp4-overrides:
        use-dns: false
      nameservers:
        addresses: [1.1.1.1, 8.8.8.8]
NET
chmod 600 /etc/netplan/98-ci.yaml
rm -f /etc/netplan/50-cloud-init.yaml
netplan apply
sleep 4
getent hosts github.com
sed -i -E 's|http://([a-z.]+)ubuntu.com|https://\1ubuntu.com|g' /etc/apt/sources.list.d/ubuntu.sources
apt-get -o Acquire::Retries=3 update -qq
apt-get -o Acquire::Retries=3 install -y --no-install-recommends git curl wget jq unzip zip rsync zstd xz-utils build-essential python3-pip python3-venv libicu74 libssl-dev postgresql redis-server docker.io docker-buildx docker-compose-v2 libatomic1 openjdk-17-jdk-headless ca-certificates gnupg lsb-release gettext-base bc libyaml-dev libsqlite3-dev libffi-dev pkg-config
systemctl disable --now redis-server ssh.socket
ln -sfn /dev/null /etc/systemd/system/serial-getty@ttyS0.service
curl -fsSL --retry 3 https://github.com/cli/cli/releases/download/v2.108.0/gh_2.108.0_linux_amd64.tar.gz -o /tmp/gh.tgz
echo '09e70fd99387e52be0194131aafbac111d3404970ccc0a936f77654bba5f691e  /tmp/gh.tgz' |sha256sum -c -
tar -xOf /tmp/gh.tgz gh_2.108.0_linux_amd64/bin/gh > /usr/local/bin/gh
chmod 755 /usr/local/bin/gh
rm /tmp/gh.tgz
pg_conftool 16 main set port 5441
sed -i '1ihost all ci,local 127.0.0.1/32 trust\nhost all ci,local ::1/128 trust' /etc/postgresql/16/main/pg_hba.conf
pg_ctlcluster 16 main restart
runuser -u postgres -- createuser -p 5441 -d ci
runuser -u postgres -- createdb -p 5441 -O ci ci
useradd -m -s /bin/bash -G docker runner
echo 'runner ALL=(ALL) NOPASSWD:ALL' >/etc/sudoers.d/runner
chmod 440 /etc/sudoers.d/runner
mkdir /home/runner/actions
cd /home/runner/actions
export pnpm_config_workspace_concurrency=1
curl --retry 4 -fsSL RUNNER_URL -o runner.tar.gz
echo 'RUNNER_DIGEST  runner.tar.gz' | sha256sum -c -
tar xf runner.tar.gz
rm runner.tar.gz
chown -R runner:runner .
runuser -u runner -- bin/Runner.Listener --version
cat > /usr/local/bin/ci-start <<'RUN'
#!/bin/bash
set -eu
cd /home/runner/actions
export pnpm_config_workspace_concurrency=1
trap 'systemctl poweroff' EXIT
runuser -u postgres -- createuser -p 5441 --createdb --no-superuser --no-createrole local
read -r mode < /dev/vdb
if [[ $mode == check ]]; then
 exec >/dev/ttyS0 2>&1
 echo CHECK-BEGIN
 trap "sleep 3; systemctl poweroff" EXIT
 gh --version
 curl -q -fsS --retry 3 --max-time 15 https://github.com/robots.txt -o /dev/null
 echo
 if curl -sS -m 3 http://10.0.2.2:3210 >/dev/null; then echo PRIVATE-NETWORK-FAIL; exit 1; fi
 psql -h 127.0.0.1 -p 5441 -U ci -d ci -c 'select 1'
 runuser -u runner -- docker version --format '{{.Server.Version}}'
 runuser -u runner -- bin/Runner.Listener --version
 echo CHECK-PASS
else
 [[ $mode == jit || $mode == privileged ]]
 config=$(sed -n '2p;2q' /dev/vdb)
 if [[ $mode == privileged ]]; then
  export RUNNER_ALLOW_RUNASROOT=1
  ./run.sh --jitconfig "$config"
 else
  runuser -u runner -- env HOME=/home/runner ./run.sh --jitconfig "$config"
 fi
fi
RUN
chmod 755 /usr/local/bin/ci-start
cat >/etc/systemd/system/ci-start.service <<'UNIT'
[Unit]
After=network-online.target docker.service postgresql.service
Wants=network-online.target docker.service postgresql.service
[Service]
Type=simple
ExecStart=/usr/local/bin/ci-start
StandardOutput=null
StandardError=null
[Install]
WantedBy=multi-user.target
UNIT
systemctl enable ci-start
touch /etc/cloud/cloud-init.disabled
apt-get clean
echo BUILD-SUCCESS
sync
poweroff
`;
