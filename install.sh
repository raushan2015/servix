#!/bin/sh
# Author: RAUSHAN KUMAR CHAUDHARY
# Servix installer for Linux servers (Debian, Ubuntu, Fedora, RHEL family, openSUSE, Arch, Alpine).
#
#   curl -fsSL https://raw.githubusercontent.com/raushan2015/servix/main/install.sh | sudo sh
#
# From a private copy of the repository GitHub answers that line with 404. Pass a token that can read it, to
# both halves (sudo does not hand variables on by itself):
#   T=<token>; curl -fsSL -H "Authorization: Bearer $T" https://raw.githubusercontent.com/raushan2015/servix/main/install.sh | sudo SERVIX_GITHUB_TOKEN=$T sh
#
# Installs the panel natively: no Docker. It runs as system services (systemd or
# OpenRC) from /opt/servix, with its own Node.js and PostgreSQL and Redis instances
# of its own. Where a ready-made release fits the server
# it is downloaded; otherwise the panel is built from source on the server.
#
# Options (all optional; the installer asks nothing — the account and the rest are set up in the browser).
# With the one-line install pass them after `sh -s --`:  ... | sudo sh -s -- --port 8080
#   --email <address>      create the administrator's account now (otherwise the panel asks for it when first opened)
#   --password <password>  administrator's password (generated when left out)
#   --password-file <file> the same, read from the first line of a file — a password on the command line is visible
#                          to every user of the server while the installer runs
#   --name <full name>     administrator's name
#   --company <name>       name shown in the panel
#   --port <number>        port of the web panel (default 3210)
#   --url <address>        address people open the panel at, e.g. http://192.168.1.10:3210
#   --domain <name>        serve the panel over HTTPS on this domain (ports 80 and 443 must reach this server)
#   --bundle <file|url>    install this ready-made release bundle
#   --source <dir|git url> build from this source instead of downloading a release
#   --ref <branch|tag>     version to build from Git (default: main)
#   --yes                  do not ask anything; use defaults for what is not given
#
# After the install the `servix` command manages it: status, logs, update, uninstall.
set -eu
# Whatever the shell of whoever runs this hides from others by default: the program's folders are for the services to read.
umask 022

PREFIX=/opt/servix
# Versions before 1.0.314 were installed under the name techshan. Their program is updated where it is, as their own
# installer would; the setup step then moves the whole install to the name servix (infrastructure/native/setup.sh).
[ -e "$PREFIX" ] || [ ! -f /etc/techshan/techshan.env ] || [ ! -d /opt/techshan ] || PREFIX=/opt/techshan
APP=$PREFIX/app
REPO=${SERVIX_REPO:-https://github.com/raushan2015/servix.git}
# Where ready-made releases are downloaded from (a folder holding servix-linux-<arch>.tar.xz and its .sha256).
# Releases are published on GitHub Releases (override with SERVIX_DOWNLOADS).
DOWNLOADS=${SERVIX_DOWNLOADS:-https://github.com/raushan2015/servix/releases/latest/download}
# The keys Servix's releases are signed with (Ed25519 public keys, separated by spaces). A downloaded release is
# installed only when the signature of its checksum fits one of them: whoever controls the place it is downloaded
# from cannot hand this server another program. The private half is held by the release job alone
# (RELEASE_SIGNING_KEY, scripts/build-release.sh). A new key is added here one release before it is used.
RELEASE_KEYS='MCowBQYDK2VwAyEAfYI6Noe4hpuvU3n0J+hZRyD0eWThbScOuguo78dTw1k='

# >>> ui — a copy of infrastructure/native/ui.sh (this file runs before anything is unpacked; change it there) >>>
ui_init() {
  UI=plain
  if [ -t 1 ] && [ -z "${NO_COLOR:-}" ] && [ -z "${SERVIX_PLAIN:-}" ]; then
    case ${TERM:-dumb} in
      dumb | linux | vt[0-9]*) ;;
      *) case ${LC_ALL:-${LC_CTYPE:-${LANG:-}}} in *[Uu][Tt][Ff]-8* | *[Uu][Tt][Ff]8*) UI=fancy ;; esac ;;
    esac
  fi
  ESC=$(printf '\033')
  C_OFF="$ESC[0m"; C_BOLD="$ESC[1m"
  # The platform's colours (packages/ui/src/styles.css): exact where the terminal says it can, else the nearest of 256.
  UI_RGB=
  case ${COLORTERM:-} in truecolor | 24bit) UI_RGB=1 ;; esac
  if [ -n "$UI_RGB" ]; then
    C_BRAND="$ESC[38;2;47;132;252m"; C_CYAN="$ESC[38;2;79;191;253m"; C_GREEN="$ESC[38;2;23;230;127m"
    C_AMBER="$ESC[38;2;249;178;80m"; C_RED="$ESC[38;2;240;67;90m"; C_DIM="$ESC[38;2;110;130;160m"
  else
    C_BRAND="$ESC[38;5;33m"; C_CYAN="$ESC[38;5;75m"; C_GREEN="$ESC[38;5;42m"
    C_AMBER="$ESC[38;5;215m"; C_RED="$ESC[38;5;203m"; C_DIM="$ESC[38;5;67m"
  fi
}

# Columns of the terminal — also when the script itself arrives through a pipe (curl … | sudo sh). stty ignores
# SIGTTOU and SIGTTIN: sudo-rs (Ubuntu 26.04) runs a piped script in the background of a terminal of its own, and the
# Rust stty there changes the terminal's settings even to tell its size, which stops a background process — the
# installer froze before its logo.
ui_cols() {
  c=$( (trap '' TTOU TTIN; stty size < /dev/tty) 2>/dev/null | awk '{ print $2 }')
  case ${c:-} in '' | *[!0-9]* | 0) c=${COLUMNS:-80} ;; esac
  echo "$c"
}

# The step a line is about, as a picture. Every one of these is two columns wide in any terminal.
ui_icon() {
  case $1 in
    "A new version"*) echo 🚀 ;;
    Downloading*) echo 📥 ;;
    Unpacking* | Copying*) echo 📦 ;;
    Moving*) echo 🚚 ;;
    "Installing system packages"*) echo 🧩 ;;
    Building* | "Installing dependencies"*) echo 🔨 ;;
    Installing*) echo 🔧 ;;
    Keeping* | Writing*) echo 📝 ;;
    "Preparing the database"*) echo 💾 ;;
    Updating*) echo 🔄 ;;
    Registering*) echo 🔌 ;;
    Starting*) echo ⚡ ;;
    Creating*) echo 👤 ;;
    Firewall*) echo 🧱 ;;
    HTTPS*) echo 🔒 ;;
    *) echo 🔹 ;;
  esac
}

# Versions, addresses and paths of a line stand out.
ui_paint() { printf '%s' "$1" | sed -E "s#(https?://[^ ]+|/[A-Za-z0-9_.-]+(/[A-Za-z0-9_.-]+)+|v[0-9]+\.[0-9]+\.[0-9]+)#${C_CYAN}\1${C_OFF}#g"; }

# How far the whole install has come, 0–100, and where the step running now ends: each step's line shows it, and
# under a step that takes a while a bar moves on towards the step's end. Off until ui_progress is first called;
# exported, so install.sh hands it on to setup.sh.
ui_progress() { UI_PCT=$1; UI_PCT_TO=${2:-$1}; UI_PCT_ON=1; export UI_PCT UI_PCT_TO UI_PCT_ON; }
# The bar: $1 = percent, $2 = cells.
ui_bar() {
  b_on=$(($1 * $2 / 100)); [ "$b_on" -le "$2" ] || b_on=$2
  printf '%s%s%s%s %s%3d%%%s' "$C_BRAND" "$(printf '%*s' "$b_on" '' | sed 's/ /━/g')" "$C_DIM" "$(printf '%*s' $(($2 - b_on)) '' | sed 's/ /─/g')" "$C_OFF$C_BOLD" "$1" "$C_OFF"
}

say() {
  if [ "$UI" = fancy ] && [ -n "${UI_PCT_ON:-}" ]; then
    printf ' %s  %s  %s==>%s %s\n' "$(ui_icon "$*")" "$(ui_bar "$UI_PCT" "$([ "$(ui_cols)" -ge 70 ] && echo 12 || echo 6)")" "$C_BOLD$C_BRAND" "$C_OFF" "$(ui_paint "$*")"
  elif [ "$UI" = fancy ]; then printf ' %s  %s==>%s %s\n' "$(ui_icon "$*")" "$C_BOLD$C_BRAND" "$C_OFF" "$(ui_paint "$*")"
  elif [ -n "${UI_PCT_ON:-}" ]; then printf '\033[1;34m==>\033[0m [%3d%%] %s\n' "$UI_PCT" "$*"
  else printf '\033[1;34m==>\033[0m %s\n' "$*"; fi
}
warn() {
  if [ "$UI" = fancy ]; then printf ' ❗  %sNote:%s %s\n' "$C_BOLD$C_AMBER" "$C_OFF" "$*"
  else printf '\033[1;33mNote:\033[0m %s\n' "$*"; fi
}
die() {
  if [ "${UI:-plain}" = fancy ] && [ -t 2 ]; then printf ' ❌  %sError:%s %s\n' "$C_BOLD$C_RED" "$C_OFF" "$*" >&2
  else printf '\033[1;31mError:\033[0m %s\n' "$*" >&2; fi
  exit 1
}

banner() {
  [ "$UI" = fancy ] || return 0
  cols=$(ui_cols)
  [ "$cols" -ge 6 ] || return 0
  echo
  if [ "$cols" -ge 50 ]; then
    ui_logo "$cols"
    printf '%*s%sby%s %sTECHSHAN%s\n' $(((cols - 11) / 2)) '' "$C_DIM" "$C_OFF" "$C_BOLD" "$C_OFF"
  elif [ "$cols" -ge 18 ]; then
    printf '%*s%sSERVIX%s %sby%s %sTECHSHAN%s\n' $(((cols - 18) / 2)) '' "$C_BOLD$C_BRAND" "$C_OFF" "$C_DIM" "$C_OFF" "$C_BOLD" "$C_OFF"
  else
    printf '%*s%sSERVIX%s\n' $(((cols - 6) / 2)) '' "$C_BOLD$C_BRAND" "$C_OFF"
  fi
  author="RAUSHAN KUMAR CHAUDHARY"
  credit="Developed by $author"
  if [ "$cols" -ge "${#credit}" ]; then
    ui_credit_line "$cols" "$credit"
  elif [ "$cols" -ge "${#author}" ]; then
    ui_credit_line "$cols" 'Developed by'
    ui_credit_line "$cols" "$author"
  fi
  echo
}

ui_credit_line() {
  printf '%*s%s%s%s\n' $((($1 - ${#2}) / 2)) '' "$C_DIM" "$2" "$C_OFF"
}

# The same Servix icon as web and mobile, sampled into 44 × 40 pixels for offline installs.
# Each terminal cell holds two pixels. A dot is transparent and # draws the wordmark.
ui_logo() {
  awk -v rgb="$UI_RGB" -v pad=$((($1 - 46) / 2)) '
    function col(c, x, n,   f, k) {
      if (c != "#") return rgb ? "2;" T[c] : "5;" X[c]
      f = n > 1 ? (x - 1) / (n - 1) : 0
      if (!rgb) return "5;" band[int(f * 5.999) + 1]
      if (f <= 0.55) { k = f / 0.55; return sprintf("2;%d;%d;%d", 63 - 16 * k, 195 - 54 * k, 255 - 4 * k) }
      k = (f - 0.55) / 0.45
      return sprintf("2;%d;%d;%d", 47 - 10 * k, 141 - 42 * k, 251 - 16 * k)
    }
    BEGIN {
      T["N"] = "4;18;39"; X["N"] = 233
      T["D"] = "4;36;80"; X["D"] = 17
      T["V"] = "0;57;119"; X["V"] = 24
      T["L"] = "0;82;162"; X["L"] = 25
      T["B"] = "0;61;222"; X["B"] = 20
      T["I"] = "0;89;251"; X["I"] = 27
      T["R"] = "0;123;255"; X["R"] = 33
      T["A"] = "0;155;255"; X["A"] = 39
      T["C"] = "0;187;255"; X["C"] = 39
      T["T"] = "0;223;255"; X["T"] = 45
      T["Y"] = "20;248;255"; X["Y"] = 51
      T["W"] = "166;255;255"; X["W"] = 159
      split("81 39 39 33 33 27", band, " ")
    }
    { row[NR] = $0; if (length($0) > w) w = length($0) }
    END {
      for (y = 1; y <= NR; y += 2) {
        top = row[y]; bot = row[y + 1]; n = length(top); line = ""; last = ""
        for (i = pad + int((w - n) / 2); i > 0; i--) line = line " "
        for (x = 1; x <= n; x++) {
          t = substr(top, x, 1); b = substr(bot, x, 1)
          if (t == "." && b == ".") { want = ""; ch = " " }
          else if (b == ".") { want = "38;" col(t, x, n); ch = "▀" }
          else if (t == ".") { want = "38;" col(b, x, n); ch = "▄" }
          else if (t == b) { want = "38;" col(t, x, n); ch = "█" }
          else { want = "38;" col(t, x, n) ";48;" col(b, x, n); ch = "▀" }
          if (want != last) { line = line "\033[0m" (want == "" ? "" : "\033[" want "m"); last = want }
          line = line ch
        }
        print line "\033[0m"
      }
    }' <<'ART'
............................................
....................YYTTY...................
...................YTCCAAT..................
.................YTCCAARRRAC................
...............YTCCA.....RRRAC..............
.............YTCCA...YYYYY.IRIAC............
...........YYTCC....YTV.VCT..IIIAC..........
.........YYTCC....YYT.....AC...IIIAC........
........YTTCA...YTAL...YY.LAAC..IIIIA.......
......YTTCC...YTCA.....YY....R....IIIRA.....
....YYTTC.....CL...RACTCYYYYCI......IIIA....
....YTC.......RB.YTAR.R.TY...B........IIA...
...YTC........YYYTCARRII.C............IIR...
...TCA.....WYYYYTTCCCCRIBB............IBR...
...TCA...WYYYYYYYYCVDLLLLLBBL.........IBI...
...CAR..WYYYYYYTLNDLLLLLLVVVLVVV......IBI...
...CRR.WYYYYYCNNDDDAVLVVDDDDVLVVVL....BBB...
...ARR.YYYYYYNNNDVVVVLVVVDDVAYTCLDL.CYTCC...
...ARI.YYYTTYLNNDDDDVLVDDDDDAYTYYCLBRIBRCWW.
...AII.YTTTTTTTCCLDDNDDDDDDDVVVVVVV...LVV.CY
...RII..TTTCCCCCAACAALLLLVVDVVVNDDL...BLL.YY
...RII...TCCCCAAAAARRAALDNNDDVVVVVL...LLLCWY
...RII...DACCAAAARRRRRRRALDDCYTTCLV...WWYWY.
...RBB.AILDNVLACARRRRIIIIAVDATTTTAV...YYTT..
...IBCC..LVDNNNNLAARIIIIIIADDDDDDDV..WYTT...
...TTR...ALLVDDNNNNVLAIIIIANVVVDDDCWW.VVV...
..WCLL....LVVVVVDDNLNNAIIIANDDVLTYC...BBB...
.WCBBB...LLDVDVVVVVLNVRIIIANAYCYCLV...ARA...
WW.III...LLLVVVVDDDLAAIIIILVCYYYYCV...CAC...
WW.RIIR..LLVVDVVCCCAIIIIRANNDLLVVDV..CCCT...
YWWWCCAACCAWWWWYARIIRRRAANNNNNNDDDLCCCTT....
..WWWWWWWWWCARRIIRRRAAANNNNDDDNNVAACTT......
........RRIIIIIIRACALNNNNDDDDDVAACTT........
..........RRRRACCLDDDVDDDDDDLAACTT..........
............CALVB.VLVLLLLLACCCTT............
..............IRRAT.IAAATTCTTT..............
................CTTYYYYYYYYY................
..................YYYYYYYY..................
....................YYYY....................
............................................
..............................................
..............................................
######..######..#####...##..##..######..##..##
######..######..######..##..##..######..##..##
##......##......##..##..##..##....##.....####.
######..#####...#####...##..##....##......##..
######..#####...#####...##..##....##......##..
....##..##......##.##....####.....##.....####.
######..######..##..##...####...######..##..##
######..######..##..##....##....######..##..##
..............................................
##############################################
ART
}

# The closing lines, in a frame when the terminal is wide enough for it. Each argument is "icon|Label|text".
ui_box() {
  if [ "$UI" != fancy ]; then
    for l in "$@"; do t=${l#*|}; printf '  %-10s %s\n' "${t%%|*}" "${t#*|}"; done
    return 0
  fi
  wide=0
  for l in "$@"; do t=${l#*|}; n=$(printf '%s' "${t#*|}" | wc -m); [ "$n" -le "$wide" ] || wide=$n; done
  inner=$((wide + 18))
  frame=1; [ $((inner + 3)) -le "$(ui_cols)" ] || frame=
  rule=$(printf '%*s' "$inner" '' | sed 's/ /─/g')
  [ -z "$frame" ] || printf ' %s╭%s╮%s\n' "$C_DIM" "$rule" "$C_OFF"
  for l in "$@"; do
    icon=${l%%|*}; t=${l#*|}; label=${t%%|*}; text=${t#*|}
    n=$(printf '%s' "$text" | wc -m)
    case $label in Open: | Manage: | "Sign in:") shown="$C_CYAN$text$C_OFF" ;; *) shown=$text ;; esac
    if [ -n "$frame" ]; then printf ' %s│%s  %s  %s%-10s%s %s%*s %s│%s\n' "$C_DIM" "$C_OFF" "$icon" "$C_DIM" "$label" "$C_OFF" "$shown" $((wide - n)) '' "$C_DIM" "$C_OFF"
    else printf ' %s  %s%-10s%s %s\n' "$icon" "$C_DIM" "$label" "$C_OFF" "$shown"; fi
  done
  [ -z "$frame" ] || printf ' %s╰%s╯%s\n' "$C_DIM" "$rule" "$C_OFF"
}

# A step that takes a while and has nothing of its own to show: its output goes to a log, and under the step's
# line a spinner, the time it has taken and the line it last wrote ("Setting up postgresql-18 …") say it is
# working. When it fails, the end of its log is shown. $1 = log file to keep, or - for none; the rest = the command.
# In plain mode (a pipe, a log file) nothing is drawn.
ui_run() {
  ui_log=$1; ui_tmp=; shift
  [ "$ui_log" != - ] || { ui_log=$(mktemp "${TMPDIR:-/tmp}/servix.XXXXXX"); ui_tmp=1; }
  ui_pid=
  if [ "${UI:-plain}" = fancy ] && [ -t 2 ]; then ui_spin "$ui_log" "$$" & ui_pid=$!; fi
  ui_rc=0
  ("$@") > "$ui_log" 2>&1 || ui_rc=$?
  if [ -n "$ui_pid" ]; then kill "$ui_pid" 2>/dev/null || true; wait "$ui_pid" 2>/dev/null || true; printf '\r%s[K' "$ESC" >&2; fi
  [ "$ui_rc" = 0 ] || tail -n 25 "$ui_log" >&2
  [ -z "$ui_tmp" ] || rm -f "$ui_log"
  return "$ui_rc"
}
# The line ui_run draws, redrawn five times a second until it is stopped or the script ($2) has gone.
# With the progress on, the line carries the bar too: from where the step began towards where it ends, ever slower
# (half the way after 40 seconds), so it never stands still and never claims the step is done.
ui_spin() {
  s_start=$(date +%s); s_i=0; s_cols=$(ui_cols); s_cells=0
  if [ -n "${UI_PCT_ON:-}" ]; then s_cells=16; [ "$s_cols" -ge 70 ] || s_cells=8; fi
  s_w=$((s_cols - 14 - (s_cells ? s_cells + 7 : 0))); [ "$s_w" -ge 10 ] || s_w=10
  while kill -0 "$2" 2>/dev/null; do
    case $((s_i % 10)) in 0) f=⠋ ;; 1) f=⠙ ;; 2) f=⠹ ;; 3) f=⠸ ;; 4) f=⠼ ;; 5) f=⠴ ;; 6) f=⠦ ;; 7) f=⠧ ;; 8) f=⠇ ;; *) f=⠏ ;; esac
    t=$(($(date +%s) - s_start))
    l=$(tail -c 4000 "$1" 2>/dev/null | tr '\r' '\n' | sed "s/$ESC\[[0-9;?]*[A-Za-z]//g" | awk 'NF { l = $0 } END { print l }' | tr -d '\000-\037' | sed 's/^ *//' | cut -c "1-$s_w")
    s_bar=; [ "$s_cells" = 0 ] || s_bar="$(ui_bar $((UI_PCT + (UI_PCT_TO - UI_PCT) * t / (t + 40))) "$s_cells")  "
    printf '\r%s[K    %s%s%s %s%d:%02d%s  %s%s' "$ESC" "$C_BRAND" "$f" "$C_OFF" "$C_DIM" $((t / 60)) $((t % 60)) "$C_OFF" "$s_bar" "$l" >&2
    s_i=$((s_i + 1)); sleep 0.2
  done
  printf '\r%s[K' "$ESC" >&2
}
# <<< ui <<<
ui_init
have() { command -v "$1" >/dev/null 2>&1; }

pkg_install() {
  have apt-get || have dnf || have yum || have zypper || have pacman || have apk || die "No supported package manager found (apt, dnf, yum, zypper, pacman or apk)."
  ui_run - pkg_install_now "$@"
}
pkg_install_now() {
  # DPkg::Lock::Timeout: a server that has just started is often busy with its automatic updates; apt waits for them.
  if have apt-get; then DEBIAN_FRONTEND=noninteractive apt-get -o DPkg::Lock::Timeout=600 update -q && DEBIAN_FRONTEND=noninteractive NEEDRESTART_SUSPEND=1 apt-get -o DPkg::Lock::Timeout=600 install -y -q --no-install-recommends "$@"
  elif have dnf; then dnf install -y "$@"
  elif have yum; then yum install -y "$@"
  elif have zypper; then zypper --non-interactive install "$@"
  elif have pacman; then pacman -Sy --noconfirm --needed "$@"
  else apk add --no-cache "$@"; fi
}
need() { # install the named commands that are missing
  missing=
  for c in "$@"; do
    have "$c" && continue
    # The package is named after the command, except xz on Debian and Ubuntu.
    if [ "$c" = xz ] && have apt-get; then c=xz-utils; fi
    missing="$missing $c"
  done
  [ -z "$missing" ] && return
  say "Installing$missing"
  # shellcheck disable=SC2086
  pkg_install $missing ca-certificates || die "Could not install$missing with this server's package manager."
}

arch() { case $(uname -m) in x86_64 | amd64) echo x64 ;; aarch64 | arm64) echo arm64 ;; *) echo other ;; esac; }
# This server's glibc version; empty on musl (Alpine) and anything else.
glibc() { getconf GNU_LIBC_VERSION 2>/dev/null | sed -n 's/^glibc //p'; }
newer_or_same() { [ "$(printf '%s\n%s\n' "$1" "$2" | sort -V | tail -n 1)" = "$1" ]; }

# A release file of a private repository: through GitHub's API, with the token. $1 = file name, $2 = where to
# write it, $3 = extra curl options. Returns 1 when the newest release does not carry it.
github_release_file() {
  repo=$(printf '%s' "$REPO" | sed -n 's#^https://github.com/\([^/]*/[^/]*\)$#\1#p' | sed 's/\.git$//')
  [ -n "$repo" ] || return 1
  [ -n "${RELEASE_JSON:-}" ] || RELEASE_JSON=$(curl -fsSL -H "Authorization: Bearer $SERVIX_GITHUB_TOKEN" -H 'Accept: application/vnd.github+json' "https://api.github.com/repos/$repo/releases/latest" 2>/dev/null) || return 1
  # Each file of the release is listed with its "url" (…/releases/assets/<id>) some lines before its "name".
  id=$(printf '%s\n' "$RELEASE_JSON" | awk -v n="$1" '/"url": *"[^"]*\/releases\/assets\/[0-9]+"/ { u = $0; sub(/.*\/assets\//, "", u); sub(/".*/, "", u) } index($0, "\"name\": \"" n "\"") { print u; exit }')
  [ -n "$id" ] || return 1
  # shellcheck disable=SC2086
  curl -fL $3 -H "Authorization: Bearer $SERVIX_GITHUB_TOKEN" -H 'Accept: application/octet-stream' "https://api.github.com/repos/$repo/releases/assets/$id" -o "$2"
}
# $1 = address, $2 = where to write it, $3 = extra curl options.
download() {
  case $1 in
    https://github.com/*/releases/latest/download/*) if [ -n "${SERVIX_GITHUB_TOKEN:-}" ]; then github_release_file "${1##*/}" "$2" "$3"; return; fi ;;
  esac
  # shellcheck disable=SC2086
  curl -fL $3 "$1" -o "$2"
}

# What an install or update that was cut short left beside the program: half a download, an unpacked copy.
# (The program folder itself is replaced whole by every update, so no file of an older version stays in it.)
sweep_leftovers() {
  [ -d "$PREFIX" ] || return 0
  find "$PREFIX" -maxdepth 1 -type d \( -name '.bundle.??????' -o -name '.source.??????' \) -exec rm -rf {} + 2>/dev/null || true
  # The program of the version before: kept until the new one answers. Never removed while it is the only one.
  [ ! -d "$APP" ] || rm -rf "$PREFIX/app.old" "$PREFIX/node.old"
}

# Is $2 (base64) the signature of the file $1, made with one of Servix's release keys?
signed_by_servix() {
  openssl base64 -d -A -in "$2" -out "$2.bin" 2>/dev/null || return 1
  for key in $RELEASE_KEYS; do
    printf -- '-----BEGIN PUBLIC KEY-----\n%s\n-----END PUBLIC KEY-----\n' "$key" > "$2.pem"
    if openssl pkeyutl -verify -pubin -inkey "$2.pem" -rawin -in "$1" -sigfile "$2.bin" >/dev/null 2>&1; then return 0; fi
  done
  return 1
}

# Put a ready-made release in place. $1 = file or URL. Returns 1 when it does not fit this server.
install_bundle() {
  from=$1
  need tar xz
  sweep_leftovers
  tmp=$(mktemp -d "$PREFIX/.bundle.XXXXXX")
  if [ -f "$from" ]; then
    file=$from
  else
    need curl openssl
    # The signature is checked with OpenSSL 3. A system that still has an older one is older than the ready-made
    # release runs on anyway (glibc 2.34): it builds from source.
    case $(openssl version 2>/dev/null) in "OpenSSL "[3-9]* | "OpenSSL "[1-9][0-9]*) ;; *) rm -rf "$tmp"; say "The ready-made release does not fit this server (it needs OpenSSL 3 to check the release's signature)."; return 1 ;; esac
    file=$tmp/bundle.tar.xz
    ui_progress 2 20
    # Said before the checksum and its signature are fetched: nothing on the screen for a few seconds looks like a hang.
    say "Downloading Servix"
    download "$from.sha256" "$tmp/sum" -sS 2>/dev/null || { rm -rf "$tmp"; return 1; }
    # First the signature of the checksum, then the checksum of the download: nothing unsigned is unpacked.
    download "$from.sha256.sig" "$tmp/sum.sig" -sS 2>/dev/null || { rm -rf "$tmp"; die "This release carries no signature ($from.sha256.sig is missing), so it is not installed. Nothing was changed."; }
    signed_by_servix "$tmp/sum" "$tmp/sum.sig" || { rm -rf "$tmp"; die "The signature of this release does not fit Servix's key: what $from offers was not made by Servix, or was changed on the way. It is not installed; nothing was changed."; }
    # curl draws its bar on the terminal itself; in the look of the rest, it is drawn in the brand's blue.
    [ "$UI" != fancy ] || printf '%s' "$C_BRAND" >&2
    download "$from" "$file" --progress-bar || { [ "$UI" != fancy ] || printf '%s' "$C_OFF" >&2; rm -rf "$tmp"; return 1; }
    [ "$UI" != fancy ] || printf '%s' "$C_OFF" >&2
    [ "$(awk '{ print $1; exit }' "$tmp/sum")" = "$(sha256sum "$file" | awk '{ print $1 }')" ] || { rm -rf "$tmp"; die "The download is damaged (checksum mismatch). Run the installer again."; }
  fi
  ui_progress 20 26
  say "Unpacking"
  ui_run - tar -xJf "$file" -C "$tmp" || { rm -rf "$tmp"; die "The release bundle could not be unpacked."; }
  info=$tmp/app/.prebuilt
  [ -f "$info" ] || { rm -rf "$tmp"; die "$from is not a Servix release bundle."; }
  want_arch=$(sed -n 's/^arch=//p' "$info"); want_glibc=$(sed -n 's/^glibc=//p' "$info"); got=$(glibc)
  if [ "$want_arch" != "$(arch)" ] || [ -z "$got" ] || ! newer_or_same "$got" "$want_glibc"; then
    rm -rf "$tmp"
    say "The ready-made release does not fit this server ($(arch), ${got:+glibc }${got:-not glibc}; it needs $want_arch, glibc $want_glibc+)."
    return 1
  fi
  # A release that was signed once stays signed: an old one, offered again as the newest, must not take the place
  # of a newer one (its database is already that of the newer version). A file the administrator names is their choice.
  have_version=$(cat "$APP/VERSION" 2>/dev/null || true); new_version=$(sed -n 's/^version=//p' "$info")
  if [ ! -f "$from" ] && [ -n "$have_version" ] && [ -n "$new_version" ] && [ "$new_version" != "$have_version" ] && newer_or_same "$have_version" "$new_version"; then
    rm -rf "$tmp"
    die "This server has $have_version; the release offered is $new_version, which is older. Nothing was changed."
  fi
  rm -rf "$PREFIX/app.old" "$PREFIX/node.old"
  # The version in place is kept beside the new one: the setup step removes it once the new one answers, and puts
  # it back by itself when the new one does not (infrastructure/native/setup.sh, "the way back").
  [ ! -d "$APP" ] || mv "$APP" "$PREFIX/app.old"
  mv "$tmp/app" "$APP"
  rm -rf "$tmp"
  printf 'bundle\n%s\n' "$from" > "$PREFIX/.source"
}

# Put the source in place to be built here. $1 = folder or Git address, $2 = branch or tag.
install_source() {
  src=$1; ref=$2
  if [ -d "$src" ]; then
    [ -f "$src/infrastructure/native/setup.sh" ] || die "$src is not a Servix source folder."
    [ "$(cd "$src" && pwd)" != "$APP" ] || return 0
    need tar
    ui_progress 2 5
    say "Copying the source from $src"
    version=$(cd "$src" && git describe --tags --abbrev=0 --match 'v[0-9]*' 2>/dev/null || cat "$src/VERSION" 2>/dev/null || echo "")
    rm -rf "$APP/.prebuilt"
    mkdir -p "$APP"
    # Build results and dependencies are made again on this machine; secrets never travel.
    (cd "$src" && tar -cf - --exclude=./.git --exclude=node_modules --exclude=.next --exclude=dist --exclude=.turbo --exclude=.pnpm-store --exclude=./.env --exclude=./test-results --exclude=./dist-release --exclude='*.tsbuildinfo' --exclude=./docs .) | (cd "$APP" && tar -xf -)
    [ -z "$version" ] || printf '%s\n' "$version" > "$APP/VERSION"
    printf '%s\n' "$src" > "$PREFIX/.source"
    return 0
  fi
  need git
  sweep_leftovers
  url=$src
  if [ -n "${SERVIX_GITHUB_TOKEN:-}" ]; then url=$(printf '%s' "$src" | sed "s#^https://github.com/#https://x-access-token:${SERVIX_GITHUB_TOKEN}@github.com/#"); fi
  # After the first build the copy belongs to the service user; git refuses another user's copy unless told it is meant.
  repo() { git -c safe.directory="$APP" -C "$APP" "$@"; }
  ui_progress 2 8
  if [ -d "$APP/.git" ]; then
    say "Updating the source ($ref)"
    # The address with the token is given to this one command and never written into the copy's settings.
    GIT_TERMINAL_PROMPT=0 repo fetch -q --tags --force "$url" "$ref" || die "The new version could not be downloaded from $src; the installed one is unchanged. For a private repository: sudo SERVIX_GITHUB_TOKEN=<token> servix update"
    repo checkout -q --force FETCH_HEAD
  else
    say "Downloading the source ($ref)"
    # Next to the installed program, which is replaced only once the download is complete: a wrong token or a
    # lost connection must leave a running install as it was.
    new=$(mktemp -d "$PREFIX/.source.XXXXXX")
    GIT_TERMINAL_PROMPT=0 git clone -q --branch "$ref" "$url" "$new/app" || { rm -rf "$new"; die "The source could not be downloaded from $src. For a private repository give the installer a token that can read it: ... | sudo SERVIX_GITHUB_TOKEN=<token> sh"; }
    rm -rf "$PREFIX/app.old"
    [ ! -d "$APP" ] || mv "$APP" "$PREFIX/app.old"
    mv "$new/app" "$APP"
    rm -rf "$new" "$PREFIX/app.old"
  fi
  # The token is not kept on the server; `servix update` takes it again through the same variable.
  repo remote set-url origin "$src"
  version=$(repo describe --tags --abbrev=0 --match 'v[0-9]*' 2>/dev/null || true)
  [ -z "$version" ] || printf '%s\n' "$version" > "$APP/VERSION"
  printf '%s\n%s\n' "$src" "$ref" > "$PREFIX/.source"
}

# Everything runs from here, called on the last line: a download cut off halfway runs nothing.
main() {
  [ "$(id -u)" = 0 ] || die "Run this installer as root, e.g.: curl -fsSL <address> | sudo sh"
  [ "$(uname -s)" = Linux ] || die "Servix installs on Linux only."

  SOURCE=; BUNDLE=; REF=main; ARGS=
  while [ $# -gt 0 ]; do
    case $1 in
      --source) [ $# -ge 2 ] || die "--source needs a value"; SOURCE=$2; shift 2 ;;
      --bundle) [ $# -ge 2 ] || die "--bundle needs a value"; BUNDLE=$2; shift 2 ;;
      --ref) [ $# -ge 2 ] || die "--ref needs a value"; REF=$2; shift 2 ;;
      -h | --help)
        # The options are listed at the top of this file; piped from the web there is no file to read them from.
        if [ -f "$0" ] && grep -q '^# Servix installer' "$0" 2>/dev/null; then sed -n '2,/^set -eu/p' "$0" | sed '$d; s/^# \{0,1\}//'
        else echo "Options: --email --password --name --company --port --url --domain --bundle --source --ref --yes (described at the top of install.sh and in the README)."; fi
        exit 0 ;;
      # Kept for the setup step, quoted so values with spaces survive.
      *) ARGS="$ARGS '$(printf '%s' "$1" | sed "s/'/'\\\\''/g")'"; shift ;;
    esac
  done
  # The logo, unless `servix update` already showed it. Then what it found out, if it did.
  [ -n "${SERVIX_BANNER:-}" ] || banner
  [ -z "${SERVIX_UPDATE_TO:-}" ] || say "A new version is available: ${SERVIX_UPDATE_FROM:-} → $SERVIX_UPDATE_TO"
  mkdir -p "$PREFIX"

  # Run from inside a copy of the source: build that copy. Piped from the web, $0 is the shell and says
  # nothing about where the script is — the folder the command was typed in must not be taken for the source.
  here=
  case $0 in install.sh | */install.sh) [ ! -f "$0" ] || here=$(cd "$(dirname "$0")" 2>/dev/null && pwd || echo "") ;; esac
  if [ -z "$SOURCE" ] && [ -z "$BUNDLE" ] && [ -n "$here" ] && [ -f "$here/infrastructure/native/setup.sh" ] && [ "$here" != "$APP" ]; then SOURCE=$here; fi

  if [ -n "$SOURCE" ]; then
    install_source "$SOURCE" "$REF"
  elif [ -n "$BUNDLE" ]; then
    install_bundle "$BUNDLE" || die "That release bundle could not be downloaded or does not fit this server; nothing was changed. (A private repository needs SERVIX_GITHUB_TOKEN; leave --bundle out to build from source.)"
  elif ! install_bundle "$DOWNLOADS/servix-linux-$(arch).tar.xz"; then
    [ -n "$REPO" ] || die "There is no Servix download for this server yet. Nothing was changed."
    say "Building from source instead (needs about 3 GB of memory and a few minutes)"
    install_source "$REPO" "$REF"
  fi

  eval "set -- $ARGS"
  exec sh "$APP/infrastructure/native/setup.sh" install "$@"
}

main "$@"
