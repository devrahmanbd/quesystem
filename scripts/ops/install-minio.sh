#!/usr/bin/env bash
# scripts/ops/install-minio.sh — Single-node MinIO (S3-compatible) for media + backups + WAL.
# Idempotent. Ubuntu 22.04/24.04.
#
# Env:
#   MINIO_ROOT_USER          admin username (required)
#   MINIO_ROOT_PASSWORD      admin password (required, >= 8 chars)
#   MINIO_DOMAIN             public hostname, e.g. s3.example.com (optional; enables virtual-host style)
#   MINIO_DATA=/var/lib/minio
#   MINIO_PORT=9000
#   MINIO_CONSOLE_PORT=9001
#   BUCKETS="media backups wal"
set -Eeuo pipefail

: "${MINIO_ROOT_USER:?required}"
: "${MINIO_ROOT_PASSWORD:?required}"
MINIO_DATA="${MINIO_DATA:-/var/lib/minio}"
MINIO_PORT="${MINIO_PORT:-9000}"
MINIO_CONSOLE_PORT="${MINIO_CONSOLE_PORT:-9001}"
BUCKETS="${BUCKETS:-media backups wal}"

echo "==> Installing MinIO + mc"
if ! command -v minio >/dev/null; then
  curl -fsSL https://dl.min.io/server/minio/release/linux-amd64/minio -o /usr/local/bin/minio
  chmod +x /usr/local/bin/minio
fi
if ! command -v mc >/dev/null; then
  curl -fsSL https://dl.min.io/client/mc/release/linux-amd64/mc -o /usr/local/bin/mc
  chmod +x /usr/local/bin/mc
fi

id minio-user &>/dev/null || useradd -r -s /sbin/nologin -d "$MINIO_DATA" minio-user
mkdir -p "$MINIO_DATA" /etc/minio
chown -R minio-user:minio-user "$MINIO_DATA"

cat > /etc/default/minio <<EOF
MINIO_ROOT_USER=$MINIO_ROOT_USER
MINIO_ROOT_PASSWORD=$MINIO_ROOT_PASSWORD
MINIO_VOLUMES="$MINIO_DATA"
MINIO_OPTS="--address 127.0.0.1:$MINIO_PORT --console-address 127.0.0.1:$MINIO_CONSOLE_PORT"
${MINIO_DOMAIN:+MINIO_DOMAIN=$MINIO_DOMAIN}
${MINIO_DOMAIN:+MINIO_SERVER_URL=https://$MINIO_DOMAIN}
EOF
chmod 600 /etc/default/minio

cat > /etc/systemd/system/minio.service <<'EOF'
[Unit]
Description=MinIO
After=network-online.target
Wants=network-online.target

[Service]
User=minio-user
Group=minio-user
EnvironmentFile=/etc/default/minio
ExecStart=/usr/local/bin/minio server $MINIO_OPTS $MINIO_VOLUMES
Restart=always
LimitNOFILE=65536

[Install]
WantedBy=multi-user.target
EOF

systemctl daemon-reload
systemctl enable --now minio
sleep 2

echo "==> Provisioning buckets: $BUCKETS"
mc alias set local "http://127.0.0.1:$MINIO_PORT" "$MINIO_ROOT_USER" "$MINIO_ROOT_PASSWORD" >/dev/null
for b in $BUCKETS; do
  mc mb --ignore-existing "local/$b"
  case "$b" in
    backups) mc version enable "local/$b" >/dev/null 2>&1 || true
             mc ilm add --expiry-days 365 "local/$b" >/dev/null 2>&1 || true ;;
    wal)     mc ilm add --expiry-days 30 "local/$b" >/dev/null 2>&1 || true ;;
  esac
done

echo
echo "MinIO ready on 127.0.0.1:$MINIO_PORT (console :$MINIO_CONSOLE_PORT)"
echo "Front with OpenResty on ${MINIO_DOMAIN:-s3.<domain>}; keep ports firewalled."
echo "App env:"
echo "  S3_ENDPOINT=https://${MINIO_DOMAIN:-s3.example.com}"
echo "  S3_REGION=us-east-1"
echo "  S3_ACCESS_KEY=<create via mc admin user add>"
echo "  S3_SECRET_KEY=<...>"
echo "  S3_BUCKET_MEDIA=media  S3_BUCKET_BACKUPS=backups"
