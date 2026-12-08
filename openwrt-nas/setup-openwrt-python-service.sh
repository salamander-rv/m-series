#!/bin/sh
# ==============================================================================
# M-Series OpenWrt Python 3 NAS Auto-Start Service Installer (procd)
# Use this on ARM/x86 OpenWrt routers (Raspberry Pi, GL.iNet, NanoPi, etc.)
# ==============================================================================

set -e

APP_DIR="${1:-/mnt/sda1/M-Series}"
MEDIA_DIR="${2:-/mnt/sda1/movies}"
PORT="${3:-8090}"

echo "Installing OpenWrt procd service /etc/init.d/m-series-nas ..."
cat <<EOF > /etc/init.d/m-series-nas
#!/bin/sh /etc/rc.common

START=99
STOP=10
USE_PROCD=1

start_service() {
  mkdir -p "${MEDIA_DIR}"
  procd_open_instance
  procd_set_param command /usr/bin/python3 "${APP_DIR}/openwrt-nas/m_series_nas_server.py" \
    --media-dir "${MEDIA_DIR}" \
    --web-dir "${APP_DIR}" \
    --host 0.0.0.0 \
    --port "${PORT}"
  procd_set_param respawn 3600 5 5
  procd_set_param stdout 1
  procd_set_param stderr 1
  procd_close_instance
}
EOF

chmod +x /etc/init.d/m-series-nas
/etc/init.d/m-series-nas enable
/etc/init.d/m-series-nas restart

ROUTER_IP=$(uci get network.lan.ipaddr 2>/dev/null || echo "192.168.1.1")
echo "M-Series NAS started! Open http://${ROUTER_IP}:${PORT}/ on your TV, phone, or laptop."
