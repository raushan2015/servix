#!/bin/sh
# Author: RAUSHAN KUMAR CHAUDHARY
# Native install and update of Servix (no Docker). Run by install.sh (which `servix update` runs again);
# the source is already in /opt/servix/app.
#
#   setup.sh install [options]   first install; run again it keeps the settings, rebuilds and restarts (the update)
#   setup.sh services            rewrite the service files after a settings change
#
# Layout on the server:
#   /opt/servix/app      source and build          /etc/servix/servix.env   settings and secrets
#   /opt/servix/node     private Node.js           /etc/servix/agent.env    host agent's token
#   /opt/servix/stacks   Compose stacks            /etc/servix/web.env      what the web panel gets (no secret)
#   /var/lib/servix      data (PostgreSQL, Redis,  /var/lib/servix-web      the web panel's cache
#                        agent state)              /etc/servix/packages     what the installer brought in
# An install of a version before 1.0.314 (named techshan: /opt/techshan, …) moves to these names at its first update
# (from-techshan.sh).
# Services: servix-postgres, servix-redis, servix-agent (root), servix-api, servix-worker, servix-web.
# PostgreSQL and Redis are instances of Servix's own, run from the distribution's programs; uninstalling removes the
# packages the installer brought in for them (pkg_owned).
#
# Who may what: the program folder belongs to root and no service can write into it (root runs the host agent
# and this script from it). The API and the worker run as `servix` and read the settings with the secrets.
# The web panel — the one service that listens on the network — runs as `servix-web`, which can read neither
# the secrets nor the host agent's socket: it only passes requests on to the API.
#
# An update keeps the version from before beside the new one (/opt/servix/app.old, install.sh puts it there)
# until the new one answers. When it does not — a step here fails, the database cannot be updated, a service
# does not come up — the version from before is put back by itself, with the database as it was.
set -eu
# Whatever the shell of whoever runs this hides from others by default: the program's folders are for the services to read.
umask 022

PREFIX=/opt/servix
APP=$PREFIX/app
NODE_DIR=$PREFIX/node
ETC=/etc/servix
ENV_FILE=$ETC/servix.env
AGENT_ENV=$ETC/agent.env
DATA=/var/lib/servix
RUN_USER=servix
WEB_USER=servix-web
WEB_ENV=$ETC/web.env
WEB_DATA=/var/lib/servix-web
OLD_APP=$PREFIX/app.old
OLD_NODE=$PREFIX/node.old
NODE_MAJOR=24
HERE=$(cd "$(dirname "$0")" && pwd)

# say, warn, die and the look of the terminal (the logo, icons, the closing box).
. "$HERE/ui.sh"
ui_init
# The move of an install from the old name (techshan) to servix.
. "$HERE/from-techshan.sh"
# The services' names begin with this (the old name only while an update that failed is taken back).
N=servix
have() { command -v "$1" >/dev/null 2>&1; }
secret() { od -An -N"$1" -tx1 /dev/urandom | tr -d ' \n'; }
# Read KEY from an env file (values are written without quotes).
conf() { sed -n "s/^$1=//p" "${2:-$ENV_FILE}" 2>/dev/null | tail -n 1; }
as_user() { su -s /bin/sh "$RUN_USER" -c "$1"; }
# From /: started in root's folder, every call printed "could not change directory to /root: Permission denied".
as_postgres() { (cd / && su -s /bin/sh postgres -c "$1"); }

MODE=${1:-install}
[ $# -gt 0 ] && shift
[ "$(id -u)" = 0 ] || die "Run as root."

EMAIL= PASSWORD= FULLNAME= COMPANY= PORT= URL= DOMAIN= YES=0
while [ $# -gt 0 ]; do
  case $1 in
    --email) EMAIL=$2; shift 2 ;;
    --password) PASSWORD=$2; shift 2 ;;
    # The password from a file only root reads: on the command line every user of the server sees it while this runs.
    --password-file) [ -r "$2" ] || die "The password file $2 cannot be read."; PASSWORD=$(head -n 1 "$2"); shift 2 ;;
    --name) FULLNAME=$2; shift 2 ;;
    --company) COMPANY=$2; shift 2 ;;
    --port) PORT=$2; shift 2 ;;
    --url) URL=$2; shift 2 ;;
    --domain) DOMAIN=$2; shift 2 ;;
    --yes | -y) YES=1; shift ;;
    *) die "Unknown option: $1" ;;
  esac
done

# ── What kind of server is this ──
if have apt-get; then PM=apt; elif have dnf; then PM=dnf; elif have yum; then PM=yum; elif have zypper; then PM=zypper; elif have pacman; then PM=pacman; elif have apk; then PM=apk
else die "No supported package manager found (apt, dnf, yum, zypper, pacman or apk)."; fi
if [ -d /run/systemd/system ]; then INIT=systemd; elif have rc-service; then INIT=openrc
else die "This server runs neither systemd nor OpenRC; Servix's services cannot be registered."; fi
case $(uname -m) in
  x86_64 | amd64) ARCH=x64 ;;
  aarch64 | arm64) ARCH=arm64 ;;
  *) die "Unsupported processor: $(uname -m). Servix runs on 64-bit Intel/AMD and ARM." ;;
esac
if ldd --version 2>&1 | grep -qi musl || [ -e /lib/ld-musl-x86_64.so.1 ] || [ -e /lib/ld-musl-aarch64.so.1 ]; then LIBC=musl; else LIBC=glibc; fi
# A ready-made release (install.sh downloaded it): nothing is compiled or built on this server.
PREBUILT=0; [ ! -f "$APP/.prebuilt" ] || PREBUILT=1
# Questions are asked on the terminal even when the script itself arrives through a pipe (curl … | sudo sh).
if [ -t 0 ]; then TTY=/dev/stdin; elif (exec < /dev/tty) 2>/dev/null; then TTY=/dev/tty; else TTY=; fi
OS_NAME=$(. /etc/os-release 2>/dev/null && printf '%s' "${PRETTY_NAME:-Linux}" || echo Linux)

# The package manager's own lines go to ui_run, which shows the latest under the step while it works.
pkg() {
  case $PM in
    # NEEDRESTART_SUSPEND: Ubuntu's needrestart would list (or restart) the server's other services after every package.
    # DPkg::Lock::Timeout: a server that has just started is often busy with its automatic updates; apt waits for them.
    # Acquire::*Timeout / Retries: a slow or dead mirror fails within 20s instead of hanging for minutes.
    apt) ui_run - env DEBIAN_FRONTEND=noninteractive NEEDRESTART_SUSPEND=1 apt-get -o DPkg::Lock::Timeout=180 -o Acquire::http::Timeout=20 -o Acquire::https::Timeout=20 -o Acquire::Retries=2 install -y -q --no-install-recommends "$@" ;;
    dnf) ui_run - dnf --setopt=timeout=20 --setopt=retries=2 install -y "$@" ;;
    yum) ui_run - yum --setopt=timeout=20 --setopt=retries=2 install -y "$@" ;;
    zypper) ui_run - zypper --non-interactive install "$@" ;;
    pacman) ui_run - pacman -S --noconfirm --needed "$@" ;;
    apk) ui_run - apk add --no-cache "$@" ;;
  esac
}
pkg_refresh() {
  case $PM in
    apt) ui_run - env DEBIAN_FRONTEND=noninteractive apt-get -o DPkg::Lock::Timeout=180 -o Acquire::http::Timeout=20 -o Acquire::https::Timeout=20 -o Acquire::Retries=2 update ;;
    zypper) ui_run - zypper --non-interactive refresh ;;
    pacman) ui_run - pacman -Sy --noconfirm ;;
    apk) ui_run - apk update ;;
    *) : ;;
  esac
}
# First of the named packages this server's package source carries.
pkg_first() {
  for p in "$@"; do
    case $PM in
      apt) apt-cache show "$p" >/dev/null 2>&1 && { echo "$p"; return; } ;;
      dnf | yum) $PM -q info "$p" >/dev/null 2>&1 && { echo "$p"; return; } ;;
      zypper) zypper --non-interactive --quiet info "$p" 2>/dev/null | grep -q '^Name' && { echo "$p"; return; } ;;
      pacman) pacman -Si "$p" >/dev/null 2>&1 && { echo "$p"; return; } ;;
      apk) apk search -x "$p" 2>/dev/null | grep -q . && { echo "$p"; return; } ;;
    esac
  done
  return 1
}

# What is installed, one package name a line.
pkg_installed() {
  case $PM in
    apt) dpkg-query -W -f='${db:Status-Abbrev} ${Package}\n' 2>/dev/null | awk '$1 == "ii" { print $2 }' ;;
    dnf | yum | zypper) rpm -qa --qf '%{NAME}\n' ;;
    pacman) pacman -Qq ;;
    apk) apk info 2>/dev/null ;;
  esac | LC_ALL=C sort -u
}
users_now() { cut -d: -f1 /etc/passwd | LC_ALL=C sort -u; }
# Install packages and write down what is Servix's from then on, for uninstalling to remove again — unless something
# else has come to use it by then: the packages asked for that were not there before ($ETC/packages), everything that
# came with them ($ETC/packages.all) and the system users they made ($ETC/users).
PKG_RECORD=$ETC/packages
PKG_ALL=$ETC/packages.all
USER_RECORD=$ETC/users
pkg_owned() { # (its variables are named po_*: a shell function shares them with its caller)
  mkdir -p "$ETC"; touch "$PKG_RECORD"
  po_pkgs=$(mktemp); pkg_installed > "$po_pkgs"
  po_users=$(mktemp); users_now > "$po_users"
  po_new=$(mktemp)
  po_rc=0; pkg "$@" || po_rc=$?
  pkg_installed | LC_ALL=C comm -13 "$po_pkgs" - > "$po_new" || true
  cat "$po_new" >> "$PKG_ALL"
  for po_p in "$@"; do ! grep -qxF "$po_p" "$po_new" || echo "$po_p" >> "$PKG_RECORD"; done
  users_now | LC_ALL=C comm -13 "$po_users" - >> "$USER_RECORD" || true
  record_sort
  rm -f "$po_pkgs" "$po_users" "$po_new"
  return "$po_rc"
}
record_sort() { for f in "$PKG_RECORD" "$PKG_ALL" "$USER_RECORD"; do [ ! -f "$f" ] || LC_ALL=C sort -u -o "$f" "$f"; done; }

svc_active() { if [ "$INIT" = systemd ]; then systemctl is-active --quiet "$1" 2>/dev/null; else rc-service "$1" status >/dev/null 2>&1; fi; }
svc() { # svc <start|stop|restart|enable|disable> <name>
  if [ "$INIT" = systemd ]; then
    case $1 in enable | disable) systemctl "$1" "$2" >/dev/null 2>&1 || true ;; *) systemctl "$1" "$2" ;; esac
  else
    case $1 in
      enable) rc-update add "$2" default >/dev/null 2>&1 || true ;;
      disable) rc-update del "$2" default >/dev/null 2>&1 || true ;;
      *) rc-service "$2" "$1" ;;
    esac
  fi
}

# ── 1. System packages ──
install_packages() {
  ui_progress 28 33
  say "Refreshing package lists ($OS_NAME, $PM)"
  # From here on this server has a record of the packages Servix brought in (pkg_owned), even when it is empty.
  mkdir -p "$ETC"; touch "$PKG_RECORD"
  pkg_refresh || warn "The package list could not be refreshed; using the one this server already has."
  ui_progress 33 40
  say "Installing system packages ($OS_NAME, $PM)"
  # curl only when there is none: RHEL-family images ship curl-minimal, which conflicts with the curl package.
  c=; have curl || c=curl
  # shellcheck disable=SC2086
  case $PM in
    apt) pkg ca-certificates $c tar xz-utils openssl util-linux procps iproute2 ;;
    dnf | yum) pkg ca-certificates $c tar xz openssl util-linux procps-ng iproute findutils ;;
    zypper) pkg ca-certificates $c tar xz openssl util-linux procps iproute2 gzip ;;
    pacman) pkg ca-certificates $c tar xz openssl util-linux procps-ng iproute2 ;;
    apk) pkg ca-certificates $c tar xz openssl util-linux procps iproute2 shadow ;;
  esac
  if [ "$PREBUILT" != 1 ]; then
    # Building from source: compiler and Python for the terminal's native module.
    case $PM in
      apt) pkg git python3 make g++ ;;
      dnf | yum | zypper) pkg git python3 make gcc-c++ ;;
      pacman) pkg git python make gcc ;;
      apk) pkg git python3 make g++ linux-headers ;;
    esac
    build_tools
  fi

  # The PostgreSQL server programs, for Servix's own instance (setup_postgres). A PostgreSQL the server already has lends them.
  ui_progress 40 46
  if [ -z "$(pg_bin)" ]; then
    say "Installing PostgreSQL"
    case $PM in
      # postgresql-common first: installed in one go, Ubuntu 26.04 prints "pg_lsclusters: not found" from a script that runs before it is unpacked.
      # Brought in here, it is told not to make a database cluster of the server's own: Servix runs its own.
      apt)
        had_common=; ! dpkg -s postgresql-common >/dev/null 2>&1 || had_common=1
        pkg_owned postgresql-common 2>/dev/null || true
        [ -n "$had_common" ] || [ ! -f /etc/postgresql-common/createcluster.conf ] || sed -i 's/^#* *create_main_cluster *=.*/create_main_cluster = false/' /etc/postgresql-common/createcluster.conf
        pkg_owned postgresql postgresql-contrib ;;
      dnf | yum) pkg_owned postgresql-server postgresql-contrib ;;
      zypper) pkg_owned postgresql-server postgresql-contrib ;;
      pacman) pkg_owned postgresql ;;
      apk) pkg_owned postgresql postgresql-contrib ;;
    esac
  fi

  ui_progress 46 50
  if ! have redis-server && ! have valkey-server; then
    say "Installing Redis"
    r=$(pkg_first redis-server redis valkey) || die "Neither redis nor valkey is in this server's package source."
    before=$(redis_distro_active)
    pkg_owned "$r"
    # Servix runs its own instance; a distribution service this install just brought in is not left running.
    if [ -z "$before" ]; then for u in redis-server redis valkey valkey-server; do
      if [ "$INIT" = systemd ]; then systemctl disable --now "$u" >/dev/null 2>&1 || true; else rc-service "$u" stop >/dev/null 2>&1 || true; fi
    done; fi
  fi
}
# The terminal's native module is compiled on the server. Older releases (openSUSE Leap 15, RHEL 8) ship a
# compiler and Python too old for Node.js 24, but carry newer ones side by side: use those for the build.
BUILD_ENV=
build_tools() {
  gv=$(g++ -dumpversion 2>/dev/null | cut -d. -f1); pv=$(python3 -c 'import sys; print(sys.version_info[1])' 2>/dev/null || echo 0)
  if [ "${gv:-0}" -lt 10 ]; then
    case $PM in
      zypper) pkg gcc13-c++ 2>/dev/null || pkg gcc12-c++ 2>/dev/null || true ;;
      dnf | yum) pkg gcc-toolset-13-gcc-c++ 2>/dev/null || pkg gcc-toolset-12-gcc-c++ 2>/dev/null || true ;;
    esac
    for v in 15 14 13 12 11 10; do
      for d in /usr/bin "/opt/rh/gcc-toolset-$v/root/usr/bin"; do
        for n in "g++-$v" g++; do
          if [ -x "$d/$n" ] && [ "$("$d/$n" -dumpversion | cut -d. -f1)" -ge 10 ]; then
            BUILD_ENV="CXX=$d/$n CC=$d/$(echo "$n" | sed 's/g++/gcc/')"; break 3
          fi
        done
      done
    done
    [ -n "$BUILD_ENV" ] || die "The C++ compiler of this release (g++ ${gv:-missing}) is too old to build Servix and no newer one is in its package source."
  fi
  if [ "$pv" -lt 8 ]; then
    case $PM in
      zypper) pkg python311 2>/dev/null || true ;;
      dnf | yum) pkg python3.11 2>/dev/null || pkg python39 2>/dev/null || true ;;
    esac
    py=
    for v in 3.13 3.12 3.11 3.10 3.9 3.8; do if have "python$v"; then py=$(command -v "python$v"); break; fi; done
    [ -n "$py" ] || die "Python 3.8 or newer is needed to build Servix and is not in this release's package source."
    BUILD_ENV="$BUILD_ENV PYTHON=$py npm_config_python=$py"
  fi
}
redis_distro_active() {
  for u in redis-server redis valkey valkey-server; do
    if [ "$INIT" = systemd ]; then systemctl is-active --quiet "$u" 2>/dev/null && echo "$u"; else rc-service "$u" status >/dev/null 2>&1 && echo "$u"; fi
  done
  true
}

# ── 2. Node.js (private copy; the server's own Node.js, if any, is not touched) ──
# The Node.js in place makes room for another one. During an update it is kept until the new version runs.
node_aside() {
  if [ "$UPDATING" = 1 ] && [ -d "$NODE_DIR" ] && [ ! -e "$OLD_NODE" ]; then mv "$NODE_DIR" "$OLD_NODE"; else rm -rf "$NODE_DIR"; fi
}
node_ok() { [ -x "$1" ] && [ "$("$1" -p 'process.versions.node.split(".")[0]' 2>/dev/null || echo 0)" -ge "$NODE_MAJOR" ]; }
install_node() {
  # An update also brings the newest patch of the line (security releases); a fresh install keeps one that is there.
  if node_ok "$NODE_DIR/bin/node" && [ "$UPDATING" != 1 ]; then return; fi
  [ "$UPDATING" = 1 ] && node_ok "$NODE_DIR/bin/node" && say "Checking for a newer Node.js $NODE_MAJOR" || say "Installing Node.js $NODE_MAJOR"
  tmp=$(mktemp -d)
  base=https://nodejs.org/dist/latest-v$NODE_MAJOR.x
  suffix=linux-$ARCH
  if [ "$LIBC" = musl ]; then
    # nodejs.org publishes glibc builds only; the Node.js project's unofficial-builds carry musl. The list is read
    # to its end: curl complains ("Failure writing output") when the reader leaves at the first line that fits.
    ver=$(curl -fsSL https://unofficial-builds.nodejs.org/download/release/index.tab | awk -v m="v$NODE_MAJOR." '!found && index($1, m) == 1 && $3 ~ /linux-'"$ARCH"'-musl/ { print $1; found = 1 }') || ver=
    if [ -n "$ver" ]; then base=https://unofficial-builds.nodejs.org/download/release/$ver; suffix=linux-$ARCH-musl; else base=; fi
  fi
  ok=0
  if [ -n "$base" ] && curl -fsSL "$base/SHASUMS256.txt" -o "$tmp/sums"; then
    file=$(awk -v s="$suffix.tar.xz" 'substr($2, length($2) - length(s) + 1) == s { print $2; exit }' "$tmp/sums")
    if [ -n "$file" ] && node_ok "$NODE_DIR/bin/node" && [ "node-$("$NODE_DIR/bin/node" --version)-$suffix.tar.xz" = "$file" ]; then
      rm -rf "$tmp"; return
    fi
    if [ -n "$file" ] && curl -fSL --progress-bar "$base/$file" -o "$tmp/$file"; then
      want=$(awk -v f="$file" '$2 == f { print $1 }' "$tmp/sums")
      got=$(sha256sum "$tmp/$file" | awk '{ print $1 }')
      [ "$want" = "$got" ] || die "The Node.js download is damaged (checksum mismatch)."
      node_aside && mkdir -p "$NODE_DIR"
      # --no-same-owner: as root, tar would give the files to whoever packed them at nodejs.org — some user of this
      # server, or none — and root runs this Node.js.
      tar -xJf "$tmp/$file" -C "$NODE_DIR" --strip-components=1 --no-same-owner && ok=1
    fi
  fi
  rm -rf "$tmp"
  # An update that cannot reach nodejs.org keeps the Node.js it has.
  if [ "$ok" != 1 ] && [ "$UPDATING" = 1 ] && node_ok "$NODE_DIR/bin/node"; then
    say "Node.js could not be downloaded — keeping $("$NODE_DIR/bin/node" --version)"; return
  fi
  if [ "$ok" != 1 ] || ! node_ok "$NODE_DIR/bin/node"; then
    # Last resort: the distribution's Node.js, when it is new enough.
    node_aside
    have node || pkg nodejs npm >/dev/null 2>&1 || true
    sys=$(command -v node || true)
    node_ok "$sys" || die "Node.js $NODE_MAJOR could not be downloaded for this machine ($ARCH, $LIBC) and the distribution does not carry it."
    mkdir -p "$NODE_DIR/bin"
    ln -sf "$sys" "$NODE_DIR/bin/node"
    ln -sf "$(command -v npm)" "$NODE_DIR/bin/npm"
  fi
}

# ── 3. User, folders, settings ──
service_user() { # service_user <name> <home>
  # A user left without its group (an install that stopped here on openSUSE) gets the group now.
  if id "$1" >/dev/null 2>&1; then
    getent group "$1" >/dev/null 2>&1 || ! have groupadd || { groupadd --system "$1" && usermod -g "$1" "$1"; }
    return 0
  fi
  say "Creating the service user '$1'"
  nologin=$(command -v nologin || echo /sbin/nologin)
  # --user-group: openSUSE's useradd gives no group of the user's own name unless asked, and the folders below belong to that group.
  # A group of that name left behind (openSUSE's userdel keeps it) is taken as the user's own.
  if have useradd && getent group "$1" >/dev/null 2>&1; then useradd --system --gid "$1" --home-dir "$2" --shell "$nologin" "$1"
  elif have useradd; then useradd --system --user-group --home-dir "$2" --shell "$nologin" "$1"
  else addgroup -S "$1" && adduser -S -D -H -h "$2" -s "$nologin" -G "$1" "$1"; fi
}
prepare_system() {
  service_user "$RUN_USER" "$DATA"
  service_user "$WEB_USER" "$WEB_DATA"
  # $DATA/skills: newer copies of the skill library, taken with Update under Knowledge › Skills (the panel writes, the agent reads).
  mkdir -p "$ETC" "$DATA/redis" "$DATA/agent" "$DATA/home" "$DATA/skills" "$DATA/automations/scripts" "$DATA/automations/runs" "$DATA/automations/locks" "$DATA/automations/state" "$DATA/automations/events" "$DATA/automations/secrets" "$PREFIX/stacks" "$WEB_DATA/cache"
  # $ETC can be entered but not listed by others: the web panel's user reaches its own file, and every file in it says who may read it.
  chmod 751 "$ETC"; chmod 750 "$DATA" "$WEB_DATA"
  chmod 711 "$DATA/automations" "$DATA/automations/scripts"
  chmod 700 "$DATA/automations/runs" "$DATA/automations/locks" "$DATA/automations/state" "$DATA/automations/events" "$DATA/automations/secrets"
  chown root:root "$DATA/automations" "$DATA/automations/scripts" "$DATA/automations/runs" "$DATA/automations/locks" "$DATA/automations/state" "$DATA/automations/events" "$DATA/automations/secrets"
  chown root:"$RUN_USER" "$ETC"
  chown "$RUN_USER":"$RUN_USER" "$DATA" "$DATA/redis" "$DATA/home" "$DATA/skills"
  chown -R "$WEB_USER":"$WEB_USER" "$WEB_DATA"
}
# The program folder belongs to root and is read-only for the services: what root runs from it (the host agent,
# this script, the `servix` command) cannot be changed by a service that was broken into.
lock_program() {
  chown -R root:root "$APP"
  chmod -R a+rX,go-w "$APP"
  # The private Node.js too (an install of an earlier version left its files with the owner they were packed with).
  [ -L "$NODE_DIR/bin/node" ] || { chown -R root:root "$NODE_DIR"; chmod -R go-w "$NODE_DIR"; }
  # Next.js writes a cache beside its build (optimized images): it goes to the web panel's own folder.
  rm -rf "$APP/apps/web/.next/cache"
  [ ! -d "$APP/apps/web/.next" ] || ln -s "$WEB_DATA/cache" "$APP/apps/web/.next/cache"
}

primary_ip() { ip -4 route get 1.1.1.1 2>/dev/null | sed -n 's/.* src \([0-9.]*\).*/\1/p' | head -n 1; }
all_origins() { # every address this server answers on, as browser origins
  port=$1
  { ip -4 -o addr show scope global 2>/dev/null | awk '{ sub(/\/.*/, "", $4); print $4 }'; hostname 2>/dev/null || cat /etc/hostname 2>/dev/null || true; hostname -f 2>/dev/null || true; echo localhost; echo 127.0.0.1; } | awk 'NF && !seen[$0]++' | while read -r h; do printf 'http://%s:%s,' "$h" "$port"; done | sed 's/,$//'
}

# A first install must find its ports free: started on a taken one, a service would only restart forever,
# and the installer's own "is it up" check could be answered by the other program.
port_free() { # port_free <port> <what it is for> <how to choose another>
  used=$(ss -ltnpH "sport = :$1" 2>/dev/null | head -n 1)
  [ -n "$used" ] || return 0
  by=$(printf '%s' "$used" | sed -n 's/.*users:(("\([^"]*\)".*/\1/p')
  die "Port $1 ($2) is already in use on this server${by:+ by $by}. Stop that program first$3, then run the installer again."
}

ask() { # ask <variable> <question> <default>
  eval "cur=\$$1"
  if [ -n "$cur" ]; then return; fi
  if [ "$YES" = 1 ] || [ -z "$TTY" ]; then eval "$1=\$3"; return; fi
  printf '%s%s: ' "$2" "${3:+ [$3]}" >&2
  read -r ans < "$TTY" || ans=
  eval "$1=\${ans:-\$3}"
}

write_settings() {
  if [ -f "$ENV_FILE" ]; then
    say "Keeping the settings in $ENV_FILE"
    [ -z "$PORT" ] || set_conf WEB_PORT "$PORT"
  else
    # Nothing is asked here: the panel is set up in the browser. --port and --url say otherwise beforehand,
    # `servix port` and `servix url` afterwards.
    PORT=${PORT:-3210}
    case $PORT in '' | *[!0-9]*) die "The port must be a number." ;; esac
    port_free "$PORT" "the web panel" ", or choose another with --port <number>"
    port_free 3221 "Servix's API" ""
    port_free 6390 "Servix's Redis" ""
    port_free 6391 "Servix's PostgreSQL" ""
    ip=$(primary_ip); [ -n "$ip" ] || ip=localhost
    URL=${URL:-http://$ip:$PORT}
    URL=${URL%/}
    say "Writing $ENV_FILE"
    redis_pw=$(secret 24)
    db_pw=$(secret 24)
    umask 077
    cat > "$ENV_FILE" <<CONF
# Servix settings. Change them with the \`servix\` command or edit and run: servix restart
NODE_ENV=production
APP_VERSION=
WEB_PORT=$PORT
API_PORT=3221
API_HOST=127.0.0.1
API_URL=http://127.0.0.1:3221
# Address people open the panel at. Change it with: servix url <address>
WEB_URL=$URL
BETTER_AUTH_URL=$URL
PUBLIC_URL=$URL
# Other addresses of this server that may sign in (comma separated).
TRUSTED_ORIGINS=$(all_origins "$PORT")
BETTER_AUTH_SECRET=$(secret 32)
HOST_AGENT_TOKEN=$(secret 32)
HOST_AGENT_SOCKET=/run/servix/host-agent.sock
POSTGRES_DB=servix
POSTGRES_PASSWORD=$db_pw
POSTGRES_PORT=6391
DATABASE_URL=
REDIS_PORT=6390
REDIS_PASSWORD=$redis_pw
REDIS_URL=redis://:$redis_pw@127.0.0.1:6390
NEXT_TELEMETRY_DISABLED=1
CONF
    umask 022
  fi
  chown root:"$RUN_USER" "$ENV_FILE"; chmod 640 "$ENV_FILE"
  set_conf APP_VERSION "$(cat "$APP/VERSION" 2>/dev/null || echo dev)"

  # The web panel gets a file of its own, with no secret in it: it only needs to know where the API is.
  cat > "$WEB_ENV" <<CONF
# Written by Servix from servix.env at every install, update and settings change. Changes here are overwritten.
NODE_ENV=production
APP_VERSION=$(conf APP_VERSION)
API_URL=$(conf API_URL)
NEXT_TELEMETRY_DISABLED=1
CONF
  chown root:"$WEB_USER" "$WEB_ENV"; chmod 640 "$WEB_ENV"

  # The host agent gets its own file: it never sees the database or sign-in secrets.
  roots=$(conf HOST_FILES_ROOTS "$AGENT_ENV"); [ -n "$roots" ] || roots=/home,/mnt,/media,/opt,/srv,/root,/var/www
  token=$(conf HOST_AGENT_TOKEN); version=$(conf APP_VERSION)
  umask 077
  cat > "$AGENT_ENV" <<CONF
HOST_AGENT_TOKEN=$token
HOST_AGENT_SOCKET=/run/servix/host-agent.sock
HOST_AGENT_SOCKET_GID=$(id -g "$RUN_USER")
HOST_AGENT_STATE=$DATA/agent
HOST_ROOT=/
HOST_RW_ROOT=/
# Folders the Files page may open (comma separated).
HOST_FILES_ROOTS=$roots
HOST_FILES_READONLY=/var/log
HOST_STACKS_DIR=$PREFIX/stacks
LIBVIRT_URI=qemu:///system
APP_VERSION=$version
CONF
  umask 022
  chmod 600 "$AGENT_ENV"
}
set_conf() { # set_conf KEY VALUE (in servix.env)
  if grep -q "^$1=" "$ENV_FILE"; then
    tmp=$(mktemp); awk -v k="$1" -v v="$2" 'BEGIN { FS = OFS = "=" } $1 == k { print k "=" v; next } { print }' "$ENV_FILE" > "$tmp"
    cat "$tmp" > "$ENV_FILE"; rm -f "$tmp"
  else printf '%s=%s\n' "$1" "$2" >> "$ENV_FILE"; fi
}

# ── 4. PostgreSQL: Servix's own instance (servix-postgres) ──
# The distribution's PostgreSQL programs, run as a server of Servix's own: its data in /var/lib/servix/postgres,
# run by the user servix, on 127.0.0.1 and a port of its own, and only Servix may sign in. A PostgreSQL the
# server has for itself is not touched, and uninstalling takes this one away with the rest.
PG_DIR=$DATA/postgres
# Major version of the PostgreSQL programs in folder $1 ("postgres (PostgreSQL) 18.1 (Ubuntu 18.1-1)" → 18).
pg_major() { "$1/postgres" --version 2>/dev/null | sed -n 's/^[^)]*) *\([0-9][0-9]*\).*/\1/p' | head -n 1; }
# Folder of the PostgreSQL server programs: those of the version the data was made with, else the newest.
pg_bin() {
  want=$(cat "$PG_DIR/PG_VERSION" 2>/dev/null || true); best=; bestv=0
  for d in /usr/lib/postgresql/*/bin /usr/lib/postgresql*/bin /usr/libexec/postgresql* /usr/pgsql-*/bin /usr/bin; do
    [ -x "$d/postgres" ] && [ -x "$d/initdb" ] || continue
    v=$(pg_major "$d"); [ -n "$v" ] || continue
    if [ -n "$want" ]; then [ "$v" != "$want" ] || { echo "$d"; return 0; }
    elif [ "$v" -gt "$bestv" ]; then best=$d; bestv=$v; fi
  done
  [ -z "$best" ] || echo "$best"
}
# psql and the other client programs as Servix's superuser, through the instance's own socket.
as_pg() { (cd / && su -s /bin/sh "$RUN_USER" -c "export PGHOST=$PG_DIR PGPORT=$(conf POSTGRES_PORT) PGUSER=$RUN_USER PATH=$(conf POSTGRES_BIN):\$PATH; $1"); }
pg_ready() { as_pg "psql -tAc 'select 1' -d postgres" >/dev/null 2>&1; }
# The first free port from 6391 on (an install from before this instance existed has none yet).
free_port() { for p in 6391 6392 6393 6394 6395 6396 6397 6398 6399; do ss -ltnH "sport = :$p" 2>/dev/null | grep -q . || { echo "$p"; return 0; }; done; die "No free port between 6391 and 6399 for Servix's PostgreSQL."; }

pg_init() { # pg_init <programs folder>
  mkdir -p "$PG_DIR"; chown "$RUN_USER":"$RUN_USER" "$PG_DIR"; chmod 700 "$PG_DIR"
  loc=C
  for l in C.UTF-8 C.utf8 en_US.UTF-8 en_US.utf8; do if locale -a 2>/dev/null | grep -qx "$l"; then loc=$l; break; fi; done
  as_user "cd / && $1/initdb -D $PG_DIR -U $RUN_USER -E UTF8 --locale=$loc --auth-local=peer --auth-host=scram-sha-256"
}
pg_conf() {
  umask 077
  cat > "$PG_DIR/postgresql.conf" <<CONF
# Servix's own PostgreSQL (the service servix-postgres). Written again at every install and update.
listen_addresses = '127.0.0.1'
port = $(conf POSTGRES_PORT)
unix_socket_directories = '$PG_DIR'
unix_socket_permissions = 0700
password_encryption = 'scram-sha-256'
max_connections = 100
shared_buffers = 128MB
dynamic_shared_memory_type = posix
timezone = 'UTC'
log_timezone = 'UTC'
datestyle = 'iso, mdy'
lc_messages = 'C'
default_text_search_config = 'pg_catalog.english'
logging_collector = off
log_line_prefix = '%m [%p] '
CONF
  pg_hba_text "$RUN_USER" > "$PG_DIR/pg_hba.conf"
  umask 022
  chown "$RUN_USER":"$RUN_USER" "$PG_DIR/postgresql.conf" "$PG_DIR/pg_hba.conf"
}
# Who may sign in to the instance: its user ($1), from this server only. "all trust": anyone who reaches its socket
# (only while from-techshan.sh renames that user).
pg_hba_text() {
  if [ "${2:-}" = trust ]; then printf 'local all all trust\n'; return; fi
  printf "# Servix's own PostgreSQL: Servix only, from this server only.\nlocal all %s peer\nhost  all %s 127.0.0.1/32 scram-sha-256\n" "$1" "$1"
}
# With SELinux (Fedora, the RHEL family) the PostgreSQL program may only write where PostgreSQL's data is labelled
# to be and listen on PostgreSQL's ports: the instance's folder and port are labelled so.
pg_selinux() {
  selinux_on || return 0
  have semanage || pkg_owned policycoreutils-python-utils || true
  if have semanage; then
    semanage fcontext -a -t postgresql_db_t "$PG_DIR(/.*)?" 2>/dev/null || semanage fcontext -m -t postgresql_db_t "$PG_DIR(/.*)?" 2>/dev/null || true
    semanage port -a -t postgresql_port_t -p tcp "$(conf POSTGRES_PORT)" 2>/dev/null || semanage port -m -t postgresql_port_t -p tcp "$(conf POSTGRES_PORT)" 2>/dev/null || true
    restorecon -R "$PG_DIR" 2>/dev/null || true
  else
    chcon -R -t postgresql_db_t "$PG_DIR" 2>/dev/null || true
    warn "semanage is missing: Servix's PostgreSQL may not be allowed its port $(conf POSTGRES_PORT)."
  fi
}

setup_postgres() {
  say "Preparing the database"
  bin=$(pg_bin)
  if [ -z "$bin" ]; then
    [ -s "$PG_DIR/PG_VERSION" ] && die "Servix's database was made with PostgreSQL $(cat "$PG_DIR/PG_VERSION"), and this server's PostgreSQL programs are another version."
    die "PostgreSQL's server programs (postgres, initdb) are not on this server; install its PostgreSQL server package and run the installer again."
  fi
  set_conf POSTGRES_BIN "$bin"
  [ -n "$(conf POSTGRES_PORT)" ] || set_conf POSTGRES_PORT "$(free_port)"
  port=$(conf POSTGRES_PORT); db=$(conf POSTGRES_DB); pw=$(conf POSTGRES_PASSWORD)
  # An install from before kept its database in the server's own PostgreSQL: it moves into this instance below.
  legacy=$(conf DATABASE_URL)
  case $legacy in '' | *"@127.0.0.1:$port/"*) legacy= ;; esac
  if [ ! -s "$PG_DIR/PG_VERSION" ]; then
    # An update that does not go through takes the instance away again (roll_back).
    [ "$UPDATING" != 1 ] || { PG_NEW=1; PG_OLD_URL=$(conf DATABASE_URL); }
    # Never on with an empty database in its place: the panel would offer the server to whoever signs up first.
    [ -z "$legacy" ] || legacy_db_present "$db" || die "Servix's database '$db' is in the server's PostgreSQL, which does not answer (or no longer has it). Start PostgreSQL and run the update again; nothing was changed."
    rm -rf "$PG_DIR" # what an install that stopped halfway left
    ui_run - pg_init "$bin" || die "Servix's database could not be created (initdb)."
  else
    legacy=
  fi
  pg_conf
  pg_selinux
  pg_service_start
  pw_sql=$(printf '%s' "$pw" | sed "s/'/''/g")
  printf "ALTER ROLE \"%s\" PASSWORD '%s';\n" "$RUN_USER" "$pw_sql" | as_pg "psql -v ON_ERROR_STOP=1 -q -d postgres" >/dev/null
  [ -z "$legacy" ] || move_legacy_db "$db" "$legacy"
  as_pg "psql -tAc \"select 1 from pg_database where datname = '$db'\" -d postgres" | grep -q 1 || as_pg "createdb -E UTF8 -T template0 $db" >/dev/null
  # Times are stored as UTC: without this the database's own clock values (defaults, now()) are in the server's zone.
  as_pg "psql -q -d postgres -c \"ALTER DATABASE \\\"$db\\\" SET timezone TO 'UTC'\"" >/dev/null
  as_pg "psql -q -d $db -c 'SET client_min_messages = warning; CREATE EXTENSION IF NOT EXISTS pg_trgm; CREATE EXTENSION IF NOT EXISTS citext;'" >/dev/null || die "PostgreSQL's extra modules (pg_trgm, citext) are missing — install the postgresql-contrib package."
  set_conf DATABASE_URL "postgresql://$RUN_USER:$pw@127.0.0.1:$port/$db"
}
# The instance runs as a service before the others are written (write_services writes it again with them).
pg_service_start() {
  write_service_files servix-postgres
  svc enable servix-postgres
  svc restart servix-postgres >/dev/null 2>&1 || svc start servix-postgres >/dev/null 2>&1 || true
  i=0; until pg_ready; do i=$((i + 1)); [ "$i" -lt 60 ] || die "Servix's PostgreSQL did not start. See: servix logs postgres"; sleep 1; done
}

# ── 4b. Installs from before 1.0.308: their database was in the server's own PostgreSQL ──
pg_unit() {
  if [ "$INIT" = systemd ]; then
    systemctl list-unit-files 'postgresql*.service' --no-legend 2>/dev/null | awk '{ print $1 }' | grep -v '@' | sed 's/\.service$//' | sort | head -n 1
  else ls /etc/init.d 2>/dev/null | grep '^postgresql' | sort | tail -n 1; fi
}
legacy_db_present() { id postgres >/dev/null 2>&1 && [ "$(as_postgres "psql -tAc \"select 1 from pg_database where datname = '$1'\"" 2>/dev/null)" = 1 ]; }
# The database is copied over; the one in the server's PostgreSQL stays as it is until the new version answers
# (legacy_cleanup), and an update that does not go through goes back to it (roll_back).
move_legacy_db() { # move_legacy_db <database> <its address>
  say "Moving the database into Servix's own PostgreSQL"
  mkdir -p "$DATA/backups"; chown root:root "$DATA/backups"; chmod 700 "$DATA/backups"
  dump=$DATA/backups/servix-$(date +%Y%m%d-%H%M%S)-server-postgresql.dump
  ui_run - sh -c "cd / && su -s /bin/sh postgres -c 'pg_dump -Fc -d $1' > '$dump'" && [ -s "$dump" ] || { rm -f "$dump"; die "The database could not be copied out of the server's PostgreSQL; nothing was changed in it."; }
  chmod 600 "$dump"
  as_pg "createdb -E UTF8 -T template0 $1" >/dev/null
  ui_run - as_pg "pg_restore --no-owner --no-privileges --exit-on-error -d $1" < "$dump" || die "The database could not be put into Servix's own PostgreSQL. The one in the server's PostgreSQL is unchanged; a copy is in $dump"
  printf '%s\n' "$2" > "$PG_DIR/.moved-from"; chmod 600 "$PG_DIR/.moved-from"
}
# The new version answers from its own instance: the old database goes from the server's PostgreSQL.
legacy_cleanup() {
  [ -f "$PG_DIR/.moved-from" ] || return 0
  db=$(conf POSTGRES_DB)
  if id postgres >/dev/null 2>&1; then
    as_postgres "dropdb --if-exists --force $db" >/dev/null 2>&1 || as_postgres "dropdb --if-exists $db" >/dev/null 2>&1 || true
    # The user had the old name (techshan) there.
    for u in "$RUN_USER" techshan; do as_postgres "dropuser --if-exists $u" >/dev/null 2>&1 || true; done
  fi
  rm -f "$PG_DIR/.moved-from"
}
# An install from before recorded no packages. What it brought in and nothing else uses is Servix's from now on,
# so that uninstalling removes it: the server's PostgreSQL when nothing but Servix's database was in it (its
# empty data goes now), and the distribution's Redis when its own service is off (the installer switched it off).
claim_packages() {
  [ "$LEGACY_INSTALL" = 1 ] || return 0
  if id postgres >/dev/null 2>&1 && pg_empty; then
    unit=$(pg_unit)
    datadir=$(as_postgres "psql -tAc 'show data_directory'" 2>/dev/null || true)
    # Debian and Ubuntu: each cluster is stopped and deleted by their own tool first (stopping the umbrella service
    # only starts the clusters' stop, and a cluster still stopping cannot be deleted).
    if have pg_dropcluster; then
      pg_lsclusters -h 2>/dev/null | while read -r v c _; do pg_dropcluster --stop "$v" "$c" < /dev/null >/dev/null 2>&1 || true; done
    fi
    if [ "$INIT" = systemd ]; then [ -z "$unit" ] || systemctl disable --now "$unit" >/dev/null 2>&1 || true
    else [ -z "$unit" ] || { rc-service "$unit" stop >/dev/null 2>&1 || true; rc-update del "$unit" default >/dev/null 2>&1 || true; }; fi
    if ! have pg_dropcluster && [ -n "$datadir" ] && [ -s "$datadir/PG_VERSION" ]; then rm -rf "$datadir"; fi
    pkg_installed | grep -E '^(postgresql|libpq)' | tee -a "$PKG_ALL" >> "$PKG_RECORD" || true
    echo postgres >> "$USER_RECORD"
    say "The server's PostgreSQL held only Servix's database: it is switched off, and uninstalling removes it"
  fi
  if pkg_installed | grep -qE '^(redis|valkey)'; then
    used=
    for u in redis-server redis valkey valkey-server; do
      # "enabled" exactly: a unit without an [Install] section (Arch's valkey) says "static" and exits 0 as well.
      if [ "$INIT" = systemd ]; then { [ "$(systemctl is-enabled "$u" 2>/dev/null)" = enabled ] || systemctl is-active --quiet "$u" 2>/dev/null; } && used=1
      else rc-service "$u" status >/dev/null 2>&1 && used=1; fi
    done
    if [ -z "$used" ]; then
      pkg_installed | grep -E '^(redis|valkey)' | tee -a "$PKG_ALL" >> "$PKG_RECORD" || true
      for u in redis valkey; do ! id "$u" >/dev/null 2>&1 || echo "$u" >> "$USER_RECORD"; done
    fi
  fi
  record_sort
}
# The server's PostgreSQL holds nothing (any more): no database and no role but its own.
pg_empty() {
  [ "$(as_postgres "psql -tAc \"select count(*) from pg_database where datname not in ('postgres', 'template0', 'template1')\"" 2>/dev/null)" = 0 ] || return 1
  [ "$(as_postgres "psql -tAc \"select count(*) from pg_roles where rolname <> 'postgres' and rolname !~ '^pg_'\"" 2>/dev/null)" = 0 ] || return 1
  ! have pg_lsclusters || [ "$(pg_lsclusters -h 2>/dev/null | wc -l)" -le 1 ]
}

# ── 5. Build ──
# A copy of the database as it is before an update changes it: the way back when an update goes wrong
# (`servix restore`). The newest seven are kept. A copy that cannot be made never stops the update.
backup_database() {
  db=$(conf POSTGRES_DB)
  # A new install has nothing to copy yet.
  [ "$(as_pg "psql -tA -d $db -c \"select count(*) from information_schema.tables where table_name = '_prisma_migrations'\"" 2>/dev/null || echo 0)" = 1 ] || return 0
  mkdir -p "$DATA/backups"; chown root:root "$DATA/backups"; chmod 700 "$DATA/backups"
  file=$DATA/backups/servix-$(date +%Y%m%d-%H%M%S).dump
  say "Keeping a copy of the database in $file"
  if as_pg "pg_dump -Fc -d $db" > "$file" 2>/dev/null && [ -s "$file" ]; then
    chmod 600 "$file"
    BACKUP_FILE=$file
    ls -1t "$DATA/backups"/servix-*.dump 2>/dev/null | tail -n +8 | while read -r old; do rm -f "$old"; done
  else
    rm -f "$file"
    warn "The database could not be copied before the update; the update goes on without a copy."
  fi
}

# Put the database back from a copy (pg_dump -Fc). Into a database of its own first, which takes the place of the
# real one only when the whole copy is in: a copy that cannot be read leaves the database as it is.
restore_database() {
  db=$(conf POSTGRES_DB)
  as_pg "psql -q -d postgres -c 'DROP DATABASE IF EXISTS \"${db}_restore\" WITH (FORCE)'" >/dev/null 2>&1 || true
  as_pg "createdb -E UTF8 -T template0 ${db}_restore" >/dev/null || return 1
  if ! as_pg "pg_restore --no-owner --exit-on-error -d ${db}_restore" < "$1" >/dev/null 2>&1; then
    as_pg "psql -q -d postgres -c 'DROP DATABASE IF EXISTS \"${db}_restore\" WITH (FORCE)'" >/dev/null 2>&1 || true
    return 1
  fi
  as_pg "psql -q -v ON_ERROR_STOP=1 -d postgres -c 'DROP DATABASE IF EXISTS \"${db}_before_restore\" WITH (FORCE)' -c 'ALTER DATABASE \"$db\" RENAME TO \"${db}_before_restore\"' -c 'ALTER DATABASE \"${db}_restore\" RENAME TO \"$db\"'" >/dev/null 2>&1 || return 1
  as_pg "psql -q -d postgres -c \"ALTER DATABASE \\\"$db\\\" SET timezone TO 'UTC'\" -c 'DROP DATABASE IF EXISTS \"${db}_before_restore\" WITH (FORCE)'" >/dev/null 2>&1 || true
}

# The tool that updates the database starts a program of its own, and picks it by the OpenSSL it finds first. A
# release carries the two built for OpenSSL 3; openSUSE Leap 15.6 has 1.1 beside 3, the tool asked for the one built
# for 1.1 and, not finding it, tried to download it into the program's folder ("Can't write to …/@prisma/engines").
# Where the system has OpenSSL 3, the tool is told which of the two to start.
schema_engine() {
  ldconfig -p 2>/dev/null | grep -q 'libssl\.so\.3' || return 0
  case $PM in apt) kind=debian ;; *) kind=rhel ;; esac
  for f in "$APP"/node_modules/.pnpm/@prisma+engines@*/node_modules/@prisma/engines/schema-engine-$kind-openssl-3.0.x; do
    [ -x "$f" ] && { echo "PRISMA_SCHEMA_ENGINE_BINARY=$f"; return 0; }
  done
  return 0
}
migrate() {
  # An update with a way back: the panel stops here. The copy below then holds everything, and nothing is written
  # between it and the moment the new version — or, when that fails, the one from before — runs.
  if [ "$UPDATING" = 1 ]; then for s in servix-web servix-worker servix-api; do svc stop "$s" >/dev/null 2>&1 || true; done; fi
  backup_database
  MIGRATED=1
  ui_progress 84 90
  say "Updating the database"
  # The migration tool is run directly: a ready-made release carries no package manager.
  ui_run "$DATA/migrate.log" as_user "export PATH=$NODE_DIR/bin:\$PATH HOME=$DATA/home $(schema_engine); set -a; . $ENV_FILE; set +a; cd $APP/packages/database && node node_modules/prisma/build/index.js migrate deploy" || die "The database could not be updated. Full log: $DATA/migrate.log"
}

build_app() {
  if [ "$PREBUILT" = 1 ]; then
    want=$(sed -n 's/^node=//p' "$APP/.prebuilt")
    [ "$want" = "$NODE_MAJOR" ] || die "This release was built for Node.js $want; the installer brings Node.js $NODE_MAJOR. Use the installer that belongs to the release."
    lock_program
    migrate
    return
  fi
  mem=$(awk '/MemTotal/ { m = $2 } /SwapTotal/ { s = $2 } END { print int((m + s) / 1024) }' /proc/meminfo)
  [ "$mem" -ge 3000 ] || warn "This server has ${mem} MB of memory and swap. The build needs about 3 GB; add swap if it stops with 'Killed'."
  pnpm_ver=$(sed -n 's/.*"packageManager": *"pnpm@\([^"]*\)".*/\1/p' "$APP/package.json")
  if [ "$("$NODE_DIR/bin/pnpm" --version 2>/dev/null || true)" != "$pnpm_ver" ]; then
    say "Installing pnpm $pnpm_ver"
    PATH=$NODE_DIR/bin:$PATH npm install -g --silent --prefix "$NODE_DIR" "pnpm@$pnpm_ver"
  fi
  # The phone app and its API client are not part of a server: without their folders pnpm installs none of their packages.
  rm -rf "$APP/apps/mobile" "$APP/packages/api-client"
  # The build writes into the folder, as the service user (never as root: packages run their own scripts). It is locked again below.
  [ ! -L "$APP/apps/web/.next/cache" ] || rm -f "$APP/apps/web/.next/cache"
  chown -R "$RUN_USER":"$RUN_USER" "$APP"
  env_line="export PATH=$NODE_DIR/bin:\$PATH HOME=$DATA/home CI=1 NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 TURBO_TELEMETRY_DISABLED=1 DO_NOT_TRACK=1 $BUILD_ENV; set -a; . $ENV_FILE; set +a; cd $APP"
  say "Installing dependencies (a few minutes)"
  # NODE_ENV is set to production only for the build: the build tools are development dependencies.
  ui_run "$DATA/install.log" as_user "$env_line; NODE_ENV=development pnpm install --frozen-lockfile --reporter=append-only" || die "Installing the dependencies failed. Full log: $DATA/install.log"
  say "Building (a few minutes)"
  ui_run "$DATA/build.log" as_user "$env_line; pnpm build" || die "The build failed. Full log: $DATA/build.log"
  lock_program
  migrate
}

# ── 6. Services ──
services() { # in start order; the HTTPS proxy only when a domain is set
  echo "$N-postgres $N-redis $N-agent $N-api $N-worker $N-web$([ -z "$(conf HTTPS_DOMAIN)" ] || echo " $N-proxy")"
}
redis_bin() { command -v redis-server || command -v valkey-server; }
# With SELinux (Fedora, the RHEL family) the system's Redis program may only do what the system's own Redis service
# does: listen on port 6379 and write into /var/lib/redis. Started from there, Servix's instance was refused its
# port ("bind: Permission denied"). It is started from a copy in Servix's folder instead, which SELinux treats as
# it treats the rest of Servix; the copy is made again at every start, so the system's updates reach it.
selinux_on() { have getenforce && [ "$(getenforce 2>/dev/null)" != Disabled ]; }
redis_run() { if [ "$INIT" = systemd ] && selinux_on; then echo "$PREFIX/redis-server"; else redis_bin; fi; }
write_redis_conf() {
  umask 077
  cat > "$ETC/redis.conf" <<CONF
# Servix's own Redis instance (queues, sessions, rate limits). Local only.
bind 127.0.0.1
port $(conf REDIS_PORT)
requirepass $(conf REDIS_PASSWORD)
dir $DATA/redis
appendonly yes
maxmemory 256mb
# Queues must never be evicted; cache keys expire on their own.
maxmemory-policy noeviction
daemonize no
CONF
  umask 022
  chown root:"$RUN_USER" "$ETC/redis.conf"; chmod 640 "$ETC/redis.conf"
}

# name | description | user | folder | command | units to start after
service_table() {
  node=$NODE_DIR/bin/node
  port=$(conf WEB_PORT)
  cat <<TABLE
servix-postgres|Servix PostgreSQL|$RUN_USER|$PG_DIR|$(conf POSTGRES_BIN)/postgres -D $PG_DIR|
servix-redis|Servix Redis|$RUN_USER|$DATA/redis|$(redis_run) $ETC/redis.conf|
servix-agent|Servix host agent|root|$APP/apps/host-agent|$node dist/main.js|
servix-api|Servix API|$RUN_USER|$APP/apps/api|$node --optimize-for-size dist/main.js|servix-postgres servix-redis servix-agent
servix-worker|Servix worker|$RUN_USER|$APP/apps/worker|$node --optimize-for-size dist/main.js|servix-postgres servix-redis
servix-web|Servix web panel|$WEB_USER|$APP/apps/web|$node node_modules/next/dist/bin/next start --hostname 0.0.0.0 --port $port|servix-api
TABLE
  # Ports 80 and 443 need a privilege: granted alone under systemd; under OpenRC the proxy runs as root.
  [ -z "$(conf HTTPS_DOMAIN)" ] || echo "servix-proxy|Servix HTTPS proxy|$([ "$INIT" = systemd ] && echo "$RUN_USER" || echo root)|$DATA|$PREFIX/caddy/caddy run --config $ETC/Caddyfile --adapter caddyfile|servix-web"
}

write_services() {
  say "Registering the services ($INIT)"
  write_redis_conf
  write_service_files
  [ "$INIT" != openrc ] || rotate_logs
  install -m 755 "$HERE/servix" /usr/local/bin/servix
  # Outside the program's folder, so it is there even when that folder is not.
  install -m 755 "$APP/uninstall.sh" "$PREFIX/uninstall.sh"
}
# The service files of the named services (all when none is named).
write_service_files() {
  only=" $* "
  service_table | while IFS='|' read -r name desc user dir cmd after; do
    [ "$only" = "  " ] || case $only in *" $name "*) ;; *) continue ;; esac
    case $name in servix-agent) envfile=$AGENT_ENV ;; servix-web) envfile=$WEB_ENV ;; *) envfile=$ENV_FILE ;; esac
    case $user in root) home=/root ;; "$WEB_USER") home=$WEB_DATA ;; *) home=$DATA/home ;; esac
    if [ "$INIT" = systemd ]; then
      deps="network-online.target"
      for a in $after; do deps="$deps $a.service"; done
      {
        echo "[Unit]"; echo "Description=$desc"; echo "After=$deps"; echo "Wants=$deps"
        echo; echo "[Service]"; echo "Type=simple"; echo "User=$user"
        echo "WorkingDirectory=$dir"; echo "EnvironmentFile=$envfile"
        echo "Environment=PATH=$NODE_DIR/bin:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin"
        echo "Environment=HOME=$home"
        # The panel answers a second after it starts, the API a few seconds later: a sign-in in between failed with
        # an error 500. The panel waits for the API (a minute at most, and starts all the same after it). "$$" is
        # systemd's way to write one "$".
        # "+": as root and outside the service's confinement, which could not write into the program's folder.
        [ "$name" != servix-redis ] || ! selinux_on || echo "ExecStartPre=+$(command -v install) -m 755 $(redis_bin) $PREFIX/redis-server"
        [ "$name" != servix-web ] || echo "ExecStartPre=-/bin/sh -c 'i=0; while [ \$\$i -lt 60 ] && ! curl -fsS -o /dev/null $(conf API_URL)/api/v1/health/live; do i=\$\$((i+1)); sleep 1; done'"
        echo "ExecStart=$cmd"; echo "Restart=always"; echo "RestartSec=3"; echo "LimitNOFILE=65536"
        if [ "$name" = servix-postgres ]; then
          # Started means answering (line 8 of postmaster.pid says "ready"; a test connection would leave an error in the
          # log): the API and the worker start after it. Stopped the fast way (SIGINT): the default waits for every
          # connection to close by itself.
          echo "ExecStartPost=/bin/sh -c 'i=0; while [ \$\$i -lt 120 ] && ! sed -n 8p $PG_DIR/postmaster.pid 2>/dev/null | grep -q ^ready; do i=\$\$((i+1)); sleep 0.5; done'"
          echo "KillSignal=SIGINT"; echo "KillMode=mixed"; echo "TimeoutStopSec=120"
        fi
        if [ "$name" = servix-agent ]; then
          # No Group= here: with one the agent could no longer enter the server's namespaces (nsenter fails).
          echo "RuntimeDirectory=servix"; echo "RuntimeDirectoryMode=0755"
          # Commands the agent starts on the server (terminals, long tasks) are not stopped with it.
          echo "KillMode=process"
        elif [ "$name" = servix-proxy ]; then
          echo "AmbientCapabilities=CAP_NET_BIND_SERVICE"; echo "NoNewPrivileges=true"
        else
          # Under SELinux the PostgreSQL program starts in PostgreSQL's own domain (postgresql_t), a change that "no new
          # privileges" forbids on Rocky 9 and the like: it then may not even read its own files. NoNewPrivileges sets it,
          # and so do the kernel, SUID and personality options, so the service goes without them there (as the
          # distribution's postgresql.service does); SELinux confines it instead.
          nnp=1; [ "$name" != servix-postgres ] || ! selinux_on || nnp=
          [ -z "$nnp" ] || echo "NoNewPrivileges=true"
          echo "PrivateTmp=true"
          # The whole system is read-only to the service, home folders are out of sight, and it writes into its own folder only.
          case $name in servix-redis) own=$DATA/redis ;; servix-postgres) own=$PG_DIR ;; servix-web) own=$WEB_DATA ;; *) own=$DATA ;; esac
          echo "ProtectSystem=strict"; echo "ProtectHome=true"; echo "ReadWritePaths=$own"; echo "ProtectControlGroups=true"
          [ -z "$nnp" ] || { echo "ProtectKernelTunables=true"; echo "ProtectKernelModules=true"; echo "RestrictSUIDSGID=true"; echo "LockPersonality=true"; }
        fi
        echo; echo "[Install]"; echo "WantedBy=multi-user.target"
      } > "/etc/systemd/system/$name.service"
    else
      # `need` only for our own services: a server whose network or PostgreSQL is not an OpenRC service must still start them.
      need=; use="net"
      for a in $after; do need="$need $a"; done
      bin=${cmd%% *}; args=${cmd#* }; [ "$args" != "$cmd" ] || args=
      {
        echo "#!/sbin/openrc-run"
        echo "description=\"$desc\""
        echo "supervisor=supervise-daemon"
        echo "command=\"$bin\""
        echo "command_args=\"$args\""
        echo "command_user=\"$user\""
        echo "directory=\"$dir\""
        echo "respawn_delay=3"
        # PostgreSQL stops the fast way on SIGINT; the default (SIGTERM) waits for every connection to close.
        [ "$name" != servix-postgres ] || echo "retry=\"SIGINT/60/SIGKILL/5\""
        echo "output_log=\"/var/log/servix/$name.log\""
        echo "error_log=\"/var/log/servix/$name.log\""
        echo "depend() { ${need:+need$need; }use $use; after $use; }"
        echo "start_pre() {"
        # The folder is root's; each service writes the one file that is its own.
        echo "  checkpath -d -m 0755 -o root:root /var/log/servix"
        echo "  checkpath -f -m 0640 -o $user /var/log/servix/$name.log"
        [ "$name" != servix-agent ] || echo "  checkpath -d -m 0755 -o root:root /run/servix"
        echo "  set -a; . $envfile; set +a"
        # PATH is extended, not replaced: OpenRC's own helpers (ebegin, eend) are found through it.
        echo "  export PATH=$NODE_DIR/bin:\$PATH HOME=$home"
        # As under systemd: the panel waits for the API before it answers.
        [ "$name" != servix-web ] || echo "  i=0; while [ \$i -lt 60 ] && ! curl -fsS -o /dev/null $(conf API_URL)/api/v1/health/live; do i=\$((i+1)); sleep 1; done"
        echo "}"
        # Started means answering, as under systemd.
        [ "$name" != servix-postgres ] || echo "start_post() { i=0; while [ \$i -lt 120 ] && ! sed -n 8p $PG_DIR/postmaster.pid 2>/dev/null | grep -q ^ready; do i=\$((i+1)); sleep 0.5; done; }"
      } > "/etc/init.d/$name"
      chmod 755 "/etc/init.d/$name"
    fi
  done
  [ "$INIT" != systemd ] || systemctl daemon-reload
}

# OpenRC writes each service's output to a file that would grow for ever (systemd keeps it in its journal, which
# limits itself). Once a week, or sooner when a file passes 10 MB, the file is put aside; four old ones are kept.
rotate_logs() {
  have logrotate || pkg logrotate 2>/dev/null || { warn "logrotate could not be installed: the files in /var/log/servix are not rotated."; return 0; }
  cat > /etc/logrotate.d/servix <<CONF
# Written by Servix. Changes here are overwritten.
/var/log/servix/*.log {
  weekly
  maxsize 10M
  rotate 4
  compress
  delaycompress
  missingok
  notifempty
  # The services keep their file open: it is emptied in place, not replaced.
  copytruncate
}
CONF
  chmod 644 /etc/logrotate.d/servix
  # logrotate is started by cron; on a small system cron may be installed and not running.
  if [ -x /etc/init.d/crond ] && ! rc-service crond status >/dev/null 2>&1; then
    rc-update add crond default >/dev/null 2>&1 || true
    rc-service crond start >/dev/null 2>&1 && say "Started cron (crond): it rotates the log files in /var/log/servix" || warn "cron (crond) is not running: the files in /var/log/servix are not rotated until it is."
  fi
}

start_services() {
  say "Starting Servix"
  for s in $(services); do svc enable "$s"; svc restart "$s" >/dev/null 2>&1 || svc start "$s" >/dev/null 2>&1 || warn "$s did not start — see: servix logs ${s#servix-}"; done
  # The first start takes a while (the web panel warms up): the spinner shows what it is waiting for.
  ui_run - wait_up || exit 1
}
wait_up() {
  api=$(conf API_URL)
  echo "Waiting for the API to answer"
  i=0
  until curl -fsS "$api/api/v1/health/live" >/dev/null 2>&1; do
    i=$((i + 1)); [ "$i" -lt 60 ] || die "The API did not come up. See: servix logs api"
    sleep 2
  done
  echo "Waiting for the web panel to answer"
  i=0
  until curl -fsS -o /dev/null "http://127.0.0.1:$(conf WEB_PORT)/login" 2>/dev/null; do
    i=$((i + 1)); [ "$i" -lt 45 ] || die "The web panel did not come up. See: servix logs web"
    sleep 2
  done
}

open_firewall() {
  port=$(conf WEB_PORT)
  if [ -n "$(conf HTTPS_DOMAIN)" ]; then
    if have ufw && ufw status 2>/dev/null | grep -q '^Status: active'; then ufw allow 80/tcp >/dev/null; ufw allow 443/tcp >/dev/null; say "Firewall (ufw): opened ports 80 and 443"
    elif have firewall-cmd && firewall-cmd --state >/dev/null 2>&1; then firewall-cmd -q --permanent --add-service=http --add-service=https && firewall-cmd -q --reload && say "Firewall (firewalld): opened ports 80 and 443"; fi
  fi
  if have ufw && ufw status 2>/dev/null | grep -q '^Status: active'; then ufw allow "$port/tcp" >/dev/null && say "Firewall (ufw): opened port $port"
  elif have firewall-cmd && firewall-cmd --state >/dev/null 2>&1; then firewall-cmd -q --permanent --add-port="$port/tcp" && firewall-cmd -q --reload && say "Firewall (firewalld): opened port $port"; fi
}

# ── HTTPS: a small proxy (Caddy) in front of the panel; it gets and renews the certificate itself ──
install_caddy() {
  [ -x "$PREFIX/caddy/caddy" ] && return
  say "Installing the HTTPS proxy (Caddy)"
  case $ARCH in x64) carch=amd64 ;; *) carch=arm64 ;; esac
  tag=$(curl -fsSLI -o /dev/null -w '%{url_effective}' https://github.com/caddyserver/caddy/releases/latest | sed 's#.*/tag/v##')
  [ -n "$tag" ] || die "The newest Caddy version could not be looked up."
  tmp=$(mktemp -d); file=caddy_${tag}_linux_$carch.tar.gz; base=https://github.com/caddyserver/caddy/releases/download/v$tag
  curl -fsSL "$base/$file" -o "$tmp/$file" && curl -fsSL "$base/caddy_${tag}_checksums.txt" -o "$tmp/sums" || { rm -rf "$tmp"; die "Caddy could not be downloaded."; }
  [ "$(awk -v f="$file" '$2 == f { print $1 }' "$tmp/sums")" = "$(sha512sum "$tmp/$file" | awk '{ print $1 }')" ] || { rm -rf "$tmp"; die "The Caddy download is damaged (checksum mismatch)."; }
  mkdir -p "$PREFIX/caddy" && tar -xzf "$tmp/$file" -C "$PREFIX/caddy" caddy && chmod 755 "$PREFIX/caddy/caddy"
  rm -rf "$tmp"
}
https_on() { # https_on <domain> <letsencrypt|self-signed>
  domain=$1; mode=$2
  printf '%s' "$domain" | grep -Eq '^[A-Za-z0-9]([A-Za-z0-9.-]*[A-Za-z0-9])?$' || die "'$domain' is not a domain name (example: panel.example.com)."
  for p in 80 443; do
    if ss -ltnH "sport = :$p" 2>/dev/null | grep -q . && ! { [ -n "$(conf HTTPS_DOMAIN)" ] && pgrep -x caddy >/dev/null 2>&1; }; then
      die "Port $p is already used by another program on this server (a web server?). Free it, or point that program at http://127.0.0.1:$(conf WEB_PORT) and run: servix url https://$domain"
    fi
  done
  install_caddy
  umask 077
  {
    echo "# Written by Servix (servix https …). Changes here are overwritten."
    echo "$domain {"
    [ "$mode" != self-signed ] || echo "	tls internal"
    echo "	reverse_proxy 127.0.0.1:$(conf WEB_PORT)"
    echo "}"
  } > "$ETC/Caddyfile"
  umask 022
  chown root:"$RUN_USER" "$ETC/Caddyfile"; chmod 640 "$ETC/Caddyfile"
  old=$(conf WEB_URL); origins=$(conf TRUSTED_ORIGINS)
  case ",$origins," in *",$old,"*) ;; *) origins="$origins${origins:+,}$old" ;; esac
  set_conf HTTPS_DOMAIN "$domain"; set_conf HTTPS_MODE "$mode"
  set_conf WEB_URL "https://$domain"; set_conf BETTER_AUTH_URL "https://$domain"; set_conf PUBLIC_URL "https://$domain"; set_conf TRUSTED_ORIGINS "$origins"
  write_services
  for s in servix-api servix-worker; do svc restart "$s" >/dev/null 2>&1 || true; done
  svc enable servix-proxy; svc restart servix-proxy >/dev/null 2>&1 || svc start servix-proxy
  open_firewall
  if [ "$mode" = self-signed ]; then say "HTTPS is on with a certificate made on this server: browsers will warn until you trust it."
  else say "HTTPS is on: https://$domain — the certificate is requested now; $domain must point to this server and ports 80 and 443 must reach it."; fi
}
https_off() {
  [ -n "$(conf HTTPS_DOMAIN)" ] || { say "HTTPS is not on."; return; }
  svc stop servix-proxy >/dev/null 2>&1 || true; svc disable servix-proxy
  rm -f /etc/systemd/system/servix-proxy.service /etc/init.d/servix-proxy "$ETC/Caddyfile"
  [ "$INIT" != systemd ] || systemctl daemon-reload
  ip=$(primary_ip); url="http://${ip:-localhost}:$(conf WEB_PORT)"
  set_conf HTTPS_DOMAIN ""; set_conf WEB_URL "$url"; set_conf BETTER_AUTH_URL "$url"; set_conf PUBLIC_URL "$url"
  for s in servix-api servix-worker; do svc restart "$s" >/dev/null 2>&1 || true; done
  say "HTTPS is off. The panel answers at $url"
}

# ── 7. The administrator (first account owns this server) ──
# The panel itself asks for the account the first time it is opened. It is made here
# only when --email was given (installs without a person at a browser).
create_admin() {
  [ -n "$EMAIL" ] || return 0
  db=$(conf POSTGRES_DB)
  if [ "$(as_pg "psql -tA -d $db -c 'select count(*) from organization'" 2>/dev/null || echo 0)" != 0 ]; then return; fi
  ask EMAIL "Administrator's email" "admin@$(hostname 2>/dev/null || echo localhost).local"
  ask FULLNAME "Administrator's name" "Administrator"
  ask COMPANY "Name shown in the panel" "$(hostname 2>/dev/null || echo 'My Server')"
  if [ -z "$PASSWORD" ] && [ "$YES" != 1 ] && [ -n "$TTY" ]; then
    printf "Administrator's password (letters, numbers and a symbol; empty = generate one): "
    # stty ignores SIGTTOU: under sudo-rs a piped installer runs in the background of its terminal (see ui_cols).
    (trap '' TTOU TTIN; stty -echo < "$TTY") 2>/dev/null || true; read -r PASSWORD < "$TTY" || PASSWORD=; (trap '' TTOU TTIN; stty echo < "$TTY") 2>/dev/null || true; echo
  fi
  GENERATED=0
  if [ -z "$PASSWORD" ]; then PASSWORD="Ts-$(secret 8)-9a"; GENERATED=1; fi
  [ ${#COMPANY} -ge 2 ] || COMPANY="My Server"
  say "Creating the administrator account"
  esc() { printf '%s' "$1" | sed 's/\\/\\\\/g; s/"/\\"/g'; }
  body=$(printf '{"company":{"name":"%s","industry":"Technology","size":"1-10","country":"US","timezone":"%s"},"admin":{"fullName":"%s","email":"%s","password":"%s","confirmPassword":"%s"}}' \
    "$(esc "$COMPANY")" "$(cat /etc/timezone 2>/dev/null || readlink /etc/localtime 2>/dev/null | sed 's#.*zoneinfo/##' | grep . || echo UTC)" "$(esc "$FULLNAME")" "$(esc "$EMAIL")" "$(esc "$PASSWORD")" "$(esc "$PASSWORD")")
  # The request goes to curl on its standard input: its arguments, where the password would stand, are in the process list.
  out=$(printf '%s' "$body" | curl -sS -w '\n%{http_code}' -H 'Content-Type: application/json' -H "Origin: $(conf WEB_URL)" --data-binary @- "$(conf API_URL)/api/v1/onboarding/register") || die "The account could not be created (the API did not answer)."
  code=$(printf '%s' "$out" | tail -n 1)
  case $code in
    2*) ADMIN_CREATED=1 ;;
    *) die "The account could not be created: $(printf '%s' "$out" | sed '$d' | cut -c1-400)" ;;
  esac
}

summary() {
  echo
  if [ "$UI" = fancy ] && [ -n "${UI_PCT_ON:-}" ]; then printf ' ✅  %s  %sServix %s is running.%s\n' "$(ui_bar 100 "$([ "$(ui_cols)" -ge 70 ] && echo 12 || echo 6)")" "$C_BOLD$C_GREEN" "$(conf APP_VERSION)" "$C_OFF"
  elif [ "$UI" = fancy ]; then printf ' ✅  %sServix %s is running.%s\n' "$C_BOLD$C_GREEN" "$(conf APP_VERSION)" "$C_OFF"
  else printf '\033[1;32mServix %s is running.\033[0m\n' "$(conf APP_VERSION)"; fi
  set -- "🌐|Open:|$(conf WEB_URL)"
  if [ "${ADMIN_CREATED:-0}" = 1 ]; then
    set -- "$@" "👤|Sign in:|$EMAIL"
    [ "${GENERATED:-0}" != 1 ] || set -- "$@" "🔑|Password:|$PASSWORD   (shown once — change it under Profile › Security)"
  elif [ "$(as_pg "psql -tA -d $(conf POSTGRES_DB) -c 'select count(*) from organization'" 2>/dev/null || echo 1)" = 0 ]; then
    set -- "$@" "👉|Next:|open that address and create your account — the first account owns this server."
  fi
  # HTTP is the default by the owner's choice: said where nobody can miss it, with the way to HTTPS.
  case $(conf WEB_URL) in http://*) set -- "$@" "🔓|HTTP:|not encrypted — fine on your own network or a VPN, not over the internet. HTTPS: sudo servix https <domain>" ;; esac
  ui_box "$@" "🧰|Tools:|My Server › Settings › Server Tools lists the tools the panel works with; tick the ones to install." "💻|Manage:|servix status | logs | restart | update | url <address> | uninstall"
  echo
}

# ── 8. Updates: the way back ──
# 1 while a version from before is kept beside the new one (an update of a ready-made release).
UPDATING=0
# 1 once the database may have been changed; the copy made just before it.
MIGRATED=0
BACKUP_FILE=
# 1 when this run made Servix's own PostgreSQL for a version that had none (before 1.0.308), with the database
# address that version used: a roll back goes back to it.
PG_NEW=0
PG_OLD_URL=
# 1 for an install from before the installer wrote down the packages it brought in.
LEGACY_INSTALL=0

# The new version answers: the one from before is not needed any more.
update_done() {
  [ "$UPDATING" = 1 ] || return 0
  UPDATING=0
  rm -rf "$OLD_APP" "$OLD_NODE"
}

# Something stopped the update (this script ends with an error, or was stopped): put the version from before back.
roll_back() {
  UPDATING=0
  set +e
  failed=$(cat "$APP/VERSION" 2>/dev/null || echo "the new version")
  echo
  warn "The update to $failed did not go through. Putting the version from before back."
  for s in servix-proxy servix-web servix-worker servix-api servix-agent; do svc stop "$s" >/dev/null 2>&1; done
  data="with its data as it was before the update"
  if [ "$PG_NEW" = 1 ]; then
    # Its database is the one in the server's PostgreSQL, untouched by this update: Servix's own instance goes.
    [ -z "$PG_OLD_URL" ] || set_conf DATABASE_URL "$PG_OLD_URL"
    svc stop servix-postgres >/dev/null 2>&1; svc disable servix-postgres
    rm -f /etc/systemd/system/servix-postgres.service /etc/init.d/servix-postgres
    rm -rf "$PG_DIR"
    # Its next update finds it as it was: an install from before, with no record of packages.
    [ "$LEGACY_INSTALL" != 1 ] || [ -s "$PKG_RECORD" ] || rm -f "$PKG_RECORD"
  elif [ "$MIGRATED" = 1 ]; then
    if [ -n "$BACKUP_FILE" ] && restore_database "$BACKUP_FILE"; then say "Keeping the database as it was before the update ($BACKUP_FILE)"
    else data="but its database could not be put back${BACKUP_FILE:+ from $BACKUP_FILE} (sudo @N@ restore tries again)"; fi
  fi
  # An install of the old name goes back to it (from-techshan.sh); from here on the variables name its folders.
  move_back_to_techshan
  if [ -d "$OLD_APP" ]; then rm -rf "$APP"; mv "$OLD_APP" "$APP"; fi
  if [ -d "$OLD_NODE" ]; then rm -rf "$NODE_DIR"; mv "$OLD_NODE" "$NODE_DIR"; fi
  # Its own service files, settings and command, written by its own setup.
  sh "$APP/infrastructure/native/setup.sh" services >/dev/null 2>&1
  [ "$INIT" != systemd ] || systemctl daemon-reload
  for s in $(services); do svc restart "$s" >/dev/null 2>&1 || svc start "$s" >/dev/null 2>&1; done
  i=0
  until curl -fsS "$(conf API_URL)/api/v1/health/live" >/dev/null 2>&1 && curl -fsS -o /dev/null "http://127.0.0.1:$(conf WEB_PORT)/login" 2>/dev/null; do
    i=$((i + 1))
    if [ "$i" -ge 60 ]; then
      printf 'Error: The update to %s failed, and the version from before (%s) did not come up either. See: %s logs\n' "$failed" "$(conf APP_VERSION)" "$N" >&2
      return 1
    fi
    sleep 2
  done
  printf 'Error: The update to %s failed (the reason is above). Servix %s is running again, %s.\n' "$failed" "$(conf APP_VERSION)" "$(printf '%s' "$data" | sed "s/@N@/$N/")" >&2
}
on_exit() { # on_exit <exit code>
  trap - EXIT INT TERM HUP
  if [ "$1" != 0 ] && [ "$UPDATING" = 1 ]; then roll_back; fi
  exit "$1"
}

case $MODE in
  install)
    # An install of the old name (techshan): it moves to the new one before anything else. With the version from
    # before kept beside this one, a failed update takes the move back too (roll_back).
    if legacy_layout; then
      LEGACY_RUN=1
      [ ! -f "$OLD_PREFIX/app.old/infrastructure/native/setup.sh" ] || UPDATING=1
      trap 'on_exit $?' EXIT
      trap 'exit 130' INT TERM HUP
      move_to_servix
    elif [ -L "$OLD_DATA" ]; then
      # Left by the move, for the panel's task of that update; it has long ended.
      rm -f "$OLD_DATA"
    fi
    # A version was running and install.sh kept it beside the new one: from here on there is a way back.
    if [ -d "$OLD_APP" ] && [ -f "$ENV_FILE" ] && [ -f "$OLD_APP/infrastructure/native/setup.sh" ]; then
      UPDATING=1
      trap 'on_exit $?' EXIT
      trap 'exit 130' INT TERM HUP
    fi
    # The overall progress (ui_progress): what each step reaches, weighed by how long it takes on a fresh server.
    # install.sh brought it to 26 with a ready-made release; building from source is most of the time.
    ui_progress 27
    say "Installing Servix on $OS_NAME ($ARCH, $INIT)"
    [ ! -f "$ENV_FILE" ] || [ -f "$PKG_RECORD" ] || LEGACY_INSTALL=1
    ui_progress 28 50; install_packages
    ui_progress 50 56; install_node
    ui_progress 56 58; prepare_system
    ui_progress 58 60; write_settings
    ui_progress 60 70; setup_postgres
    if [ "$PREBUILT" = 1 ]; then ui_progress 70 80; else ui_progress 70 90; fi; build_app
    ui_progress 90; write_services
    ui_progress 91 97; start_services
    ui_progress 97; update_done
    rename_system_files
    legacy_cleanup
    claim_packages
    open_firewall
    ui_progress 98; create_admin
    [ -z "$DOMAIN" ] || [ "$(conf HTTPS_DOMAIN)" = "$DOMAIN" ] || https_on "$DOMAIN" letsencrypt
    ui_progress 100
    summary
    ;;
  services)
    # Rewrite the service files after a settings change (port).
    [ -f "$ENV_FILE" ] || die "Servix is not installed on this server."
    write_settings
    write_services
    ;;
  https)
    [ -f "$ENV_FILE" ] || die "Servix is not installed on this server."
    case ${HTTPS_ARG:-} in
      off) https_off ;;
      '') die "Usage: servix https <domain> [--self-signed] | servix https off" ;;
      *) https_on "$HTTPS_ARG" "${HTTPS_MODE_ARG:-letsencrypt}" ;;
    esac
    ;;
  *) die "Usage: setup.sh install|services|https" ;;
esac
