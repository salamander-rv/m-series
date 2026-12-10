/**
 * CineFlix — OpenWrt Router / USB Hard Drive NAS Client
 * Supports 3 router protocols:
 *   1. 'cineflix-api' : CineFlix Python NAS Server (auto-detected on same-origin!)
 *   2. 'webdav'       : OpenWrt lighttpd-mod-webdav / nginx (PROPFIND + PUT upload + DELETE)
 *   3. 'http-index'   : Plain OpenWrt uhttpd / HTTP auto-index directory listing (read-only)
 */

const RouterNAS = {
  CONFIG_KEY: 'cineflix_router_nas_config_v1',
  VIDEO_RE: /\.(mp4|webm|mkv|mov|m4v)$/i,
  IMAGE_RE: /\.(jpe?g|png|webp)$/i,

  config: null,
  status: {
    connected: false,
    mode: null,
    baseUrl: '',
    uploadSupported: false,
    deleteSupported: false,
    diskFreeGB: null,
    diskTotalGB: null,
    diskUsedPct: null,
    mediaDir: '',
    movieCount: 0,
    lastSyncedAt: null,
    error: null,
  },

  loadConfig() {
    try {
      const raw = localStorage.getItem(this.CONFIG_KEY);
      this.config = raw ? JSON.parse(raw) : null;
    } catch (_) {
      this.config = null;
    }
    return this.config;
  },

  saveConfig(cfg) {
    this.config = cfg;
    try {
      if (cfg) {
        localStorage.setItem(this.CONFIG_KEY, JSON.stringify(cfg));
      } else {
        localStorage.removeItem(this.CONFIG_KEY);
      }
    } catch (_) {}
  },

  authHeader(cfg) {
    if (!cfg || !cfg.username) return {};
    try {
      return { Authorization: 'Basic ' + btoa(`${cfg.username}:${cfg.password || ''}`) };
    } catch (_) {
      return {};
    }
  },

  normalizeBaseUrl(url) {
    return (url || '').trim().replace(/\/+$/, '');
  },

  /**
   * Auto-detect if CineFlix is being served directly by cineflix_nas_server.py
   * on the same origin (e.g. http://192.168.1.1:8090/).
   */
  async autoConnect() {
    const saved = this.loadConfig();
    if (saved && saved.baseUrl) {
      try {
        return await this.connectAndScan(saved, { persist: false });
      } catch (err) {
        this.status.connected = false;
        this.status.error = err.message;
      }
    }

    // Try same-origin CineFlix NAS API when served over http(s)
    if (window.location.protocol === 'http:' || window.location.protocol === 'https:') {
      try {
        const probe = await fetch('/api/health', { cache: 'no-store' });
        if (probe.ok) {
          const data = await probe.json();
          if (
            data &&
            data.ok &&
            (data.server === 'M-Series-OpenWrt-NAS' || data.server === 'CineFlix-OpenWrt-NAS')
          ) {
            const autoCfg = {
              mode: 'cineflix-api',
              baseUrl: window.location.origin,
              username: '',
              password: '',
              autoDetected: true,
            };
            return await this.connectAndScan(autoCfg, { persist: false });
          }
        }
      } catch (_) {}
    }

    return [];
  },

  async connectAndScan(cfg, { persist = true } = {}) {
    const clean = {
      mode: cfg.mode || 'cineflix-api',
      baseUrl: this.normalizeBaseUrl(cfg.baseUrl),
      username: (cfg.username || '').trim(),
      password: cfg.password || '',
      autoDetected: Boolean(cfg.autoDetected),
    };

    if (!clean.baseUrl || !/^https?:\/\//i.test(clean.baseUrl)) {
      throw new Error('Please enter a valid router URL starting with http:// or https://');
    }

    let movies = [];
    if (clean.mode === 'cineflix-api') {
      movies = await this.scanCineFlixApi(clean);
    } else if (clean.mode === 'webdav') {
      movies = await this.scanWebDAV(clean);
    } else {
      movies = await this.scanHttpAutoIndex(clean);
    }

    this.config = clean;
    if (persist) this.saveConfig(clean);
    this.status.lastSyncedAt = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    this.status.movieCount = movies.length;
    this.status.error = null;
    return movies;
  },

  disconnect() {
    this.saveConfig(null);
    this.status = {
      connected: false,
      mode: null,
      baseUrl: '',
      uploadSupported: false,
      deleteSupported: false,
      diskFreeGB: null,
      diskTotalGB: null,
      diskUsedPct: null,
      mediaDir: '',
      movieCount: 0,
      lastSyncedAt: null,
      error: null,
    };
  },

  // =========================================================================
  // MODE 1: CINEFLIX PYTHON NAS SERVER API
  // =========================================================================
  async scanCineFlixApi(cfg) {
    const headers = { ...this.authHeader(cfg) };
    const healthRes = await fetch(`${cfg.baseUrl}/api/health`, { headers, cache: 'no-store' });
    if (!healthRes.ok) {
      throw new Error(`Router API returned HTTP ${healthRes.status}`);
    }
    const health = await healthRes.json();
    if (!health || !health.ok) {
      throw new Error('Unexpected response from /api/health');
    }

    const listRes = await fetch(`${cfg.baseUrl}/api/movies`, { headers, cache: 'no-store' });
    if (!listRes.ok) {
      throw new Error(`Failed to list movies (HTTP ${listRes.status})`);
    }
    const listData = await listRes.json();

    this.status.connected = true;
    this.status.mode = 'cineflix-api';
    this.status.baseUrl = cfg.baseUrl;
    this.status.uploadSupported = Boolean(health.uploadSupported);
    this.status.deleteSupported = true;
    this.status.diskFreeGB = health.diskFreeGB;
    this.status.diskTotalGB = health.diskTotalGB;
    this.status.diskUsedPct = health.diskUsedPct;
    this.status.mediaDir = health.mediaDir || '/mnt/sda1/movies';

    return (listData.movies || []).map((m) => this.resolveMovieUrls(m, cfg.baseUrl));
  },

  resolveMovieUrls(m, baseUrl) {
    const abs = (u) => {
      if (!u) return '';
      if (/^https?:\/\//i.test(u) || u.startsWith('data:')) return u;
      return `${baseUrl}${u.startsWith('/') ? '' : '/'}${u}`;
    };

    const poster = m.poster
      ? abs(m.poster)
      : this.buildFallbackPoster(m.title, m.year, m.qualityBadge || 'ROUTER HDD');

    return {
      ...m,
      isRouterMedia: true,
      hasCustomPoster: Boolean(m.poster),
      shelf: 'router',
      poster,
      backdrop: poster,
      streams: (m.streams || []).map((s) => ({ ...s, url: abs(s.url) })),
      captions: (m.captions || []).map((c) => ({ ...c, src: abs(c.src) })),
    };
  },

  // =========================================================================
  // MODE 2: OPENWRT WEBDAV (lighttpd-mod-webdav / nginx)
  // =========================================================================
  async scanWebDAV(cfg) {
    const dirUrl = `${cfg.baseUrl}/`;
    const res = await fetch(dirUrl, {
      method: 'PROPFIND',
      headers: {
        Depth: '1',
        ...this.authHeader(cfg),
      },
    });

    if (!res.ok && res.status !== 207) {
      throw new Error(`WebDAV PROPFIND failed (HTTP ${res.status}). Check URL & CORS on OpenWrt.`);
    }

    const xmlText = await res.text();
    const doc = new DOMParser().parseFromString(xmlText, 'application/xml');
    const responses = Array.from(doc.getElementsByTagNameNS('*', 'response'));
    const entries = [];

    for (const node of responses) {
      const hrefNode = node.getElementsByTagNameNS('*', 'href')[0];
      if (!hrefNode) continue;
      const href = hrefNode.textContent.trim();
      if (href.endsWith('/')) continue;

      const sizeNode = node.getElementsByTagNameNS('*', 'getcontentlength')[0];
      const sizeBytes = sizeNode ? parseInt(sizeNode.textContent, 10) || 0 : 0;
      const fullUrl = new URL(href, dirUrl).href;
      const fileName = decodeURIComponent(fullUrl.split('/').pop() || '');
      if (!fileName || fileName.startsWith('.')) continue;

      entries.push({ fileName, fullUrl, sizeBytes });
    }

    this.status.connected = true;
    this.status.mode = 'webdav';
    this.status.baseUrl = cfg.baseUrl;
    this.status.uploadSupported = true;
    this.status.deleteSupported = true;
    this.status.diskFreeGB = null;
    this.status.diskTotalGB = null;
    this.status.diskUsedPct = null;
    this.status.mediaDir = dirUrl;

    return this.buildMoviesFromFlatEntries(entries);
  },

  // =========================================================================
  // MODE 3: PLAIN OPENWRT HTTP AUTO-INDEX (uhttpd / lighttpd read-only)
  // =========================================================================
  async scanHttpAutoIndex(cfg) {
    const dirUrl = `${cfg.baseUrl}/`;
    const res = await fetch(dirUrl, { headers: this.authHeader(cfg), cache: 'no-store' });
    if (!res.ok) {
      throw new Error(`Directory fetch failed (HTTP ${res.status})`);
    }
    const html = await res.text();
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const links = Array.from(doc.querySelectorAll('a[href]'));
    const entries = [];
    const seen = new Set();

    for (const a of links) {
      const href = a.getAttribute('href');
      if (!href || href.startsWith('?') || href.startsWith('#') || href.endsWith('/') || href === '../') continue;
      const fullUrl = new URL(href, dirUrl).href;
      if (seen.has(fullUrl)) continue;
      seen.add(fullUrl);
      const fileName = decodeURIComponent(fullUrl.split('/').pop() || '');
      if (!fileName || fileName.startsWith('.')) continue;
      entries.push({ fileName, fullUrl, sizeBytes: 0 });
    }

    this.status.connected = true;
    this.status.mode = 'http-index';
    this.status.baseUrl = cfg.baseUrl;
    this.status.uploadSupported = false;
    this.status.deleteSupported = false;
    this.status.diskFreeGB = null;
    this.status.diskTotalGB = null;
    this.status.diskUsedPct = null;
    this.status.mediaDir = dirUrl;

    return this.buildMoviesFromFlatEntries(entries);
  },

  buildMoviesFromFlatEntries(entries) {
    const byStemImage = new Map();
    const byStemVtt = new Map();

    for (const e of entries) {
      const stem = e.fileName.replace(/\.[^/.]+$/, '').toLowerCase();
      if (this.IMAGE_RE.test(e.fileName)) {
        byStemImage.set(stem, e.fullUrl);
      } else if (/\.vtt$/i.test(e.fileName)) {
        if (!byStemVtt.has(stem)) byStemVtt.set(stem, []);
        byStemVtt.get(stem).push({ lang: 'en', label: 'Subtitles', src: e.fullUrl });
      }
    }

    const movies = [];
    for (const e of entries) {
      if (!this.VIDEO_RE.test(e.fileName)) continue;
      const stem = e.fileName.replace(/\.[^/.]+$/, '');
      const ext = (e.fileName.split('.').pop() || 'mp4').toUpperCase();
      const parsed = LocalLibrary.parseFilename(e.fileName);
      const sizeMB = e.sizeBytes ? Math.round((e.sizeBytes / (1024 * 1024)) * 10) / 10 : 0;
      const qualityBadge = sizeMB ? `HDD · ${ext}` : `Router · ${ext}`;
      const poster =
        byStemImage.get(stem.toLowerCase()) ||
        this.buildFallbackPoster(parsed.title, parsed.year, qualityBadge);

      const id = 'dav-' + btoa(unescape(encodeURIComponent(e.fileName))).replace(/[^a-zA-Z0-9]/g, '').slice(0, 14);
      movies.push({
        id,
        title: parsed.title,
        year: parsed.year,
        rating: 8.5,
        maturity: 'NR',
        type: 'movie',
        shelf: 'router',
        isRouterMedia: true,
        isFeatureLength: sizeMB >= 200 || sizeMB === 0,
        durationSec: 5400,
        qualityBadge,
        genres: ['Router Drive'],
        director: 'OpenWrt USB Hard Drive',
        license: sizeMB ? `OpenWrt Drive · ${sizeMB} MB (${ext})` : `OpenWrt Drive (${ext})`,
        fileName: e.fileName,
        fileExt: ext.toLowerCase(),
        fileSizeMB: sizeMB,
        remoteUrl: e.fullUrl,
        poster,
        backdrop: poster,
        synopsis: `Stored on your OpenWrt router USB drive (${e.fileName}${sizeMB ? `, ${sizeMB} MB` : ''}). Streamed directly over LAN.`,
        cast: ['Home Media Drive'],
        streams: [{ label: `${ext}${sizeMB ? ` · ${sizeMB} MB` : ' Stream'}`, resolution: 720, url: e.fullUrl }],
        captions: byStemVtt.get(stem.toLowerCase()) || [],
      });
    }

    return movies;
  },

  // =========================================================================
  // UPLOAD DIRECTLY TO OPENWRT HARD DRIVE (WITH REAL-TIME PROGRESS)
  // =========================================================================
  uploadToRouter({ file, posterFile, subtitleFile, title, year, genres, synopsis, durationSec, onProgress }) {
    if (!this.status.connected || !this.config) {
      return Promise.reject(new Error('Not connected to an OpenWrt Router Drive. Click "Router Drive" to connect first.'));
    }
    if (!this.status.uploadSupported) {
      return Promise.reject(new Error('Current connection is read-only. Switch to CineFlix NAS API or OpenWrt WebDAV to upload movies.'));
    }

    if (this.config.mode === 'cineflix-api') {
      return this.uploadViaCineFlixApi({
        file,
        posterFile,
        subtitleFile,
        title,
        year,
        genres,
        synopsis,
        durationSec,
        onProgress,
      });
    }

    return this.uploadViaWebDAV({ file, posterFile, subtitleFile, onProgress });
  },

  xhrUpload(method, url, blob, headers, onProgress) {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open(method, url, true);
      Object.entries(headers || {}).forEach(([k, v]) => {
        if (v !== undefined && v !== null && v !== '') xhr.setRequestHeader(k, String(v));
      });

      const startedAt = performance.now();
      xhr.upload.onprogress = (e) => {
        if (!e.lengthComputable || !onProgress) return;
        const elapsedSec = Math.max(0.1, (performance.now() - startedAt) / 1000);
        const speedMBs = e.loaded / (1024 * 1024) / elapsedSec;
        onProgress({
          loaded: e.loaded,
          total: e.total,
          pct: Math.min(100, Math.round((e.loaded / e.total) * 100)),
          speedMBs,
        });
      };

      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          let json = null;
          try {
            json = JSON.parse(xhr.responseText);
          } catch (_) {}
          resolve(json || { ok: true, status: xhr.status });
        } else {
          let errMsg = `Upload failed (HTTP ${xhr.status})`;
          try {
            const parsed = JSON.parse(xhr.responseText);
            if (parsed.error) errMsg = parsed.error;
          } catch (_) {}
          reject(new Error(errMsg));
        }
      };

      xhr.onerror = () => reject(new Error('Network error during upload. Check router Wi-Fi connection.'));
      xhr.onabort = () => reject(new Error('Upload canceled.'));
      xhr.send(blob);
    });
  },

  async uploadViaCineFlixApi({ file, posterFile, subtitleFile, title, year, genres, synopsis, durationSec, onProgress }) {
    const auth = this.authHeader(this.config);
    const result = await this.xhrUpload(
      'POST',
      `${this.config.baseUrl}/api/upload`,
      file,
      {
        ...auth,
        'Content-Type': file.type || 'application/octet-stream',
        'X-Upload-Kind': 'video',
        'X-File-Name': encodeURIComponent(file.name),
        'X-Movie-Title': encodeURIComponent(title || ''),
        'X-Movie-Year': year ? String(year) : '',
        'X-Movie-Genres': encodeURIComponent((genres || []).join(', ')),
        'X-Movie-Synopsis': encodeURIComponent(synopsis || ''),
        'X-Movie-Duration': durationSec ? String(Math.round(durationSec)) : '',
      },
      onProgress
    );

    const stem = result.stem || file.name.replace(/\.[^/.]+$/, '');

    // Optional sidecar poster upload
    if (posterFile) {
      await this.xhrUpload('POST', `${this.config.baseUrl}/api/upload`, posterFile, {
        ...auth,
        'Content-Type': posterFile.type || 'image/jpeg',
        'X-Upload-Kind': 'poster',
        'X-File-Name': encodeURIComponent(posterFile.name),
        'X-Target-Stem': encodeURIComponent(stem),
      });
    }

    // Optional sidecar WebVTT subtitle upload
    if (subtitleFile) {
      await this.xhrUpload('POST', `${this.config.baseUrl}/api/upload`, subtitleFile, {
        ...auth,
        'Content-Type': 'text/vtt',
        'X-Upload-Kind': 'subtitle',
        'X-File-Name': encodeURIComponent(subtitleFile.name),
        'X-Target-Stem': encodeURIComponent(stem),
      });
    }

    return result;
  },

  async uploadViaWebDAV({ file, posterFile, subtitleFile, onProgress }) {
    const auth = this.authHeader(this.config);
    const safeName = file.name.replace(/[\\/:*?"<>|]/g, '_');
    const stem = safeName.replace(/\.[^/.]+$/, '');
    const base = `${this.config.baseUrl}/`;

    await this.xhrUpload(
      'PUT',
      `${base}${encodeURIComponent(safeName)}`,
      file,
      { ...auth, 'Content-Type': file.type || 'application/octet-stream' },
      onProgress
    );

    if (posterFile) {
      const ext = (posterFile.name.split('.').pop() || 'jpg').toLowerCase();
      await this.xhrUpload(
        'PUT',
        `${base}${encodeURIComponent(`${stem}.${ext}`)}`,
        posterFile,
        { ...auth, 'Content-Type': posterFile.type || 'image/jpeg' }
      );
    }

    if (subtitleFile) {
      await this.xhrUpload(
        'PUT',
        `${base}${encodeURIComponent(`${stem}.vtt`)}`,
        subtitleFile,
        { ...auth, 'Content-Type': 'text/vtt' }
      );
    }

    return { ok: true, fileName: safeName, stem };
  },

  async deleteFolderFromRouter(folderPath) {
    if (!this.status.connected || !this.config || !this.status.deleteSupported) {
      throw new Error('Folder deletion is not supported on this connection.');
    }
    const headers = this.authHeader(this.config);
    if (this.config.mode === 'cineflix-api') {
      const res = await fetch(
        `${this.config.baseUrl}/api/folders?path=${encodeURIComponent(folderPath)}`,
        { method: 'DELETE', headers }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `Failed to delete folder (HTTP ${res.status})`);
      return data;
    }
    throw new Error('Folder deletion is only supported in M-Series Python NAS mode.');
  },

  async deleteFromRouter(movie) {
    if (!this.status.connected || !this.config || !this.status.deleteSupported) {
      throw new Error('Delete is not supported on this connection.');
    }
    const headers = this.authHeader(this.config);
    if (this.config.mode === 'cineflix-api') {
      const res = await fetch(`${this.config.baseUrl}/api/movies/${encodeURIComponent(movie.id)}`, {
        method: 'DELETE',
        headers,
      });
      if (!res.ok) throw new Error(`Failed to delete movie (HTTP ${res.status})`);
      return await res.json();
    }
    if (this.config.mode === 'webdav' && movie.remoteUrl) {
      const res = await fetch(movie.remoteUrl, { method: 'DELETE', headers });
      if (!res.ok) throw new Error(`WebDAV DELETE failed (HTTP ${res.status})`);
      return { ok: true };
    }
    throw new Error('Unsupported delete mode');
  },

  /**
   * Builds an Android TV intent:// link so .mkv / AC3 / DTS files stored on
   * your OpenWrt HDD can open straight into VLC, MX Player, or Nova Player!
   */
  buildExternalPlayerIntent(streamUrl, title) {
    try {
      const parsed = new URL(streamUrl);
      const scheme = parsed.protocol.replace(':', '');
      const hostAndPath = `${parsed.host}${parsed.pathname}${parsed.search}`;
      return `intent://${hostAndPath}#Intent;scheme=${scheme};type=video/*;S.title=${encodeURIComponent(title || 'Movie')};end`;
    } catch (_) {
      return streamUrl;
    }
  },

  /**
   * Generates a crisp cinema-styled fallback poster SVG when an HDD movie
   * doesn't have a sidecar .jpg/.png image yet.
   */
  buildFallbackPoster(title, year, badge) {
    const safeTitle = String(title || 'Router Movie')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
    const words = safeTitle.split(/\s+/);
    const lines = [];
    let current = '';
    for (const w of words) {
      if ((current + ' ' + w).trim().length > 14 && current) {
        lines.push(current);
        current = w;
      } else {
        current = (current + ' ' + w).trim();
      }
    }
    if (current) lines.push(current);
    const displayLines = lines.slice(0, 3);
    const textTspans = displayLines
      .map((line, i) => `<tspan x="200" dy="${i === 0 ? 0 : 42}">${line}</tspan>`)
      .join('');

    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="250" viewBox="0 0 400 250">
      <defs>
        <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#191b26"/>
          <stop offset="55%" stop-color="#0d0e14"/>
          <stop offset="100%" stop-color="#1f1408"/>
        </linearGradient>
        <radialGradient id="glow" cx="50%" cy="46%" r="52%">
          <stop offset="0%" stop-color="#fb8500" stop-opacity="0.3"/>
          <stop offset="100%" stop-color="#fb8500" stop-opacity="0"/>
        </radialGradient>
      </defs>
      <rect width="400" height="250" fill="url(#bg)"/>
      <rect width="400" height="250" fill="url(#glow)"/>
      <circle cx="200" cy="118" r="40" fill="none" stroke="#ffb703" stroke-opacity="0.55" stroke-width="2.5"/>
      <polygon points="189,97 221,118 189,139" fill="#fb8500"/>
      <text x="200" y="205" text-anchor="middle" fill="#ffb703" font-family="monospace" font-weight="700" font-size="14">${year || ''} · ${String(badge || 'ROUTER HDD').replace(/&/g, '&amp;')}</text>
    </svg>`;
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  },
};
