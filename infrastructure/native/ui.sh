# Author: RAUSHAN KUMAR CHAUDHARY
# How the installer and the `servix` command look in a terminal: the logo, an icon per step, colours and
# the closing box. Sourced by setup.sh and by the servix command; install.sh carries the same lines between
# its "ui" marks, because it runs before anything is unpacked (scripts/build-release.sh checks they match).
#
# The look is only used where it shows properly — a terminal that speaks UTF-8 and colours. A pipe, a log
# file, a serial console, NO_COLOR or SERVIX_PLAIN=1 get the plain lines.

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
