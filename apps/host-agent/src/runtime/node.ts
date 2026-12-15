// Author: RAUSHAN KUMAR CHAUDHARY
/**
 * Node.js for npm-installed CLIs. glibc systems get the official LTS build
 * (checksum-verified) in <tools>/node — distro Node is too old on many LTS
 * releases. musl systems (Alpine) use the distro package instead.
 */
export const NODE_LINE = 'latest-v24.x';

export const officialNodeScript = () => `set -e
case "$(uname -m)" in x86_64|amd64) a=x64 ;; aarch64|arm64) a=arm64 ;; *) echo "No official Node.js build for $(uname -m)"; exit 1 ;; esac
base=https://nodejs.org/dist/${NODE_LINE}
sums=$(curl -fsSL "$base/SHASUMS256.txt")
file=$(printf '%s\\n' "$sums" | grep -o "node-v[0-9.]*-linux-$a\\.tar\\.xz" | head -n1)
[ -n "$file" ] || { echo "Node.js build for linux-$a not found"; exit 1; }
tmp=$(mktemp -d)
echo "Downloading $file"
curl -fsSL "$base/$file" -o "$tmp/$file"
(cd "$tmp" && printf '%s\\n' "$sums" | grep "  $file\\$" | sha256sum -c -)
mkdir -p "$TOOLS"
rm -rf "$TOOLS/node.new" && mkdir -p "$TOOLS/node.new"
tar -xJf "$tmp/$file" -C "$TOOLS/node.new" --strip-components=1
rm -rf "$TOOLS/node" && mv "$TOOLS/node.new" "$TOOLS/node" && rm -rf "$tmp"
echo "Node.js $("$TOOLS/node/bin/node" --version) installed in $TOOLS/node"`;

/**
 * Brings the official build in <tools>/node to the newest LTS patch, so security
 * releases reach a server that already has Node. Leaves a Node Servix did not
 * install (distro or user's own) alone.
 */
export const refreshOfficialNodeScript = () => `[ -x "$TOOLS/node/bin/node" ] || { echo "Node.js here is not Servix's own build — left alone"; exit 0; }
case "$(uname -m)" in x86_64|amd64) a=x64 ;; aarch64|arm64) a=arm64 ;; *) echo "No official Node.js build for $(uname -m)"; exit 0 ;; esac
have=$("$TOOLS/node/bin/node" --version)
newest=$(curl -fsSL "https://nodejs.org/dist/${NODE_LINE}/SHASUMS256.txt" | grep -o "node-v[0-9.]*-linux-$a\\.tar\\.xz" | head -n1 | sed -e 's/^node-//' -e "s/-linux-$a.tar.xz$//")
[ -n "$newest" ] || { echo "Could not read the newest Node.js LTS release"; exit 1; }
[ "$have" = "$newest" ] && { echo "Node.js $have is the newest LTS release"; exit 0; }
echo "Node.js $have → $newest"
${officialNodeScript()}`;

/** "v22.14.0" → 22 */
export const nodeMajor = (v: string | null) => (v ? Number(/^v?(\d+)/.exec(v)?.[1] ?? 0) : 0);
