#!/bin/sh
# Author: RAUSHAN KUMAR CHAUDHARY
# Remove Servix from a server. The same as `sudo servix uninstall`, and it also works when an install
# stopped halfway and that command is not there:
#
#   curl -fsSL https://raw.githubusercontent.com/raushan2015/servix/main/uninstall.sh | sudo sh
#
# It removes the services, the program (/opt/servix), the `servix` command, the firewall opening of the
# panel's port, and the PostgreSQL and Redis packages the installer brought in (listed in /etc/servix/packages;
# not when something else on the server has come to need them). Then it asks whether the data goes too: the
# database (Servix's own PostgreSQL in /var/lib/servix/postgres), the settings (/etc/servix), the files in
# /var/lib/servix, the service user and the AI agents' work containers.
#
# Options (with the one-line form pass them after `sh -s --`):
#   --purge   delete the data too, without asking
#   --keep    keep the data, without asking (installing again picks it up)
#   --yes     do not ask for confirmation
#
# Never removed: a PostgreSQL or Redis the server had before Servix, Docker, and the stacks you deployed from
# the Docker page (/opt/servix/stacks) — their containers are yours and may be running.
set -eu

# Versions before 1.0.314 were installed under the name techshan (/opt/techshan, the techshan-* services, the
# techshan command); their first update moves them to servix. One that was never updated is removed by that name.
N=servix
if [ ! -e /etc/servix ] && [ ! -e /opt/servix ] && { [ -e /etc/techshan ] || [ -e /opt/techshan ]; }; then N=techshan; fi
PREFIX=/opt/$N
ETC=/etc/$N
ENV_FILE=$ETC/$N.env
DATA=/var/lib/$N
RUN_USER=$N
SERVICES="$N-proxy $N-web $N-worker $N-api $N-agent $N-redis $N-postgres"

say() { printf '\033[1;34m==>\033[0m %s\n' "$*"; }
die() { printf '\033[1;31mError:\033[0m %s\n' "$*" >&2; exit 1; }
have() { command -v "$1" >/dev/null 2>&1; }
conf() { sed -n "s/^$1=//p" "$ENV_FILE" 2>/dev/null | tail -n 1; }

# Everything runs from here, called on the last line: a download cut off halfway runs nothing, and the
# script can delete the folder it was started from.
main() {
  [ "$(id -u)" = 0 ] || die "Run this as root, e.g.: sudo servix uninstall"
  DATA_TOO= YES=0
  while [ $# -gt 0 ]; do
    case $1 in
      --purge) DATA_TOO=1 ;;
      --keep) DATA_TOO=0 ;;
      --yes | -y) YES=1 ;;
      -h | --help) echo "Usage: uninstall.sh [--purge | --keep] [--yes]   --purge deletes the database, settings and data too; --keep leaves them for a later install."; exit 0 ;;
      *) die "Unknown option: $1" ;;
    esac
    shift
  done
  # Questions are asked on the terminal even when the script arrives through a pipe (curl … | sudo sh).
  if [ -t 0 ]; then TTY=/dev/stdin; elif (exec < /dev/tty) 2>/dev/null; then TTY=/dev/tty; else TTY=; fi
  if [ -d /run/systemd/system ]; then INIT=systemd; else INIT=openrc; fi

  found=0
  for p in "$PREFIX/app" "$PREFIX/node" "$ENV_FILE" "/usr/local/bin/$N" "/etc/systemd/system/$N-web.service" "/etc/init.d/$N-web"; do [ ! -e "$p" ] || found=1; done
  if [ "$found" = 0 ] && [ ! -d "$ETC" ] && [ ! -d "$DATA" ] && ! id "$RUN_USER" >/dev/null 2>&1; then echo "Servix is not installed on this server; there is nothing to remove."; exit 0; fi

  if [ "$YES" != 1 ] && [ -n "$TTY" ]; then
    printf 'Remove Servix from this server? [y/N] '
    read -r a < "$TTY" || a=
    case $a in y | Y | yes | Yes) ;; *) echo "Nothing was changed."; exit 0 ;; esac
  fi
  if [ -z "$DATA_TOO" ]; then
    DATA_TOO=0
    if [ "$YES" != 1 ] && [ -n "$TTY" ]; then
      printf 'Delete its data too — the database, settings, accounts and the AI agents'"'"' work containers? This cannot be undone. [y/N] '
      read -r a < "$TTY" || a=
      case $a in y | Y | yes | Yes) DATA_TOO=1 ;; esac
    fi
  fi

  # Read before the settings are gone.
  db=$(conf POSTGRES_DB); db=${db:-$N}
  port=$(conf WEB_PORT)
  pg_port=$(conf POSTGRES_PORT)
  # (cat, not sort, reads them: sort writes nothing at all when one of its files is missing)
  owned=$(mktemp); cat "$ETC/packages" 2>/dev/null | LC_ALL=C sort -u > "$owned"
  owned_all=$(mktemp); cat "$ETC/packages" "$ETC/packages.all" 2>/dev/null | LC_ALL=C sort -u > "$owned_all"
  owned_users=$(cat "$ETC/users" 2>/dev/null || true)

  say "Stopping and removing the services"
  for s in $SERVICES; do
    if [ "$INIT" = systemd ]; then
      systemctl disable --now "$s" >/dev/null 2>&1 || true
      rm -f "/etc/systemd/system/$s.service"
    else
      rc-service "$s" stop >/dev/null 2>&1 || true
      rc-update del "$s" default >/dev/null 2>&1 || true
      rm -f "/etc/init.d/$s"
    fi
  done
  if [ "$INIT" = systemd ]; then
    # Long tasks the panel started on the server (installs, upgrades) run as units of their own.
    systemctl stop "$N-task-*" >/dev/null 2>&1 || true
    systemctl daemon-reload
    systemctl reset-failed "$N-*" >/dev/null 2>&1 || true
  fi

  say "Removing the program"
  # redis-server: the copy Servix's Redis runs from under SELinux.
  rm -rf "$PREFIX/app" "$PREFIX/app.old" "$PREFIX/node" "$PREFIX/node.old" "$PREFIX/caddy" "$PREFIX/redis-server" "$PREFIX/.source" "$PREFIX"/.bundle.* "$PREFIX"/.source.* "$PREFIX/uninstall.sh" "$PREFIX/install.sh"
  rm -rf "/var/log/$N" "/run/$N" "/var/lib/$N-host-agent"
  rm -f "/usr/local/bin/$N" "/etc/logrotate.d/$N"
  # The web panel's own user and its cache: nothing of the owner's is in them.
  rm -rf "/var/lib/$N-web"
  if id "$N-web" >/dev/null 2>&1; then userdel "$N-web" 2>/dev/null || deluser "$N-web" 2>/dev/null || true; fi
  # Its group too: openSUSE's userdel keeps it.
  ! getent group "$N-web" >/dev/null 2>&1 || groupdel "$N-web" 2>/dev/null || delgroup "$N-web" 2>/dev/null || true

  if [ -n "$port" ]; then
    if have ufw && ufw status 2>/dev/null | grep -q '^Status: active'; then ufw delete allow "$port/tcp" >/dev/null 2>&1 && say "Firewall (ufw): closed port $port" || true
    elif have firewall-cmd && firewall-cmd --state >/dev/null 2>&1; then firewall-cmd -q --permanent --remove-port="$port/tcp" 2>/dev/null && firewall-cmd -q --reload && say "Firewall (firewalld): closed port $port" || true; fi
  fi

  # The labels that let SELinux allow Servix's PostgreSQL its folder and port.
  if have semanage; then
    semanage fcontext -d "$DATA/postgres(/.*)?" >/dev/null 2>&1 || true
    [ -z "$pg_port" ] || semanage port -d -t postgresql_port_t -p tcp "$pg_port" >/dev/null 2>&1 || true
  fi

  if [ "$DATA_TOO" = 1 ]; then
    say "Deleting the database, the settings and the data"
    # An install from before 1.0.308 kept its database in the server's own PostgreSQL (Servix's own goes with $DATA).
    if id postgres >/dev/null 2>&1 && (cd / && su -s /bin/sh postgres -c "psql -tAc 'select 1'") >/dev/null 2>&1; then
      (cd / && su -s /bin/sh postgres -c "dropdb --if-exists --force '$db'") >/dev/null 2>&1 || (cd / && su -s /bin/sh postgres -c "dropdb --if-exists '$db'") >/dev/null 2>&1 || true
      (cd / && su -s /bin/sh postgres -c "dropuser --if-exists $RUN_USER") >/dev/null 2>&1 || true
    fi
    # The AI agents' work containers, their home volumes, network and image, which versions with the AI office
    # (before 2026-10-12) made; they carry the label techshan.runtime.
    if have docker && docker info >/dev/null 2>&1; then
      ids=$(docker ps -aq --filter label=techshan.runtime=true 2>/dev/null || true)
      # shellcheck disable=SC2086
      [ -z "$ids" ] || docker rm -f $ids >/dev/null 2>&1 || true
      vols=$(docker volume ls -q --filter label=techshan.runtime=true 2>/dev/null || true)
      # shellcheck disable=SC2086
      [ -z "$vols" ] || docker volume rm $vols >/dev/null 2>&1 || true
      nets=$(docker network ls -q --filter label=techshan.runtime=true 2>/dev/null || true)
      # shellcheck disable=SC2086
      [ -z "$nets" ] || docker network rm $nets >/dev/null 2>&1 || true
      imgs=$(docker images -q 'techshan-runtime' 2>/dev/null | sort -u || true)
      # shellcheck disable=SC2086
      [ -z "$imgs" ] || docker rmi -f $imgs >/dev/null 2>&1 || true
    fi
    rm -rf "$ETC" "$DATA"
    if id "$RUN_USER" >/dev/null 2>&1; then userdel "$RUN_USER" 2>/dev/null || deluser "$RUN_USER" 2>/dev/null || true; fi
    ! getent group "$RUN_USER" >/dev/null 2>&1 || groupdel "$RUN_USER" 2>/dev/null || delgroup "$RUN_USER" 2>/dev/null || true
    # The folder itself goes when no stack is left in it.
    rmdir "$PREFIX/stacks" 2>/dev/null || true
    rmdir "$PREFIX" 2>/dev/null || true
  fi

  remove_packages "$owned" "$owned_all"
  rm -f "$owned" "$owned_all"

  echo
  if [ "$DATA_TOO" = 1 ]; then
    printf '\033[1;32mServix and its data are removed from this server.\033[0m\n'
  else
    printf '\033[1;32mServix is removed.\033[0m\n'
    echo "  Kept:   its database ('$db'), settings ($ETC) and data ($DATA). Installing again picks them up."
    echo "  To delete them too: run this again with --purge."
  fi
  [ -z "$(ls -A "$PREFIX/stacks" 2>/dev/null)" ] || echo "  Kept:   the stacks you deployed ($PREFIX/stacks) and their containers."
  [ "$PKGS" != removed ] || echo "  Removed: $WHAT, which the installer had brought in."
  printf '%s' "$KEPT"
  if [ -z "$KEPT" ] && { have redis-server || have valkey-server || have psql; }; then
    echo "  Kept:   the PostgreSQL / Redis on this server that the installer did not bring in (Servix ran instances of its own)."
  fi
  echo
}

# The packages the installer brought in for Servix's own PostgreSQL and Redis, as it asked for them, listed in
# /etc/servix/packages. Their dependencies go the way the package manager removes dependencies nothing needs any
# more (one installed by hand since stays). PostgreSQL or Redis stays when it is in use again by then: the server's
# own service of it holds data or runs, or another package needs it.
PKGS=
WHAT=
KEPT=
pkg_group() { case $1 in postgresql* | libpq*) echo postgresql ;; redis* | valkey* | liblzf*) echo redis ;; *) echo other ;; esac; }
# The server's own PostgreSQL holds data or runs (Servix's own is stopped and runs as servix, not postgres).
pg_in_use() {
  # The server programs themselves: a `su postgres` (above) leaves systemd's manager of that session running for a while.
  pgrep -x -u postgres 'postgres|postmaster' >/dev/null 2>&1 && return 0
  { pg_lsclusters -h 2>/dev/null | grep -q .; } && return 0
  for f in /var/lib/pgsql/data/PG_VERSION /var/lib/pgsql/*/data/PG_VERSION /var/lib/postgres/data/PG_VERSION /var/lib/postgresql/*/data/PG_VERSION; do [ ! -s "$f" ] || return 0; done
  return 1
}
# The server's own Redis service is switched on or runs (the installer had switched it off).
redis_in_use() {
  pgrep -x -u redis 'redis-server|valkey-server' >/dev/null 2>&1 && return 0
  pgrep -x -u valkey 'redis-server|valkey-server|valkey' >/dev/null 2>&1 && return 0
  for u in redis-server redis valkey valkey-server; do
    # "enabled" exactly: a unit without an [Install] section (Arch's valkey) says "static" and exits 0 as well.
    if [ "$INIT" = systemd ]; then [ "$(systemctl is-enabled "$u" 2>/dev/null)" = enabled ] && return 0
    else rc-update show default 2>/dev/null | grep -qw "$u" && return 0; fi
  done
  return 1
}
remove_packages() { # remove_packages <sorted list of what was asked for> <sorted list of all that came with it>
  [ -s "$1" ] || return 0
  if have apt-get; then pm=apt; elif have dnf; then pm=dnf; elif have yum; then pm=yum; elif have zypper; then pm=zypper; elif have pacman; then pm=pacman; elif have apk; then pm=apk; else return 0; fi
  installed=$(mktemp)
  case $pm in
    apt) dpkg-query -W -f='${db:Status-Abbrev} ${Package}\n' 2>/dev/null | awk '$1 == "ii" { print $2 }' ;;
    dnf | yum | zypper) rpm -qa --qf '%{NAME}\n' ;;
    pacman) pacman -Qq ;;
    apk) apk info 2>/dev/null ;;
  esac | LC_ALL=C sort -u > "$installed"
  pg_busy=; redis_busy=; pkgs=; has_pg=; has_redis=
  for p in $(LC_ALL=C comm -12 "$1" "$installed"); do
    case $(pkg_group "$p") in
      postgresql) if [ -z "$has_pg" ]; then has_pg=1; ! pg_in_use || pg_busy=1; fi; [ -z "$pg_busy" ] || continue ;;
      redis) if [ -z "$has_redis" ]; then has_redis=1; ! redis_in_use || redis_busy=1; fi; [ -z "$redis_busy" ] || continue ;;
    esac
    pkgs="$pkgs $p"
  done
  rm -f "$installed"
  [ -z "$pg_busy" ] || KEPT="${KEPT}  Kept:   PostgreSQL, which the installer brought in — the server's own PostgreSQL holds data or runs now.
"
  [ -z "$redis_busy" ] || KEPT="${KEPT}  Kept:   Redis, which the installer brought in — the server's own Redis service is switched on now.
"
  pkgs=${pkgs# }
  [ -n "$pkgs" ] || { [ -n "$pg_busy$redis_busy" ] || rm -f "$ETC/packages" "$ETC/packages.all"; return 0; }
  # What they are, in a word or two: PostgreSQL, Redis or both.
  WHAT=; ! printf '%s\n' $pkgs | grep -qE '^(postgresql|libpq)' || WHAT=PostgreSQL
  ! printf '%s\n' $pkgs | grep -qE '^(redis|valkey)' || WHAT="${WHAT:+$WHAT and }Redis"
  WHAT=${WHAT:-the packages}
  # Would removing them take anything else along, or leave anything without what it needs? What came with them
  # goes along; anything else keeps them all.
  dependents=$(mktemp)
  case $pm in
    # shellcheck disable=SC2086
    apt) apt-get -s purge $pkgs 2>/dev/null | awk '/^(Purg|Remv) / { print $2 }' ;;
    # shellcheck disable=SC2086
    dnf | yum | zypper) rpm -e --test $pkgs 2>&1 | sed -n 's/.* is needed by (installed) \(.*\)/\1/p' | while read -r nvra; do rpm -q --qf '%{NAME}\n' "$nvra" 2>/dev/null; done ;;
    # shellcheck disable=SC2086
    pacman) pacman -R --print $pkgs 2>&1 | sed -n 's/.* required by \(.*\)/\1/p' ;;
  esac | LC_ALL=C sort -u > "$dependents"
  needed_by=$(LC_ALL=C comm -23 "$dependents" "$2" | tr '\n' ' ')
  # Those that came with them are removed with them (dnf and zypper do that by themselves, pacman and apt are told).
  case $pm in pacman | apt) pkgs="$pkgs $(LC_ALL=C comm -12 "$dependents" "$2" | tr '\n' ' ')" ;; esac
  rm -f "$dependents"
  if [ -n "${needed_by% }" ]; then
    KEPT="${KEPT}  Kept:   $WHAT, which the installer brought in — ${needed_by% } need it now.
"
    return 0
  fi
  say "Removing $WHAT, which the installer brought in"
  code=0
  # shellcheck disable=SC2086
  case $pm in
    apt)
      # And what only these packages had needed (what was unneeded before stays as it was).
      before=$(mktemp)
      apt-get -s autoremove 2>/dev/null | awk '/^Remv / { print $2 }' | LC_ALL=C sort -u > "$before"
      DEBIAN_FRONTEND=noninteractive apt-get -o DPkg::Lock::Timeout=600 purge -y -q $pkgs >/dev/null 2>&1 || code=$?
      if [ "$code" = 0 ]; then
        orphans=$(apt-get -s autoremove 2>/dev/null | awk '/^Remv / { print $2 }' | LC_ALL=C sort -u | LC_ALL=C comm -13 "$before" - | tr '\n' ' ')
        [ -z "${orphans% }" ] || DEBIAN_FRONTEND=noninteractive apt-get -o DPkg::Lock::Timeout=600 purge -y -q $orphans >/dev/null 2>&1 || true
      fi
      rm -f "$before" ;;
    # dnf removes the dependencies nothing else needs by itself (clean_requirements_on_remove).
    dnf) dnf remove -y -q $pkgs >/dev/null 2>&1 || code=$? ;;
    yum) yum remove -y -q $pkgs >/dev/null 2>&1 || code=$? ;;
    zypper) zypper --non-interactive --quiet remove --clean-deps $pkgs >/dev/null 2>&1 || code=$? ;;
    pacman) pacman -Rns --noconfirm $pkgs >/dev/null 2>&1 || code=$? ;;
    apk) apk del -q $pkgs >/dev/null 2>&1 || code=$? ;;
  esac
  if [ "$code" != 0 ]; then echo "  The packages could not all be removed ($pm ended with $code): $pkgs"; return 0; fi
  PKGS=removed
  [ -n "$pg_busy$redis_busy" ] || rm -f "$ETC/packages"
  # The system users those packages made (postgres, redis, valkey) and their folders: gone with them, unless
  # their PostgreSQL or Redis stays or something still runs as one.
  for u in $owned_users; do
    case $u in postgres) [ -z "$pg_busy" ] || continue ;; redis | valkey) [ -z "$redis_busy" ] || continue ;; esac
    id "$u" >/dev/null 2>&1 || continue
    [ "$INIT" != systemd ] || systemctl stop "user@$(id -u "$u").service" >/dev/null 2>&1 || true
    ! pgrep -u "$u" >/dev/null 2>&1 || continue
    home=$(getent passwd "$u" | cut -d: -f6)
    userdel "$u" >/dev/null 2>&1 || deluser "$u" >/dev/null 2>&1 || true
    ! getent group "$u" >/dev/null 2>&1 || groupdel "$u" >/dev/null 2>&1 || delgroup "$u" >/dev/null 2>&1 || true
    case $home in /var/lib/?*) id "$u" >/dev/null 2>&1 || rm -rf "$home" ;; esac
  done
  [ -n "$pg_busy$redis_busy" ] || rm -f "$ETC/users" "$ETC/packages.all"
}

main "$@"
