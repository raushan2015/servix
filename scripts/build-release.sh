#!/bin/sh
# Author: RAUSHAN KUMAR CHAUDHARY
# Build the ready-to-run release bundle the installer downloads, so servers do not have to compile.
#
#   scripts/build-release.sh <version> [output folder]      e.g. scripts/build-release.sh v1.2.3 dist-release
#
# Writes servix-linux-<arch>.tar.xz, its .sha256 and — with the release key in RELEASE_SIGNING_KEY (an Ed25519
# private key, PEM) — the signature of that checksum, .sha256.sig: the installer takes no download without it. The
# same three files are written as techshan-linux-<arch>.* too: installs from before 1.0.314 ask for that name.
# REQUIRE_SIGNATURE=1 (the release job) makes a missing key an error. The bundle holds the committed source of HEAD
# (never the working folder: no .env, no local files), the build and the production dependencies.
# It runs on glibc servers of the same processor type with Node.js of the same major version
# (the installer brings that); other servers build from source.
set -eu

VERSION=${1:?usage: build-release.sh <version> [output folder]}
ROOT=$(cd "$(dirname "$0")/.." && pwd)
mkdir -p "${2:-$ROOT/dist-release}"
OUT=$(cd "${2:-$ROOT/dist-release}" && pwd)
case $(uname -m) in x86_64 | amd64) ARCH=x64 ;; aarch64 | arm64) ARCH=arm64 ;; *) echo "Unsupported processor: $(uname -m)" >&2; exit 1 ;; esac

# Next to the output, not in /tmp: pnpm keeps its package store on the same disk as the project, and a store in
# /tmp is shared between accounts (one made by another user cannot be written).
WORK=$(mktemp -d "$OUT/.work.XXXXXX")
trap 'rm -rf "$WORK"' EXIT
STAGE=$WORK/app
mkdir -p "$STAGE"

# install.sh carries a copy of the terminal's look (it runs before anything is unpacked): the two must match.
[ "$(sed -n '/^ui_init() {$/,$p' "$ROOT/infrastructure/native/ui.sh")" = "$(sed -n '/^# >>> ui /,/^# <<< ui <<<$/p' "$ROOT/install.sh" | sed '1d;$d')" ] ||
  { echo "install.sh and infrastructure/native/ui.sh differ: copy the functions of ui.sh between the ui marks of install.sh." >&2; exit 1; }

echo "==> Exporting the committed source ($VERSION)"
# The docs are not needed to run the panel, nor the phone app and its API client (built by EAS, not on servers):
# without their folders pnpm installs none of their packages.
git -C "$ROOT" archive HEAD -- . ':!docs' ':!.github' ':!.agents' ':!apps/mobile' ':!packages/api-client' | tar -x -C "$STAGE"
printf '%s\n' "$VERSION" > "$STAGE/VERSION"

cd "$STAGE"
export CI=1 NEXT_TELEMETRY_DISABLED=1 TURBO_TELEMETRY_DISABLED=1 DO_NOT_TRACK=1
# Database migration engine for both families of Linux (Debian/Ubuntu/Arch/openSUSE and RHEL/Fedora).
export PRISMA_CLI_BINARY_TARGETS=debian-openssl-3.0.x,rhel-openssl-3.0.x

# The terminal's module (node-pty) is compiled here. Built on a new system it would ask for that system's
# C library (cfsetispeed/cfsetospeed got a new version in glibc 2.42); binding the old, still present versions
# keeps the bundle running on older servers. Checked below.
case $ARCH in x64) SYMVER=GLIBC_2.2.5 ;; arm64) SYMVER=GLIBC_2.17 ;; esac
cat > "$WORK/glibc-compat.h" <<COMPAT
__asm__(".symver cfsetispeed,cfsetispeed@$SYMVER");
__asm__(".symver cfsetospeed,cfsetospeed@$SYMVER");
COMPAT
export CFLAGS="-include $WORK/glibc-compat.h" CXXFLAGS="-include $WORK/glibc-compat.h"

echo "==> Installing dependencies"
# No reuse of an earlier compile from pnpm's cache: it would carry that build's flags.
pnpm install --frozen-lockfile --config.side-effects-cache=false --reporter=append-only > "$WORK/install.log" 2>&1 || { tail -n 40 "$WORK/install.log"; exit 1; }

echo "==> Building"
# Placeholders: nothing is contacted during the build, and no secret is written into it.
APP_VERSION=$VERSION NODE_ENV=production DATABASE_URL=postgresql://build:build@localhost:5432/build BETTER_AUTH_SECRET=build-placeholder-secret-at-least-32-chars \
  pnpm build > "$WORK/build.log" 2>&1 || { tail -n 60 "$WORK/build.log"; exit 1; }

echo "==> Checking the code (lint, types, unit tests)"
# The same checks as CI, here as well: CI runs beside this job and does not hold a release back, so a commit
# that fails them would otherwise still be offered to every server. A failure leaves the release a draft.
pnpm lint > "$WORK/lint.log" 2>&1 || { grep -E "error|Found" "$WORK/lint.log" | tail -n 20; exit 1; }
pnpm typecheck > "$WORK/typecheck.log" 2>&1 || { tail -n 40 "$WORK/typecheck.log"; exit 1; }
pnpm --filter @servix/ai --filter @servix/skills --filter @servix/host-agent test > "$WORK/test.log" 2>&1 || { tail -n 60 "$WORK/test.log"; exit 1; }

echo "==> Keeping production dependencies only"
pnpm install --prod --frozen-lockfile --offline --ignore-scripts --reporter=append-only > "$WORK/prune.log" 2>&1 || { tail -n 40 "$WORK/prune.log"; exit 1; }
rm -rf apps/web/.next/cache .turbo node_modules/.cache

echo "==> Checking that every service loads with what is installed"
# The development dependencies are gone now: an import that only they could satisfy stops a service on a real server.
node scripts/check-bundle-imports.mjs apps/host-agent/dist apps/api/dist apps/worker/dist
# node-pty: other systems' binaries and the compiler's leftovers.
for d in node_modules/.pnpm/node-pty@*/node_modules/node-pty; do rm -rf "$d/prebuilds" "$d/build/Release/obj.target" "$d/build/Release/.deps" "$d/deps"; done
find . -name .turbo -type d -prune -exec rm -rf {} +
find . -name '*.tsbuildinfo' -not -path '*/node_modules/*' -delete

NODE_MAJOR=$(node -p 'process.versions.node.split(".")[0]')
# The terminal's compiled module decides the oldest system library the bundle runs on.
NEED=$(find node_modules/.pnpm -path '*node-pty/build/Release/pty.node' | head -n 1 | xargs -r objdump -T 2>/dev/null | grep -oE 'GLIBC_[0-9]+\.[0-9]+' | sed 's/GLIBC_//' | sort -V | tail -n 1)
# Oldest C library among the supported distributions (RHEL 9 family: 2.34).
MAX_GLIBC=2.34
if [ -z "$NEED" ] || [ "$(printf '%s\n%s\n' "$NEED" "$MAX_GLIBC" | sort -V | tail -n 1)" != "$MAX_GLIBC" ]; then
  echo "The terminal module needs glibc ${NEED:-?}, newer than $MAX_GLIBC: the bundle would not run on older servers." >&2; exit 1
fi
cat > .prebuilt <<INFO
version=$VERSION
arch=$ARCH
node=$NODE_MAJOR
glibc=$NEED
released=$(date -u +%Y-%m-%dT%H:%M:%SZ)
INFO

echo "==> Packing"
FILE=$OUT/servix-linux-$ARCH.tar.xz
tar -C "$WORK" -cf - app | xz -T0 -6 > "$FILE"
(cd "$OUT" && sha256sum "$(basename "$FILE")" > "$(basename "$FILE").sha256")

if [ -n "${RELEASE_SIGNING_KEY:-}" ]; then
  echo "==> Signing"
  (umask 077; printf '%s\n' "$RELEASE_SIGNING_KEY" > "$WORK/signing.pem")
  # Bind the tagged bootstrap and architecture-specific bundle to the release version.
  git -C "$ROOT" show HEAD:install.sh > "$WORK/bootstrap"
  {
    printf '%s\n' "$VERSION" "$ARCH"
    sha256sum "$WORK/bootstrap" | cut -d' ' -f1
    cut -d' ' -f1 "$FILE.sha256"
  } > "$WORK/manifest"
  openssl pkeyutl -sign -inkey "$WORK/signing.pem" -rawin -in "$WORK/manifest" -out "$WORK/manifest.sig"
  openssl base64 -A -in "$WORK/manifest.sig" -out "$OUT/release-$ARCH.sig"
  openssl pkeyutl -sign -inkey "$WORK/signing.pem" -rawin -in "$FILE.sha256" | openssl base64 -A > "$FILE.sha256.sig"
  rm -f "$WORK/signing.pem"
  # Checked the way the installer of this very commit will check it: a key it does not carry would lock every server out of the release.
  openssl base64 -d -A -in "$FILE.sha256.sig" -out "$WORK/sig.bin"
  ok=
  for key in $(sed -n "s/^RELEASE_KEYS='\(.*\)'\$/\1/p" "$ROOT/install.sh"); do
    printf -- '-----BEGIN PUBLIC KEY-----\n%s\n-----END PUBLIC KEY-----\n' "$key" > "$WORK/pub.pem"
    if openssl pkeyutl -verify -pubin -inkey "$WORK/pub.pem" -rawin -in "$FILE.sha256" -sigfile "$WORK/sig.bin" >/dev/null 2>&1; then ok=1; fi
  done
  [ -n "$ok" ] || { rm -f "$FILE.sha256.sig"; echo "The signature does not fit a key in install.sh (RELEASE_KEYS): RELEASE_SIGNING_KEY is not the key the installer trusts." >&2; exit 1; }
elif [ -n "${REQUIRE_SIGNATURE:-}" ]; then
  echo "RELEASE_SIGNING_KEY is not set: the release cannot be signed, and the installer would refuse it." >&2; exit 1
else
  echo "==> Not signed (RELEASE_SIGNING_KEY is not set): the installer takes this bundle as a file only (--bundle <file>), not as a download."
fi
# Under the old name as well, for installs from before 1.0.314 (their updater asks for techshan-linux-<arch>.tar.xz).
# The checksum file names the bundle, which its signature covers; the installer reads only the checksum from it.
for f in "$FILE" "$FILE.sha256" "$FILE.sha256.sig"; do [ ! -f "$f" ] || cp "$f" "$OUT/techshan-linux-${f#"$OUT"/servix-linux-}"; done
echo "==> $(du -h "$FILE" | cut -f1)  $FILE  (needs glibc $NEED+, Node.js $NODE_MAJOR)"
