#!/bin/bash
# Author: RAUSHAN KUMAR CHAUDHARY
# Run a second host agent against a throwaway container instead of the real
# host, to test My Server features on other distributions (Alpine/OpenRC,
# Fedora, Arch …) or anything too risky for the server itself.
#
#   scripts/agent-in-container.sh up    <name> <image>   start container ts-<name>
#   scripts/agent-in-container.sh agent <name>           (re)start an agent aimed at it
#   scripts/agent-in-container.sh call  <name> <curl args…>   e.g. call alpine http://x/v1/time
#   scripts/agent-in-container.sh down  <name>           stop the agent, remove the container
#
# The agent runs from apps/host-agent/dist with HOST_TARGET_PID / HOST_ROOT
# pointing at the container. Only what goes through nsenter or the host
# mount lands in the container. NOT redirected — these still act on the REAL
# server, so never call their write endpoints from here:
#   - /v1/procs/* (signal, signal-name, renice): the agent reads and signals
#     the processes of its own PID namespace, which is the server's. A
#     signal-by-name test once sent SIGTERM to every `sleep` on the server.
#   - /v1/docker/*: the real Docker daemon.
#   - metrics, history and sensors: the real machine's.
# /v1/files/* writes are refused here (the container root is reached through
# a symbolic link, which the file manager rejects by design).
# Containers share the host's clock and kernel: never give them SYS_TIME, and
# expect sysctl writes to fail.
# Always finish with "down": an agent left behind keeps aiming at a PID that
# may be reused by another process.
set -u
DIR=${AGENT_TEST_DIR:-/tmp/servix-agent-test}
TOKEN=test-token-test-token-test-token
cmd=${1:?up|agent|call|down}; name=${2:?name}; shift 2
mkdir -p "$DIR"
case $cmd in
up)
  docker rm -f "ts-$name" >/dev/null 2>&1
  docker run -d --name "ts-$name" --hostname "ts-$name" "${1:?image}" sh -c 'while :; do sleep 3600; done' >/dev/null
  ;;
agent)
  pid=$(docker inspect -f '{{.State.Pid}}' "ts-$name") || exit 1
  [ -f "$DIR/$name.pid" ] && kill "$(cat "$DIR/$name.pid")" 2>/dev/null
  rm -f "$DIR/$name.sock"; mkdir -p "$DIR/$name.state"
  # exec: the recorded PID must be node itself, or "down" would leave the agent running.
  ( cd "$(dirname "$0")/../apps/host-agent" && exec env HOST_AGENT_TOKEN=$TOKEN HOST_AGENT_SOCKET="$DIR/$name.sock" HOST_ROOT="/proc/$pid/root" HOST_RW_ROOT="/proc/$pid/root" HOST_TARGET_PID="$pid" HOST_AGENT_STATE="$DIR/$name.state" \
      node dist/main.js ) > "$DIR/$name.log" 2>&1 < /dev/null &
  echo $! > "$DIR/$name.pid"
  for _ in $(seq 1 40); do [ -S "$DIR/$name.sock" ] && break; sleep 0.5; done
  [ -S "$DIR/$name.sock" ] && echo "agent up ($DIR/$name.sock)" || { echo "agent failed"; tail -20 "$DIR/$name.log"; exit 1; }
  ;;
call)
  curl -s --max-time 120 --unix-socket "$DIR/$name.sock" -H "authorization: Bearer $TOKEN" -H 'content-type: application/json' "$@"
  ;;
down)
  [ -f "$DIR/$name.pid" ] && kill "$(cat "$DIR/$name.pid")" 2>/dev/null
  rm -rf "$DIR/$name.pid" "$DIR/$name.sock" "$DIR/$name.state" "$DIR/$name.log"
  docker rm -f "ts-$name" >/dev/null 2>&1; echo removed
  ;;
*) echo "unknown command $cmd"; exit 2 ;;
esac
