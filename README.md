<p align="center">
  <img src="assets/images/logo.jpg" alt="M-Series App Logo" width="120">
</p>

<h1 align="center">M-Series — OpenWrt Home Cinema</h1>

<p align="center">
  A portable, zero-dependency private home streaming platform built to stream movies from a <strong>USB hard drive connected to an OpenWrt router</strong> directly to your <strong>Smart TV (<code>M-Series.apk</code>)</strong>, phone, and laptop — with built-in browser uploads straight onto the router's drive.
</p>

<p align="center">
  <img src="android-tv-app/app/src/main/res/drawable-xhdpi/tv_banner.png" alt="M-Series Android TV Banner" width="320">
</p>

## Screenshots (Android TV)

| Home Screen | Router Drive Setup |
|---|---|
| ![M-Series Home Screen](assets/screenshots/01-home-screen.png) | ![OpenWrt Router Drive Setup](assets/screenshots/02-router-drive-modal.png) |

| Add / Upload Media |
|---|
| ![Add Movie & Upload Modal](assets/screenshots/03-add-movie-modal.png) |

## Included Files
- **`M-Series.apk`** — Ready-to-install, signed (v2+v3) Android TV / Google TV / Fire TV APK (`minSdk 24`, Android 7.0–15+) with Leanback TV banner, D-Pad remote navigation, fullscreen video, file upload picker, and VLC/MX Player `intent://` support.
- **`SETUP_GUIDE.md`** — Complete step-by-step OpenWrt HDD mounting, server setup, TV sideloading, and troubleshooting guide.
- **`index.html`, `manifest.json`, `sw.js`, `css/`, `js/`, `assets/`** — M-Series Web & Smart TV PWA interface for streaming your OpenWrt Router USB Hard Drive movies and local device media.
- **`openwrt-nas/`** — Router backend & setup scripts:
  - `m_series_nas_server.py` (Python 3 Home NAS server — HTTP 206 streaming + chunked HDD uploads)
  - `setup-openwrt-python-service.sh` (OpenWrt `/etc/init.d/m-series-nas` auto-start service)
  - `setup-openwrt-lighttpd-webdav.sh` (Small-flash 16 MB router WebDAV setup — no Python required)
- **`android-tv-app/`** — Full source code for `M-Series.apk`.
- **`start-m-series.bat`** — Double-click on Windows to test the complete M-Series NAS server locally on `http://localhost:8090/`.

See [`SETUP_GUIDE.md`](SETUP_GUIDE.md) for step-by-step home installation instructions.
