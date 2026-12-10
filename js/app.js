/**
 * CineFlix — Core Application Controller
 * Manages Hero Carousel, OpenWrt Router USB Hard Drive NAS, Upload-to-Drive,
 * Full-Length & Open-Cinema Shelves, Local Movie Loader, Live Search/Filters,
 * Continue Watching, My List, User Ratings, Smart TV D-Pad Mode, Help Desk,
 * FAQ, Hash Routing, and PWA Service Worker.
 */

const STORAGE_KEYS = {
  history: 'cineflix_edu_history_v1',
  myList: 'cineflix_edu_mylist_v1',
  ratings: 'cineflix_edu_ratings_v1',
  tickets: 'cineflix_edu_tickets_v1',
};

const CineFlixApp = {
  state: {
    heroSlides: [],
    currentSlide: 0,
    heroTimer: null,
    touchStartX: 0,
    touchStartY: 0,
    searchQuery: '',
    activeGenre: 'All',
    sortBy: 'featured',
    tvMode: false,
    tvFocusIndex: 0,
    tvHintTimer: null,
    lastFocusedBeforeModal: null,
    activeDetailId: null,
    history: {},
    myList: [],
    ratings: {},
    tickets: [],
    customMovies: [],
    routerMovies: [],
    routerFolderPath: '',
    confirmResolve: null,
    confirmRestoreEl: null,
    ambientTimer: null,
    lastAmbientKey: '',
    addModalTab: 'file',
    pendingVideoFile: null,
    pendingPosterFile: null,
    pendingSubtitleFile: null,
    pendingPosterDataUrl: null,
    pendingCaptionText: '',
    pendingReattachId: null,
    isUploading: false,
  },

  async init() {
    this.loadPersistedState();
    this.cacheDOM();
    this.initPlayer();

    // Hydrate local browser movies + auto-connect OpenWrt Router NAS
    this.state.customMovies = await LocalLibrary.hydrateItems();
    this.state.routerMovies = await RouterNAS.autoConnect();

    this.renderHeroCarousel();
    this.renderRouterDriveUI();
    this.renderGenreChips();
    this.renderLocalMoviesShelf();
    this.renderCatalogShelves();
    this.renderLicensingTable();
    this.renderContinueWatching();
    this.renderMyList();
    this.renderTickets();
    this.bindEvents();
    this.handleHashRoute();
    this.handleQueryParams();
    this.startHeroAutoplay();
    this.autoDetectSmartTV();
    this.registerServiceWorker();
  },

  getAllMovies() {
    return [...this.state.routerMovies, ...this.state.customMovies, ...CINEFLIX_CATALOG];
  },

  autoDetectSmartTV() {
    const ua = navigator.userAgent || '';
    if (/Android TV|AFT|BRAVIA|Tizen|Web0S|SMART-TV|TV Bro|GoogleTV/i.test(ua)) {
      this.toggleTvMode(true);
    }
  },

  registerServiceWorker() {
    if (
      'serviceWorker' in navigator &&
      (window.location.protocol === 'http:' || window.location.protocol === 'https:')
    ) {
      navigator.serviceWorker.register('sw.js').catch(() => {});
    }
  },

  loadPersistedState() {
    const safeParse = (key, fallback) => {
      try {
        const raw = localStorage.getItem(key);
        return raw ? JSON.parse(raw) : fallback;
      } catch (_) {
        return fallback;
      }
    };
    this.state.history = safeParse(STORAGE_KEYS.history, {});
    this.state.myList = safeParse(STORAGE_KEYS.myList, []);
    this.state.ratings = safeParse(STORAGE_KEYS.ratings, {});
    this.state.tickets = safeParse(STORAGE_KEYS.tickets, []);
  },

  saveState(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (_) {}
  },

  cacheDOM() {
    this.dom = {
      navbar: document.getElementById('mainNavbar'),
      navItems: document.querySelectorAll('.nav-item'),
      navRouterDriveLink: document.getElementById('navRouterDriveLink'),
      myListCountBadge: document.getElementById('myListCountBadge'),
      searchInput: document.getElementById('searchInput'),
      searchClearBtn: document.getElementById('searchClearBtn'),
      mobileSearchInput: document.getElementById('mobileSearchInput'),
      mobileMenuBtn: document.getElementById('mobileMenuBtn'),
      mobileCloseBtn: document.getElementById('mobileCloseBtn'),
      mobileNavOverlay: document.getElementById('mobileNavOverlay'),
      tvModeBtn: document.getElementById('tvModeBtn'),
      tvModeHint: document.getElementById('tvModeHint'),
      tvModeExitBtn: document.getElementById('tvModeExitBtn'),
      activateTvCardBtn: document.getElementById('activateTvCardBtn'),

      openNasBtn: document.getElementById('openNasBtn'),
      nasStatusDot: document.getElementById('nasStatusDot'),
      nasNavLabel: document.getElementById('nasNavLabel'),
      mobileNasBtn: document.getElementById('mobileNasBtn'),
      archConnectNasBtn: document.getElementById('archConnectNasBtn'),

      routerDriveSection: document.getElementById('routerDriveSection'),
      routerDiskPill: document.getElementById('routerDiskPill'),
      routerDriveSubtitle: document.getElementById('routerDriveSubtitle'),
      routerBreadcrumbBar: document.getElementById('routerBreadcrumbBar'),
      routerFolderBackBtn: document.getElementById('routerFolderBackBtn'),
      routerBreadcrumbs: document.getElementById('routerBreadcrumbs'),
      routerDeleteFolderBtn: document.getElementById('routerDeleteFolderBtn'),
      routerDriveGrid: document.getElementById('routerDriveGrid'),
      emptyRouterDriveMsg: document.getElementById('emptyRouterDriveMsg'),
      routerSyncBtn: document.getElementById('routerSyncBtn'),
      routerUploadBtn: document.getElementById('routerUploadBtn'),
      routerSettingsBtn: document.getElementById('routerSettingsBtn'),

      nasModal: document.getElementById('nasModal'),
      nasCloseBtn: document.getElementById('nasCloseBtn'),
      nasConfigForm: document.getElementById('nasConfigForm'),
      nasModalStatusCard: document.getElementById('nasModalStatusCard'),
      nasModalStatusTitle: document.getElementById('nasModalStatusTitle'),
      nasModalStatusDetail: document.getElementById('nasModalStatusDetail'),
      nasModeSelect: document.getElementById('nasModeSelect'),
      nasUrlInput: document.getElementById('nasUrlInput'),
      nasUserInput: document.getElementById('nasUserInput'),
      nasPassInput: document.getElementById('nasPassInput'),
      nasConnectSubmitBtn: document.getElementById('nasConnectSubmitBtn'),
      nasDisconnectBtn: document.getElementById('nasDisconnectBtn'),
      nasPresetSameOrigin: document.getElementById('nasPresetSameOrigin'),

      openAddMovieBtn: document.getElementById('openAddMovieBtn'),
      mobileAddMovieBtn: document.getElementById('mobileAddMovieBtn'),
      shelfAddMovieBtn: document.getElementById('shelfAddMovieBtn'),
      emptyAddMovieBtn: document.getElementById('emptyAddMovieBtn'),

      localMoviesSection: document.getElementById('localMoviesSection'),
      localMoviesGrid: document.getElementById('localMoviesGrid'),

      addMovieModal: document.getElementById('addMovieModal'),
      addMovieCloseBtn: document.getElementById('addMovieCloseBtn'),
      addMovieForm: document.getElementById('addMovieForm'),
      addTabs: document.querySelectorAll('.add-tab'),
      tabPanelFile: document.getElementById('tabPanelFile'),
      tabPanelUrl: document.getElementById('tabPanelUrl'),
      routerUploadBanner: document.getElementById('routerUploadBanner'),
      routerUploadStatusLine: document.getElementById('routerUploadStatusLine'),
      routerBannerConnectBtn: document.getElementById('routerBannerConnectBtn'),
      uploadProgressWrap: document.getElementById('uploadProgressWrap'),
      uploadProgressLabel: document.getElementById('uploadProgressLabel'),
      uploadProgressPct: document.getElementById('uploadProgressPct'),
      uploadProgressFill: document.getElementById('uploadProgressFill'),

      videoDropzone: document.getElementById('videoDropzone'),
      localVideoInput: document.getElementById('localVideoInput'),
      dropzonePrimaryText: document.getElementById('dropzonePrimaryText'),
      dropzoneSubText: document.getElementById('dropzoneSubText'),
      localPosterInput: document.getElementById('localPosterInput'),
      localPosterLabel: document.getElementById('localPosterLabel'),
      localSubtitleInput: document.getElementById('localSubtitleInput'),
      localSubtitleLabel: document.getElementById('localSubtitleLabel'),
      customStreamUrl: document.getElementById('customStreamUrl'),
      customPosterUrl: document.getElementById('customPosterUrl'),
      customDurationMin: document.getElementById('customDurationMin'),
      customMovieTitle: document.getElementById('customMovieTitle'),
      customMovieYear: document.getElementById('customMovieYear'),
      customMovieGenres: document.getElementById('customMovieGenres'),
      customMovieSynopsis: document.getElementById('customMovieSynopsis'),
      addAndPlayBtn: document.getElementById('addAndPlayBtn'),
      addOnlyBtn: document.getElementById('addOnlyBtn'),
      reattachFileInput: document.getElementById('reattachFileInput'),

      heroCarousel: document.getElementById('heroCarousel'),
      heroTrack: document.getElementById('heroTrack'),
      carouselDots: document.getElementById('carouselDots'),
      prevSlideBtn: document.getElementById('prevSlideBtn'),
      nextSlideBtn: document.getElementById('nextSlideBtn'),

      continueSection: document.getElementById('continueWatchingSection'),
      continueGrid: document.getElementById('continueWatchingGrid'),
      clearHistoryBtn: document.getElementById('clearHistoryBtn'),

      myListSection: document.getElementById('mylist'),
      myListGrid: document.getElementById('myListGrid'),
      myListSummaryPill: document.getElementById('myListSummaryPill'),
      emptyWatchlistMsg: document.getElementById('emptyWatchlistMsg'),

      genreChips: document.getElementById('genreChips'),
      sortSelect: document.getElementById('sortSelect'),
      resetFilterBtn: document.getElementById('resetFilterBtn'),
      filterStatusBar: document.getElementById('filterStatusBar'),
      filterStatusText: document.getElementById('filterStatusText'),

      filteredSection: document.getElementById('filteredResultsSection'),
      filteredTitle: document.getElementById('filteredResultsTitle'),
      filteredSubtitle: document.getElementById('filteredResultsSubtitle'),
      filteredGrid: document.getElementById('filteredResultsGrid'),
      emptySearchState: document.getElementById('emptySearchState'),
      emptyResetBtn: document.getElementById('emptyResetBtn'),

      catalogShelves: document.getElementById('catalogShelves'),
      faqWrapper: document.getElementById('faqWrapper'),
      licensingTableBody: document.getElementById('licensingTableBody'),

      ticketForm: document.getElementById('ticketForm'),
      recentTicketsBox: document.getElementById('recentTicketsBox'),
      ticketList: document.getElementById('ticketList'),
      clearTicketsBtn: document.getElementById('clearTicketsBtn'),

      detailModal: document.getElementById('detailModal'),
      detailCloseBtn: document.getElementById('detailCloseBtn'),
      detailHero: document.getElementById('detailHero'),
      detailBadges: document.getElementById('detailBadges'),
      detailTitle: document.getElementById('detailTitle'),
      detailMetaRow: document.getElementById('detailMetaRow'),
      detailWatchBtn: document.getElementById('detailWatchBtn'),
      detailWatchLabel: document.getElementById('detailWatchLabel'),
      detailExternalPlayerBtn: document.getElementById('detailExternalPlayerBtn'),
      detailMyListBtn: document.getElementById('detailMyListBtn'),
      detailDeleteCustomBtn: document.getElementById('detailDeleteCustomBtn'),
      detailSynopsis: document.getElementById('detailSynopsis'),
      detailStarPicker: document.getElementById('detailStarPicker'),
      detailUserRatingText: document.getElementById('detailUserRatingText'),
      detailDirector: document.getElementById('detailDirector'),
      detailGenres: document.getElementById('detailGenres'),
      detailStreamsInfo: document.getElementById('detailStreamsInfo'),
      detailLicense: document.getElementById('detailLicense'),
      detailEpisodesSection: document.getElementById('detailEpisodesSection'),
      detailEpisodesList: document.getElementById('detailEpisodesList'),
      detailRelatedGrid: document.getElementById('detailRelatedGrid'),

      homeView: document.getElementById('homeView'),
      homeAmbientBg: document.getElementById('homeAmbientBg'),
      aboutView: document.getElementById('aboutView'),
      licensingView: document.getElementById('licensingView'),
      privacyView: document.getElementById('privacyView'),
      termsView: document.getElementById('termsView'),

      confirmDeleteModal: document.getElementById('confirmDeleteModal'),
      confirmDeleteCloseBtn: document.getElementById('confirmDeleteCloseBtn'),
      confirmDeleteTitle: document.getElementById('confirmDeleteTitle'),
      confirmDeleteMessage: document.getElementById('confirmDeleteMessage'),
      confirmDeleteCancelBtn: document.getElementById('confirmDeleteCancelBtn'),
      confirmDeleteConfirmBtn: document.getElementById('confirmDeleteConfirmBtn'),

      toastContainer: document.getElementById('toastContainer'),
    };
  },

  initPlayer() {
    this.player = new CinemaPlayer({
      onProgress: (entry) => {
        if (entry.completed) {
          delete this.state.history[entry.id];
        } else if (entry.currentTime >= 3) {
          this.state.history[entry.id] = entry;
        }
        this.saveState(STORAGE_KEYS.history, this.state.history);
      },
      onClose: () => {
        this.renderContinueWatching();
        this.renderRouterDriveUI();
        this.renderLocalMoviesShelf();
        if (this.state.activeDetailId) {
          this.openDetailModal(this.state.activeDetailId, false);
        }
        this.startHeroAutoplay();
      },
      onToast: (msg, type) => this.showToast(msg, type),
    });
  },

  // =========================================================================
  // OPENWRT ROUTER DRIVE UI & CONNECTION MODAL
  // =========================================================================
  getRouterItemFolder(item) {
    if (typeof item.folderPath === 'string') return item.folderPath;
    if (!item.relPath) return '';
    const idx = item.relPath.lastIndexOf('/');
    return idx > 0 ? item.relPath.slice(0, idx) : '';
  },

  getRouterFolderContents(folderPath = '') {
    const prefix = folderPath ? `${folderPath}/` : '';
    const folderMap = new Map();
    const directItems = [];

    for (const item of this.state.routerMovies) {
      const itemFolder = this.getRouterItemFolder(item);
      if (itemFolder === folderPath) {
        directItems.push(item);
      } else if (itemFolder.startsWith(prefix)) {
        const rest = itemFolder.slice(prefix.length);
        const seg = rest.split('/')[0];
        if (!seg) continue;
        const nextPath = `${prefix}${seg}`;
        let entry = folderMap.get(nextPath);
        if (!entry) {
          entry = {
            name: seg,
            path: nextPath,
            videoCount: 0,
            subfolders: new Set(),
            poster: item.poster || '',
          };
          folderMap.set(nextPath, entry);
        }
        entry.videoCount += 1;
        const deeper = rest.slice(seg.length + 1);
        if (deeper) {
          entry.subfolders.add(deeper.split('/')[0]);
        }
        if (!entry.poster && item.poster) entry.poster = item.poster;
      }
    }

    const folders = Array.from(folderMap.values()).sort((a, b) =>
      a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' })
    );

    const items = folderPath
      ? [...directItems].sort((a, b) =>
          (a.fileName || a.title).localeCompare(b.fileName || b.title, undefined, {
            numeric: true,
            sensitivity: 'base',
          })
        )
      : directItems;

    return { folders, items };
  },

  createFolderCardHTML(folder) {
    const subCount = folder.subfolders.size;
    const countParts = [];
    if (subCount > 0) countParts.push(`${subCount} ${subCount === 1 ? 'folder' : 'folders'}`);
    countParts.push(`${folder.videoCount} ${folder.videoCount === 1 ? 'video' : 'videos'}`);
    const metaLine = countParts.join(' · ');

    return `
      <article class="media-card folder-card" data-folder-path="${this.escapeHTML(folder.path)}" tabindex="0" role="button" aria-label="Folder ${this.escapeHTML(folder.name)}, ${this.escapeHTML(metaLine)}">
        <div class="poster-wrapper folder-poster-wrapper">
          <span class="card-quality folder-badge">FOLDER</span>
          <div class="folder-card-art" aria-hidden="true">
            <svg width="52" height="52" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
              <path d="M3 6a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"></path>
            </svg>
            <span class="folder-count-chip">${folder.videoCount}</span>
          </div>
        </div>
        <div class="media-info">
          <h3 class="media-title">${this.escapeHTML(folder.name)}</h3>
          <p class="media-genres">${this.escapeHTML(metaLine)}</p>
        </div>
      </article>
    `;
  },

  openRouterFolder(folderPath, focusTarget = 'first') {
    const prevFolder = this.state.routerFolderPath;
    this.state.routerFolderPath = folderPath || '';
    this.renderRouterDriveUI();

    if (this.state.tvMode) {
      setTimeout(() => {
        let target = null;
        if (focusTarget === 'child' && prevFolder) {
          target = Array.from(this.dom.routerDriveGrid.querySelectorAll('.folder-card')).find(
            (el) => el.dataset.folderPath === prevFolder
          );
        }
        if (!target) {
          target =
            this.dom.routerDriveGrid.querySelector('.media-card') ||
            (!this.dom.routerBreadcrumbBar.hidden ? this.dom.routerFolderBackBtn : null);
        }
        if (target) {
          target.focus({ preventScroll: true });
          target.scrollIntoView({ behavior: 'auto', block: 'center', inline: 'nearest' });
        }
      }, 30);
    }
  },

  stepUpRouterFolder() {
    if (!this.state.routerFolderPath) return false;
    const parts = this.state.routerFolderPath.split('/').filter(Boolean);
    parts.pop();
    this.openRouterFolder(parts.join('/'), 'child');
    return true;
  },

  renderRouterBreadcrumbs() {
    const cur = this.state.routerFolderPath;
    if (!cur) {
      this.dom.routerBreadcrumbBar.hidden = true;
      this.dom.routerBreadcrumbs.innerHTML = '';
      if (this.dom.routerDeleteFolderBtn) this.dom.routerDeleteFolderBtn.hidden = true;
      return;
    }

    const parts = cur.split('/').filter(Boolean);
    const crumbs = [`<button type="button" class="breadcrumb-chip" data-folder-path="">Router Drive</button>`];
    let acc = '';
    parts.forEach((part, idx) => {
      acc = acc ? `${acc}/${part}` : part;
      const isLast = idx === parts.length - 1;
      crumbs.push('<span class="breadcrumb-sep" aria-hidden="true">/</span>');
      if (isLast) {
        crumbs.push(`<span class="breadcrumb-current">${this.escapeHTML(part)}</span>`);
      } else {
        crumbs.push(
          `<button type="button" class="breadcrumb-chip" data-folder-path="${this.escapeHTML(acc)}">${this.escapeHTML(part)}</button>`
        );
      }
    });

    this.dom.routerBreadcrumbs.innerHTML = crumbs.join('');
    if (this.dom.routerDeleteFolderBtn) {
      this.dom.routerDeleteFolderBtn.hidden = !(
        RouterNAS.status.deleteSupported && RouterNAS.status.mode === 'cineflix-api'
      );
    }
    this.dom.routerBreadcrumbBar.hidden = false;
  },

  renderRouterDriveUI() {
    const st = RouterNAS.status;
    this.dom.openNasBtn.classList.toggle('connected', st.connected);
    this.dom.nasStatusDot.classList.toggle('online', st.connected);
    this.dom.navRouterDriveLink.hidden = !st.connected;

    if (!st.connected) {
      this.state.routerFolderPath = '';
      this.dom.nasNavLabel.textContent = 'Router Drive';
      this.dom.routerBreadcrumbBar.hidden = true;
      this.dom.routerDriveSection.hidden = true;
      return;
    }

    this.dom.nasNavLabel.textContent = `Drive (${this.state.routerMovies.length})`;
    this.dom.routerDriveSection.hidden = false;

    const count = this.state.routerMovies.length;
    const diskPart =
      st.diskFreeGB != null ? `${st.diskFreeGB} GB free / ${st.diskTotalGB} GB` : st.mode.toUpperCase();
    this.dom.routerDiskPill.textContent = `${count} ${count === 1 ? 'video' : 'videos'} · ${diskPart}`;
    this.dom.routerDriveSubtitle.textContent = `Connected to ${st.baseUrl} (${st.mediaDir})${st.lastSyncedAt ? ` · Synced ${st.lastSyncedAt}` : ''}`;
    this.dom.routerUploadBtn.hidden = !st.uploadSupported;

    if (!this.state.routerMovies.length) {
      this.state.routerFolderPath = '';
      this.renderRouterBreadcrumbs();
      this.dom.routerDriveGrid.innerHTML = '';
      this.dom.emptyRouterDriveMsg.hidden = false;
      return;
    }

    let { folders, items } = this.getRouterFolderContents(this.state.routerFolderPath);
    if (this.state.routerFolderPath && !folders.length && !items.length) {
      this.state.routerFolderPath = '';
      ({ folders, items } = this.getRouterFolderContents(''));
    }

    this.renderRouterBreadcrumbs();
    this.dom.emptyRouterDriveMsg.hidden = true;
    this.dom.routerDriveGrid.innerHTML =
      folders.map((folder) => this.createFolderCardHTML(folder)).join('') +
      items.map((item) => this.createMediaCardHTML(item)).join('');
  },

  openNasModal() {
    this.stopHeroAutoplay();
    this.rememberFocusBeforeModal();
    const cfg = RouterNAS.config || RouterNAS.loadConfig();
    const st = RouterNAS.status;

    this.dom.nasModeSelect.value = cfg?.mode || 'cineflix-api';
    this.dom.nasUrlInput.value =
      cfg?.baseUrl ||
      (window.location.protocol.startsWith('http') ? window.location.origin : 'http://192.168.1.1:8090');
    this.dom.nasUserInput.value = cfg?.username || '';
    this.dom.nasPassInput.value = cfg?.password || '';
    this.dom.nasDisconnectBtn.hidden = !st.connected && !cfg;

    this.syncNasModalStatusCard();
    this.dom.nasModal.classList.add('active');
    document.body.style.overflow = 'hidden';
    if (this.state.tvMode) {
      setTimeout(() => this.dom.nasConnectBtn?.focus(), 60);
    }
  },

  syncNasModalStatusCard() {
    const st = RouterNAS.status;
    this.dom.nasModalStatusCard.classList.toggle('connected', st.connected);
    if (st.connected) {
      const disk =
        st.diskFreeGB != null ? ` · ${st.diskFreeGB} GB free of ${st.diskTotalGB} GB` : '';
      this.dom.nasModalStatusTitle.textContent = `Connected (${st.mode})`;
      this.dom.nasModalStatusDetail.textContent = `${st.baseUrl} · ${st.movieCount} movie(s)${disk} · Upload: ${st.uploadSupported ? 'Enabled' : 'Read-only'}`;
    } else if (st.error) {
      this.dom.nasModalStatusTitle.textContent = 'Connection Failed';
      this.dom.nasModalStatusDetail.textContent = st.error;
    } else {
      this.dom.nasModalStatusTitle.textContent = 'Not Connected';
      this.dom.nasModalStatusDetail.textContent =
        'Enter your OpenWrt router LAN IP (e.g. http://192.168.1.1:8090) and click Connect & Sync Drive.';
    }
  },

  closeNasModal() {
    this.dom.nasModal.classList.remove('active');
    if (
      !this.player.isOpen() &&
      !this.dom.detailModal.classList.contains('active') &&
      !this.dom.addMovieModal.classList.contains('active')
    ) {
      document.body.style.overflow = '';
    }
    this.startHeroAutoplay();
    this.restoreFocusAfterModal();
  },

  async syncRouterDrive(showToast = true) {
    if (!RouterNAS.config) return;
    try {
      this.state.routerMovies = await RouterNAS.connectAndScan(RouterNAS.config, { persist: false });
      this.renderHeroCarousel();
      this.renderRouterDriveUI();
      this.renderGenreChips();
      if (!this.dom.filteredSection.hidden) this.applyFilters();
      if (showToast) {
        this.showToast(`Synced ${this.state.routerMovies.length} movie(s) from Router Drive`, 'success');
      }
    } catch (err) {
      this.showToast(`Router sync failed: ${err.message}`, 'error');
    }
  },

  // =========================================================================
  // DYNAMIC HOME BACKGROUND (Debounced on Focus / Selection)
  // =========================================================================
  getAmbientPalette(seed) {
    const palettes = [
      ['rgba(251, 133, 0, 0.24)', 'rgba(180, 42, 24, 0.16)'],
      ['rgba(16, 185, 129, 0.22)', 'rgba(20, 83, 136, 0.18)'],
      ['rgba(59, 130, 246, 0.24)', 'rgba(109, 40, 217, 0.16)'],
      ['rgba(225, 29, 72, 0.22)', 'rgba(217, 119, 6, 0.16)'],
      ['rgba(14, 165, 233, 0.22)', 'rgba(245, 158, 11, 0.16)'],
      ['rgba(168, 85, 247, 0.22)', 'rgba(236, 72, 153, 0.14)'],
    ];
    const s = String(seed || 'mseries');
    let h = 0;
    for (let i = 0; i < s.length; i++) {
      h = ((h << 5) - h + s.charCodeAt(i)) | 0;
    }
    return palettes[Math.abs(h) % palettes.length];
  },

  updateHomeAmbientBackground({ item = null, folderPath = '', immediate = false } = {}) {
    if (!this.dom.homeAmbientBg) return;
    const key = item ? `item:${item.id}` : folderPath ? `folder:${folderPath}` : 'default';
    if (key === this.state.lastAmbientKey) return;

    if (this.state.ambientTimer) {
      clearTimeout(this.state.ambientTimer);
      this.state.ambientTimer = null;
    }

    const applyBg = () => {
      this.state.lastAmbientKey = key;
      const bgEl = this.dom.homeAmbientBg;
      const realPoster =
        item &&
        item.poster &&
        item.hasCustomPoster !== false &&
        !item.poster.startsWith('data:image/svg+xml')
          ? item.backdrop || item.poster
          : '';

      if (realPoster) {
        const safeUrl = realPoster.replace(/"/g, '\\"');
        bgEl.style.backgroundImage =
          `linear-gradient(180deg, rgba(7, 7, 9, 0.52) 0%, rgba(7, 7, 9, 0.84) 68%, rgba(7, 7, 9, 0.97) 100%), url("${safeUrl}")`;
        return;
      }

      const seed = item ? `${item.title}-${item.fileExt || ''}-${item.folderPath || ''}` : folderPath || 'home';
      const [c1, c2] = this.getAmbientPalette(seed);
      bgEl.style.backgroundImage =
        `radial-gradient(ellipse 75% 58% at 78% 18%, ${c1}, transparent 68%), radial-gradient(ellipse 65% 55% at 18% 82%, ${c2}, transparent 72%)`;
    };

    if (immediate) {
      applyBg();
    } else {
      this.state.ambientTimer = setTimeout(applyBg, 220);
    }
  },

  // =========================================================================
  // HERO CAROUSEL
  // =========================================================================
  renderHeroCarousel() {
    const userMovies = [...this.state.routerMovies, ...this.state.customMovies];
    this.state.heroSlides = userMovies.slice(0, 5);
    this.state.currentSlide = 0;

    if (!this.state.heroSlides.length) {
      this.dom.heroTrack.style.width = '100%';
      this.dom.heroTrack.style.transform = 'translate3d(0, 0, 0)';
      this.dom.prevSlideBtn.hidden = true;
      this.dom.nextSlideBtn.hidden = true;
      this.dom.carouselDots.hidden = true;
      this.dom.carouselDots.innerHTML = '';

      const st = RouterNAS.status;
      const diskNote = st.connected && st.diskFreeGB != null
        ? `${st.diskFreeGB} GB free on OpenWrt USB Drive`
        : 'OpenWrt Router USB Hard Drive';

      this.dom.heroTrack.innerHTML = `
        <div class="hero-slide active-slide"
             style="width: 100%; background: radial-gradient(circle at 75% 35%, rgba(251, 133, 0, 0.22), rgba(7, 7, 9, 0.96) 65%), #070709;">
          <div class="hero-vignette"></div>
          <div class="hero-content">
            <div class="hero-kicker">
              <span class="hero-quality">Home NAS</span>
              <span>${this.escapeHTML(diskNote)}</span>
            </div>
            <h1 class="hero-title">Your Personal Cinema</h1>
            <div class="hero-genres">OpenWrt Router Drive &bull; LAN Streaming &bull; Smart TV Ready</div>
            <p class="hero-desc">
              Upload your own movies from any phone or laptop on home Wi-Fi directly onto your router’s USB drive and stream them here on your TV.
            </p>
            <div class="hero-buttons">
              <button type="button" class="btn btn-primary hero-upload-btn">
                + Upload Movie
              </button>
              <button type="button" class="btn btn-secondary hero-sync-btn">
                ${st.connected ? 'Sync Router Drive' : 'Connect Router Drive'}
              </button>
            </div>
          </div>
        </div>
      `;
      return;
    }

    const multi = this.state.heroSlides.length > 1;
    this.dom.prevSlideBtn.hidden = !multi;
    this.dom.nextSlideBtn.hidden = !multi;
    this.dom.carouselDots.hidden = !multi;
    this.dom.heroTrack.style.width = `${this.state.heroSlides.length * 100}%`;
    this.dom.heroTrack.style.transform = 'translate3d(0, 0, 0)';

    this.dom.heroTrack.innerHTML = this.state.heroSlides
      .map((item, idx) => {
        const inList = this.isInMyList(item.id);
        const hist = this.state.history[item.id];
        const watchLabel = hist && hist.currentTime > 5 ? 'Resume Watching' : 'Watch Movie';
        const TitleTag = idx === 0 ? 'h1' : 'h2';
        const hasRealPoster = item.poster && item.hasCustomPoster !== false && !item.poster.startsWith('data:image/svg+xml');
        const bgStyle = hasRealPoster
          ? `background-image: url('${item.backdrop || item.poster}');`
          : 'background: transparent;';
        return `
          <div class="hero-slide ${idx === 0 ? 'active-slide' : ''}"
               style="width: ${100 / this.state.heroSlides.length}%; ${bgStyle}">
            <div class="hero-vignette"></div>
            <div class="hero-content">
              <div class="hero-kicker">
                <span class="hero-quality">${this.escapeHTML(item.qualityBadge)}</span>
                <span>${item.year}</span>
                <span>&middot;</span>
                <span>${this.formatDuration(item.durationSec)}</span>
                <span>&middot;</span>
                <span class="hero-rating-inline">&#9733; ${item.rating.toFixed(1)}</span>
              </div>
              <${TitleTag} class="hero-title">${this.escapeHTML(item.title)}</${TitleTag}>
              <div class="hero-genres">${this.escapeHTML(item.genres.join(' • '))}</div>
              <p class="hero-desc">${this.escapeHTML(item.synopsis)}</p>
              <div class="hero-buttons">
                <button type="button" class="btn btn-primary hero-play-btn" data-id="${item.id}">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>
                  ${watchLabel}
                </button>
                <button type="button" class="btn btn-secondary hero-info-btn" data-id="${item.id}">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="16" x2="12" y2="12"></line><line x1="12" y1="8" x2="12.01" y2="8"></line></svg>
                  More Info
                </button>
                <button type="button" class="btn btn-ghost hero-list-btn ${inList ? 'in-list' : ''}" data-id="${item.id}" aria-label="Toggle My List">
                  ${inList ? '&#10003; In My List' : '+ My List'}
                </button>
              </div>
            </div>
          </div>
        `;
      })
      .join('');

    this.dom.carouselDots.innerHTML = multi
      ? this.state.heroSlides
          .map(
            (item, idx) => `
              <button type="button"
                      class="dot ${idx === 0 ? 'active' : ''}"
                      data-index="${idx}"
                      role="tab"
                      aria-selected="${idx === 0}"
                      aria-label="Slide ${idx + 1}: ${this.escapeHTML(item.title)}"></button>
            `
          )
          .join('')
      : '';
    this.updateHomeAmbientBackground({ item: this.state.heroSlides[0] || null, immediate: true });
  },

  updateHeroSlide(index) {
    const count = this.state.heroSlides.length;
    if (count <= 1) return;
    this.state.currentSlide = (index + count) % count;
    const shift = (100 / count) * this.state.currentSlide;
    this.dom.heroTrack.style.transform = `translate3d(-${shift}%, 0, 0)`;

    this.dom.heroTrack.querySelectorAll('.hero-slide').forEach((s, i) => {
      s.classList.toggle('active-slide', i === this.state.currentSlide);
    });
    this.dom.carouselDots.querySelectorAll('.dot').forEach((d, i) => {
      d.classList.toggle('active', i === this.state.currentSlide);
      d.setAttribute('aria-selected', String(i === this.state.currentSlide));
    });
    const activeHeroItem = this.state.heroSlides[this.state.currentSlide] || null;
    if (activeHeroItem) {
      this.updateHomeAmbientBackground({ item: activeHeroItem, immediate: true });
    }
  },

  startHeroAutoplay() {
    this.stopHeroAutoplay();
    if (this.state.tvMode || this.state.heroSlides.length <= 1) return;
    this.state.heroTimer = setInterval(() => {
      if (
        !this.player.isOpen() &&
        !this.dom.detailModal.classList.contains('active') &&
        !this.dom.addMovieModal.classList.contains('active') &&
        !this.dom.nasModal.classList.contains('active')
      ) {
        this.updateHeroSlide(this.state.currentSlide + 1);
      }
    }, 6500);
  },

  stopHeroAutoplay() {
    if (this.state.heroTimer) {
      clearInterval(this.state.heroTimer);
      this.state.heroTimer = null;
    }
  },

  // =========================================================================
  // LOCAL MOVIES & UPLOAD-TO-ROUTER-DRIVE MODAL
  // =========================================================================
  renderLocalMoviesShelf() {
    if (!this.state.customMovies.length) {
      this.dom.localMoviesSection.hidden = true;
      return;
    }
    this.dom.localMoviesSection.hidden = false;
    this.dom.localMoviesGrid.innerHTML = this.state.customMovies
      .map((item) => this.createMediaCardHTML(item))
      .join('');
  },

  openAddMovieModal(preferredTab = null) {
    this.stopHeroAutoplay();
    this.rememberFocusBeforeModal();
    this.resetAddMovieForm();
    const defaultTab =
      preferredTab ||
      (RouterNAS.status.connected && RouterNAS.status.uploadSupported ? 'router' : 'file');
    this.setAddModalTab(defaultTab);
    this.dom.addMovieModal.classList.add('active');
    document.body.style.overflow = 'hidden';
    if (this.state.tvMode) {
      setTimeout(() => {
        const firstTab = this.dom.addMovieModal.querySelector('.add-tab-btn.active') || this.dom.addMovieCloseBtn;
        firstTab?.focus();
      }, 60);
    }
  },

  closeAddMovieModal() {
    if (this.state.isUploading) return;
    this.dom.addMovieModal.classList.remove('active');
    if (
      !this.player.isOpen() &&
      !this.dom.detailModal.classList.contains('active') &&
      !this.dom.nasModal.classList.contains('active')
    ) {
      document.body.style.overflow = '';
    }
    this.startHeroAutoplay();
    this.restoreFocusAfterModal();
  },

  resetAddMovieForm() {
    this.dom.addMovieForm.reset();
    this.state.pendingVideoFile = null;
    this.state.pendingPosterFile = null;
    this.state.pendingSubtitleFile = null;
    this.state.pendingPosterDataUrl = null;
    this.state.pendingCaptionText = '';
    this.dom.uploadProgressWrap.hidden = true;
    this.dom.uploadProgressFill.style.width = '0%';
    this.dom.dropzonePrimaryText.textContent = 'Drag & drop a movie file here, or click to browse';
    this.dom.dropzoneSubText.textContent =
      'Supports MP4, WebM, MOV, MKV · Auto-detects title, year & poster frame';
    this.dom.videoDropzone.classList.remove('has-file');
    this.dom.localPosterLabel.textContent = '+ Custom Poster Image (optional)';
    this.dom.localSubtitleLabel.textContent = '+ Attach .VTT Subtitles (optional)';
  },

  setAddModalTab(tab) {
    this.state.addModalTab = tab;
    this.dom.addTabs.forEach((btn) => {
      const active = btn.dataset.tab === tab;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', String(active));
    });

    const isFileLike = tab === 'file' || tab === 'router';
    this.dom.tabPanelFile.classList.toggle('active', isFileLike);
    this.dom.tabPanelUrl.classList.toggle('active', tab === 'url');
    this.dom.routerUploadBanner.hidden = tab !== 'router';

    if (tab === 'router') {
      const st = RouterNAS.status;
      if (st.connected && st.uploadSupported) {
        const free = st.diskFreeGB != null ? ` (${st.diskFreeGB} GB free)` : '';
        this.dom.routerUploadStatusLine.innerHTML = `<strong>Ready to upload</strong> to <code>${this.escapeHTML(st.baseUrl)}</code>${free}`;
        this.dom.routerBannerConnectBtn.textContent = 'Router Settings';
        this.dom.addAndPlayBtn.innerHTML =
          '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg> Upload to Drive &amp; Watch';
        this.dom.addOnlyBtn.textContent = 'Upload to Drive';
      } else {
        this.dom.routerUploadStatusLine.innerHTML =
          '<strong>Router not connected</strong> — connect your OpenWrt NAS or WebDAV drive to upload movies.';
        this.dom.routerBannerConnectBtn.textContent = 'Connect Router';
        this.dom.addAndPlayBtn.textContent = 'Connect Router First';
        this.dom.addOnlyBtn.textContent = 'Upload to Drive';
      }
    } else {
      this.dom.addAndPlayBtn.innerHTML =
        '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg> Add &amp; Watch Now';
      this.dom.addOnlyBtn.textContent = 'Save to Library';
    }
  },

  handlePickedVideoFile(file) {
    if (!file) return;
    this.state.pendingVideoFile = file;
    const sizeMB = (file.size / (1024 * 1024)).toFixed(1);
    const parsed = LocalLibrary.parseFilename(file.name);

    this.dom.videoDropzone.classList.add('has-file');
    this.dom.dropzonePrimaryText.textContent = `Selected: ${file.name}`;
    this.dom.dropzoneSubText.textContent =
      this.state.addModalTab === 'router'
        ? `${sizeMB} MB · Ready to stream directly onto your OpenWrt router hard drive`
        : file.size <= LocalLibrary.MAX_IDB_BYTES
        ? `${sizeMB} MB · Will auto-cache in IndexedDB and auto-capture a poster frame`
        : `${sizeMB} MB · Zero-copy session streaming ready (auto-captures poster frame)`;

    if (!this.dom.customMovieTitle.value.trim()) {
      this.dom.customMovieTitle.value = parsed.title;
    }
    this.dom.customMovieYear.value = String(parsed.year);
  },

  async handleAddMovieSubmit(playImmediately) {
    if (this.state.isUploading) return;

    // If on router tab and not yet connected, jump straight to Router Settings modal
    if (this.state.addModalTab === 'router' && (!RouterNAS.status.connected || !RouterNAS.status.uploadSupported)) {
      this.closeAddMovieModal();
      this.openNasModal();
      return;
    }

    const title = this.dom.customMovieTitle.value.trim();
    const year = parseInt(this.dom.customMovieYear.value, 10) || new Date().getFullYear();
    const genres = this.dom.customMovieGenres.value
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const synopsis = this.dom.customMovieSynopsis.value.trim();

    if (!title) {
      this.showToast('Please enter a movie title', 'error');
      this.dom.customMovieTitle.focus();
      return;
    }

    // ---- MODE A: UPLOAD DIRECTLY TO OPENWRT ROUTER HARD DRIVE ----
    if (this.state.addModalTab === 'router') {
      if (!this.state.pendingVideoFile) {
        this.showToast('Please choose or drop a movie file to upload', 'error');
        return;
      }

      this.state.isUploading = true;
      this.dom.addAndPlayBtn.disabled = true;
      this.dom.addOnlyBtn.disabled = true;
      this.dom.uploadProgressWrap.hidden = false;
      this.dom.uploadProgressFill.style.width = '0%';
      this.dom.uploadProgressPct.textContent = '0%';
      this.dom.uploadProgressLabel.textContent = 'Preparing movie upload...';

      try {
        // Quick local metadata read to capture accurate duration before uploading
        const tempUrl = URL.createObjectURL(this.state.pendingVideoFile);
        const inspected = await LocalLibrary.inspectVideoFile(tempUrl);
        URL.revokeObjectURL(tempUrl);

        // If user didn't pick a custom poster, convert the auto-captured poster frame into a JPEG Blob!
        let posterBlob = this.state.pendingPosterFile;
        if (!posterBlob && inspected.posterDataUrl) {
          try {
            const res = await fetch(inspected.posterDataUrl);
            const b = await res.blob();
            posterBlob = new File([b], 'poster.jpg', { type: 'image/jpeg' });
          } catch (_) {}
        }

        const result = await RouterNAS.uploadToRouter({
          file: this.state.pendingVideoFile,
          posterFile: posterBlob,
          subtitleFile: this.state.pendingSubtitleFile,
          title,
          year,
          genres,
          synopsis,
          durationSec: inspected.durationSec,
          onProgress: ({ loaded, total, pct, speedMBs }) => {
            const loadedMB = (loaded / (1024 * 1024)).toFixed(1);
            const totalMB = (total / (1024 * 1024)).toFixed(1);
            this.dom.uploadProgressFill.style.width = `${pct}%`;
            this.dom.uploadProgressPct.textContent = `${pct}%`;
            this.dom.uploadProgressLabel.textContent = `Uploading to OpenWrt drive · ${loadedMB} / ${totalMB} MB (${speedMBs.toFixed(1)} MB/s)`;
          },
        });

        this.dom.uploadProgressLabel.textContent = 'Upload complete! Refreshing Router Drive...';
        await this.syncRouterDrive(false);

        this.state.isUploading = false;
        this.closeAddMovieModal();
        this.showToast(`Uploaded "${title}" onto your OpenWrt hard drive!`, 'success');

        const uploadedMovie =
          this.state.routerMovies.find((m) => m.id === result.id) ||
          this.state.routerMovies.find((m) => m.fileName === result.fileName);

        if (playImmediately && uploadedMovie) {
          this.launchPlayback(uploadedMovie.id);
        } else {
          this.dom.routerDriveSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      } catch (err) {
        this.showToast(err.message || 'Upload to Router Drive failed', 'error');
      } finally {
        this.state.isUploading = false;
        this.dom.addAndPlayBtn.disabled = false;
        this.dom.addOnlyBtn.disabled = false;
        this.setAddModalTab(this.state.addModalTab);
      }
      return;
    }

    // ---- MODE B: LOCAL DEVICE FILE OR DIRECT STREAM URL ----
    let created = null;
    if (this.state.addModalTab === 'file') {
      if (!this.state.pendingVideoFile) {
        this.showToast('Please choose or drop a local video file first', 'error');
        return;
      }
      this.dom.addAndPlayBtn.disabled = true;
      this.dom.addOnlyBtn.disabled = true;
      this.dom.addAndPlayBtn.textContent = 'Analyzing video...';

      try {
        created = await LocalLibrary.addLocalFileMovie({
          file: this.state.pendingVideoFile,
          title,
          year,
          genres,
          synopsis,
          customPosterDataUrl: this.state.pendingPosterDataUrl,
          captionText: this.state.pendingCaptionText,
        });
      } finally {
        this.dom.addAndPlayBtn.disabled = false;
        this.dom.addOnlyBtn.disabled = false;
        this.setAddModalTab('file');
      }
    } else {
      const url = this.dom.customStreamUrl.value.trim();
      if (!url || !/^https?:\/\//i.test(url)) {
        this.showToast('Please enter a valid http:// or https:// video URL', 'error');
        this.dom.customStreamUrl.focus();
        return;
      }
      created = LocalLibrary.addStreamUrlMovie({
        url,
        title,
        year,
        genres,
        synopsis,
        posterUrl: this.dom.customPosterUrl.value.trim(),
        customPosterDataUrl: this.state.pendingPosterDataUrl,
        durationMin: this.dom.customDurationMin.value,
      });
    }

    this.state.customMovies.unshift(created);
    this.renderHeroCarousel();
    this.renderLocalMoviesShelf();
    this.renderGenreChips();
    if (!this.dom.filteredSection.hidden) this.applyFilters();

    this.closeAddMovieModal();
    this.showToast(`Added "${created.title}" to My Local Movies`, 'success');

    if (playImmediately) {
      this.launchPlayback(created.id);
    } else {
      this.dom.localMoviesSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  },

  openConfirmDelete({ title, message, confirmLabel = 'Delete Permanently' }) {
    if (this.state.confirmResolve) {
      this.closeConfirmDelete(false);
    }
    const active = document.activeElement;
    this.state.confirmRestoreEl =
      active && active !== document.body ? active : null;

    this.dom.confirmDeleteTitle.textContent = title || 'Confirm Delete';
    this.dom.confirmDeleteMessage.textContent = message || 'This action cannot be undone.';
    this.dom.confirmDeleteConfirmBtn.textContent = confirmLabel;
    this.dom.confirmDeleteConfirmBtn.disabled = false;
    this.dom.confirmDeleteCancelBtn.disabled = false;

    this.dom.confirmDeleteModal.classList.add('active');
    document.body.style.overflow = 'hidden';

    setTimeout(() => {
      this.dom.confirmDeleteCancelBtn?.focus({ preventScroll: true });
    }, 40);

    return new Promise((resolve) => {
      this.state.confirmResolve = resolve;
    });
  },

  closeConfirmDelete(confirmed = false) {
    const resolver = this.state.confirmResolve;
    this.state.confirmResolve = null;
    this.dom.confirmDeleteModal.classList.remove('active');

    if (
      !this.player.isOpen() &&
      !this.dom.detailModal.classList.contains('active') &&
      !this.dom.addMovieModal.classList.contains('active') &&
      !this.dom.nasModal.classList.contains('active')
    ) {
      document.body.style.overflow = '';
    }

    const restoreEl = this.state.confirmRestoreEl;
    this.state.confirmRestoreEl = null;
    if (!confirmed && restoreEl && document.contains(restoreEl) && restoreEl.offsetParent !== null) {
      setTimeout(() => restoreEl.focus({ preventScroll: true }), 40);
    }

    if (resolver) resolver(Boolean(confirmed));
  },

  async deleteRouterFolder(folderPath) {
    if (!folderPath) return;
    const prefix = `${folderPath}/`;
    const matchingIds = new Set(
      this.state.routerMovies
        .filter((m) => {
          const f = this.getRouterItemFolder(m);
          return f === folderPath || f.startsWith(prefix);
        })
        .map((m) => m.id)
    );
    const folderName = folderPath.split('/').filter(Boolean).pop() || folderPath;
    const countLabel = `${matchingIds.size} ${matchingIds.size === 1 ? 'video' : 'videos'}`;

    const confirmed = await this.openConfirmDelete({
      title: `Delete folder "${folderName}"?`,
      message: `This will permanently delete the folder "${folderPath}" and all ${countLabel} inside it from your OpenWrt router hard drive.`,
      confirmLabel: 'Delete Folder',
    });
    if (!confirmed) return;

    try {
      await RouterNAS.deleteFolderFromRouter(folderPath);
      this.state.routerMovies = this.state.routerMovies.filter((m) => !matchingIds.has(m.id));
      matchingIds.forEach((mid) => delete this.state.history[mid]);
      this.state.myList = this.state.myList.filter((x) => !matchingIds.has(x));
      this.saveState(STORAGE_KEYS.history, this.state.history);
      this.saveState(STORAGE_KEYS.myList, this.state.myList);

      const parts = folderPath.split('/').filter(Boolean);
      parts.pop();
      this.state.routerFolderPath = parts.join('/');

      this.renderHeroCarousel();
      this.renderRouterDriveUI();
      this.renderGenreChips();
      this.renderContinueWatching();
      this.renderMyList();
      if (!this.dom.filteredSection.hidden) this.applyFilters();
      this.showToast(`Deleted folder "${folderName}" from OpenWrt Router Drive`, 'info');

      if (this.state.tvMode) {
        setTimeout(() => {
          const nextEl =
            this.dom.routerDriveGrid.querySelector('.media-card') ||
            this.dom.routerFolderBackBtn;
          nextEl?.focus({ preventScroll: true });
        }, 50);
      }
    } catch (err) {
      this.showToast(err.message, 'error');
    }
  },

  async deleteMovieItem(id) {
    const item = this.findById(id);
    if (!item) return;

    if (item.isRouterMedia) {
      const confirmed = await this.openConfirmDelete({
        title: `Delete "${item.title}"?`,
        message: `Permanently delete "${item.fileName}" from your OpenWrt router hard drive?`,
        confirmLabel: 'Delete Movie',
      });
      if (!confirmed) return;
      try {
        await RouterNAS.deleteFromRouter(item);
        this.state.routerMovies = this.state.routerMovies.filter((m) => m.id !== id);
        delete this.state.history[id];
        this.state.myList = this.state.myList.filter((x) => x !== id);
        this.saveState(STORAGE_KEYS.history, this.state.history);
        this.saveState(STORAGE_KEYS.myList, this.state.myList);
        this.closeDetailModal();
        this.renderHeroCarousel();
        this.renderRouterDriveUI();
        this.renderGenreChips();
        this.renderContinueWatching();
        this.renderMyList();
        if (!this.dom.filteredSection.hidden) this.applyFilters();
        this.showToast(`Deleted "${item.title}" from OpenWrt Router Drive`, 'info');
      } catch (err) {
        this.showToast(err.message, 'error');
      }
      return;
    }

    if (item.isCustom) {
      const confirmed = await this.openConfirmDelete({
        title: `Remove "${item.title}"?`,
        message: 'Remove this movie from your local browser library?',
        confirmLabel: 'Remove',
      });
      if (!confirmed) return;
      await LocalLibrary.removeCustomMovie(id);
      this.state.customMovies = this.state.customMovies.filter((m) => m.id !== id);
      delete this.state.history[id];
      this.state.myList = this.state.myList.filter((x) => x !== id);
      this.saveState(STORAGE_KEYS.history, this.state.history);
      this.saveState(STORAGE_KEYS.myList, this.state.myList);

      this.closeDetailModal();
      this.renderHeroCarousel();
      this.renderLocalMoviesShelf();
      this.renderGenreChips();
      this.renderContinueWatching();
      this.renderMyList();
      if (!this.dom.filteredSection.hidden) this.applyFilters();
      this.showToast(`Removed "${item.title}" from your local library`, 'info');
    }
  },

  // =========================================================================
  // CATALOG RENDERING, SEARCH & FILTERING
  // =========================================================================
  renderGenreChips() {
    const all = this.getAllMovies();
    const toolbarSection = document.querySelector('.filter-toolbar-section');
    if (toolbarSection) toolbarSection.hidden = all.length === 0;
    if (!all.length) {
      this.dom.genreChips.innerHTML = '';
      return;
    }

    const genres = ['All'];
    if (this.state.routerMovies.length) genres.push('Router Drive');
    if (this.state.customMovies.length) genres.push('My Local Movies');

    const dynamicGenres = new Set();
    all.forEach((m) => (m.genres || []).forEach((g) => {
      if (g && g !== 'Router Drive') dynamicGenres.add(g);
    }));
    dynamicGenres.forEach((g) => genres.push(g));

    if (all.some((m) => m.captions && m.captions.length > 0)) {
      genres.push('Subtitled (CC)');
    }

    this.dom.genreChips.innerHTML = genres
      .map(
        (g) => `
        <button type="button" class="genre-chip ${g === this.state.activeGenre ? 'active' : ''}" data-genre="${this.escapeHTML(g)}">
          ${this.escapeHTML(g)}
        </button>`
      )
      .join('');
  },

  createMediaCardHTML(item) {
    const inList = this.isInMyList(item.id);
    const hist = this.state.history[item.id];
    const pct = hist && hist.duration ? Math.min(100, Math.round((hist.currentTime / hist.duration) * 100)) : 0;
    const badgeClass = item.isRouterMedia
      ? 'card-quality router-badge'
      : item.isCustom
      ? 'card-quality local-badge'
      : 'card-quality';
    const badgeText = item.needsReattach ? 'Re-link File' : item.qualityBadge;
    const hasRealPoster = item.poster && item.hasCustomPoster !== false && !item.poster.startsWith('data:image/svg+xml');
    const posterVisual = hasRealPoster
      ? `<img class="poster-img" src="${item.poster}" alt="${this.escapeHTML(item.title)} poster artwork" loading="lazy" decoding="async" width="300" height="450">`
      : `<div class="poster-fallback-art" aria-hidden="true">
           <span class="poster-fallback-play"><svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg></span>
           <span class="poster-fallback-meta">${item.year} &middot; ${this.escapeHTML(badgeText)}</span>
         </div>`;

    return `
      <article class="media-card" data-id="${item.id}" tabindex="0" role="button" aria-label="${this.escapeHTML(item.title)}, rated ${item.rating}, ${item.genres.join(', ')}">
        <div class="poster-wrapper">
          <span class="card-rating">&#9733; ${item.rating.toFixed(1)}</span>
          <span class="${badgeClass}">${this.escapeHTML(badgeText)}</span>
          ${posterVisual}
          ${pct > 2 ? `<div class="card-progress-bar"><span style="width:${pct}%"></span></div>` : ''}
          <div class="card-overlay">
            <button type="button" class="card-quick-play" data-play-id="${item.id}" aria-label="Play ${this.escapeHTML(item.title)}" title="Play immediately">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>
            </button>
            <button type="button" class="card-quick-list ${inList ? 'in-list' : ''}" data-list-id="${item.id}" aria-label="Toggle My List for ${this.escapeHTML(item.title)}" title="${inList ? 'Remove from My List' : 'Add to My List'}">
              ${inList ? '&#10003;' : '+'}
            </button>
          </div>
        </div>
        <div class="media-info">
          <h3 class="media-title">${this.escapeHTML(item.title)}</h3>
          <p class="media-genres">${item.year} &middot; ${this.formatDuration(item.durationSec)} &middot; ${this.escapeHTML(item.genres[0] || 'Film')}</p>
        </div>
      </article>
    `;
  },

  renderCatalogShelves() {
    this.dom.catalogShelves.innerHTML = SHELF_CONFIG.map((shelf) => {
      const items = CINEFLIX_CATALOG.filter((m) => m.shelf === shelf.id);
      return `
        <section class="section-shelf" id="${shelf.id}">
          <div class="section-header">
            <div>
              <h2 class="section-title">${shelf.title}</h2>
              <p class="section-subtitle">${shelf.subtitle}</p>
            </div>
            <span class="shelf-count-pill">${items.length} titles</span>
          </div>
          <div class="media-grid">
            ${items.map((item) => this.createMediaCardHTML(item)).join('')}
          </div>
        </section>
      `;
    }).join('');
  },

  applyFilters() {
    const q = this.state.searchQuery.trim().toLowerCase();
    const genre = this.state.activeGenre;
    const sortBy = this.state.sortBy;
    const isFiltering = q !== '' || genre !== 'All' || sortBy !== 'featured';

    this.dom.searchClearBtn?.classList.toggle('visible', q !== '');
    this.dom.resetFilterBtn.hidden = !isFiltering;

    if (!isFiltering) {
      this.dom.filteredSection.hidden = true;
      this.dom.catalogShelves.hidden = false;
      this.dom.filterStatusBar.hidden = true;
      return;
    }

    const all = this.getAllMovies();
    let results = all.filter((item) => {
      let matchesGenre = false;
      if (genre === 'All') matchesGenre = true;
      else if (genre === 'Router Drive') matchesGenre = Boolean(item.isRouterMedia);
      else if (genre === 'My Local Movies') matchesGenre = Boolean(item.isCustom);
      else if (genre === 'Subtitled (CC)') matchesGenre = Boolean(item.captions && item.captions.length > 0);
      else matchesGenre = item.genres.includes(genre);

      if (!matchesGenre) return false;
      if (!q) return true;

      const epText = item.episodes
        ? item.episodes.map((e) => `${e.title} ${e.synopsis}`).join(' ')
        : '';
      const castText = (item.cast || []).join(' ');
      const haystack = `${item.title} ${item.genres.join(' ')} ${item.director} ${castText} ${item.year} ${item.synopsis} ${epText} ${item.fileName || ''}`.toLowerCase();
      return haystack.includes(q);
    });

    if (sortBy === 'rating') {
      results.sort((a, b) => b.rating - a.rating);
    } else if (sortBy === 'newest') {
      results.sort((a, b) => b.year - a.year);
    } else if (sortBy === 'shortest') {
      results.sort((a, b) => a.durationSec - b.durationSec);
    }

    this.dom.catalogShelves.hidden = true;
    this.dom.filteredSection.hidden = false;
    this.dom.filterStatusBar.hidden = false;

    const parts = [];
    if (q) parts.push(`Query: "${this.state.searchQuery}"`);
    if (genre !== 'All') parts.push(`Filter: ${genre}`);
    if (sortBy !== 'featured') parts.push(`Sorted by ${sortBy}`);
    this.dom.filterStatusText.textContent = `Showing ${results.length} of ${all.length} titles (${parts.join(' · ')})`;

    this.dom.filteredTitle.textContent = q
      ? `Results for "${this.state.searchQuery}"`
      : genre !== 'All'
      ? genre
      : 'Sorted Catalog';
    this.dom.filteredSubtitle.textContent = `${results.length} matching ${results.length === 1 ? 'title' : 'titles'}`;

    if (results.length === 0) {
      this.dom.filteredGrid.innerHTML = '';
      this.dom.emptySearchState.hidden = false;
    } else {
      this.dom.emptySearchState.hidden = true;
      this.dom.filteredGrid.innerHTML = results.map((item) => this.createMediaCardHTML(item)).join('');
    }
  },

  resetFilters() {
    this.state.searchQuery = '';
    this.state.activeGenre = 'All';
    this.state.sortBy = 'featured';
    if (this.dom.searchInput) this.dom.searchInput.value = '';
    if (this.dom.mobileSearchInput) this.dom.mobileSearchInput.value = '';
    this.dom.sortSelect.value = 'featured';
    this.renderGenreChips();
    this.applyFilters();
  },

  // =========================================================================
  // CONTINUE WATCHING & MY LIST
  // =========================================================================
  renderContinueWatching() {
    const entries = Object.values(this.state.history)
      .filter((h) => h && h.currentTime >= 3 && h.duration > 0 && this.findById(h.id))
      .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));

    if (!entries.length) {
      this.dom.continueSection.hidden = true;
      return;
    }

    this.dom.continueSection.hidden = false;
    this.dom.continueGrid.innerHTML = entries
      .map((entry) => {
        const item = this.findById(entry.id);
        if (!item) return '';
        const pct = Math.min(98, Math.round((entry.currentTime / entry.duration) * 100));
        const remaining = Math.max(1, Math.round((entry.duration - entry.currentTime) / 60));
        const ep = item.type === 'series' ? item.episodes[entry.episodeIndex || 0] : null;
        const hasRealPoster = item.poster && item.hasCustomPoster !== false && !item.poster.startsWith('data:image/svg+xml');
        const thumbStyle = hasRealPoster
          ? `style="background-image: url('${item.backdrop || item.poster}')"`
          : '';
        return `
          <article class="continue-card" data-resume-id="${item.id}" data-ep="${entry.episodeIndex || 0}" tabindex="0" role="button">
            <div class="continue-thumb" ${thumbStyle}>
              <div class="continue-thumb-overlay">
                <div class="continue-play-pill">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>
                  Resume
                </div>
                <button type="button" class="continue-remove-btn" data-remove-history="${item.id}" aria-label="Remove from Continue Watching">&times;</button>
              </div>
              <div class="card-progress-bar"><span style="width:${pct}%"></span></div>
            </div>
            <div class="continue-meta">
              <h3>${this.escapeHTML(item.title)}</h3>
              <p>${ep ? `Ep ${ep.epNum}: ${this.escapeHTML(ep.title)} &middot; ` : ''}${remaining}m left (${pct}%)</p>
            </div>
          </article>
        `;
      })
      .join('');

    this.renderCatalogShelves();
    this.renderRouterDriveUI();
    this.renderLocalMoviesShelf();
    if (!this.dom.filteredSection.hidden) this.applyFilters();
  },

  isInMyList(id) {
    return this.state.myList.includes(id);
  },

  toggleMyList(id) {
    const item = this.findById(id);
    if (!item) return;

    if (this.isInMyList(id)) {
      this.state.myList = this.state.myList.filter((x) => x !== id);
      this.showToast(`Removed "${item.title}" from My List`, 'info');
    } else {
      this.state.myList.unshift(id);
      this.showToast(`Added "${item.title}" to My List`, 'success');
    }
    this.saveState(STORAGE_KEYS.myList, this.state.myList);
    this.renderMyList();
    this.renderHeroCarousel();
    this.updateHeroSlide(this.state.currentSlide);
    this.renderRouterDriveUI();
    this.renderLocalMoviesShelf();
    this.renderCatalogShelves();
    if (!this.dom.filteredSection.hidden) this.applyFilters();
    if (this.state.activeDetailId === id) {
      this.syncDetailMyListButton(id);
    }
  },

  renderMyList(forceShow = false) {
    const validIds = this.state.myList.filter((id) => Boolean(this.findById(id)));
    const count = validIds.length;
    this.dom.myListCountBadge.textContent = String(count);
    this.dom.myListSummaryPill.textContent = `${count} ${count === 1 ? 'title' : 'titles'}`;

    if (count === 0 && !forceShow) {
      this.dom.myListSection.hidden = true;
      return;
    }

    this.dom.myListSection.hidden = false;
    if (count === 0) {
      this.dom.myListGrid.innerHTML = '';
      this.dom.emptyWatchlistMsg.hidden = false;
    } else {
      this.dom.emptyWatchlistMsg.hidden = true;
      const items = validIds.map((id) => this.findById(id)).filter(Boolean);
      this.dom.myListGrid.innerHTML = items.map((item) => this.createMediaCardHTML(item)).join('');
    }
  },

  // =========================================================================
  // TITLE DETAIL MODAL
  // =========================================================================
  openDetailModal(id, scrollTop = true) {
    const item = this.findById(id);
    if (!item) return;

    if (!this.dom.detailModal.classList.contains('active')) {
      this.rememberFocusBeforeModal();
    }
    this.state.activeDetailId = id;
    const hist = this.state.history[id];

    this.dom.detailHero.style.backgroundImage = `url('${item.backdrop || item.poster}')`;
    this.dom.detailTitle.textContent = item.title;

    const badges = [
      `<span class="detail-badge accent">${this.escapeHTML(item.qualityBadge)}</span>`,
      `<span class="detail-badge">${this.escapeHTML(item.maturity || 'NR')}</span>`,
      `<span class="detail-badge">${item.isRouterMedia ? 'OpenWrt Router Drive' : item.isCustom ? 'Local / Custom' : item.type === 'series' ? 'Series' : item.isFeatureLength ? 'Full Feature' : 'Open Film'}</span>`,
    ];
    if (item.captions?.length) {
      badges.push(`<span class="detail-badge cc">CC &middot; ${item.captions.length} Track${item.captions.length > 1 ? 's' : ''}</span>`);
    }
    this.dom.detailBadges.innerHTML = badges.join('');

    this.dom.detailMetaRow.innerHTML = `
      <span class="detail-star">&#9733; ${item.rating.toFixed(1)}</span>
      <span>${item.year}</span>
      <span>&middot;</span>
      <span>${this.formatDuration(item.durationSec)}</span>
      <span>&middot;</span>
      <span>${this.escapeHTML(item.genres.join(', '))}</span>
    `;

    if (item.needsReattach) {
      this.dom.detailWatchLabel.textContent = 'Re-select Local Video File';
    } else if (hist && hist.currentTime > 5) {
      this.dom.detailWatchLabel.textContent =
        item.type === 'series'
          ? `Resume Ep ${(hist.episodeIndex || 0) + 1}`
          : `Resume (${CinemaPlayer.formatTime(hist.currentTime)})`;
    } else {
      this.dom.detailWatchLabel.textContent = item.type === 'series' ? 'Play Episode 1' : 'Watch Now';
    }

    // Android TV External Player Intent (VLC / MX Player / Nova) for Router Drive streams
    if (item.isRouterMedia && item.streams?.[0]?.url) {
      this.dom.detailExternalPlayerBtn.hidden = false;
      this.dom.detailExternalPlayerBtn.href = RouterNAS.buildExternalPlayerIntent(
        item.streams[0].url,
        item.title
      );
    } else {
      this.dom.detailExternalPlayerBtn.hidden = true;
    }

    this.syncDetailMyListButton(id);

    const canDelete = item.isCustom || (item.isRouterMedia && RouterNAS.status.deleteSupported);
    this.dom.detailDeleteCustomBtn.hidden = !canDelete;
    this.dom.detailDeleteCustomBtn.textContent = item.isRouterMedia
      ? 'Delete from Router Drive'
      : 'Remove Local Movie';

    this.dom.detailSynopsis.textContent = item.synopsis;
    this.dom.detailDirector.textContent = item.director;
    this.dom.detailGenres.textContent = item.genres.join(', ');
    this.dom.detailLicense.textContent = item.license;

    const streamList = item.type === 'series' ? item.episodes[0].streams : item.streams;
    this.dom.detailStreamsInfo.textContent = streamList.length
      ? streamList.map((s) => s.label).join(' · ')
      : 'Re-select local file to play';

    this.renderStarPicker(id);

    if (item.type === 'series' && item.episodes?.length) {
      this.dom.detailEpisodesSection.hidden = false;
      this.dom.detailEpisodesList.innerHTML = item.episodes
        .map((ep, idx) => {
          const isResumable = hist && hist.episodeIndex === idx && hist.currentTime > 3;
          return `
            <button type="button" class="episode-row" data-play-series="${item.id}" data-ep-index="${idx}">
              <div class="ep-num">${String(ep.epNum).padStart(2, '0')}</div>
              <div class="ep-info">
                <div class="ep-title-line">
                  <strong>${this.escapeHTML(ep.title)}</strong>
                  <span class="ep-dur">${this.formatDuration(ep.durationSec)}</span>
                </div>
                <p>${this.escapeHTML(ep.synopsis)}</p>
                ${isResumable ? `<span class="ep-resume-tag">Paused at ${CinemaPlayer.formatTime(hist.currentTime)}</span>` : ''}
              </div>
              <div class="ep-play-icon" aria-hidden="true">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>
              </div>
            </button>
          `;
        })
        .join('');
    } else {
      this.dom.detailEpisodesSection.hidden = true;
    }

    const related = this.getAllMovies()
      .filter((other) => other.id !== item.id && other.genres.some((g) => item.genres.includes(g)))
      .slice(0, 4);

    this.dom.detailRelatedGrid.innerHTML = related
      .map(
        (rel) => `
        <button type="button" class="related-card" data-detail-id="${rel.id}">
          <img src="${rel.poster}" alt="${this.escapeHTML(rel.title)}" loading="lazy">
          <div>
            <strong>${this.escapeHTML(rel.title)}</strong>
            <span>&#9733; ${rel.rating.toFixed(1)} &middot; ${rel.year}</span>
          </div>
        </button>
      `
      )
      .join('');

    this.dom.detailModal.classList.add('active');
    document.body.style.overflow = 'hidden';
    if (scrollTop) {
      this.dom.detailModal.querySelector('.detail-modal-card').scrollTop = 0;
    }
    if (this.state.tvMode) {
      setTimeout(() => this.dom.detailWatchBtn.focus(), 60);
    }
  },

  syncDetailMyListButton(id) {
    const inList = this.isInMyList(id);
    this.dom.detailMyListBtn.textContent = inList ? '✓ In My List' : '+ My List';
    this.dom.detailMyListBtn.classList.toggle('in-list', inList);
  },

  renderStarPicker(id) {
    const userRating = this.state.ratings[id] || 0;
    this.dom.detailStarPicker.innerHTML = [1, 2, 3, 4, 5]
      .map(
        (star) => `
        <button type="button" class="star-btn ${star <= userRating ? 'filled' : ''}" data-rate-star="${star}" aria-label="Rate ${star} out of 5">
          &#9733;
        </button>`
      )
      .join('');
    this.dom.detailUserRatingText.textContent = userRating
      ? `You rated ${userRating} / 5`
      : 'Click to rate';
  },

  closeDetailModal() {
    this.dom.detailModal.classList.remove('active');
    this.state.activeDetailId = null;
    if (
      !this.player.isOpen() &&
      !this.dom.addMovieModal.classList.contains('active') &&
      !this.dom.nasModal.classList.contains('active')
    ) {
      document.body.style.overflow = '';
    }
    this.restoreFocusAfterModal();
  },

  launchPlayback(id, episodeIndex = null) {
    const item = this.findById(id);
    if (!item) return;

    if (item.needsReattach || (!item.episodes && (!item.streams || !item.streams.length))) {
      this.state.pendingReattachId = id;
      this.showToast(`Select "${item.fileName || item.title}" to resume local playback`, 'info');
      this.dom.reattachFileInput.value = '';
      this.dom.reattachFileInput.click();
      return;
    }

    const hist = this.state.history[id];
    let epIdx = episodeIndex;
    let resumeTime = 0;

    if (epIdx === null) {
      epIdx = item.type === 'series' && hist ? hist.episodeIndex || 0 : 0;
      if (hist && (!item.type || item.type !== 'series' || hist.episodeIndex === epIdx)) {
        resumeTime = hist.currentTime || 0;
      }
    } else if (hist && hist.episodeIndex === epIdx) {
      resumeTime = hist.currentTime || 0;
    }

    this.stopHeroAutoplay();
    this.dom.detailModal.classList.remove('active');
    this.player.open(item, { episodeIndex: epIdx, resumeTime });
  },

  // =========================================================================
  // SMART TV / D-PAD REMOTE NAVIGATION (2D Spatial Navigation)
  // =========================================================================
  rememberFocusBeforeModal() {
    const el = document.activeElement;
    if (el && el !== document.body && !el.closest('.modal-backdrop, .player-modal')) {
      this.state.lastFocusedBeforeModal = el;
    }
  },

  restoreFocusAfterModal() {
    if (!this.state.tvMode) return;
    const prev = this.state.lastFocusedBeforeModal;
    this.state.lastFocusedBeforeModal = null;
    if (prev && document.contains(prev) && prev.offsetParent !== null) {
      setTimeout(() => prev.focus({ preventScroll: true }), 40);
      return;
    }
    const fallback =
      document.querySelector('.hero-slide.active-slide .hero-play-btn') ||
      this.getVisibleFocusableCards()[0];
    if (fallback) {
      setTimeout(() => fallback.focus({ preventScroll: true }), 40);
    }
  },

  toggleTvMode(forceState = null) {
    this.state.tvMode = forceState !== null ? forceState : !this.state.tvMode;
    document.documentElement.classList.toggle('tv-mode-html', this.state.tvMode);
    document.body.classList.toggle('tv-mode', this.state.tvMode);
    this.dom.tvModeBtn.classList.toggle('active', this.state.tvMode);
    this.dom.tvModeBtn.setAttribute('aria-pressed', String(this.state.tvMode));

    if (this.state.tvHintTimer) {
      clearTimeout(this.state.tvHintTimer);
      this.state.tvHintTimer = null;
    }

    if (this.state.tvMode) {
      this.stopHeroAutoplay();
      this.dom.tvModeHint.classList.remove('visible');

      // Focus the active Hero Play button first (or first visible card) without jumping past the hero
      const heroPlay = document.querySelector('.hero-slide.active-slide .hero-play-btn');
      const cards = this.getVisibleFocusableCards();
      const target = (heroPlay && heroPlay.offsetParent !== null) ? heroPlay : cards[0];
      if (target) {
        target.focus({ preventScroll: true });
      }
    } else {
      this.dom.tvModeHint.classList.remove('visible');
      this.showToast('Exited Smart TV Mode', 'info');
    }
  },

  getVisibleFocusableCards() {
    return Array.from(document.querySelectorAll('.media-card')).filter(
      (el) => el.offsetParent !== null
    );
  },

  getTvFocusScope() {
    if (this.dom.confirmDeleteModal?.classList.contains('active')) return this.dom.confirmDeleteModal;
    if (this.dom.detailModal.classList.contains('active')) return this.dom.detailModal;
    if (this.dom.addMovieModal.classList.contains('active')) return this.dom.addMovieModal;
    if (this.dom.nasModal.classList.contains('active')) return this.dom.nasModal;
    return document;
  },

  getTvFocusableElements(scope) {
    const selector = [
      'a[href]:not([tabindex="-1"])',
      'button:not([disabled]):not([tabindex="-1"])',
      'input:not([disabled]):not([type="hidden"]):not([tabindex="-1"])',
      'select:not([disabled]):not([tabindex="-1"])',
      'textarea:not([disabled]):not([tabindex="-1"])',
      '.media-card[tabindex="0"]',
      '.continue-card[tabindex="0"]',
    ].join(',');

    const hintVisible = this.dom.tvModeHint?.classList.contains('visible');
    const results = [];
    for (const el of scope.querySelectorAll(selector)) {
      if (
        el.classList.contains('card-quick-play') ||
        el.classList.contains('card-quick-list') ||
        el.classList.contains('continue-remove-btn')
      ) {
        continue;
      }
      if (el.offsetParent === null && !el.closest('.navbar')) continue;

      let skip = false;
      for (let p = el; p && p !== scope && p !== document.body; p = p.parentElement) {
        if (p.hasAttribute('hidden')) { skip = true; break; }
        const cl = p.classList;
        if (
          (cl.contains('modal-backdrop') || cl.contains('player-modal') || cl.contains('mobile-nav-overlay')) &&
          !cl.contains('active')
        ) {
          skip = true;
          break;
        }
        if (!hintVisible && cl.contains('tv-mode-hint')) { skip = true; break; }
        if (cl.contains('hero-slide') && !cl.contains('active-slide')) { skip = true; break; }
      }
      if (skip) continue;

      const rect = el.getBoundingClientRect();
      if (rect.width > 1 && rect.height > 1) {
        results.push({ el, rect });
      }
    }
    return results;
  },

  toNavRect(el, r, scope, sx, sy) {
    if (scope !== document || el.closest('.navbar')) {
      return {
        left: r.left,
        right: r.right,
        top: r.top,
        bottom: r.bottom,
        width: r.width,
        height: r.height,
        cx: r.left + r.width / 2,
        cy: r.top + r.height / 2,
      };
    }
    return {
      left: r.left + sx,
      right: r.right + sx,
      top: r.top + sy,
      bottom: r.bottom + sy,
      width: r.width,
      height: r.height,
      cx: r.left + sx + r.width / 2,
      cy: r.top + sy + r.height / 2,
    };
  },

  scrollFocusedIntoView(el, viewportRect, scope) {
    if (scope !== document) {
      el.scrollIntoView({ behavior: 'instant', block: 'nearest', inline: 'nearest' });
      return;
    }
    if (el.closest('.navbar')) {
      if ((window.scrollY || 0) > 4) {
        window.scrollTo({ top: 0, behavior: 'instant' });
      }
      return;
    }
    const navH = 84;
    const bottomPad = 24;
    const vh = window.innerHeight || document.documentElement.clientHeight;
    const sy = window.scrollY || window.pageYOffset || 0;
    if (viewportRect.top < navH) {
      const targetTop = Math.max(0, sy + viewportRect.top - (navH + 10));
      window.scrollTo({ top: Math.round(targetTop), behavior: 'instant' });
    } else if (viewportRect.bottom > vh - bottomPad) {
      const targetTop = sy + (viewportRect.bottom - (vh - bottomPad));
      window.scrollTo({ top: Math.round(targetTop), behavior: 'instant' });
    }
  },

  moveTvFocus(direction) {
    const scope = this.getTvFocusScope();
    const candidates = this.getTvFocusableElements(scope);
    if (!candidates.length) return false;

    const current = document.activeElement;
    const currentEntry = candidates.find((c) => c.el === current);
    if (!current || !currentEntry) {
      const firstEntry =
        scope === document
          ? candidates.find((c) => c.el.closest('.hero-slide.active-slide')) ||
            candidates.find((c) => c.el.classList.contains('media-card')) ||
            candidates[0]
          : candidates[0];
      if (firstEntry) {
        firstEntry.el.focus({ preventScroll: true });
        this.scrollFocusedIntoView(firstEntry.el, firstEntry.rect, scope);
      }
      return true;
    }

    const sy = window.scrollY || window.pageYOffset || 0;
    const sx = window.scrollX || window.pageXOffset || 0;
    const cur = this.toNavRect(currentEntry.el, currentEntry.rect, scope, sx, sy);
    const isHorizontal = direction === 'ArrowLeft' || direction === 'ArrowRight';
    let bestSameBand = null;
    let bestSameBandScore = Infinity;
    let bestAny = null;
    let bestAnyScore = Infinity;

    for (const cand of candidates) {
      const { el, rect } = cand;
      if (el === current) continue;
      const r = this.toNavRect(el, rect, scope, sx, sy);
      const dx = r.cx - cur.cx;
      const dy = r.cy - cur.cy;

      let primary = 0;
      let perp = 0;
      if (direction === 'ArrowRight') {
        if (dx <= 6) continue;
        primary = dx;
        perp = Math.abs(dy);
      } else if (direction === 'ArrowLeft') {
        if (dx >= -6) continue;
        primary = -dx;
        perp = Math.abs(dy);
      } else if (direction === 'ArrowDown') {
        if (r.top < cur.bottom - 4 || dy <= 8) continue;
        primary = r.top - cur.bottom;
        perp = Math.abs(dx);
      } else if (direction === 'ArrowUp') {
        if (r.bottom > cur.top + 4 || dy >= -8) continue;
        primary = cur.top - r.bottom;
        perp = Math.abs(dx);
      }

      if (isHorizontal) {
        const overlapY = Math.min(cur.bottom, r.bottom) - Math.max(cur.top, r.top);
        const minHeight = Math.min(cur.height, r.height);
        const sameRow = overlapY >= Math.min(14, minHeight * 0.45);
        const score = primary + perp * 3.5;
        if (sameRow && score < bestSameBandScore) {
          bestSameBandScore = score;
          bestSameBand = cand;
        }
      } else {
        // Vertical: never skip a closer row; tie-break within the row by column alignment
        const overlapX = Math.max(0, Math.min(cur.right, r.right) - Math.max(cur.left, r.left));
        const perpPenalty = overlapX > 8 ? 0 : perp * 0.85;
        const score = primary * 2.5 + perpPenalty;
        if (score < bestAnyScore) {
          bestAnyScore = score;
          bestAny = cand;
        }
      }
    }

    const next = isHorizontal ? bestSameBand : bestAny;
    if (!next) return false;

    next.el.focus({ preventScroll: true });
    this.scrollFocusedIntoView(next.el, next.rect, scope);
    return true;
  },

  handleTvNavigation(e) {
    if (!this.state.tvMode) return;
    if (this.player.isOpen()) return;

    const tag = document.activeElement?.tagName;
    const inTextInput = tag === 'INPUT' || tag === 'TEXTAREA';
    const inSelect = tag === 'SELECT';

    // Inside text input: allow Left/Right cursor movement, but Up/Down exits cleanly to nearby controls
    if (inTextInput && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
      return;
    }
    if (inSelect && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
      return;
    }

    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      this.moveTvFocus(e.key);
      return;
    }

    if (e.key === 'Escape' && this.getTvFocusScope() === document) {
      e.preventDefault();
      if (this.stepUpRouterFolder()) return;
      this.toggleTvMode(false);
    }
  },

  // =========================================================================
  // FAQ, LICENSING & HELP DESK TICKETS
  // =========================================================================
  renderFAQ() {
    if (!this.dom.faqWrapper) return;
    this.dom.faqWrapper.innerHTML = '';
  },

  renderLicensingTable() {
    this.dom.licensingTableBody.innerHTML = CINEFLIX_CATALOG.map(
      (item) => `
      <tr>
        <td><strong>${this.escapeHTML(item.title)}</strong></td>
        <td>${item.year}</td>
        <td>${this.escapeHTML(item.director)}</td>
        <td>${this.escapeHTML(item.license)}</td>
      </tr>`
    ).join('');
  },

  renderTickets() {
    if (!this.state.tickets.length) {
      this.dom.recentTicketsBox.hidden = true;
      return;
    }
    this.dom.recentTicketsBox.hidden = false;
    this.dom.ticketList.innerHTML = this.state.tickets
      .slice(0, 4)
      .map(
        (t) => `
        <li>
          <div class="ticket-row-top">
            <strong>${this.escapeHTML(t.topic)}</strong>
            <span>#${t.id}</span>
          </div>
          <p>${this.escapeHTML(t.message)}</p>
          <small>By ${this.escapeHTML(t.name)} &middot; ${t.createdAt}</small>
        </li>`
      )
      .join('');
  },

  // =========================================================================
  // HASH ROUTING & QUERY PARAMS
  // =========================================================================
  handleHashRoute() {
    const hash = window.location.hash || '#home';
    const infoRoutes = {
      '#about': this.dom.aboutView,
      '#licensing': this.dom.licensingView,
      '#privacy': this.dom.privacyView,
      '#terms': this.dom.termsView,
    };

    Object.values(infoRoutes).forEach((v) => v.classList.remove('active'));

    if (infoRoutes[hash]) {
      this.dom.homeView.classList.remove('active');
      infoRoutes[hash].classList.add('active');
      window.scrollTo({ top: 0, behavior: 'instant' });
      return;
    }

    this.dom.homeView.classList.add('active');

    if (hash === '#mylist') {
      this.renderMyList(true);
    }

    if (hash && hash !== '#home') {
      const target = document.querySelector(hash);
      if (target) {
        setTimeout(() => {
          target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 60);
      }
    } else if (hash === '#home') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  },

  handleQueryParams() {
    try {
      const q = new URLSearchParams(window.location.search).get('q');
      if (q) {
        this.state.searchQuery = q;
        if (this.dom.searchInput) this.dom.searchInput.value = q;
        if (this.dom.mobileSearchInput) this.dom.mobileSearchInput.value = q;
        this.applyFilters();
      }
    } catch (_) {}
  },

  // =========================================================================
  // EVENTS
  // =========================================================================
  bindEvents() {
    let scrollRafPending = false;
    window.addEventListener(
      'scroll',
      () => {
        if (scrollRafPending) return;
        scrollRafPending = true;
        requestAnimationFrame(() => {
          scrollRafPending = false;
          this.dom.navbar.classList.toggle('scrolled', window.scrollY > 24);
          this.updateScrollSpy();
        });
      },
      { passive: true }
    );

    window.addEventListener('hashchange', () => this.handleHashRoute());

    // OpenWrt Router NAS Modal triggers
    [this.dom.openNasBtn, this.dom.routerSettingsBtn, this.dom.archConnectNasBtn]
      .filter(Boolean)
      .forEach((btn) => btn.addEventListener('click', () => this.openNasModal()));

    this.dom.mobileNasBtn?.addEventListener('click', () => {
      this.dom.mobileNavOverlay.classList.remove('active');
      this.openNasModal();
    });

    this.dom.routerSyncBtn.addEventListener('click', () => this.syncRouterDrive(true));
    this.dom.routerUploadBtn.addEventListener('click', () => this.openAddMovieModal('router'));
    this.dom.routerFolderBackBtn?.addEventListener('click', () => this.stepUpRouterFolder());
    this.dom.routerDeleteFolderBtn?.addEventListener('click', () => {
      if (this.state.routerFolderPath) this.deleteRouterFolder(this.state.routerFolderPath);
    });
    this.dom.confirmDeleteCloseBtn?.addEventListener('click', () => this.closeConfirmDelete(false));
    this.dom.confirmDeleteCancelBtn?.addEventListener('click', () => this.closeConfirmDelete(false));
    this.dom.confirmDeleteConfirmBtn?.addEventListener('click', () => this.closeConfirmDelete(true));
    this.dom.confirmDeleteModal?.addEventListener('click', (e) => {
      if (e.target === this.dom.confirmDeleteModal) this.closeConfirmDelete(false);
    });
    this.dom.routerBreadcrumbs?.addEventListener('click', (e) => {
      const chip = e.target.closest('.breadcrumb-chip');
      if (chip) this.openRouterFolder(chip.dataset.folderPath || '', 'first');
    });
    this.dom.routerBannerConnectBtn.addEventListener('click', () => {
      this.closeAddMovieModal();
      this.openNasModal();
    });

    this.dom.nasCloseBtn.addEventListener('click', () => this.closeNasModal());
    this.dom.nasModal.addEventListener('click', (e) => {
      if (e.target === this.dom.nasModal) this.closeNasModal();
    });

    this.dom.nasModal.querySelectorAll('[data-nas-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.dom.nasUrlInput.value = btn.dataset.nasPreset;
        this.dom.nasModeSelect.value = btn.dataset.nasMode;
      });
    });

    this.dom.nasPresetSameOrigin?.addEventListener('click', () => {
      this.dom.nasUrlInput.value =
        window.location.protocol.startsWith('http') ? window.location.origin : 'http://192.168.1.1:8090';
      this.dom.nasModeSelect.value = 'cineflix-api';
    });

    this.dom.nasConfigForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      this.dom.nasConnectSubmitBtn.disabled = true;
      this.dom.nasConnectSubmitBtn.textContent = 'Connecting...';
      try {
        const movies = await RouterNAS.connectAndScan({
          mode: this.dom.nasModeSelect.value,
          baseUrl: this.dom.nasUrlInput.value,
          username: this.dom.nasUserInput.value,
          password: this.dom.nasPassInput.value,
        });
        this.state.routerMovies = movies;
        this.renderHeroCarousel();
        this.renderRouterDriveUI();
        this.renderGenreChips();
        this.syncNasModalStatusCard();
        this.dom.nasDisconnectBtn.hidden = false;
        this.showToast(`Connected! Loaded ${movies.length} movie(s) from Router Drive`, 'success');
        this.closeNasModal();
        this.dom.routerDriveSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } catch (err) {
        RouterNAS.status.connected = false;
        RouterNAS.status.error = err.message;
        this.syncNasModalStatusCard();
        this.showToast(err.message, 'error');
      } finally {
        this.dom.nasConnectSubmitBtn.disabled = false;
        this.dom.nasConnectSubmitBtn.textContent = 'Connect & Sync Drive';
      }
    });

    this.dom.nasDisconnectBtn.addEventListener('click', () => {
      RouterNAS.disconnect();
      this.state.routerMovies = [];
      this.renderHeroCarousel();
      this.renderRouterDriveUI();
      this.renderGenreChips();
      this.syncNasModalStatusCard();
      this.dom.nasDisconnectBtn.hidden = true;
      this.showToast('Disconnected from OpenWrt Router Drive', 'info');
    });

    // Hero arrows, dots & swipe
    this.dom.prevSlideBtn.addEventListener('click', () => {
      this.updateHeroSlide(this.state.currentSlide - 1);
      this.startHeroAutoplay();
    });
    this.dom.nextSlideBtn.addEventListener('click', () => {
      this.updateHeroSlide(this.state.currentSlide + 1);
      this.startHeroAutoplay();
    });
    this.dom.carouselDots.addEventListener('click', (e) => {
      const dot = e.target.closest('.dot');
      if (!dot) return;
      this.updateHeroSlide(parseInt(dot.dataset.index, 10));
      this.startHeroAutoplay();
    });

    this.dom.heroCarousel.addEventListener('mouseenter', () => this.stopHeroAutoplay());
    this.dom.heroCarousel.addEventListener('mouseleave', () => this.startHeroAutoplay());
    this.dom.heroCarousel.addEventListener(
      'touchstart',
      (e) => {
        this.state.touchStartX = e.changedTouches[0].screenX;
        this.state.touchStartY = e.changedTouches[0].screenY;
      },
      { passive: true }
    );
    this.dom.heroCarousel.addEventListener(
      'touchend',
      (e) => {
        const dx = this.state.touchStartX - e.changedTouches[0].screenX;
        const dy = this.state.touchStartY - e.changedTouches[0].screenY;
        if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy)) {
          this.updateHeroSlide(this.state.currentSlide + (dx > 0 ? 1 : -1));
          this.startHeroAutoplay();
        }
      },
      { passive: true }
    );

    this.dom.heroTrack.addEventListener('click', (e) => {
      const uploadBtn = e.target.closest('.hero-upload-btn');
      if (uploadBtn) return this.openAddMovieModal(RouterNAS.status.connected ? 'router' : 'file');

      const syncBtn = e.target.closest('.hero-sync-btn');
      if (syncBtn) {
        return RouterNAS.status.connected ? this.syncRouterDrive(true) : this.openNasModal();
      }

      const playBtn = e.target.closest('.hero-play-btn');
      if (playBtn) return this.launchPlayback(playBtn.dataset.id);

      const infoBtn = e.target.closest('.hero-info-btn');
      if (infoBtn) return this.openDetailModal(infoBtn.dataset.id);

      const listBtn = e.target.closest('.hero-list-btn');
      if (listBtn) return this.toggleMyList(listBtn.dataset.id);
    });

    // Sync Home ambient background dynamically when focus lands on a movie or folder card
    this.dom.homeView?.addEventListener('focusin', (e) => {
      const heroBtn = e.target.closest('.hero-slide button');
      if (heroBtn) {
        const activeHeroItem = this.state.heroSlides[this.state.currentSlide] || null;
        if (activeHeroItem) this.updateHomeAmbientBackground({ item: activeHeroItem });
        return;
      }
      const card = e.target.closest('.media-card, .continue-card');
      if (!card) return;
      if (card.classList.contains('folder-card')) {
        this.updateHomeAmbientBackground({ folderPath: card.dataset.folderPath || '' });
        return;
      }
      const mid = card.dataset.id || card.dataset.resumeId;
      if (mid) {
        const item = this.findById(mid);
        if (item) this.updateHomeAmbientBackground({ item });
      }
    });

    // Global card click & keyboard delegation
    const handleCardInteraction = (e) => {
      const quickPlay = e.target.closest('[data-play-id]');
      if (quickPlay) {
        e.stopPropagation();
        return this.launchPlayback(quickPlay.dataset.playId);
      }
      const quickList = e.target.closest('[data-list-id]');
      if (quickList) {
        e.stopPropagation();
        return this.toggleMyList(quickList.dataset.listId);
      }
      const card = e.target.closest('.media-card');
      if (card) {
        if (card.classList.contains('folder-card')) {
          return this.openRouterFolder(card.dataset.folderPath || '', 'first');
        }
        return this.openDetailModal(card.dataset.id);
      }
    };

    [
      this.dom.routerDriveGrid,
      this.dom.catalogShelves,
      this.dom.localMoviesGrid,
      this.dom.filteredGrid,
      this.dom.myListGrid,
    ].forEach((el) => {
      el.addEventListener('click', handleCardInteraction);
      el.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          const card = e.target.closest('.media-card');
          if (card) {
            e.preventDefault();
            if (card.classList.contains('folder-card')) {
              this.openRouterFolder(card.dataset.folderPath || '', 'first');
            } else {
              this.openDetailModal(card.dataset.id);
            }
          }
        }
      });
    });

    // Continue Watching delegation
    this.dom.continueGrid.addEventListener('click', (e) => {
      const rem = e.target.closest('[data-remove-history]');
      if (rem) {
        e.stopPropagation();
        delete this.state.history[rem.dataset.removeHistory];
        this.saveState(STORAGE_KEYS.history, this.state.history);
        this.renderContinueWatching();
        this.showToast('Removed from Continue Watching', 'info');
        return;
      }
      const card = e.target.closest('.continue-card');
      if (card) {
        this.launchPlayback(card.dataset.resumeId, parseInt(card.dataset.ep, 10));
      }
    });
    this.dom.continueGrid.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        const card = e.target.closest('.continue-card');
        if (card) {
          e.preventDefault();
          this.launchPlayback(card.dataset.resumeId, parseInt(card.dataset.ep, 10));
        }
      }
    });

    this.dom.clearHistoryBtn.addEventListener('click', () => {
      this.state.history = {};
      this.saveState(STORAGE_KEYS.history, {});
      this.renderContinueWatching();
      this.showToast('Watch history cleared', 'info');
    });

    // Add Movie triggers & modal handlers
    [this.dom.openAddMovieBtn, this.dom.shelfAddMovieBtn, this.dom.emptyAddMovieBtn]
      .filter(Boolean)
      .forEach((btn) => btn.addEventListener('click', () => this.openAddMovieModal()));

    this.dom.mobileAddMovieBtn?.addEventListener('click', () => {
      this.dom.mobileNavOverlay.classList.remove('active');
      this.openAddMovieModal();
    });

    this.dom.addMovieCloseBtn.addEventListener('click', () => this.closeAddMovieModal());
    this.dom.addMovieModal.addEventListener('click', (e) => {
      if (e.target === this.dom.addMovieModal) this.closeAddMovieModal();
    });

    this.dom.addTabs.forEach((tab) => {
      tab.addEventListener('click', () => this.setAddModalTab(tab.dataset.tab));
    });

    this.dom.videoDropzone.addEventListener('click', () => this.dom.localVideoInput.click());
    this.dom.videoDropzone.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        this.dom.localVideoInput.click();
      }
    });
    this.dom.localVideoInput.addEventListener('change', (e) => {
      this.handlePickedVideoFile(e.target.files?.[0]);
    });
    ['dragenter', 'dragover'].forEach((evt) => {
      this.dom.videoDropzone.addEventListener(evt, (e) => {
        e.preventDefault();
        this.dom.videoDropzone.classList.add('dragover');
      });
    });
    ['dragleave', 'drop'].forEach((evt) => {
      this.dom.videoDropzone.addEventListener(evt, (e) => {
        e.preventDefault();
        this.dom.videoDropzone.classList.remove('dragover');
      });
    });
    this.dom.videoDropzone.addEventListener('drop', (e) => {
      const file = e.dataTransfer?.files?.[0];
      if (file) this.handlePickedVideoFile(file);
    });

    this.dom.localPosterInput.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      this.state.pendingPosterFile = file;
      this.state.pendingPosterDataUrl = await LocalLibrary.readImageAsDataURL(file);
      this.dom.localPosterLabel.textContent = `✓ Poster: ${file.name}`;
    });

    this.dom.localSubtitleInput.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      this.state.pendingSubtitleFile = file;
      this.state.pendingCaptionText = await file.text();
      this.dom.localSubtitleLabel.textContent = `✓ Subtitles: ${file.name}`;
    });

    this.dom.addMovieForm.addEventListener('submit', (e) => {
      e.preventDefault();
      this.handleAddMovieSubmit(true);
    });
    this.dom.addOnlyBtn.addEventListener('click', () => this.handleAddMovieSubmit(false));

    // Re-attach handler for large local browser movies (>80MB) after reload
    this.dom.reattachFileInput.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      const targetId = this.state.pendingReattachId;
      this.state.pendingReattachId = null;
      if (!file || !targetId) return;

      const videoUrl = await LocalLibrary.reattachLocalFile(targetId, file);
      const item = this.findById(targetId);
      if (item && videoUrl) {
        item.streams = [{ label: item.streamLabel || 'Local Video', resolution: item.resolution || 720, url: videoUrl }];
        item.needsReattach = false;
        this.renderLocalMoviesShelf();
        this.launchPlayback(targetId);
      }
    });

    // Search & filter controls
    const syncSearch = (val) => {
      this.state.searchQuery = val;
      if (this.dom.searchInput && this.dom.searchInput.value !== val) this.dom.searchInput.value = val;
      if (this.dom.mobileSearchInput && this.dom.mobileSearchInput.value !== val) this.dom.mobileSearchInput.value = val;
      if (!this.dom.homeView.classList.contains('active')) {
        window.location.hash = '#home';
      }
      this.applyFilters();
    };

    this.dom.searchInput?.addEventListener('input', (e) => syncSearch(e.target.value));
    this.dom.mobileSearchInput?.addEventListener('input', (e) => syncSearch(e.target.value));
    this.dom.searchClearBtn?.addEventListener('click', () => {
      syncSearch('');
      this.dom.searchInput?.focus();
    });

    this.dom.genreChips.addEventListener('click', (e) => {
      const chip = e.target.closest('.genre-chip');
      if (!chip) return;
      this.state.activeGenre = chip.dataset.genre;
      this.renderGenreChips();
      this.applyFilters();
    });

    this.dom.sortSelect.addEventListener('change', (e) => {
      this.state.sortBy = e.target.value;
      this.applyFilters();
    });

    this.dom.resetFilterBtn.addEventListener('click', () => this.resetFilters());
    this.dom.emptyResetBtn.addEventListener('click', () => this.resetFilters());

    // Mobile drawer
    const setDrawer = (open) => {
      this.dom.mobileNavOverlay.classList.toggle('active', open);
      this.dom.mobileNavOverlay.setAttribute('aria-hidden', String(!open));
      this.dom.mobileMenuBtn.setAttribute('aria-expanded', String(open));
      document.body.style.overflow = open ? 'hidden' : '';
    };
    this.dom.mobileMenuBtn.addEventListener('click', () => setDrawer(true));
    this.dom.mobileCloseBtn.addEventListener('click', () => setDrawer(false));
    this.dom.mobileNavOverlay.addEventListener('click', (e) => {
      if (e.target === this.dom.mobileNavOverlay || e.target.closest('.mobile-nav-link')) {
        setDrawer(false);
      }
    });

    // TV Mode triggers
    this.dom.tvModeBtn.addEventListener('click', () => this.toggleTvMode());
    this.dom.tvModeExitBtn.addEventListener('click', () => this.toggleTvMode(false));
    this.dom.activateTvCardBtn.addEventListener('click', () => this.toggleTvMode(true));

    // Detail Modal controls
    this.dom.detailCloseBtn.addEventListener('click', () => this.closeDetailModal());
    this.dom.detailModal.addEventListener('click', (e) => {
      if (e.target === this.dom.detailModal) this.closeDetailModal();
    });
    this.dom.detailWatchBtn.addEventListener('click', () => {
      if (this.state.activeDetailId) this.launchPlayback(this.state.activeDetailId);
    });
    this.dom.detailMyListBtn.addEventListener('click', () => {
      if (this.state.activeDetailId) this.toggleMyList(this.state.activeDetailId);
    });
    this.dom.detailDeleteCustomBtn.addEventListener('click', () => {
      if (this.state.activeDetailId) this.deleteMovieItem(this.state.activeDetailId);
    });
    this.dom.detailStarPicker.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-rate-star]');
      if (!btn || !this.state.activeDetailId) return;
      const val = parseInt(btn.dataset.rateStar, 10);
      this.state.ratings[this.state.activeDetailId] = val;
      this.saveState(STORAGE_KEYS.ratings, this.state.ratings);
      this.renderStarPicker(this.state.activeDetailId);
      this.showToast(`Saved your ${val}★ rating`, 'success');
    });
    this.dom.detailEpisodesList.addEventListener('click', (e) => {
      const row = e.target.closest('[data-play-series]');
      if (!row) return;
      this.launchPlayback(row.dataset.playSeries, parseInt(row.dataset.epIndex, 10));
    });
    this.dom.detailRelatedGrid.addEventListener('click', (e) => {
      const card = e.target.closest('[data-detail-id]');
      if (!card) return;
      this.openDetailModal(card.dataset.detailId);
    });

    // FAQ Accordion
    this.dom.faqWrapper?.addEventListener('click', (e) => {
      const btn = e.target.closest('.faq-question');
      if (!btn) return;
      const item = btn.closest('.faq-item');
      const isOpen = item.classList.toggle('open');
      btn.setAttribute('aria-expanded', String(isOpen));
      btn.querySelector('.faq-icon-marker').textContent = isOpen ? '−' : '+';
    });

    // Help Desk Form
    this.dom.ticketForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const name = document.getElementById('ticketName').value.trim();
      const email = document.getElementById('ticketEmail').value.trim();
      const topic = document.getElementById('ticketTopic').value;
      const message = document.getElementById('ticketMessage').value.trim();

      if (!name || !email || !message) {
        this.showToast('Please complete all required fields', 'error');
        return;
      }

      const ticket = {
        id: String(Math.floor(1000 + Math.random() * 9000)),
        name,
        email,
        topic,
        message,
        createdAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };

      this.state.tickets.unshift(ticket);
      this.saveState(STORAGE_KEYS.tickets, this.state.tickets);
      this.renderTickets();
      this.dom.ticketForm.reset();
      this.showToast(`Ticket #${ticket.id} submitted and logged locally`, 'success');
    });

    this.dom.clearTicketsBtn.addEventListener('click', () => {
      this.state.tickets = [];
      this.saveState(STORAGE_KEYS.tickets, []);
      this.renderTickets();
      this.showToast('Demo tickets cleared', 'info');
    });

    // Global keyboard & TV Remote Back-button shortcuts
    document.addEventListener('keydown', (e) => {
      if (this.player.isOpen()) return;
      const inInput = ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName);

      if (e.key === 'Escape' || (!inInput && (e.key === 'Backspace' || e.key === 'BrowserBack'))) {
        if (this.dom.confirmDeleteModal?.classList.contains('active')) {
          e.preventDefault();
          this.closeConfirmDelete(false);
          return;
        }
        if (this.dom.mobileNavOverlay.classList.contains('active')) {
          e.preventDefault();
          this.dom.mobileNavOverlay.classList.remove('active');
          this.dom.mobileMenuBtn.setAttribute('aria-expanded', 'false');
          return;
        }
        if (this.dom.nasModal.classList.contains('active')) {
          e.preventDefault();
          this.closeNasModal();
          return;
        }
        if (this.dom.addMovieModal.classList.contains('active')) {
          e.preventDefault();
          this.closeAddMovieModal();
          return;
        }
        if (this.dom.detailModal.classList.contains('active')) {
          e.preventDefault();
          this.closeDetailModal();
          return;
        }
        if (this.stepUpRouterFolder()) {
          e.preventDefault();
          return;
        }
      }

      if (e.key === '/' && !inInput && this.dom.searchInput) {
        e.preventDefault();
        this.dom.searchInput.focus();
        return;
      }

      this.handleTvNavigation(e);
    });
  },

  updateScrollSpy() {
    if (!this.dom.homeView.classList.contains('active')) return;
    const scrollPos = window.scrollY + 180;
    const sections = [
      'routerDriveSection',
      'mylist',
    ];
    let activeId = 'home';

    for (const id of sections) {
      const el = document.getElementById(id);
      if (el && !el.hidden && scrollPos >= el.offsetTop) {
        activeId = id;
      }
    }

    this.dom.navItems.forEach((link) => {
      link.classList.toggle('active', link.dataset.sec === activeId);
    });
  },

  // =========================================================================
  // UTILITIES
  // =========================================================================
  findById(id) {
    return this.getAllMovies().find((item) => item.id === id);
  },

  formatDuration(sec) {
    const mins = Math.max(1, Math.round(sec / 60));
    if (mins >= 60) {
      const h = Math.floor(mins / 60);
      const m = mins % 60;
      return `${h}h ${m}m`;
    }
    return `${mins}m`;
  },

  escapeHTML(str) {
    const div = document.createElement('div');
    div.textContent = str == null ? '' : String(str);
    return div.innerHTML;
  },

  showToast(message, type = 'info') {
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.textContent = message;
    this.dom.toastContainer.appendChild(toast);
    requestAnimationFrame(() => toast.classList.add('show'));

    setTimeout(() => {
      toast.classList.remove('show');
      setTimeout(() => toast.remove(), 300);
    }, 3000);
  },
};

document.addEventListener('DOMContentLoaded', () => CineFlixApp.init());
