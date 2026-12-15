// Author: RAUSHAN KUMAR CHAUDHARY
import { defineCliTool } from '../cli-types.js';

/** Where Servix keeps the Orca it installed. An Orca that lives anywhere else is the person's own and is left alone. */
const DIR = '$HOME/.local/share/servix-orca';
const SERVICE_NAME = 'servix-orca';
/** The port Orca's own documentation names for a server behind a firewall or a service. */
const PORT = 6768;

/** The libraries Orca's program (Electron) is linked against and the screen it draws on where there is none, as each package manager names them. A server without a desktop has neither. */
const LIBRARIES = `if command -v apt-get >/dev/null 2>&1; then
  export DEBIAN_FRONTEND=noninteractive
  apt-get update -qq || true
  apt-get install -y -qq --no-install-recommends xvfb xauth libgtk-3-0 libnss3 libgbm1 libxss1 libcups2 libxkbcommon0 libatk-bridge2.0-0 libatspi2.0-0 libxcomposite1 libxdamage1 libxrandr2 || true
  # Named libasound2t64 since Debian 13 and Ubuntu 24.04.
  apt-get install -y -qq --no-install-recommends libasound2t64 2>/dev/null || apt-get install -y -qq --no-install-recommends libasound2 || true
elif command -v dnf >/dev/null 2>&1; then dnf install -y xorg-x11-server-Xvfb xorg-x11-xauth gtk3 nss alsa-lib mesa-libgbm libXScrnSaver cups-libs libxkbcommon at-spi2-atk libXcomposite libXdamage libXrandr || true
elif command -v yum >/dev/null 2>&1; then yum install -y xorg-x11-server-Xvfb xorg-x11-xauth gtk3 nss alsa-lib mesa-libgbm libXScrnSaver cups-libs libxkbcommon at-spi2-atk libXcomposite libXdamage libXrandr || true
elif command -v zypper >/dev/null 2>&1; then zypper --non-interactive install xorg-x11-server-Xvfb xauth libgtk-3-0 mozilla-nss libasound2 libgbm1 libXss1 libcups2 libxkbcommon0 libatk-bridge-2_0-0 libatspi0 libXcomposite1 libXdamage1 libXrandr2 || true
elif command -v pacman >/dev/null 2>&1; then pacman -S --noconfirm --needed xorg-server-xvfb xorg-xauth gtk3 nss alsa-lib mesa libxss libcups libxkbcommon at-spi2-core || true
fi`;

/**
 * What the service runs. Orca's server draws on a screen even when nobody looks (it is a desktop program), so it
 * gets one that exists in memory only. The address it tells the app to connect to is this server's own on Tailscale
 * when it has one, else on its network — or whatever the person wrote into the file "address". What it prints holds
 * the link a device pairs with, so the file it goes to is root's alone.
 */
const SERVE = `#!/bin/sh
# Servix: the server of Orca (AI › AI Agents). Written at every install and update.
export HOME="$HOME"
export PATH="$PATH"
dir="$dir"
address=\\$(cat "\\$dir/address" 2>/dev/null | head -n 1)
[ -n "\\$address" ] || address=\\$(tailscale ip -4 2>/dev/null | head -n 1)
[ -n "\\$address" ] || address=\\$(ip -4 route get 1.1.1.1 2>/dev/null | sed -n 's/.* src \\\\([0-9.]*\\\\).*/\\\\1/p' | head -n 1)
[ -n "\\$address" ] || address=\\$(hostname -I 2>/dev/null | cut -d' ' -f1)
[ -n "\\$address" ] || address=127.0.0.1
umask 077
cd "\\$HOME"
exec xvfb-run -a "\\$dir/app/AppRun" serve --port ${PORT} --pairing-address "\\$address" --no-sandbox > "\\$dir/serve.log" 2>&1`;

/** Started with the server and started again when it ends: by systemd, or by OpenRC where that is what the system has. */
const SERVICE = `if [ -d /run/systemd/system ]; then
  cat > /etc/systemd/system/${SERVICE_NAME}.service <<UNIT
[Unit]
Description=Orca server (installed by Servix)
After=network-online.target tailscaled.service
Wants=network-online.target

[Service]
ExecStart=/bin/sh $dir/serve.sh
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
UNIT
  systemctl daemon-reload
  systemctl enable ${SERVICE_NAME}.service >/dev/null 2>&1
  systemctl restart ${SERVICE_NAME}.service
  echo "Orca runs as the service ${SERVICE_NAME}"
elif command -v rc-service >/dev/null 2>&1 && [ -d /etc/init.d ]; then
  cat > /etc/init.d/${SERVICE_NAME} <<UNIT
#!/sbin/openrc-run
description="Orca server (installed by Servix)"
supervisor=supervise-daemon
command=/bin/sh
command_args="$dir/serve.sh"
depend() { need net; }
UNIT
  chmod +x /etc/init.d/${SERVICE_NAME}
  rc-update add ${SERVICE_NAME} default >/dev/null 2>&1
  rc-service ${SERVICE_NAME} restart
  echo "Orca runs as the service ${SERVICE_NAME}"
else
  echo "This system has neither systemd nor OpenRC: Orca is installed but not started. Start it with: sh $dir/serve.sh"
fi`;

/**
 * Its release for Linux is one file that unpacks itself (an AppImage): unpacked into a folder of its own, checked
 * for what it needs, and only then put in the place of the version before and started as a service. Nothing is
 * written when an Orca the person installed themselves is already on the server.
 */
const INSTALL = `case "$(uname -m)" in
  x86_64|amd64) file=orca-linux.AppImage ;;
  aarch64|arm64) file=orca-linux-arm64.AppImage ;;
  *) echo "Orca has no release for $(uname -m)."; exit 1 ;;
esac
if ldd --version 2>&1 | grep -qi musl; then echo "Orca needs glibc; this system uses musl."; exit 1; fi
dir="${DIR}"
legacy="$HOME/.local/share/techshan-orca"
have=$(command -v orca-ide || true)
if [ -n "$have" ]; then
  resolved=$(readlink -f "$have" 2>/dev/null || true)
  if [ "$resolved" = "$legacy/app/resources/bin/orca-ide" ] || { [ -L "$have" ] && [ ! -e "$have" ] && readlink "$have" 2>/dev/null | grep -q "techshan-orca"; }; then
    echo "Migrating legacy techshan-orca install into Servix..."
    if [ -d /run/systemd/system ] && [ -e /etc/systemd/system/techshan-orca.service ]; then
      systemctl disable --now techshan-orca.service >/dev/null 2>&1 || true
      rm -f /etc/systemd/system/techshan-orca.service
      systemctl daemon-reload
    fi
    rm -rf "$legacy" "$HOME/.local/bin/orca-ide"
  elif [ "$resolved" != "$dir/app/resources/bin/orca-ide" ]; then
    echo "The Orca on this server was not installed by Servix ($resolved): update it where it was installed."
    exit 1
  fi
fi
# One that runs from somewhere else (started by hand, or a service of the person's own) holds the port this one would take.
other=$(ps -eo args 2>/dev/null | grep -E '(orca-ide|AppRun) serve( |$)' | grep -v "$dir/" | grep -v "$legacy/" | grep -v grep | head -n 1)
if [ -n "$other" ]; then
  echo "An Orca server that Servix did not install already runs on this server: $other"
  exit 1
fi
mkdir -p "$dir" "$HOME/.local/bin"
cd "$dir"
rm -rf squashfs-root orca.AppImage
curl -fL --retry 3 -sS -o orca.AppImage "https://github.com/stablyai/orca/releases/latest/download/$file"
chmod +x orca.AppImage
./orca.AppImage --appimage-extract >/dev/null
rm -f orca.AppImage
missing() { ldd squashfs-root/orca-ide 2>/dev/null | awk '/not found/ { print $1 }'; command -v xvfb-run >/dev/null 2>&1 || echo xvfb-run; }
if [ -n "$(missing)" ]; then
  echo "Installing what Orca needs from the system: its libraries and a screen in memory (Xvfb)"
${LIBRARIES}
fi
if [ -n "$(missing)" ]; then
  echo "Orca needs these from the system, and they could not be installed here:"
  missing
  rm -rf squashfs-root
  exit 1
fi
rm -rf app.old
if [ -d app ]; then mv app app.old; fi
mv squashfs-root app
rm -rf app.old
ln -sfn "$dir/app/resources/bin/orca-ide" "$HOME/.local/bin/orca-ide"
if grep -qs "$legacy/app/" "$HOME/.local/bin/orca" 2>/dev/null; then rm -f "$HOME/.local/bin/orca"; fi
cat > serve.sh <<SERVE
${SERVE}
SERVE
${SERVICE}`;

/** Only the Orca Servix installed: its service, its program, its two commands. The person's own Orca, and what Orca keeps in ~/.config/orca (the paired devices, the projects), stay. */
const UNINSTALL = `dir="${DIR}"
if [ -d /run/systemd/system ] && [ -e /etc/systemd/system/${SERVICE_NAME}.service ]; then
  systemctl disable --now ${SERVICE_NAME}.service >/dev/null 2>&1 || true
  rm -f /etc/systemd/system/${SERVICE_NAME}.service
  systemctl daemon-reload
fi
if [ -e /etc/init.d/${SERVICE_NAME} ]; then
  rc-service ${SERVICE_NAME} stop >/dev/null 2>&1 || true
  rc-update del ${SERVICE_NAME} default >/dev/null 2>&1 || true
  rm -f /etc/init.d/${SERVICE_NAME}
fi
have=$(command -v orca-ide || true)
if [ -n "$have" ] && [ "$(readlink -f "$have")" = "$dir/app/resources/bin/orca-ide" ]; then rm -f "$HOME/.local/bin/orca-ide"; fi
# Orca's server writes a second command, "orca", that starts the first.
if grep -qs "$dir/app/" "$HOME/.local/bin/orca"; then rm -f "$HOME/.local/bin/orca"; fi
rm -rf "$dir"`;

/**
 * Orca (`orca-ide` on Linux: `orca` is GNOME's screen reader) — Stably AI, MIT. Not an agent that answers but the
 * place agents are run from: a desktop and phone app that runs Claude Code, Codex and the others side by side, each
 * in its own worktree. On a server it is a server of its own (`orca-ide serve`) that the app on a laptop or a phone
 * pairs with; the agents, their sign-ins and the work stay on the server. So it has no sign-in and no part in AI Chat:
 * what is asked of it is whether its server is running. Servix installs it as a service.
 * https://github.com/stablyai/orca · docs: remote-servers, install (Linux), cli/reference.
 */
export default defineCliTool({
  key: 'orca',
  name: 'Orca',
  vendor: 'Stably AI',
  binary: 'orca-ide',
  homepage: 'https://onorca.dev',
  docs: 'https://www.onorca.dev/docs/remote-servers',
  install: [{ kind: 'script', command: INSTALL, binDir: '$HOME/.local/bin' }],
  prerequisites: ['curl', 'ca-certificates', 'bash', 'git'],
  configDir: '.config/orca',
  server: true,
  commands: {
    version: ['orca-ide', '--version'],
    // Whether its server answers (orca-ide 1.4: {"result":{"runtime":{"reachable":true}}}).
    status: { kind: 'command', argv: ['sh', '-c', 'orca-ide status --json 2>/dev/null | tr -d " \\n" | grep -q "\\"reachable\\":true"'], json: false },
    login: null,
    logout: null,
    // How it stands and the link a device pairs with (the last one its server printed), then a shell.
    open: ['sh', '-c', `orca-ide status; grep -sE "^(Advertised endpoint|Web client URL|Pairing URL):" "${DIR}/serve.log" | tail -n 3; exec bash -l || exec sh -l`],
  },
  latest: { github: 'stablyai/orca' },
  uninstall: UNINSTALL,
});
