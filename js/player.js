/**
 * CineFlix EDU — Custom HTML5 Cinema Video Player
 * Features: Multi-resolution stream switching, WebVTT subtitles, playback speed,
 * Picture-in-Picture, keyboard shortcuts, live stream diagnostics HUD,
 * series Up-Next auto-advance, and localStorage progress persistence.
 */

class CinemaPlayer {
  constructor(callbacks = {}) {
    this.callbacks = callbacks;
    this.item = null;
    this.episodeIndex = 0;
    this.streamIndex = 0;
    this.activeCaptionLang = 'off';
    this.statsVisible = false;
    this.controlsTimeout = null;
    this.statsInterval = null;
    this.upNextInterval = null;
    this.lastSavedAt = 0;
    this.isSeeking = false;

    this.cacheDOM();
    this.bindEvents();
  }

  cacheDOM() {
    this.modal = document.getElementById('playerModal');
    this.container = document.getElementById('playerContainer');
    this.video = document.getElementById('cinemaVideo');
    this.titleEl = document.getElementById('playerTitle');
    this.subtitleEl = document.getElementById('playerSubtitle');
    this.spinner = document.getElementById('playerSpinner');
    this.bigPlayBtn = document.getElementById('playerBigPlay');
    this.errorOverlay = document.getElementById('playerError');
    this.errorMsg = document.getElementById('playerErrorMsg');
    this.externalBtn = document.getElementById('playerExternalBtn');
    this.retryBtn = document.getElementById('playerRetryBtn');
    this.fallbackBtn = document.getElementById('playerFallbackBtn');
    this.errorCloseBtn = document.getElementById('playerErrorCloseBtn');

    this.playPauseBtn = document.getElementById('btnPlayPause');
    this.rewindBtn = document.getElementById('btnRewind');
    this.forwardBtn = document.getElementById('btnForward');
    this.muteBtn = document.getElementById('btnMute');
    this.volumeSlider = document.getElementById('volumeSlider');
    this.timeDisplay = document.getElementById('playerTime');

    this.progressTrack = document.getElementById('progressTrack');
    this.progressBuffered = document.getElementById('progressBuffered');
    this.progressPlayed = document.getElementById('progressPlayed');
    this.progressThumb = document.getElementById('progressThumb');
    this.progressTooltip = document.getElementById('progressTooltip');

    this.qualitySelect = document.getElementById('qualitySelect');
    this.speedSelect = document.getElementById('speedSelect');
    this.captionSelect = document.getElementById('captionSelect');
    this.statsBtn = document.getElementById('btnStats');
    this.statsOverlay = document.getElementById('playerStatsHud');
    this.pipBtn = document.getElementById('btnPip');
    this.fullscreenBtn = document.getElementById('btnFullscreen');
    this.closeBtn = document.getElementById('playerCloseBtn');
    this.nextEpBtn = document.getElementById('btnNextEpisode');

    this.upNextBanner = document.getElementById('upNextBanner');
    this.upNextTitle = document.getElementById('upNextTitle');
    this.upNextCountdown = document.getElementById('upNextCountdown');
    this.upNextPlayNow = document.getElementById('upNextPlayNow');
    this.upNextCancel = document.getElementById('upNextCancel');
  }

  bindEvents() {
    this.closeBtn.addEventListener('click', () => this.close());
    this.playPauseBtn.addEventListener('click', () => this.togglePlay());
    this.bigPlayBtn.addEventListener('click', () => this.togglePlay());
    this.video.addEventListener('click', () => this.togglePlay());
    this.video.addEventListener('dblclick', () => this.toggleFullscreen());

    this.rewindBtn.addEventListener('click', () => this.seekRelative(-10));
    this.forwardBtn.addEventListener('click', () => this.seekRelative(10));

    this.muteBtn.addEventListener('click', () => this.toggleMute());
    this.volumeSlider.addEventListener('input', (e) => {
      this.video.volume = parseFloat(e.target.value);
      this.video.muted = this.video.volume === 0;
      this.updateVolumeUI();
    });

    this.qualitySelect.addEventListener('change', (e) => {
      this.switchQuality(parseInt(e.target.value, 10));
    });

    this.speedSelect.addEventListener('change', (e) => {
      this.video.playbackRate = parseFloat(e.target.value);
      this.callbacks.onToast?.(`Playback speed: ${this.video.playbackRate}x`, 'info');
    });

    this.captionSelect.addEventListener('change', (e) => {
      this.setCaptionLanguage(e.target.value);
    });

    this.statsBtn.addEventListener('click', () => this.toggleStats());
    this.pipBtn.addEventListener('click', () => this.togglePip());
    this.fullscreenBtn.addEventListener('click', () => this.toggleFullscreen());
    this.nextEpBtn.addEventListener('click', () => this.playNextEpisode());

    this.retryBtn.addEventListener('click', () => this.reloadCurrentStream());
    this.externalBtn?.addEventListener('click', () => {
      this.video.pause();
      this.video.removeAttribute('src');
      this.video.load();
    });
    this.errorCloseBtn?.addEventListener('click', () => this.close());
    this.fallbackBtn.addEventListener('click', () => {
      const streams = this.getActiveStreams();
      if (this.streamIndex < streams.length - 1) {
        this.switchQuality(streams.length - 1);
      } else {
        this.reloadCurrentStream();
      }
    });

    this.upNextPlayNow.addEventListener('click', () => this.playNextEpisode());
    this.upNextCancel.addEventListener('click', () => this.clearUpNext());

    // Progress bar scrubbing & hover preview
    const getSeekRatio = (clientX) => {
      const rect = this.progressTrack.getBoundingClientRect();
      return Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    };

    this.progressTrack.addEventListener('pointerdown', (e) => {
      this.isSeeking = true;
      this.progressTrack.setPointerCapture(e.pointerId);
      const ratio = getSeekRatio(e.clientX);
      if (this.video.duration) {
        this.video.currentTime = ratio * this.video.duration;
      }
      this.updateProgressUI();
    });

    this.progressTrack.addEventListener('pointermove', (e) => {
      const ratio = getSeekRatio(e.clientX);
      if (this.video.duration) {
        this.progressTooltip.textContent = CinemaPlayer.formatTime(ratio * this.video.duration);
        this.progressTooltip.style.left = `${ratio * 100}%`;
        this.progressTooltip.classList.add('visible');
      }
      if (this.isSeeking && this.video.duration) {
        this.video.currentTime = ratio * this.video.duration;
        this.updateProgressUI();
      }
    });

    this.progressTrack.addEventListener('pointerup', (e) => {
      if (this.isSeeking) {
        this.isSeeking = false;
        try {
          this.progressTrack.releasePointerCapture(e.pointerId);
        } catch (_) {}
        this.persistProgress(true);
      }
    });

    this.progressTrack.addEventListener('pointerleave', () => {
      this.progressTooltip.classList.remove('visible');
    });

    // Video lifecycle events
    this.video.addEventListener('waiting', () => this.setLoading(true));
    this.video.addEventListener('canplay', () => {
      this.setLoading(false);
      this.errorOverlay.classList.remove('visible');
    });
    this.video.addEventListener('playing', () => {
      this.setLoading(false);
      this.updatePlayPauseUI();
      this.scheduleControlsHide();
    });
    this.video.addEventListener('pause', () => {
      this.updatePlayPauseUI();
      this.showControls();
      this.persistProgress(true);
    });
    this.video.addEventListener('timeupdate', () => {
      if (!this.isSeeking) this.updateProgressUI();
      this.persistProgress(false);
    });
    this.video.addEventListener('progress', () => this.updateBufferedUI());
    this.video.addEventListener('loadedmetadata', () => this.updateProgressUI());
    this.video.addEventListener('ended', () => this.handleEnded());
    this.video.addEventListener('error', () => {
      this.setLoading(false);
      if (!this.item) return;
      this.showStreamError();
    });

    // Mouse idle control visibility
    this.container.addEventListener('mousemove', () => this.showControls(true));
    this.container.addEventListener('touchstart', () => this.showControls(true), { passive: true });

    // Keyboard & Android TV D-Pad shortcuts while player is open
    document.addEventListener('keydown', (e) => {
      if (!this.isOpen()) return;
      const activeEl = document.activeElement;
      const inSelect = activeEl?.tagName === 'SELECT';
      if (['INPUT', 'TEXTAREA'].includes(activeEl?.tagName)) return;

      if (e.key === 'Escape' || e.key === 'Backspace' || e.key === 'BrowserBack') {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (document.fullscreenElement) {
          document.exitFullscreen();
        } else {
          this.close();
        }
        return;
      }

      if (this.errorOverlay.classList.contains('visible')) {
        const errControls = Array.from(
          this.errorOverlay.querySelectorAll('button, a[href]')
        ).filter((el) => !el.hidden && el.offsetParent !== null && !el.disabled);
        const curIdx = errControls.indexOf(activeEl);

        if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
          e.preventDefault();
          e.stopImmediatePropagation();
          if (errControls.length) {
            const prevIdx = curIdx >= 0 ? (curIdx - 1 + errControls.length) % errControls.length : 0;
            errControls[prevIdx].focus();
          }
          return;
        }
        if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
          e.preventDefault();
          e.stopImmediatePropagation();
          if (errControls.length) {
            const nextIdx = curIdx >= 0 ? (curIdx + 1) % errControls.length : 0;
            errControls[nextIdx].focus();
          }
          return;
        }
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          e.stopImmediatePropagation();
          const target = curIdx >= 0 ? errControls[curIdx] : errControls[0];
          if (target) {
            target.focus();
            target.click();
          }
          return;
        }
        return;
      }

      const toolbarControls = Array.from(
        this.modal.querySelectorAll('.player-top-bar button, .player-controls button, .player-controls select, .player-error-overlay button, .player-error-overlay a[href]')
      ).filter((el) => !el.hidden && el.offsetParent !== null && !el.disabled);
      const focusedToolbarIdx = toolbarControls.indexOf(activeEl);

      // Inside <select> dropdown: let Up/Down change or Escape out
      if (inSelect && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
        return;
      }

      switch (e.key) {
        case 'Enter':
          if (focusedToolbarIdx >= 0 && !inSelect) {
            e.preventDefault();
            activeEl.click();
          } else if (!inSelect) {
            e.preventDefault();
            this.togglePlay();
            this.showControls(true);
          }
          break;
        case ' ':
        case 'k':
        case 'K':
          e.preventDefault();
          this.togglePlay();
          this.showControls(true);
          break;
        case 'ArrowLeft':
          e.preventDefault();
          if (focusedToolbarIdx >= 0) {
            const prevIdx = (focusedToolbarIdx - 1 + toolbarControls.length) % toolbarControls.length;
            toolbarControls[prevIdx].focus();
            this.showControls(true);
          } else {
            this.seekRelative(-10);
          }
          break;
        case 'j':
        case 'J':
          e.preventDefault();
          this.seekRelative(-10);
          break;
        case 'ArrowRight':
          e.preventDefault();
          if (focusedToolbarIdx >= 0) {
            const nextIdx = (focusedToolbarIdx + 1) % toolbarControls.length;
            toolbarControls[nextIdx].focus();
            this.showControls(true);
          } else {
            this.seekRelative(10);
          }
          break;
        case 'l':
        case 'L':
          e.preventDefault();
          this.seekRelative(10);
          break;
        case 'ArrowDown':
          e.preventDefault();
          this.showControls(true);
          if (focusedToolbarIdx < 0) {
            (this.playPauseBtn || toolbarControls[0])?.focus();
          } else {
            this.video.volume = Math.max(0, this.video.volume - 0.1);
            this.updateVolumeUI();
          }
          break;
        case 'ArrowUp':
          e.preventDefault();
          if (focusedToolbarIdx >= 0) {
            activeEl.blur();
            this.modal.focus?.();
          } else {
            this.video.volume = Math.min(1, this.video.volume + 0.1);
            this.video.muted = false;
            this.updateVolumeUI();
          }
          break;
        case 'm':
        case 'M':
          e.preventDefault();
          this.toggleMute();
          break;
        case 'f':
        case 'F':
          e.preventDefault();
          this.toggleFullscreen();
          break;
        case 'c':
        case 'C':
          e.preventDefault();
          this.cycleCaptions();
          break;
        case 'i':
        case 'I':
          e.preventDefault();
          this.toggleStats();
          break;
      }
    });
  }

  isOpen() {
    return this.modal.classList.contains('active');
  }

  getActiveEpisode() {
    if (!this.item || this.item.type !== 'series') return null;
    return this.item.episodes[this.episodeIndex] || this.item.episodes[0];
  }

  getActiveStreams() {
    const ep = this.getActiveEpisode();
    return ep ? ep.streams : this.item.streams;
  }

  open(item, { episodeIndex = 0, resumeTime = 0 } = {}) {
    this.clearUpNext();
    this.item = item;
    this.episodeIndex = episodeIndex;
    this.streamIndex = 0;
    this.lastSavedAt = 0;

    const ep = this.getActiveEpisode();
    const streams = this.getActiveStreams();

    // Header info
    this.titleEl.textContent = item.title;
    this.subtitleEl.textContent = ep
      ? `Episode ${ep.epNum} · ${ep.title}`
      : `${item.year} · ${item.genres.join(', ')} · ${item.license}`;

    // Next episode button visibility
    const hasNext = item.type === 'series' && episodeIndex < item.episodes.length - 1;
    this.nextEpBtn.style.display = hasNext ? 'inline-flex' : 'none';

    // Populate Quality selector
    this.qualitySelect.innerHTML = streams
      .map((s, idx) => `<option value="${idx}">${s.label}</option>`)
      .join('');
    this.qualitySelect.value = '0';

    // Reset speed
    this.speedSelect.value = '1';
    this.video.playbackRate = 1;

    // Populate WebVTT captions
    this.setupCaptions(item.captions || []);

    // Load video stream
    this.errorOverlay.classList.remove('visible');
    this.setLoading(true);
    this.video.poster = item.backdrop || item.poster;
    this.video.src = streams[0].url;
    this.video.load();

    // Restore resume timestamp if meaningful
    const onMeta = () => {
      if (resumeTime > 3 && this.video.duration && resumeTime < this.video.duration - 8) {
        this.video.currentTime = resumeTime;
        this.callbacks.onToast?.(
          `Resumed at ${CinemaPlayer.formatTime(resumeTime)}`,
          'info'
        );
      }
      this.video.play().catch(() => {
        this.updatePlayPauseUI();
      });
    };
    this.video.addEventListener('loadedmetadata', onMeta, { once: true });

    // Open modal
    this.modal.classList.add('active');
    document.body.style.overflow = 'hidden';
    this.showControls(true);
    this.updateVolumeUI();

    if (this.statsVisible) this.startStatsLoop();
  }

  setupCaptions(captions) {
    // Remove old track elements
    this.video.querySelectorAll('track').forEach((t) => t.remove());

    if (!captions.length) {
      this.captionSelect.innerHTML = '<option value="off">CC: None</option>';
      this.captionSelect.disabled = true;
      this.activeCaptionLang = 'off';
      return;
    }

    this.captionSelect.disabled = false;
    this.captionSelect.innerHTML =
      '<option value="off">CC: Off</option>' +
      captions
        .map((c) => `<option value="${c.lang}">CC: ${c.label}</option>`)
        .join('');

    captions.forEach((c) => {
      const track = document.createElement('track');
      track.kind = 'subtitles';
      track.label = c.label;
      track.srclang = c.lang;
      track.src = c.src;
      this.video.appendChild(track);
    });

    // Enable English by default if available
    const defaultCap = captions.find((c) => c.lang === 'en') || captions[0];
    this.captionSelect.value = defaultCap.lang;
    this.setCaptionLanguage(defaultCap.lang);
  }

  setCaptionLanguage(lang) {
    this.activeCaptionLang = lang;
    const tracks = this.video.textTracks;
    for (let i = 0; i < tracks.length; i++) {
      tracks[i].mode = tracks[i].language === lang ? 'showing' : 'disabled';
    }
  }

  cycleCaptions() {
    if (this.captionSelect.disabled) {
      this.callbacks.onToast?.('No subtitles available for this title', 'info');
      return;
    }
    const opts = Array.from(this.captionSelect.options).map((o) => o.value);
    const nextIdx = (opts.indexOf(this.activeCaptionLang) + 1) % opts.length;
    this.captionSelect.value = opts[nextIdx];
    this.setCaptionLanguage(opts[nextIdx]);
    this.callbacks.onToast?.(
      opts[nextIdx] === 'off' ? 'Subtitles Off' : `Subtitles: ${opts[nextIdx].toUpperCase()}`,
      'info'
    );
  }

  switchQuality(newIdx) {
    const streams = this.getActiveStreams();
    if (!streams[newIdx] || newIdx === this.streamIndex) return;

    const savedTime = this.video.currentTime || 0;
    const wasPlaying = !this.video.paused;
    const savedRate = this.video.playbackRate;

    this.streamIndex = newIdx;
    this.qualitySelect.value = String(newIdx);
    this.errorOverlay.classList.remove('visible');
    this.setLoading(true);

    this.video.src = streams[newIdx].url;
    this.video.load();

    this.video.addEventListener(
      'loadedmetadata',
      () => {
        this.video.currentTime = savedTime;
        this.video.playbackRate = savedRate;
        this.setCaptionLanguage(this.activeCaptionLang);
        if (wasPlaying) {
          this.video.play().catch(() => {});
        }
      },
      { once: true }
    );

    this.callbacks.onToast?.(`Switched quality to ${streams[newIdx].label}`, 'success');
  }

  showStreamError() {
    const streams = this.getActiveStreams() || [];
    const currentStream = streams[this.streamIndex] || streams[0];
    const hasMultiQuality = streams.length > 1;
    const nasApi = typeof RouterNAS !== 'undefined' ? RouterNAS : window.RouterNAS;
    const canExternal = Boolean(
      this.item?.isRouterMedia &&
      currentStream?.url &&
      nasApi?.buildExternalPlayerIntent
    );

    if (this.externalBtn) {
      if (canExternal) {
        this.externalBtn.href = nasApi.buildExternalPlayerIntent(
          currentStream.url,
          this.item.title
        );
        this.externalBtn.hidden = false;
      } else {
        this.externalBtn.hidden = true;
      }
    }

    if (this.fallbackBtn) {
      this.fallbackBtn.hidden = !hasMultiQuality;
    }

    this.retryBtn.classList.toggle('btn-primary', !canExternal);
    this.retryBtn.classList.toggle('btn-secondary', canExternal);

    const ext = (this.item?.fileExt || '').toLowerCase();
    const likelyCodecIssue = canExternal && !hasMultiQuality;
    this.errorMsg.textContent = likelyCodecIssue
      ? `This ${ext ? `.${ext.toUpperCase()} ` : ''}video format or audio codec isn't supported by the built-in TV player. Open it in VLC / External Player or retry.`
      : 'Unable to load this stream right now. Try switching to a lower resolution or retry.';

    this.errorOverlay.classList.add('visible');
    const primaryFocus = canExternal ? this.externalBtn : this.retryBtn;
    setTimeout(() => {
      if (this.isOpen() && this.errorOverlay.classList.contains('visible')) {
        primaryFocus?.focus({ preventScroll: true });
      }
    }, 40);
  }

  reloadCurrentStream() {
    const streams = this.getActiveStreams();
    const savedTime = this.video.currentTime || 0;
    this.errorOverlay.classList.remove('visible');
    this.setLoading(true);
    this.video.src = streams[this.streamIndex].url;
    this.video.load();
    this.video.addEventListener(
      'loadedmetadata',
      () => {
        this.video.currentTime = savedTime;
        this.video.play().catch(() => {});
      },
      { once: true }
    );
  }

  togglePlay() {
    if (this.video.paused || this.video.ended) {
      this.video.play().catch(() => {});
    } else {
      this.video.pause();
    }
  }

  seekRelative(deltaSec) {
    if (!this.video.duration) return;
    this.video.currentTime = Math.max(
      0,
      Math.min(this.video.duration, this.video.currentTime + deltaSec)
    );
    this.updateProgressUI();
    this.showControls(true);
  }

  toggleMute() {
    this.video.muted = !this.video.muted;
    this.updateVolumeUI();
  }

  async togglePip() {
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
      } else if (document.pictureInPictureEnabled) {
        await this.video.requestPictureInPicture();
      }
    } catch (_) {
      this.callbacks.onToast?.('Picture-in-Picture is not supported in this browser view', 'info');
    }
  }

  toggleFullscreen() {
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    } else {
      this.container.requestFullscreen?.().catch(() => {});
    }
  }

  toggleStats() {
    this.statsVisible = !this.statsVisible;
    this.statsOverlay.classList.toggle('visible', this.statsVisible);
    this.statsBtn.classList.toggle('active', this.statsVisible);
    if (this.statsVisible) {
      this.updateStats();
      this.startStatsLoop();
    } else {
      this.stopStatsLoop();
    }
  }

  startStatsLoop() {
    this.stopStatsLoop();
    this.updateStats();
    this.statsInterval = setInterval(() => this.updateStats(), 750);
  }

  stopStatsLoop() {
    if (this.statsInterval) {
      clearInterval(this.statsInterval);
      this.statsInterval = null;
    }
  }

  updateStats() {
    if (!this.item || !this.statsVisible) return;
    const streams = this.getActiveStreams();
    const activeStream = streams[this.streamIndex];
    let bufferedAhead = 0;
    if (this.video.buffered.length > 0) {
      for (let i = 0; i < this.video.buffered.length; i++) {
        if (
          this.video.buffered.start(i) <= this.video.currentTime &&
          this.video.buffered.end(i) >= this.video.currentTime
        ) {
          bufferedAhead = this.video.buffered.end(i) - this.video.currentTime;
          break;
        }
      }
    }
    const q = this.video.getVideoPlaybackQuality?.();
    const dropped = q ? `${q.droppedVideoFrames} / ${q.totalVideoFrames}` : 'N/A';

    const proto = activeStream.url.startsWith('blob:')
      ? 'HTML5 File API (Zero-Copy Local)'
      : activeStream.url.includes('.webm')
      ? 'HTTP/2 Byte-Range WebM (VP9)'
      : 'HTTP/2 Byte-Range MP4 (H.264)';

    this.statsOverlay.innerHTML = `
      <div class="stats-title">STREAM TELEMETRY</div>
      <div><span>Stream:</span> <strong>${activeStream.label}</strong></div>
      <div><span>Decoded:</span> <strong>${this.video.videoWidth || '—'}×${this.video.videoHeight || '—'}</strong></div>
      <div><span>Buffer Ahead:</span> <strong>${bufferedAhead.toFixed(1)}s</strong></div>
      <div><span>Dropped Frames:</span> <strong>${dropped}</strong></div>
      <div><span>Speed:</span> <strong>${this.video.playbackRate}x</strong></div>
      <div><span>Protocol:</span> <strong>${proto}</strong></div>
      <div><span>License:</span> <strong>${this.item.license}</strong></div>
    `;
  }

  handleEnded() {
    this.persistProgress(true, true);
    if (this.item?.type === 'series' && this.episodeIndex < this.item.episodes.length - 1) {
      this.startUpNextCountdown();
    } else {
      this.showControls();
    }
  }

  startUpNextCountdown() {
    this.clearUpNext();
    const nextEp = this.item.episodes[this.episodeIndex + 1];
    let secs = 6;
    this.upNextTitle.textContent = `Ep ${nextEp.epNum}: ${nextEp.title}`;
    this.upNextCountdown.textContent = String(secs);
    this.upNextBanner.classList.add('visible');

    this.upNextInterval = setInterval(() => {
      secs--;
      this.upNextCountdown.textContent = String(Math.max(0, secs));
      if (secs <= 0) {
        this.playNextEpisode();
      }
    }, 1000);
  }

  clearUpNext() {
    if (this.upNextInterval) {
      clearInterval(this.upNextInterval);
      this.upNextInterval = null;
    }
    this.upNextBanner.classList.remove('visible');
  }

  playNextEpisode() {
    this.clearUpNext();
    if (!this.item || this.item.type !== 'series') return;
    if (this.episodeIndex < this.item.episodes.length - 1) {
      this.open(this.item, { episodeIndex: this.episodeIndex + 1, resumeTime: 0 });
    }
  }

  persistProgress(force = false, completed = false) {
    if (!this.item || !this.video.duration) return;
    const now = Date.now();
    if (!force && now - this.lastSavedAt < 2000) return;
    this.lastSavedAt = now;

    const currentTime = completed ? 0 : this.video.currentTime;
    const duration = this.video.duration;

    this.callbacks.onProgress?.({
      id: this.item.id,
      episodeIndex: this.episodeIndex,
      currentTime,
      duration,
      completed,
      updatedAt: now,
    });
  }

  setLoading(loading) {
    this.spinner.classList.toggle('visible', loading);
  }

  updatePlayPauseUI() {
    const paused = this.video.paused || this.video.ended;
    this.playPauseBtn.setAttribute('aria-label', paused ? 'Play' : 'Pause');
    this.playPauseBtn.innerHTML = paused
      ? '<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>'
      : '<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/></svg>';
    this.bigPlayBtn.classList.toggle('visible', paused && !this.spinner.classList.contains('visible'));
  }

  updateVolumeUI() {
    const muted = this.video.muted || this.video.volume === 0;
    this.volumeSlider.value = muted ? '0' : String(this.video.volume);
    this.muteBtn.innerHTML = muted
      ? '<svg width="19" height="19" viewBox="0 0 24 24" fill="currentColor"><path d="M16.5 12c0-1.77-1.02-3.29-2.5-4.03v2.21l2.45 2.45c.03-.2.05-.41.05-.63zm2.5 0c0 .94-.2 1.82-.54 2.64l1.51 1.51C20.63 14.91 21 13.5 21 12c0-4.28-2.99-7.86-7-8.77v2.06c2.89.86 5 3.54 5 6.71zM4.27 3L3 4.27 7.73 9H3v6h4l5 5v-6.73l4.25 4.25c-.67.52-1.42.93-2.25 1.18v2.06c1.38-.31 2.63-.95 3.69-1.81L19.73 21 21 19.73l-9-9L4.27 3zM12 4L9.91 6.09 12 8.18V4z"/></svg>'
      : '<svg width="19" height="19" viewBox="0 0 24 24" fill="currentColor"><path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z"/></svg>';
  }

  updateProgressUI() {
    const dur = this.video.duration || 0;
    const cur = this.video.currentTime || 0;
    const pct = dur ? (cur / dur) * 100 : 0;
    this.progressPlayed.style.width = `${pct}%`;
    this.progressThumb.style.left = `${pct}%`;
    this.timeDisplay.textContent = `${CinemaPlayer.formatTime(cur)} / ${CinemaPlayer.formatTime(dur)}`;
  }

  updateBufferedUI() {
    const dur = this.video.duration || 0;
    if (!dur || !this.video.buffered.length) return;
    const end = this.video.buffered.end(this.video.buffered.length - 1);
    this.progressBuffered.style.width = `${Math.min(100, (end / dur) * 100)}%`;
  }

  showControls(autoHide = false) {
    this.container.classList.remove('controls-hidden');
    if (this.controlsTimeout) clearTimeout(this.controlsTimeout);
    if (autoHide && !this.video.paused) {
      this.scheduleControlsHide();
    }
  }

  scheduleControlsHide() {
    if (this.controlsTimeout) clearTimeout(this.controlsTimeout);
    this.controlsTimeout = setTimeout(() => {
      if (!this.video.paused && !this.isSeeking) {
        this.container.classList.add('controls-hidden');
      }
    }, 2800);
  }

  close() {
    this.persistProgress(true);
    this.clearUpNext();
    this.stopStatsLoop();
    this.video.pause();
    this.video.removeAttribute('src');
    this.video.load();
    this.item = null;

    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    }
    this.modal.classList.remove('active');
    document.body.style.overflow = '';
    this.callbacks.onClose?.();
  }

  static formatTime(sec) {
    if (!Number.isFinite(sec) || sec < 0) return '0:00';
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = Math.floor(sec % 60);
    if (h > 0) {
      return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    }
    return `${m}:${String(s).padStart(2, '0')}`;
  }
}
