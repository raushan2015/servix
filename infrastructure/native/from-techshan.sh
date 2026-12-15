# Author: RAUSHAN KUMAR CHAUDHARY
# Versions before 1.0.314 were installed under the name techshan: /opt/techshan, /etc/techshan/techshan.env,
# /var/lib/techshan, the service users techshan and techshan-web, the techshan-* services, the database user and
# database techshan and the `techshan` command. Their first update moves all of it to the name servix. Sourced by
# setup.sh, whose variables and helpers it uses.
#
#   move_to_servix         before anything else of the update; the version from before (app.old) moves with it
#   move_back_to_techshan  the update did not go through: everything back where it was, for that version (roll_back)
#   rename_system_files    the update went through: the files the panel wrote into the system get the new name
#
# The two moves undo each other step by step and skip a step that is already done, so a move that stops halfway can be
# taken back. The service users keep their numbers: every file of theirs stays theirs.

OLD_PREFIX=/opt/techshan
OLD_ETC=/etc/techshan
OLD_DATA=/var/lib/techshan
OLD_WEB_DATA=/var/lib/techshan-web
OLD_STATE=/var/lib/techshan-host-agent
NEW_STATE=/var/lib/servix-host-agent
OLD_SERVICES="techshan-proxy techshan-web techshan-worker techshan-api techshan-agent techshan-redis techshan-postgres"
NEW_SERVICES="servix-proxy servix-web servix-worker servix-api servix-agent servix-redis servix-postgres"
# 1 for an update of an install of the old name; 1 once something has been moved; 1 once the database's user (and
# the database) carry the new name.
LEGACY_RUN=0
MOVED=0
PG_RENAMED=0

legacy_layout() { [ -f "$OLD_ETC/techshan.env" ] && [ ! -f /etc/servix/servix.env ]; }

# The folders, old and new.
moved_folders() {
  printf '%s %s\n' "$OLD_PREFIX" /opt/servix "$OLD_ETC" /etc/servix "$OLD_DATA" /var/lib/servix "$OLD_WEB_DATA" /var/lib/servix-web \
    "$OLD_STATE" "$NEW_STATE" /var/log/techshan /var/log/servix
}

# rename_user <old> <new> <home>: the user and its group of the same name.
rename_user() {
  id "$1" >/dev/null 2>&1 || return 0
  # A user cannot be renamed while anything runs as it. `su` to it (pg_rename) leaves systemd's manager of its session
  # running for some seconds after: it is stopped, and whatever is left gets half a minute to end.
  [ "$INIT" != systemd ] || systemctl stop "user@$(id -u "$1").service" >/dev/null 2>&1 || true
  ru_i=0
  while pgrep -u "$1" >/dev/null 2>&1 && [ "$ru_i" -lt 30 ]; do ru_i=$((ru_i + 1)); sleep 1; done
  if have usermod; then
    usermod -l "$2" -d "$3" "$1" || return 1
    if getent group "$1" >/dev/null 2>&1; then
      if have groupmod; then groupmod -n "$2" "$1" || return 1; else sed -i "s/^$1:/$2:/" /etc/group; fi
    fi
  else
    # BusyBox without shadow's tools: its user files themselves (the user's line, its group and the groups it is in).
    for f in /etc/passwd /etc/shadow /etc/group /etc/gshadow; do
      [ -f "$f" ] && sed -i -E "s/^$1:/$2:/; s/([:,])$1(,|\$)/\\1$2\\2/g" "$f"
    done
    sed -i -E "s#^($2:[^:]*:[^:]*:[^:]*:[^:]*:)[^:]*#\\1$3#" /etc/passwd
  fi
}

# pg_rename <old> <new>: the database's user, and the database when it has the user's name. In Servix's own
# PostgreSQL, started for this alone (the service is stopped) with the service user it runs as now.
pg_rename() {
  [ -s "$PG_DIR/PG_VERSION" ] || return 0
  pr_bin=$(conf POSTGRES_BIN); pr_port=$(conf POSTGRES_PORT); pr_db=$(conf POSTGRES_DB)
  [ -x "$pr_bin/pg_ctl" ] || { warn "PostgreSQL's programs ($pr_bin) are missing; the database keeps its user's name $1."; return 1; }
  pg_conf
  # For these few statements whoever reaches the socket may sign in as anyone. Its folder is the service user's alone
  # (0700), and the instance listens on 127.0.0.1 only.
  pg_hba_text all trust > "$PG_DIR/pg_hba.conf"
  as_user "cd / && $pr_bin/pg_ctl -D $PG_DIR -w -t 120 -l $PG_DIR/rename.log start" >/dev/null || { pg_hba_text "$1" > "$PG_DIR/pg_hba.conf"; return 1; }
  pr_q() { as_user "cd / && $pr_bin/psql -X -q -v ON_ERROR_STOP=1 -h $PG_DIR -p $pr_port -d postgres -U $1 -c \"$2\"" >/dev/null; }
  # The user that is signed in cannot be renamed: a helper of a moment does it.
  pr_rc=0
  pr_q "$1" 'CREATE ROLE servix_rename SUPERUSER LOGIN' || pr_rc=1
  if [ "$pr_rc" = 0 ]; then
    pr_sql="BEGIN; ALTER ROLE \\\"$1\\\" RENAME TO \\\"$2\\\";"
    [ "$pr_db" != "$1" ] || pr_sql="$pr_sql ALTER DATABASE \\\"$1\\\" RENAME TO \\\"$2\\\";"
    pr_q servix_rename "$pr_sql COMMIT;" || pr_rc=1
    if [ "$pr_rc" = 0 ]; then pr_q "$2" 'DROP ROLE servix_rename' || true
    else pr_q "$1" 'DROP ROLE servix_rename' || true; fi
  fi
  as_user "cd / && $pr_bin/pg_ctl -D $PG_DIR -w -t 120 -m fast stop" >/dev/null 2>&1 || true
  rm -f "$PG_DIR/rename.log"
  if [ "$pr_rc" = 0 ]; then
    pg_hba_text "$2" > "$PG_DIR/pg_hba.conf"
    [ "$pr_db" != "$1" ] || set_conf POSTGRES_DB "$2"
    set_conf DATABASE_URL "postgresql://$2:$(conf POSTGRES_PASSWORD)@127.0.0.1:$pr_port/$(conf POSTGRES_DB)"
  else
    pg_hba_text "$1" > "$PG_DIR/pg_hba.conf"
  fi
  return "$pr_rc"
}

# The settings file: the folders' names in the values, the old names of the variables.
rewrite_env() { # rewrite_env <file> <from> <to>
  [ -f "$1" ] || return 0
  FROM=$2 TO=$3 awk '
    BEGIN { f = ENVIRON["FROM"]; t = ENVIRON["TO"]; F = toupper(f); T = toupper(t); FC = toupper(substr(f, 1, 1)) tolower(substr(f, 2)); TC = toupper(substr(t, 1, 1)) tolower(substr(t, 2)) }
    {
      if (index($0, F "_") == 1) $0 = T "_" substr($0, length(F) + 2)
      # The comments name the command and the product.
      if (index($0, "#") == 1) { gsub(f, t); gsub(F, t == "servix" ? TC : T); gsub(FC, t == "servix" ? TC : T); print; next }
      for (i = 1; i <= 5; i++) {
        p = i == 1 ? "/opt/" : i == 2 ? "/etc/" : i == 3 ? "/var/lib/" : i == 4 ? "/run/" : "/var/log/"
        out = ""; s = $0
        while ((k = index(s, p f)) > 0) {
          c = substr(s, k + length(p f), 1)
          if (c == "" || c == "/" || c == "-" || c == "," || c == "\"" || c == ".") { out = out substr(s, 1, k - 1) p t; s = substr(s, k + length(p f)) }
          else { out = out substr(s, 1, k + length(p f) - 1); s = substr(s, k + length(p f)) }
        }
        $0 = out s
      }
      print
    }' "$1" > "$1.tmp" && cat "$1.tmp" > "$1" && rm -f "$1.tmp"
}

move_to_servix() {
  # Nothing of the new name may be in the way.
  for p in /opt/servix /etc/servix /var/lib/servix /var/lib/servix-web "$NEW_STATE"; do
    [ ! -e "$p" ] || die "This server has Servix installed under its old name ($OLD_PREFIX), and $p as well. Move $p out of the way and run the update again; nothing was changed."
  done
  for u in servix servix-web; do ! id "$u" >/dev/null 2>&1 || die "This server already has a user named $u; Servix's service user of the old name (techshan) cannot take its name. Remove that user and run the update again; nothing was changed."; done
  say "Moving Servix to its new name: $OLD_PREFIX → /opt/servix, the techshan-* services → servix-*, the techshan command → servix"
  MOVED=1
  for s in $OLD_SERVICES; do svc stop "$s" >/dev/null 2>&1 || true; svc disable "$s"; rm -f "/etc/systemd/system/$s.service" "/etc/init.d/$s"; done
  [ "$INIT" != systemd ] || systemctl daemon-reload
  rename_user techshan-web servix-web /var/lib/servix-web || die "The service user techshan-web could not be renamed to servix-web."
  rename_user techshan servix /var/lib/servix || die "The service user techshan could not be renamed to servix."
  moved_folders | while read -r a b; do if [ -e "$a" ] && [ ! -L "$a" ] && [ ! -e "$b" ]; then mv "$a" "$b" || exit 1; fi; done || die "The folders could not be moved to their new names."
  for f in /etc/servix/techshan.env*; do [ -e "$f" ] && mv "$f" "/etc/servix/servix.env${f#/etc/servix/techshan.env}"; done
  rewrite_env "$ENV_FILE" techshan servix
  # The sender's name of emails, when it is the one the installer wrote.
  case $(conf MAIL_FROM) in '"TECHSHAN SERVIX <'* | '"TECHSHAN <'*) set_conf MAIL_FROM "\"Servix <$(conf MAIL_FROM | sed 's/.*<//')" ;; esac
  for f in /var/lib/servix/backups/techshan-*.dump; do [ -e "$f" ] && mv "$f" "/var/lib/servix/backups/servix-${f#/var/lib/servix/backups/techshan-}"; done
  [ ! -f /opt/servix/.source ] || sed -i 's#/techshan-linux-#/servix-linux-#' /opt/servix/.source
  rm -f /usr/local/bin/techshan /etc/logrotate.d/techshan
  pg_rename techshan servix && PG_RENAMED=1 || die "The database's user could not be renamed from techshan to servix."
  # An update started from the panel runs as a task of the old host agent, which writes its result into
  # /var/lib/techshan/tasks when it ends; the new agent removes this link once no such task runs.
  ln -s servix "$OLD_DATA"
  HERE=$APP/infrastructure/native
  # Whether it is a ready-made release was asked before the move, where nothing was yet.
  PREBUILT=0; [ ! -f "$APP/.prebuilt" ] || PREBUILT=1
  # The new command at once: an update that cannot go back (built from source) and stops later is run again with it.
  install -m 755 "$HERE/servix" /usr/local/bin/servix
}

move_back_to_techshan() {
  [ "$LEGACY_RUN" = 1 ] || return 0
  set +e
  [ "$MOVED" = 1 ] && say "Moving Servix back to its old name (techshan) for the version from before"
  if [ "$MOVED" = 1 ]; then
    for s in $NEW_SERVICES; do svc stop "$s" >/dev/null 2>&1; svc disable "$s"; rm -f "/etc/systemd/system/$s.service" "/etc/init.d/$s"; done
    [ "$INIT" != systemd ] || systemctl daemon-reload
    [ ! -L "$OLD_DATA" ] || rm -f "$OLD_DATA"
    if [ "$PG_RENAMED" = 1 ]; then pg_rename servix techshan && PG_RENAMED=0 || warn "The database's user could not be renamed back to techshan."; fi
    rename_user servix techshan "$OLD_DATA"
    rename_user servix-web techshan-web "$OLD_WEB_DATA"
    [ ! -f "$ENV_FILE" ] || rewrite_env "$ENV_FILE" servix techshan
    for f in /etc/servix/servix.env*; do [ -e "$f" ] && mv "$f" "/etc/servix/techshan.env${f#/etc/servix/servix.env}"; done
    for f in /var/lib/servix/backups/servix-*.dump; do [ -e "$f" ] && mv "$f" "/var/lib/servix/backups/techshan-${f#/var/lib/servix/backups/servix-}"; done
    [ ! -f /opt/servix/.source ] || sed -i 's#/servix-linux-#/techshan-linux-#' /opt/servix/.source
    moved_folders | while read -r a b; do if [ -e "$b" ] && [ ! -e "$a" ]; then mv "$b" "$a"; fi; done
    # Its own PostgreSQL looks for its socket where its data is.
    [ ! -f "$OLD_DATA/postgres/postgresql.conf" ] || sed -i "s#^unix_socket_directories = .*#unix_socket_directories = '$OLD_DATA/postgres'#" "$OLD_DATA/postgres/postgresql.conf"
    rm -f /usr/local/bin/servix /etc/logrotate.d/servix
  fi
  # From here on this script works on the install of the old name.
  N=techshan
  PREFIX=$OLD_PREFIX; APP=$PREFIX/app; NODE_DIR=$PREFIX/node; OLD_APP=$PREFIX/app.old; OLD_NODE=$PREFIX/node.old
  ETC=$OLD_ETC; ENV_FILE=$ETC/techshan.env; AGENT_ENV=$ETC/agent.env; WEB_ENV=$ETC/web.env
  DATA=$OLD_DATA; PG_DIR=$DATA/postgres; RUN_USER=techshan; WEB_USER=techshan-web; WEB_DATA=$OLD_WEB_DATA
  MOVED=0
}

# The files Servix's host agent wrote into the system under the old name, and what in them names it: renamed once,
# after the update went through (the version from before reads the old names). Run at every install; it finds
# nothing to do once it has run. Nothing here stops the update.
rename_system_files() {
  (
    set +e
    # What in a file names the old product: the markers the agent finds its own lines and blocks by, and the headers.
    marks() {
      [ -f "$1" ] && [ ! -L "$1" ] && grep -qE 'TECHSHAN|techshan-' "$1" 2>/dev/null || return 0
      sed -i -e 's/# added by TECHSHAN$/# added by Servix/; s/^# BEGIN TECHSHAN/# BEGIN SERVIX/; s/^# END TECHSHAN/# END SERVIX/' \
        -e 's/^#techshan-off /#servix-off /; s/^# techshan-disabled:/# servix-disabled:/; s/# techshan-auto-update /# servix-auto-update /; s/# techshan-auto-update$/# servix-auto-update/' \
        -e 's#/var/log/techshan-auto-update\.log#/var/log/servix-auto-update.log#' \
        -e 's/Managed by TECHSHAN/Managed by Servix/; s/Managed in TECHSHAN/Managed in Servix/; s/Added in TECHSHAN/Added in Servix/' \
        -e 's/^# TECHSHAN\([:(]\)/# Servix\1/; s/^# Folders shared from TECHSHAN/# Folders shared from Servix/' "$1"
    }
    # mv_glob <glob> <old part> <new part>: every file (or folder) the glob finds, renamed, and its markers.
    mv_glob() {
      for f in $1; do
        [ -e "$f" ] || continue
        to=$(dirname "$f")/$(basename "$f" | sed "s/$2/$3/")
        [ ! -e "$to" ] || continue
        mv "$f" "$to" && marks "$to"
        changed=1
      done
    }
    changed=
    mv_glob '/etc/sysctl.d/99-techshan.conf /etc/sysctl.d/90-techshan-*.conf' techshan servix
    mv_glob '/etc/sudoers.d/90-techshan' techshan servix
    mv_glob '/etc/fail2ban/jail.d/zz-techshan-*.local' techshan servix
    mv_glob '/etc/default/grub.d/zz-techshan.cfg' techshan servix
    mv_glob '/etc/systemd/resolved.conf.d/zz-techshan*.conf /etc/NetworkManager/conf.d/90-techshan-dns.conf' techshan servix
    mv_glob '/etc/netplan/90-techshan.yaml' techshan servix
    mv_glob '/etc/systemd/network/05-techshan-* /etc/systemd/network/00-techshan-port-* /etc/systemd/network/*.d/techshan-vlan-*.conf' techshan servix
    mv_glob '/etc/apt/apt.conf.d/99techshan-auto-upgrades' techshan servix
    mv_glob '/etc/systemd/system/*.timer.d/techshan.conf' techshan servix
    mv_glob '/etc/cron.d/techshan-auto-update /etc/cron.d/techshan-certbot /etc/periodic/daily/techshan-certbot' techshan servix
    mv_glob '/etc/systemd/timesyncd.conf.d/techshan.conf /etc/exports.d/techshan.exports' techshan servix
    mv_glob '/etc/apt/sources.list.d/techshan-*.sources /etc/yum.repos.d/techshan-*.repo /etc/zypp/repos.d/techshan-*.repo' techshan servix
    mv_glob '/etc/profile.d/techshan-*.sh /etc/profile.d/00-techshan-locale.sh' techshan servix
    mv_glob '/etc/wireguard/techshan-clients' techshan servix
    # Files of the system the agent changes a part of.
    for f in /etc/fstab /etc/ssh/sshd_config /etc/ssh/sshd_config.d/*.conf /etc/chrony/chrony.conf /etc/chrony.conf /etc/chrony/sources.d/*.sources \
      /etc/ntpsec/ntp.conf /etc/ntp.conf /etc/openntpd/ntpd.conf /etc/ntpd.conf /etc/crontabs/root /etc/pacman.conf /etc/resolv.conf \
      /etc/resolvconf/resolv.conf.d/head /etc/security/pwquality.conf /etc/security/faillock.conf /etc/wireguard/*.conf \
      /etc/sysconfig/network/ifcfg-* /etc/sysconfig/network/ifroute-* /etc/sysconfig/network/ifsysctl-* /etc/sysconfig/network/routes; do
      marks "$f"
    done
    for f in /etc/profile.d/servix-*.sh /etc/profile.d/00-servix-locale.sh; do
      [ -f "$f" ] && sed -i 's#/opt/techshan/#/opt/servix/#g; s#/mnt/user/appdata/techshan/#/mnt/user/appdata/servix/#g; s/__techshan_prompt/__servix_prompt/g' "$f"
    done
    # Certificate authorities this server was told to trust: renamed, then the trust store is built again.
    ca=
    for d in /usr/local/share/ca-certificates /etc/pki/ca-trust/source/anchors /etc/ca-certificates/trust-source/anchors /etc/pki/trust/anchors; do
      for f in "$d"/techshan-*.crt; do [ -e "$f" ] && mv "$f" "$d/servix-${f#"$d"/techshan-}" && ca=1; done
    done
    if [ -n "$ca" ]; then
      if have update-ca-certificates; then update-ca-certificates >/dev/null 2>&1; elif have update-ca-trust; then update-ca-trust extract >/dev/null 2>&1; fi
    fi
    # The copies kept of system files before the panel changed them.
    find /etc -xdev \( -name '*.techshan-bak' -o -name '*.techshan-orig' -o -name '*.techshan.bak' \) 2>/dev/null | while read -r f; do
      to=$(printf '%s' "$f" | sed -E 's/\.techshan([-.])(bak|orig)$/.servix\1\2/'); [ -e "$to" ] || mv "$f" "$to"
    done
    # Mounts and encrypted disks set up from the panel name their keys and passwords by the folder.
    for f in /etc/fstab /etc/crypttab; do
      [ -f "$f" ] && grep -q '/etc/techshan/' "$f" && sed -i 's#/etc/techshan/#/etc/servix/#g' "$f"
    done
    # Scheduled jobs: root's crontab runs them through the runner in Servix's folder.
    if have crontab && crontab -l 2>/dev/null | grep -q 'techshan'; then
      t=$(mktemp); crontab -l > "$t" 2>/dev/null && marks "$t" && sed -i 's#/var/lib/techshan/cron/#/var/lib/servix/cron/#g' "$t" && crontab "$t"; rm -f "$t"
    fi
    [ ! -f /var/lib/servix/cron/run ] || sed -i 's#/var/lib/techshan/cron#/var/lib/servix/cron#g; s/^# TECHSHAN scheduled-job runner/# Servix scheduled-job runner/' /var/lib/servix/cron/run
    for f in /etc/cron.d/servix-auto-update; do marks "$f"; done
    # Services made on the Services page.
    for f in /etc/systemd/system/*.service /etc/init.d/*; do
      [ -f "$f" ] && grep -q '^# Managed by TECHSHAN (My Server › Settings › Services)' "$f" 2>/dev/null && marks "$f" && changed=1
    done
    # The Orca server installed from AI › AI Agents.
    if [ -f /etc/systemd/system/techshan-orca.service ] || [ -f /etc/init.d/techshan-orca ]; then
      on=; svc_active techshan-orca && on=1
      svc stop techshan-orca >/dev/null 2>&1; svc disable techshan-orca
      for h in /root /mnt/user/appdata/techshan/home; do
        [ -d "$h/.local/share/techshan-orca" ] && [ ! -e "$h/.local/share/servix-orca" ] && mv "$h/.local/share/techshan-orca" "$h/.local/share/servix-orca"
        [ -f "$h/.local/share/servix-orca/serve.sh" ] && sed -i 's#/techshan-orca#/servix-orca#g; s/^# TECHSHAN:/# Servix:/' "$h/.local/share/servix-orca/serve.sh"
      done
      for f in /etc/systemd/system/techshan-orca.service /etc/init.d/techshan-orca; do
        [ -f "$f" ] || continue
        sed -i 's#/techshan-orca#/servix-orca#g; s/installed by TECHSHAN/installed by Servix/' "$f"
        mv "$f" "$(printf '%s' "$f" | sed 's/techshan-orca/servix-orca/')"
      done
      [ "$INIT" != systemd ] || systemctl daemon-reload
      svc enable servix-orca
      [ -z "$on" ] || svc start servix-orca >/dev/null 2>&1
      changed=
    fi
    [ -z "$changed" ] || [ "$INIT" != systemd ] || systemctl daemon-reload
    # What the AI agents' runs kept under the old name in their home folder; the folders of the AI agents on Unraid.
    for h in /root /mnt/user/appdata/techshan/home; do
      [ -d "$h/.techshan" ] && { [ -e "$h/.servix" ] && rm -rf "$h/.techshan" || mv "$h/.techshan" "$h/.servix"; }
    done
    [ -d /mnt/user/appdata/techshan ] && [ ! -e /mnt/user/appdata/servix ] && mv /mnt/user/appdata/techshan /mnt/user/appdata/servix
    [ -d /var/lib/libvirt/techshan-install ] && [ ! -e /var/lib/libvirt/servix-install ] && mv /var/lib/libvirt/techshan-install /var/lib/libvirt/servix-install
    # SELinux's label of the old database folder.
    ! have semanage || semanage fcontext -d "$OLD_DATA/postgres(/.*)?" >/dev/null 2>&1
    true
  ) || true
}
