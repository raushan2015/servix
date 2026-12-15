#!/usr/bin/env bash
# Author: RAUSHAN KUMAR CHAUDHARY
# Fails if any 64-bit native library in an .aab or .apk is linked for 4 KB pages.
#
#   scripts/check-page-size.sh path/to/app-release.aab [more.apk ...]
#
# Play rejects a release with "Your app does not support 16 KB memory page
# sizes" when even one .so has a LOAD segment aligned below 16 KB (0x4000), and
# it says so only after the upload.
#
# Only arm64-v8a and x86_64 are checked: 16 KB pages do not exist on 32-bit ABIs.
set -euo pipefail

if [ "$#" -eq 0 ]; then
  echo "usage: $0 <app.aab|app.apk>..." >&2
  exit 2
fi

READELF=$(command -v readelf || command -v llvm-readelf || true)
if [ -z "$READELF" ] && [ -n "${ANDROID_HOME:-}" ]; then
  READELF=$(ls "$ANDROID_HOME"/ndk/*/toolchains/llvm/prebuilt/*/bin/llvm-readelf 2>/dev/null | sort -V | tail -n 1 || true)
fi
if [ -z "$READELF" ]; then
  echo "::error::no readelf or llvm-readelf found — cannot check page alignment" >&2
  exit 1
fi

MIN=$((0x4000))
status=0

for artefact in "$@"; do
  work=$(mktemp -d)
  unzip -qo "$artefact" '*/arm64-v8a/*.so' '*/x86_64/*.so' -d "$work" 2>/dev/null || true

  checked=0
  bad=0
  while IFS= read -r -d '' lib; do
    checked=$((checked + 1))
    worst=$("$READELF" -lW "$lib" | awk '$1 == "LOAD" { print $NF }' | while read -r align; do echo $((align)); done | sort -n | head -n 1)
    if [ -z "$worst" ] || [ "$worst" -lt "$MIN" ]; then
      bad=$((bad + 1))
      printf '  4 KB  %s (align %s)\n' "${lib#"$work"/}" "${worst:-unknown}"
    fi
  done < <(find "$work" -name '*.so' -print0 | sort -z)
  rm -rf "$work"

  if [ "$checked" -eq 0 ]; then
    echo "::error::$artefact: no 64-bit native libraries found — wrong file, or the layout changed"
    status=1
  elif [ "$bad" -gt 0 ]; then
    echo "::error::$artefact: $bad of $checked native libraries do not support 16 KB pages"
    status=1
  else
    echo "$artefact: all $checked 64-bit native libraries support 16 KB pages"
  fi
done

exit $status
