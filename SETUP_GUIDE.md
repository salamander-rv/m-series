# M-Series — OpenWrt Router USB Hard Drive & Smart TV Setup Guide

This guide walks you through plugging a USB hard drive into your **OpenWrt router**, serving your personal movies over home Wi-Fi, uploading new movies from your phone or laptop directly onto the router drive, and installing **`M-Series.apk`** on your Smart TV.

> [!IMPORTANT]
> **Included in this repository:**
> - **Standalone TV Installer APK (`85 KB`, signed v2+v3, Android 7.0–15+):** [`M-Series.apk`](./M-Series.apk)
> - **Web/TV UI + OpenWrt Server Scripts:** Root folder & [`openwrt-nas/`](./openwrt-nas) *(download ZIP from GitHub or clone the repo)*

---

## 1. Prepare Your USB Hard Drive (On Your Laptop First)

1. **Filesystem format:**
   - **ext4** is fastest and most reliable on OpenWrt.
   - **exFAT** or **NTFS** also work cleanly once the OpenWrt driver packages are installed below.
2. **Copy `M-Series` onto the USB drive:**
   - Unzip `M-Series.zip` onto the root of your USB hard drive so you have an **`M-Series/`** folder.
   - Create a **`movies/`** folder at the root of the USB drive and drop in a test `.mp4` movie.
   - Your USB drive root should look like:
     ```text
     USB Drive Root (/mnt/sda1)
     ├── M-Series/
     │   ├── index.html
     │   ├── M-Series.apk
     │   ├── SETUP_GUIDE.md
     │   ├── start-m-series.bat
     │   ├── css/  js/  assets/
     │   └── openwrt-nas/
     └── movies/
         ├── MyMovie.2025.1080p.mp4
         ├── MyMovie.2025.1080p.jpg    (optional matching poster)
         └── MyMovie.2025.1080p.vtt    (optional matching subtitles)
     ```

> [!TIP]
> **Power Tip for 2.5" Spinning External HDDs:** Many routers supply only `500 mA` on USB 2.0 ports. If a spinning hard drive clicks, repeatedly disconnects, or doesn't show up as `/dev/sda1`, plug it into the router through an **externally powered USB hub** (or use a USB SSD / externally powered 3.5" HDD).

---

## 2. Connect & Auto-Mount the HDD on Your OpenWrt Router

1. Plug the USB hard drive into your OpenWrt router's USB port.
2. Connect your laptop to your home Wi-Fi and SSH into OpenWrt (replace `192.168.1.1` if your router uses a different LAN IP):
   ```sh
   ssh root@192.168.1.1
   ```
3. Install USB storage & filesystem drivers:
   ```sh
   opkg update
   opkg install kmod-usb-storage block-mount kmod-fs-ext4 kmod-fs-exfat ntfs3-mount
   ```
4. Verify your drive is detected (`block info` should list `/dev/sda1`) and mount it:
   ```sh
   block info
   mkdir -p /mnt/sda1
   mount /dev/sda1 /mnt/sda1
   ls /mnt/sda1
   ```
5. **Enable Auto-Mount after router reboots:**
   - Open OpenWrt LuCI in your browser (`http://192.168.1.1`) → **System → Mount Points**.
   - Click **Generate Config** → locate `/dev/sda1` → set Mount Point to **`/mnt/sda1`** → check **Enabled** → **Save & Apply**.

---

## 3. Start the M-Series Media Server on OpenWrt

Check how much free flash storage your router has:
```sh
df -h /overlay
```
Choose **Option A** or **Option B** based on your router:

| Option | Best For | Port | Features |
| :--- | :--- | :--- | :--- |
| **Option A: Python NAS Server** *(Recommended)* | ARM/x86 routers, Raspberry Pi, GL.iNet, ≥ 15 MB free flash | `8090` | Auto-connects TV app, live disk-space GB readout, multi-GB streaming uploads, sidecar poster/subtitle pairing, JSON metadata |
| **Option B: Lighttpd WebDAV** | Small-flash routers (8–16 MB flash, no Python needed) | `8088` | Ultra-lightweight, WebDAV directory scan, HTTP 206 streaming, browser uploads (`PUT`) |

### Option A: Python 3 NAS Server (Recommended)
```sh
opkg install python3-light
sh /mnt/sda1/M-Series/openwrt-nas/setup-openwrt-python-service.sh \
  /mnt/sda1/M-Series /mnt/sda1/movies 8090
```
- Registers `/etc/init.d/m-series-nas` so M-Series **starts automatically every time your router powers on**.
- Verify from your laptop browser: open **`http://192.168.1.1:8090/`** — you should immediately see the green **`Drive`** badge and your **`OpenWrt Router Drive`** shelf!

### Option B: Lightweight OpenWrt WebDAV (Small-Flash Routers)
```sh
sh /mnt/sda1/M-Series/openwrt-nas/setup-openwrt-lighttpd-webdav.sh \
  /mnt/sda1/movies /mnt/sda1/M-Series 8088
```
- Verify from your laptop browser: open **`http://192.168.1.1:8088/`** → click **Router Drive** in the top bar → select **OpenWrt WebDAV** → enter `http://192.168.1.1:8088/movies` → click **Connect & Sync Drive**.

> [!NOTE]
> OpenWrt's default LAN firewall (`lan` zone = `ACCEPT` for Input) already allows devices on your home Wi-Fi to reach ports `8090` / `8088` while keeping WAN (the public internet) completely blocked. Never forward these ports on WAN.

---

## 4. Install `M-Series.apk` on Your Smart TV

`M-Series.apk` (Android 7.0+ / API 24–34) includes the **M-Series Android TV Leanback banner**, full-screen hardware-accelerated video playback, automatic **10-Foot TV D-Pad Mode**, and **1-click VLC / MX Player handoff** for `.mkv` files.

### First: Allow Installing Apps from Unknown Sources on TV
- **Android TV / Google TV:** Settings → **Apps** → **Security & Restrictions** → **Unknown Sources** → enable for your File Manager / Downloader app.
- **Amazon Fire TV / Firestick:** Settings → **My Fire TV** → **Developer Options** → **Install Unknown Apps** → enable for your File Manager / Downloader app.

### Choose Any of These 3 Ways to Install `M-Series.apk`

#### Method 1: USB Flash Drive (Simplest)
1. Copy `M-Series.apk` onto a USB stick and plug it into your TV.
2. Open a file manager on your TV (e.g., *File Commander*, *FX*, or *X-plore*), select `M-Series.apk`, and click **Install**.

#### Method 2: Wireless from Your Phone (*Send Files to TV*)
1. Install **Send Files to TV** from the Play Store on both your phone and TV.
2. Put `M-Series.apk` on your phone, tap **Send** on phone and **Receive** on TV.
3. Open the received APK on your TV and click **Install**.

#### Method 3: From Your Laptop over Wi-Fi (`adb`)
1. On your TV, enable **Developer Options** (Settings → About → click **Build** 7 times) → turn on **USB / Network Debugging**.
2. From your laptop terminal (replace `<TV_IP>` with your TV's IP address):
   ```sh
   adb connect <TV_IP>:5555
   adb install -r M-Series.apk
   ```

---

## 5. First Launch & TV Remote Controls

1. Open **M-Series** from your Android TV / Fire TV home screen (look for the amber **M-Series — OpenWrt Home TV** banner).
2. On first launch, enter your OpenWrt router URL:
   - Option A (Python NAS): **`http://192.168.1.1:8090/`**
   - Option B (WebDAV): **`http://192.168.1.1:8088/`** (or click the **Use :8088 (WebDAV)** button)
3. Click **Connect**—your router URL is saved permanently!

### TV Remote Shortcuts
| Remote Button | Action |
| :--- | :--- |
| **D-Pad Arrows** (`↑ ↓ ← →`) | Navigate movie shelves, modal buttons, and episodes |
| **OK / Center / Enter** | Open movie details or start playback |
| **Back** | Close fullscreen video → close modal → press twice to exit M-Series |
| **Menu / Info** *(or **Long-Press Back**)* | Change / update your OpenWrt Router URL anytime |
| **Left / Right** *(inside video player)* | Rewind / Fast-Forward 10 seconds |
| **Play / Pause / OK** *(inside player)* | Toggle Play / Pause |

---

## 6. Uploading Movies from Your Phone or Laptop onto the Router Drive

Once your OpenWrt router is running, you never need to unplug the hard drive again:
1. On any phone or laptop on your home Wi-Fi, open **`http://192.168.1.1:8090/`** (or `:8088/`).
2. Click **`+ Add Movie`** → **`Upload to Router Drive`**.
3. Drag & drop (or pick) your `.mp4`, `.mkv`, `.webm`, or `.mov` file—plus an optional poster image (`.jpg`/`.png`) and subtitle file (`.vtt`).
4. Click **Upload to Drive**. Watch the real-time progress & MB/s speed bar.
5. As soon as it hits **100%**, press **Sync Drive** (or refresh) on your TV and your new movie appears right in the **OpenWrt Router Drive** shelf!

---

## 7. Quick Troubleshooting

| Symptom | Cause & Fix |
| :--- | :--- |
| **HDD not showing in `block info`** | Check USB power—2.5" mechanical HDDs often need a powered USB hub. Also check `dmesg \| tail -n 30` over SSH. |
| **TV app says "Could not reach 192.168.1.1:8090"** | Verify TV is on the same Wi-Fi (not a guest network). Check `ps \| grep m_series` on OpenWrt and confirm your router's LAN IP (`uci get network.lan.ipaddr`). |
| **`.mkv` plays with no audio on TV** | Browser `<video>` natively decodes **MP4 (H.264/AAC)**. For `.mkv` with AC3/DTS/EAC3 audio, open the movie card and click **Open in VLC / TV Player** (install **VLC for Android** from the TV Play Store once). |
| **Upload fails with "Insufficient space"** | Check free space on your USB drive (`df -h /mnt/sda1`). For Lighttpd WebDAV mode, make sure `server.upload-dirs` points to `/mnt/sda1/movies/.upload_tmp` (not router RAM `/tmp`). |
| **Want to test on Windows before going home?** | Unzip `M-Series.zip` on your laptop and double-click `start-m-series.bat`—it launches `m_series_nas_server.py` locally on `http://localhost:8090/`. |
