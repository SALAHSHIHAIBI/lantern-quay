#!/bin/bash
# Runs on the server as root, called by release.mjs. NAME, HOST, PORT, SPARE, FOLDER and NODE come from the private settings.
set -euo pipefail
SITE=$FOLDER/$NAME; UNIT=site-$NAME

setup() {
  id "$NAME" >/dev/null 2>&1 || useradd --system --no-create-home --home-dir /nonexistent --shell /usr/sbin/nologin "$NAME"
  # The account signs in to its own databases over the local socket, so there is no password to keep.
  sudo -u postgres psql -qtAc "select 1 from pg_roles where rolname = '$NAME'" | grep -q 1 || sudo -u postgres createuser --no-superuser --no-createdb --no-createrole "$NAME"
  for db in "$NAME" "${NAME}_test"; do
    sudo -u postgres psql -qtAc "select 1 from pg_database where datname = '$db'" | grep -q 1 || { sudo -u postgres createdb -O "$NAME" "$db"; sudo -u postgres psql -qc "revoke connect on database \"$db\" from public"; }
  done
  mkdir -p "$SITE/releases"; install -d -m 700 "$SITE/backups"
  cat > /etc/systemd/system/$UNIT.service <<UNIT
[Unit]
Description=$NAME ($HOST)
After=postgresql.service network.target
Wants=postgresql.service
[Service]
User=$NAME
Environment=NODE_ENV=production HOST=127.0.0.1 PORT=$PORT PROXIED=1 PUBLIC_URL=https://$HOST PGHOST=/var/run/postgresql PGDATABASE=$NAME PGUSER=$NAME
ExecStart=$NODE $SITE/current/server.mjs
Restart=always
RestartSec=2
TimeoutStopSec=15
MemoryMax=1G
TasksMax=128
NoNewPrivileges=yes
CapabilityBoundingSet=
ProtectSystem=strict
ProtectHome=yes
PrivateTmp=yes
PrivateDevices=yes
ProtectKernelTunables=yes
ProtectKernelModules=yes
ProtectControlGroups=yes
RestrictSUIDSGID=yes
RestrictNamespaces=yes
RestrictAddressFamilies=AF_UNIX AF_INET AF_INET6 AF_NETLINK
InaccessiblePaths=/mnt $SITE/backups
[Install]
WantedBy=multi-user.target
UNIT
  systemctl daemon-reload; systemctl enable -q $UNIT
}
healthy() { # port, version
  for _ in $(seq 40); do curl -fsS -m 2 "http://127.0.0.1:$1/health" 2>/dev/null | grep -q "\"ok\":true,\"version\":\"$2\"" && return 0; sleep 0.5; done; return 1
}
point() { ln -sfn "$SITE/releases/$1" "$SITE/current.new"; mv -T "$SITE/current.new" "$SITE/current"; systemctl restart $UNIT; }

release() {
  local version=$1 from=$2/dist dir=$SITE/releases/$1 old
  setup; old=$(basename "$(readlink "$SITE/current" || true)")
  rm -rf "$dir"; mkdir -p "$dir"; cp -r "$from/server.mjs" "$from/public" "$2/deploy/smoke.mjs" "$dir/"; chown -R root:root "$dir"; chmod -R a+rX,go-w "$dir"
  echo "Trying $version on a test database"
  sudo -u postgres psql -qd "${NAME}_test" -c "drop table if exists actions, players, games, schema_version cascade"
  systemctl stop $UNIT-try 2>/dev/null || true
  systemd-run -q --unit=$UNIT-try --collect -p User="$NAME" -p ProtectHome=yes -p InaccessiblePaths=/mnt -E HOST=127.0.0.1 -E PORT="$SPARE" -E PUBLIC_URL="https://$HOST" -E PGHOST=/var/run/postgresql -E PGDATABASE="${NAME}_test" -E PGUSER="$NAME" "$NODE" "$dir/server.mjs"
  if ! healthy "$SPARE" "$version" || ! timeout 120 "$NODE" "$dir/smoke.mjs" "http://127.0.0.1:$SPARE"; then journalctl -u $UNIT-try -n 30 --no-pager; systemctl stop $UNIT-try || true; echo "The new version failed its test game. Nothing online has changed."; exit 1; fi
  systemctl stop $UNIT-try
  sudo -u postgres pg_dump -Fc "$NAME" > "$SITE/backups/before-$version.dump"; ls -t "$SITE"/backups/*.dump | tail -n +6 | xargs -r rm --
  echo "Switching to $version"; point "$version"
  if ! healthy "$PORT" "$version"; then
    journalctl -u $UNIT -n 30 --no-pager
    if [ -n "$old" ]; then echo "It is not healthy. Going back to $old"; point "$old"; healthy "$PORT" "$old"; fi; exit 1
  fi
  [ "$old" = "$version" ] || echo "$old" > "$SITE/previous"
  # Keep the five newest versions.
  ls -t "$SITE/releases" | tail -n +6 | while read -r v; do [ "$v" = "$(cat "$SITE/previous")" ] || rm -rf "${SITE:?}/releases/$v"; done
  echo "$version is running"
}
back() { local v; v=$(cat "$SITE/previous"); [ -n "$v" ] || { echo "There is no earlier version"; exit 1; }; basename "$(readlink "$SITE/current")" > "$SITE/previous"; point "$v"; healthy "$PORT" "$v"; echo "$v is running"; }
"$@"
