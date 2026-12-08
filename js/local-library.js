/**
 * CineFlix EDU — Local Movie & Custom Stream Library Manager
 * Supports drag-and-drop local MP4/WebM/MKV files (zero-copy Object URLs +
 * IndexedDB caching for files <= 80 MB), automatic HTML5 Canvas poster &
 * runtime extraction, local WebVTT subtitle attachment, and direct HTTPS URLs.
 */

const LocalLibrary = {
  DB_NAME: 'CineFlixLocalLibraryDB',
  STORE_NAME: 'mediaBlobs',
  STORAGE_KEY: 'cineflix_edu_custom_movies_v1',
  MAX_IDB_BYTES: 80 * 1024 * 1024, // 80 MB IndexedDB cache limit
  sessionObjectUrls: new Map(), // id -> { videoUrl, captionUrl }

  openDB() {
    return new Promise((resolve, reject) => {
      if (!window.indexedDB) return resolve(null);
      const req = indexedDB.open(this.DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(this.STORE_NAME)) {
          db.createObjectStore(this.STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    });
  },

  async saveBlob(key, blob) {
    try {
      const db = await this.openDB();
      if (!db) return false;
      return await new Promise((resolve) => {
        const tx = db.transaction(this.STORE_NAME, 'readwrite');
        tx.objectStore(this.STORE_NAME).put(blob, key);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      });
    } catch (_) {
      return false;
    }
  },

  async getBlob(key) {
    try {
      const db = await this.openDB();
      if (!db) return null;
      return await new Promise((resolve) => {
        const tx = db.transaction(this.STORE_NAME, 'readonly');
        const req = tx.objectStore(this.STORE_NAME).get(key);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => resolve(null);
      });
    } catch (_) {
      return null;
    }
  },

  async deleteBlob(key) {
    try {
      const db = await this.openDB();
      if (!db) return;
      const tx = db.transaction(this.STORE_NAME, 'readwrite');
      tx.objectStore(this.STORE_NAME).delete(key);
    } catch (_) {}
  },

  loadMetadata() {
    try {
      const raw = localStorage.getItem(this.STORAGE_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch (_) {
      return [];
    }
  },

  saveMetadata(list) {
    try {
      localStorage.setItem(this.STORAGE_KEY, JSON.stringify(list));
    } catch (_) {}
  },

  async hydrateItems() {
    const items = this.loadMetadata();
    for (const item of items) {
      if (item.sourceKind === 'local-file') {
        if (this.sessionObjectUrls.has(item.id)) {
          const urls = this.sessionObjectUrls.get(item.id);
          item.streams = [{ label: item.streamLabel || 'Local Video', resolution: item.resolution || 720, url: urls.videoUrl }];
          item.needsReattach = false;
        } else if (item.cachedInIdb) {
          const blob = await this.getBlob(`vid_${item.id}`);
          if (blob) {
            const videoUrl = URL.createObjectURL(blob);
            this.sessionObjectUrls.set(item.id, { videoUrl });
            item.streams = [{ label: item.streamLabel || 'Local Video (Cached)', resolution: item.resolution || 720, url: videoUrl }];
            item.needsReattach = false;
          } else {
            item.streams = [];
            item.needsReattach = true;
          }
        } else {
          item.streams = [];
          item.needsReattach = true;
        }

        // Restore local VTT caption if cached
        if (item.hasLocalCaption && item.captionText) {
          const capUrl = URL.createObjectURL(new Blob([item.captionText], { type: 'text/vtt' }));
          item.captions = [{ lang: 'en', label: 'Local CC', src: capUrl }];
        }
      }
    }
    return items;
  },

  async addLocalFileMovie({ file, title, year, genres, synopsis, customPosterDataUrl, captionText }) {
    const id = `local-${Date.now()}`;
    const videoUrl = URL.createObjectURL(file);
    const inspected = await this.inspectVideoFile(videoUrl);

    const poster = customPosterDataUrl || inspected.posterDataUrl || 'assets/images/logo.jpg';
    const resolution = inspected.height || 720;
    const resTag =
      resolution >= 2000 ? '4K Local' : resolution >= 1000 ? '1080p Local' : resolution >= 700 ? '720p Local' : 'Local Video';
    const streamLabel = `${resolution}p Local (${file.name.split('.').pop().toUpperCase()})`;

    let cachedInIdb = false;
    if (file.size <= this.MAX_IDB_BYTES) {
      cachedInIdb = await this.saveBlob(`vid_${id}`, file);
    }

    this.sessionObjectUrls.set(id, { videoUrl });

    const captions = [];
    if (captionText) {
      const capUrl = URL.createObjectURL(new Blob([captionText], { type: 'text/vtt' }));
      captions.push({ lang: 'en', label: 'Local CC', src: capUrl });
    }

    const record = {
      id,
      title,
      year: year || new Date().getFullYear(),
      rating: 9.0,
      maturity: 'NR',
      type: 'movie',
      shelf: 'local',
      isCustom: true,
      isFeatureLength: (inspected.durationSec || 0) >= 2400,
      sourceKind: 'local-file',
      fileName: file.name,
      fileSizeMB: Math.round((file.size / (1024 * 1024)) * 10) / 10,
      cachedInIdb,
      needsReattach: false,
      durationSec: inspected.durationSec || 120,
      resolution,
      streamLabel,
      qualityBadge: resTag,
      genres: genres.length ? genres : ['Local Media'],
      director: 'Local User Library',
      license: 'User Local File · Played Privately in Browser',
      poster,
      backdrop: poster,
      synopsis:
        synopsis ||
        `Local media file (${file.name}, ${(file.size / (1024 * 1024)).toFixed(1)} MB) loaded directly into M-Series via the HTML5 File API.`,
      cast: ['Local Device Storage'],
      hasLocalCaption: Boolean(captionText),
      captionText: captionText ? captionText.slice(0, 250000) : '',
      streams: [{ label: streamLabel, resolution, url: videoUrl }],
      captions,
    };

    const existing = this.loadMetadata();
    // Save lightweight metadata (strip ephemeral blob URLs before serializing)
    const serializable = { ...record, streams: [], captions: [] };
    existing.unshift(serializable);
    this.saveMetadata(existing);

    return record;
  },

  async reattachLocalFile(id, file) {
    const list = this.loadMetadata();
    const meta = list.find((m) => m.id === id);
    if (!meta) return null;

    const videoUrl = URL.createObjectURL(file);
    let cachedInIdb = false;
    if (file.size <= this.MAX_IDB_BYTES) {
      cachedInIdb = await this.saveBlob(`vid_${id}`, file);
    }
    meta.cachedInIdb = cachedInIdb;
    meta.fileName = file.name;
    this.saveMetadata(list);
    this.sessionObjectUrls.set(id, { videoUrl });
    return videoUrl;
  },

  addStreamUrlMovie({ url, title, year, genres, synopsis, posterUrl, customPosterDataUrl, durationMin }) {
    const id = `custom-url-${Date.now()}`;
    const poster = customPosterDataUrl || posterUrl || 'assets/images/logo.jpg';
    const durSec = Math.max(60, (parseInt(durationMin, 10) || 90) * 60);

    const record = {
      id,
      title,
      year: year || new Date().getFullYear(),
      rating: 8.5,
      maturity: 'NR',
      type: 'movie',
      shelf: 'local',
      isCustom: true,
      isFeatureLength: durSec >= 2400,
      sourceKind: 'stream-url',
      needsReattach: false,
      durationSec: durSec,
      qualityBadge: 'Custom Stream',
      genres: genres.length ? genres : ['Custom'],
      director: 'Custom Stream Source',
      license: 'User-Provided Direct Stream URL',
      poster,
      backdrop: poster,
      synopsis:
        synopsis || 'Custom direct MP4/WebM video stream added to your personal M-Series library.',
      cast: ['Custom Media'],
      streams: [{ label: 'Direct Stream', resolution: 720, url }],
      captions: [],
    };

    const existing = this.loadMetadata();
    existing.unshift(record);
    this.saveMetadata(existing);
    return record;
  },

  async removeCustomMovie(id) {
    const existing = this.loadMetadata().filter((m) => m.id !== id);
    this.saveMetadata(existing);
    const urls = this.sessionObjectUrls.get(id);
    if (urls?.videoUrl) {
      try {
        URL.revokeObjectURL(urls.videoUrl);
      } catch (_) {}
      this.sessionObjectUrls.delete(id);
    }
    await this.deleteBlob(`vid_${id}`);
  },

  inspectVideoFile(objectUrl) {
    return new Promise((resolve) => {
      const vid = document.createElement('video');
      vid.muted = true;
      vid.playsInline = true;
      vid.preload = 'metadata';
      vid.src = objectUrl;

      let settled = false;
      const done = (result) => {
        if (settled) return;
        settled = true;
        vid.removeAttribute('src');
        vid.load();
        resolve(result);
      };

      const timeout = setTimeout(() => {
        done({ durationSec: Math.round(vid.duration) || 120, height: vid.videoHeight || 720, posterDataUrl: null });
      }, 4500);

      vid.addEventListener('loadedmetadata', () => {
        const dur = Number.isFinite(vid.duration) ? Math.round(vid.duration) : 120;
        const seekTo = dur > 15 ? Math.min(dur * 0.12, 45) : Math.min(1, dur / 2);
        try {
          vid.currentTime = seekTo;
        } catch (_) {
          clearTimeout(timeout);
          done({ durationSec: dur, height: vid.videoHeight || 720, posterDataUrl: null });
        }
      });

      vid.addEventListener('seeked', () => {
        clearTimeout(timeout);
        let posterDataUrl = null;
        try {
          const vw = vid.videoWidth || 640;
          const vh = vid.videoHeight || 360;
          // Crop center into crisp 400x600 (2:3) poster or letterbox nicely
          const cw = 360;
          const ch = 540;
          const canvas = document.createElement('canvas');
          canvas.width = cw;
          canvas.height = ch;
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#0f1015';
          ctx.fillRect(0, 0, cw, ch);

          const targetRatio = cw / ch;
          const srcRatio = vw / vh;
          let sx = 0, sy = 0, sw = vw, sh = vh;
          if (srcRatio > targetRatio) {
            sw = vh * targetRatio;
            sx = (vw - sw) / 2;
          } else {
            sh = vw / targetRatio;
            sy = (vh - sh) / 2;
          }
          ctx.drawImage(vid, sx, sy, sw, sh, 0, 0, cw, ch);
          posterDataUrl = canvas.toDataURL('image/jpeg', 0.8);
        } catch (_) {}

        done({
          durationSec: Number.isFinite(vid.duration) ? Math.round(vid.duration) : 120,
          height: vid.videoHeight || 720,
          posterDataUrl,
        });
      });

      vid.addEventListener('error', () => {
        clearTimeout(timeout);
        done({ durationSec: 120, height: 720, posterDataUrl: null });
      });
    });
  },

  readImageAsDataURL(file) {
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          const maxW = 420;
          const scale = Math.min(1, maxW / img.width);
          const canvas = document.createElement('canvas');
          canvas.width = Math.round(img.width * scale);
          canvas.height = Math.round(img.height * scale);
          canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL('image/jpeg', 0.82));
        };
        img.onerror = () => resolve(reader.result);
        img.src = reader.result;
      };
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(file);
    });
  },

  parseFilename(filename) {
    const clean = filename.replace(/\.[^/.]+$/, '');
    const yearMatch = clean.match(/\b(19\d{2}|20\d{2})\b/);
    const year = yearMatch ? parseInt(yearMatch[1], 10) : new Date().getFullYear();
    let title = clean
      .replace(/\b(19\d{2}|20\d{2})\b.*/, '')
      .replace(/\b(1080p|720p|480p|2160p|4k|bluray|webrip|web-dl|x264|x265|hevc|hdrip)\b.*/i, '')
      .replace(/[._-]+/g, ' ')
      .trim();
    if (!title) title = clean.replace(/[._-]+/g, ' ').trim();
    // Title-case nicely if all lowercase
    if (title === title.toLowerCase()) {
      title = title.replace(/\b\w/g, (c) => c.toUpperCase());
    }
    return { title, year };
  },
};
