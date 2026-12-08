#!/bin/sh
# ==============================================================================
# M-Series OpenWrt Lightweight WebDAV + HTTP Setup (for small-flash routers!)
# Runs on routers with 16 MB+ flash — NO Python required.
#
# What this script configures:
#   1. Installs USB storage & filesystem drivers + lighttpd + lighttpd-mod-webdav
#   2. Creates /mnt/sda1/movies and /mnt/sda1/M-Series (or custom paths)
#   3. Configures lighttpd on port 8088 serving:
#        - M-Series Web UI at  http://<router-ip>:8088/
#        - USB HDD Movies at   http://<router-ip>:8088/movies/
#          with PROPFIND directory listing, HTTP 206 Byte-Range streaming,
#          PUT browser uploads directly onto your hard drive, and CORS headers!
# ==============================================================================

set -e

MEDIA_DIR="${1:-/mnt/sda1/movies}"
WEB_DIR="${2:-/mnt/sda1/M-Series}"
PORT="${3:-8088}"

echo "[1/4] Updating opkg and installing lighttpd + WebDAV + USB storage support..."
opkg update
opkg install kmod-usb-storage block-mount kmod-fs-ext4 kmod-fs-exfat ntfs3-mount \
  lighttpd lighttpd-mod-webdav lighttpd-mod-setenv lighttpd-mod-alias

echo "[2/4] Ensuring directories exist: $MEDIA_DIR and $WEB_DIR"
mkdir -p "$MEDIA_DIR" "$WEB_DIR" "${MEDIA_DIR}/.upload_tmp"

echo "[3/4] Writing /etc/lighttpd/conf.d/90-m-series-nas.conf ..."
cat <<EOF > /etc/lighttpd/conf.d/90-m-series-nas.conf
# M-Series OpenWrt USB Drive WebDAV + Streaming Config
server.modules += ( "mod_alias", "mod_setenv", "mod_webdav" )

\$SERVER["socket"] == ":${PORT}" {
  server.document-root = "${WEB_DIR}"
  index-file.names = ( "index.html" )
  dir-listing.activate = "enable"

  # Allow large movie uploads (up to 8 GB) streamed directly to USB HDD temp dir
  server.max-request-size = 8388608
  server.upload-dirs = ( "${MEDIA_DIR}/.upload_tmp" )

  # CORS headers so Smart TV PWA / M-Series.apk can connect over LAN
  setenv.add-response-header = (
    "Access-Control-Allow-Origin" => "*",
    "Access-Control-Allow-Methods" => "GET, HEAD, PUT, DELETE, PROPFIND, OPTIONS",
    "Access-Control-Allow-Headers" => "Content-Type, Depth, Range, Authorization",
    "Access-Control-Expose-Headers" => "Content-Length, Content-Range, Accept-Ranges"
  )

  alias.url += ( "/movies" => "${MEDIA_DIR}" )

  \$HTTP["url"] =~ "^/movies($|/)" {
    webdav.activate = "enable"
    webdav.is-readonly = "disable"
    dir-listing.activate = "enable"
  }
}
EOF

echo "[4/4] Enabling and restarting lighttpd..."
/etc/init.d/lighttpd enable
/etc/init.d/lighttpd restart

ROUTER_IP=$(uci get network.lan.ipaddr 2>/dev/null || echo "192.168.1.1")
echo ""
echo "=================================================================="
echo "M-Series OpenWrt WebDAV Ready!"
echo "  Copy M-Series files to : ${WEB_DIR}"
echo "  USB Movies folder      : ${MEDIA_DIR}"
echo "  Open on your Smart TV  : http://${ROUTER_IP}:${PORT}/"
echo "  WebDAV URL in M-Series : http://${ROUTER_IP}:${PORT}/movies/"
echo "=================================================================="
