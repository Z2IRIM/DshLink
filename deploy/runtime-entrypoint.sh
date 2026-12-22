#!/bin/sh
set -eu

: "${DSHLINK_RUNTIME_TOKEN:?DSHLINK_RUNTIME_TOKEN is required}"
ALLOWED_ROOT="${DSHLINK_ALLOWED_ROOT:-/workspaces}"
READ_ONLY="${DSHLINK_READ_ONLY:-false}"

case "$READ_ONLY" in
  true|false) ;;
  *) echo "DSHLINK_READ_ONLY must be true or false" >&2; exit 2 ;;
esac

mkdir -p "$DSH_HOME"
umask 077
cat > "$DSH_HOME/lan-remote.json" <<EOF
{
  "host": "127.0.0.1",
  "port": 3080,
  "allowCidrs": ["127.0.0.0/8"],
  "allowInsecureHttp": true,
  "isolation": {
    "mode": "runtime",
    "runtimeToken": "${DSHLINK_RUNTIME_TOKEN}",
    "allowedRoot": "${ALLOWED_ROOT}",
    "readOnly": ${READ_ONLY}
  }
}
EOF
chmod 600 "$DSH_HOME/lan-remote.json"

# DSH refuses wildcard binds. Bind this container's own interface address; the
# port is only reachable through the container network (or a host-loopback
# publish), never a public interface.
HOST="$(hostname -i | awk '{print $1}')"
exec dsh --profile web --no-open --host "$HOST" --port 3080
