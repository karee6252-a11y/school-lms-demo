/* Bristol media player — YouTube (locked) + uploaded video (HTML5) + images.
 * All uploads load via authenticated /api/files/download (works in production).
 */
(function () {
  let apiLoading = null;
  const waiters = [];

  function loadApi() {
    if (window.YT && window.YT.Player) return Promise.resolve();
    if (apiLoading) return apiLoading;
    apiLoading = new Promise((resolve) => {
      waiters.push(resolve);
      const prev = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = function () {
        if (typeof prev === 'function') { try { prev(); } catch (_) { /* ignore */ } }
        waiters.splice(0).forEach((cb) => cb());
      };
      if (!document.getElementById('yt-iframe-api')) {
        const tag = document.createElement('script');
        tag.id = 'yt-iframe-api';
        tag.src = 'https://www.youtube.com/iframe_api';
        document.head.appendChild(tag);
      }
    });
    return apiLoading;
  }

  function extractId(url) {
    const s = String(url || '');
    let m = s.match(/\/embed\/([A-Za-z0-9_-]{6,})/);
    if (m) return m[1];
    m = s.match(/[?&]v=([A-Za-z0-9_-]{6,})/);
    if (m) return m[1];
    m = s.match(/youtu\.be\/([A-Za-z0-9_-]{6,})/);
    if (m) return m[1];
    m = s.match(/\/shorts\/([A-Za-z0-9_-]{6,})/);
    return m ? m[1] : null;
  }

  function isUploadedImage(url) {
    const s = String(url || '');
    return /\.(png|jpe?g|webp|gif)(\?|$)/i.test(s);
  }

  function isUploadedVideo(url) {
    const s = String(url || '');
    if (isUploadedImage(s)) return false;
    return /\.(mp4|webm|ogg)(\?|$)/i.test(s);
  }

  function storedFilename(url) {
    const s = String(url || '').replace(/^\/api\/files\/download\//, '').replace(/^\/uploads\//, '');
    return s.split('?')[0].split('/').pop() || '';
  }

  async function fetchMediaBlob(storedUrl) {
    const auth = window.BLSAuth;
    if (!auth?.apiFetch) throw new Error('Not authenticated');
    const name = storedFilename(storedUrl);
    if (!name) throw new Error('Invalid file URL');
    const res = await auth.apiFetch(`/files/download/${encodeURIComponent(name)}`);
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Could not load file');
    }
    const blob = await res.blob();
    return { blob, name };
  }

  function isDownloadableLesson(lesson) {
    if (!lesson) return false;
    if (lesson.type === 'image' || isUploadedImage(lesson.url)) return true;
    if (lesson.type === 'video' || lesson.embedUrl || extractId(lesson.url || '')) return true;
    if (lesson.url && String(lesson.url).startsWith('/uploads/')) return true;
    return false;
  }

  function isVideoLesson(lesson) {
    if (!lesson) return false;
    if (lesson.type === 'image' || isUploadedImage(lesson.url)) return false;
    if (lesson.embedUrl) return true;
    if (lesson.url && extractId(lesson.url)) return true;
    if (lesson.type === 'video' && lesson.url) return true;
    if (lesson.url && isUploadedVideo(lesson.url)) return true;
    return false;
  }

  function wireDownloadButton(btn, lesson, storedUrl, title) {
    if (!btn) return;
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      try {
        if (lesson?.id && (isVideoLesson(lesson) || lesson.type === 'image' || isUploadedImage(lesson.url))) {
          await downloadLesson(lesson);
        } else if (storedUrl) {
          await downloadStoredFile(storedUrl, title || storedFilename(storedUrl));
        } else {
          throw new Error('Nothing to download');
        }
        if (window.BLS?.toast) BLS.toast('Download started', 'success');
      } catch (err) {
        if (window.BLS?.toast) BLS.toast(err.message || 'Download failed', 'error');
      }
    });
  }

  /**
   * Triggers a native browser download via a plain top-level navigation
   * (the server responds with Content-Disposition: attachment). This is far
   * more reliable than a JS blob + <a download> click for large video files,
   * especially on mobile Safari/Chrome, which either mishandle blob
   * downloads or run out of memory buffering the whole file in JS.
   */
  function triggerDirectDownload(url) {
    const a = document.createElement('a');
    a.href = url;
    a.rel = 'noopener';
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  async function downloadLesson(lesson) {
    if (!lesson?.id) throw new Error('Lesson unavailable');
    const auth = window.BLSAuth;
    if (!auth?.apiFetch) throw new Error('Not authenticated');
    // Ask the server to validate the media is actually downloadable right
    // now and mint a one-time token, *before* navigating — this way any
    // failure (e.g. a blocked YouTube link) surfaces as a clear toast
    // instead of a corrupt/empty downloaded file.
    const res = await auth.apiFetch(`/lessons/${lesson.id}/download-token`);
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Could not download video');
    }
    const { token } = await res.json();
    const url = `${auth.API_BASE}/lessons/${lesson.id}/download?dt=${encodeURIComponent(token)}`;
    triggerDirectDownload(url);
  }

  async function downloadStoredFile(storedUrl, filename) {
    const auth = window.BLSAuth;
    if (!auth?.downloadFile) throw new Error('Download unavailable');
    await auth.downloadFile(storedUrl, filename);
  }

  const fmt = (s) => {
    s = Math.max(0, Math.floor(s || 0));
    const m = Math.floor(s / 60);
    return `${m}:${String(s % 60).padStart(2, '0')}`;
  };

  function shellHtml(mode, { download = false } = {}) {
    const showDownload = download || mode === 'image' || mode === 'video';
    const videoBits = mode === 'video' ? `
      <div class="blsp-yt">
        <div class="blsp-yt-inner"></div>
        <div class="blsp-yt-mask-top" aria-hidden="true"></div>
        <div class="blsp-yt-mask-bottom" aria-hidden="true"></div>
      </div>
      <video class="blsp-native" playsinline webkit-playsinline style="display:none;"></video>
      <div class="blsp-shield" aria-hidden="true"></div>
      <div class="blsp-overlay"></div>
      <button type="button" class="blsp-bigplay" aria-label="Play"><i class="ti ti-player-play-filled"></i></button>
      <div class="blsp-ctrls">
        <button type="button" class="blsp-btn blsp-play" aria-label="Play/Pause"><i class="ti ti-player-play-filled"></i></button>
        <span class="blsp-time blsp-cur">0:00</span>
        <input class="blsp-seek" type="range" min="0" max="100" value="0" step="0.1" aria-label="Seek"/>
        <span class="blsp-time blsp-dur">0:00</span>
        ${showDownload ? '<button type="button" class="blsp-btn blsp-dl" aria-label="Download" title="Download"><i class="ti ti-download"></i></button>' : ''}
        <button type="button" class="blsp-btn blsp-fs" aria-label="Fullscreen"><i class="ti ti-maximize"></i></button>
      </div>` : '';
    const imageBits = mode === 'image' ? `
      <div class="blsp-image-wrap">
        <img class="blsp-img" alt=""/>
      </div>
      <div class="blsp-ctrls blsp-ctrls-image">
        ${showDownload ? '<button type="button" class="blsp-btn blsp-dl" aria-label="Download"><i class="ti ti-download"></i> Download</button>' : ''}
        <button type="button" class="blsp-btn blsp-fs" aria-label="Fullscreen"><i class="ti ti-maximize"></i></button>
      </div>` : '';
    return `<div class="blsp-top"></div>${videoBits}${imageBits}`;
  }

  function wireFullscreen(host, fsBtn) {
    const inRealFs = () => document.fullscreenElement === host || document.webkitFullscreenElement === host;
    const isFs = () => inRealFs() || host.classList.contains('blsp-fsfake');
    const setFsIcon = () => { fsBtn.innerHTML = `<i class="ti ti-${isFs() ? 'minimize' : 'maximize'}"></i>`; };
    const enterFs = () => {
      const req = host.requestFullscreen || host.webkitRequestFullscreen;
      if (req) {
        try { const r = req.call(host); if (r && r.catch) r.catch(() => host.classList.add('blsp-fsfake')); }
        catch (_) { host.classList.add('blsp-fsfake'); }
      } else host.classList.add('blsp-fsfake');
      setFsIcon();
    };
    const exitFs = () => {
      if (inRealFs()) {
        if (document.exitFullscreen) document.exitFullscreen();
        else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
      }
      host.classList.remove('blsp-fsfake');
      setFsIcon();
    };
    fsBtn.addEventListener('click', () => { if (isFs()) exitFs(); else enterFs(); });
    document.addEventListener('fullscreenchange', setFsIcon);
    document.addEventListener('webkitfullscreenchange', setFsIcon);
    return { destroy: () => {
      document.removeEventListener('fullscreenchange', setFsIcon);
      document.removeEventListener('webkitfullscreenchange', setFsIcon);
    }};
  }

  async function mountImage(host, storedUrl, title, lesson) {
    const q = (s) => host.querySelector(s);
    const img = q('.blsp-img');
    const dlBtn = q('.blsp-dl');
    const fsBtn = q('.blsp-fs');
    let blobUrl = null;

    try {
      const { blob, name } = await fetchMediaBlob(storedUrl);
      blobUrl = URL.createObjectURL(blob);
      img.src = blobUrl;
      img.alt = title || name;
    } catch (err) {
      host.innerHTML = `<div class="blsp-error">${err.message || 'Could not load image'}</div>`;
      return { destroy() {} };
    }

    wireDownloadButton(dlBtn, lesson, storedUrl, title);

    const fs = wireFullscreen(host, fsBtn);
    host.classList.add('blsp-ready', 'blsp-mode-image');
    return {
      destroy() {
        if (blobUrl) URL.revokeObjectURL(blobUrl);
        host.classList.remove('blsp-fsfake');
        fs.destroy();
      },
    };
  }

  async function mountNative(host, storedUrl, title, lesson) {
    const q = (s) => host.querySelector(s);
    const video = q('.blsp-native');
    const overlay = q('.blsp-overlay');
    const bigplay = q('.blsp-bigplay');
    const playBtn = q('.blsp-play');
    const seek = q('.blsp-seek');
    const cur = q('.blsp-cur');
    const dur = q('.blsp-dur');
    const fsBtn = q('.blsp-fs');
    const dlBtn = q('.blsp-dl');
    const shield = q('.blsp-shield');
    let blobUrl = null;

    try {
      const { blob } = await fetchMediaBlob(storedUrl);
      blobUrl = URL.createObjectURL(blob);
      video.style.display = 'block';
      video.src = blobUrl;
      if (title) video.setAttribute('title', title);
    } catch (err) {
      host.innerHTML = `<div class="blsp-error">${err.message || 'Could not load video'}</div>`;
      return { destroy() {} };
    }

    let dragging = false;
    const showShield = (on) => {
      if (shield) shield.classList.toggle('show', !!on);
      host.classList.toggle('blsp-shielded', !!on);
    };
    const setPlayingUI = (playing) => {
      const icon = playing ? 'ti-player-pause-filled' : 'ti-player-play-filled';
      playBtn.innerHTML = `<i class="ti ${icon}"></i>`;
      bigplay.classList.toggle('hide', playing);
    };
    const toggle = () => {
      if (video.paused) video.play().catch(() => {});
      else video.pause();
    };

    video.addEventListener('loadedmetadata', () => { dur.textContent = fmt(video.duration); });
    video.addEventListener('timeupdate', () => {
      if (dragging) return;
      cur.textContent = fmt(video.currentTime);
      if (video.duration) seek.value = (video.currentTime / video.duration) * 100;
    });
    video.addEventListener('play', () => setPlayingUI(true));
    video.addEventListener('pause', () => setPlayingUI(false));
    video.addEventListener('ended', () => { setPlayingUI(false); seek.value = 0; cur.textContent = '0:00'; });

    overlay.addEventListener('click', toggle);
    bigplay.addEventListener('click', toggle);
    playBtn.addEventListener('click', toggle);
    seek.addEventListener('input', () => {
      dragging = true;
      cur.textContent = fmt((seek.value / 100) * (video.duration || 0));
    });
    seek.addEventListener('change', () => {
      if (video.duration) video.currentTime = (seek.value / 100) * video.duration;
      dragging = false;
    });

    wireDownloadButton(dlBtn, lesson, storedUrl, title);

    const fs = wireFullscreen(host, fsBtn);
    host.classList.add('blsp-ready', 'blsp-mode-video');
    return {
      destroy() {
        video.pause();
        video.removeAttribute('src');
        video.load();
        if (blobUrl) URL.revokeObjectURL(blobUrl);
        host.classList.remove('blsp-fsfake');
        fs.destroy();
      },
    };
  }

  async function mountYouTube(host, url, lesson) {
    const videoId = extractId(url);
    if (!videoId) {
      host.innerHTML = '<div class="blsp-error">Invalid YouTube link.</div>';
      return null;
    }
    await loadApi();

    const q = (s) => host.querySelector(s);
    const ytDiv = q('.blsp-yt-inner');
    const overlay = q('.blsp-overlay');
    const bigplay = q('.blsp-bigplay');
    const playBtn = q('.blsp-play');
    const seek = q('.blsp-seek');
    const cur = q('.blsp-cur');
    const dur = q('.blsp-dur');
    const fsBtn = q('.blsp-fs');
    const dlBtn = q('.blsp-dl');
    const shield = q('.blsp-shield');

    let player = null;
    let timer = null;
    let dragging = false;
    let ready = false;

    const showShield = (on) => {
      if (shield) shield.classList.toggle('show', !!on);
      host.classList.toggle('blsp-shielded', !!on);
    };
    const setYtPlaying = (on) => {
      host.classList.toggle('blsp-yt-playing', !!on);
    };

    const setPlayingUI = (playing) => {
      const icon = playing ? 'ti-player-pause-filled' : 'ti-player-play-filled';
      playBtn.innerHTML = `<i class="ti ${icon}"></i>`;
      bigplay.classList.toggle('hide', playing);
    };
    const startTimer = () => {
      if (timer) clearInterval(timer);
      timer = setInterval(() => {
        if (dragging || !player || !ready) return;
        const d = player.getDuration() || 0;
        const c = player.getCurrentTime() || 0;
        cur.textContent = fmt(c);
        if (d) {
          seek.value = (c / d) * 100;
          dur.textContent = fmt(d);
          // Cover YouTube end-screen before it appears.
          if (d - c <= 2.5) host.classList.add('blsp-near-end');
          else host.classList.remove('blsp-near-end');
        }
      }, 250);
    };
    const stopTimer = () => { if (timer) clearInterval(timer); timer = null; };
    const toggle = () => {
      if (!player || !ready) return;
      const st = player.getPlayerState();
      if (st === window.YT.PlayerState.PLAYING) player.pauseVideo();
      else player.playVideo();
    };

    host.classList.add('blsp-mode-yt');

    player = new window.YT.Player(ytDiv, {
      host: 'https://www.youtube-nocookie.com',
      videoId,
      playerVars: {
        controls: 0,
        rel: 0,
        modestbranding: 1,
        iv_load_policy: 3,
        fs: 0,
        disablekb: 1,
        playsinline: 1,
        origin: location.origin,
        playlist: videoId,
        loop: 0,
        autohide: 1,
        showinfo: 0,
        cc_load_policy: 0,
      },
      events: {
        onReady: () => {
          ready = true;
          dur.textContent = fmt(player.getDuration());
          host.classList.add('blsp-ready');
          showShield(true);
          setYtPlaying(false);
        },
        onStateChange: (e) => {
          const P = window.YT.PlayerState;
          if (e.data === P.PLAYING) {
            setPlayingUI(true);
            showShield(false);
            setYtPlaying(true);
            startTimer();
          } else if (e.data === P.ENDED) {
            setPlayingUI(false);
            stopTimer();
            setYtPlaying(false);
            seek.value = 0;
            cur.textContent = '0:00';
            try { player.seekTo(0, true); player.pauseVideo(); } catch (_) { /* ignore */ }
            showShield(true);
          } else if (e.data === P.PAUSED) {
            setPlayingUI(false);
            stopTimer();
            setYtPlaying(false);
            showShield(true);
          } else {
            setPlayingUI(false);
            stopTimer();
            setYtPlaying(false);
          }
        },
        onError: () => {
          host.querySelector('.blsp-error')?.remove();
          const err = document.createElement('div');
          err.className = 'blsp-error';
          err.textContent = 'Could not load this video. Ask your teacher to check the link.';
          host.appendChild(err);
        },
      },
    });

    overlay.addEventListener('click', toggle);
    bigplay.addEventListener('click', toggle);
    playBtn.addEventListener('click', toggle);
    seek.addEventListener('input', () => {
      dragging = true;
      const d = (player && ready && player.getDuration()) || 0;
      cur.textContent = fmt((seek.value / 100) * d);
    });
    seek.addEventListener('change', () => {
      const d = (player && ready && player.getDuration()) || 0;
      if (player && ready && d) player.seekTo((seek.value / 100) * d, true);
      dragging = false;
    });

    wireDownloadButton(dlBtn, lesson, null, lesson?.title);

    const fs = wireFullscreen(host, fsBtn);
    host.addEventListener('contextmenu', (e) => e.preventDefault());

    return {
      destroy() {
        stopTimer();
        host.classList.remove('blsp-fsfake');
        fs.destroy();
        try { player.destroy(); } catch (_) { /* ignore */ }
      },
    };
  }

  const BLSPlayer = {
    extractId,
    isUploadedVideo,
    isUploadedImage,

    isImageLesson(lesson) {
      if (!lesson?.url) return lesson?.type === 'image';
      return lesson.type === 'image' || isUploadedImage(lesson.url);
    },

    isVideoLesson(lesson) {
      return !!BLSPlayer.resolvePlayUrl(lesson);
    },

    isDownloadableLesson,

    resolvePlayUrl(lesson) {
      if (!lesson || BLSPlayer.isImageLesson(lesson)) return null;
      if (lesson.embedUrl) return lesson.embedUrl;
      if (lesson.url && extractId(lesson.url)) return lesson.url;
      if (lesson.type === 'video' && lesson.url) return lesson.url;
      if (lesson.url && isUploadedVideo(lesson.url)) return lesson.url;
      return null;
    },

    async mount(container, lessonOrUrl, options = {}) {
      if (!container) return null;
      const lesson = typeof lessonOrUrl === 'object' ? lessonOrUrl : null;
      const storedUrl = lesson?.url || null;
      const title = options.title || lesson?.title || '';
      const playUrl = lesson ? (BLSPlayer.resolvePlayUrl(lesson) || storedUrl) : String(lessonOrUrl || '');

      container.innerHTML = '';
      const host = document.createElement('div');
      host.className = 'blsp-video';
      host.addEventListener('contextmenu', (e) => e.preventDefault());

      if (lesson && BLSPlayer.isImageLesson(lesson)) {
        host.innerHTML = shellHtml('image');
        container.appendChild(host);
        return mountImage(host, storedUrl, title, lesson);
      }

      if (isUploadedVideo(playUrl) || (storedUrl && isUploadedVideo(storedUrl))
        || (lesson?.type === 'video' && storedUrl && !extractId(storedUrl) && !isUploadedImage(storedUrl))) {
        host.innerHTML = shellHtml('video', { download: true });
        container.appendChild(host);
        return mountNative(host, storedUrl || playUrl, title, lesson);
      }
      if (extractId(playUrl)) {
        host.innerHTML = shellHtml('video', { download: true });
        container.appendChild(host);
        return mountYouTube(host, playUrl, lesson);
      }
      host.innerHTML = '<div class="blsp-error">Unsupported media format.</div>';
      container.appendChild(host);
      return null;
    },

    _ensureModal() {
      let modal = document.getElementById('bls-video-modal');
      if (modal) return modal;
      modal = document.createElement('div');
      modal.id = 'bls-video-modal';
      modal.className = 'bls-video-modal';
      modal.innerHTML = `
        <div class="bls-video-modal-inner">
          <div class="bls-video-modal-head">
            <h4 id="bls-video-title"></h4>
            <div class="bls-video-modal-actions">
              <button type="button" class="btn btn-sm btn-outline" id="bls-video-download" style="display:none;" title="Download"><i class="ti ti-download"></i> Download</button>
              <button type="button" class="btn btn-sm btn-outline" id="bls-video-close">Close ✕</button>
            </div>
          </div>
          <div id="bls-video-mount"></div>
          <p class="bls-video-note" id="bls-video-note"><i class="ti ti-player-play"></i> School media player — content stays inside LMS.</p>
        </div>`;
      document.body.appendChild(modal);
      modal.addEventListener('click', (e) => { if (e.target === modal) BLSPlayer.closeModal(); });
      document.getElementById('bls-video-close').addEventListener('click', () => BLSPlayer.closeModal());
      return modal;
    },

    openModal(lesson) {
      if (!lesson) return;
      const isImage = BLSPlayer.isImageLesson(lesson);
      const playUrl = BLSPlayer.resolvePlayUrl(lesson);
      if (!isImage && !playUrl) {
        if (window.BLS?.toast) BLS.toast('No playable media for this item', 'error');
        return;
      }

      const modal = BLSPlayer._ensureModal();
      modal.style.display = 'flex';
      document.body.classList.add('bls-video-open');

      const titleEl = document.getElementById('bls-video-title');
      const noteEl = document.getElementById('bls-video-note');
      const headDl = document.getElementById('bls-video-download');
      if (titleEl) titleEl.textContent = lesson.title || (isImage ? 'Image' : 'Video');
      if (noteEl) {
        noteEl.innerHTML = isImage
          ? '<i class="ti ti-photo"></i> School media viewer'
          : '<i class="ti ti-player-play"></i> School media player — content stays inside LMS.';
      }
      if (headDl) {
        const canDl = BLSPlayer.isDownloadableLesson(lesson);
        headDl.style.display = canDl ? 'inline-flex' : 'none';
        headDl.onclick = async () => {
          try {
            if (lesson.id && (BLSPlayer.isVideoLesson(lesson) || BLSPlayer.isImageLesson(lesson))) {
              await downloadLesson(lesson);
            } else {
              await downloadStoredFile(lesson.url, lesson.title);
            }
            if (window.BLS?.toast) BLS.toast('Download started', 'success');
          } catch (err) {
            if (window.BLS?.toast) BLS.toast(err.message || 'Download failed', 'error');
          }
        };
      }

      if (BLSPlayer._active) { BLSPlayer._active.destroy(); BLSPlayer._active = null; }
      const mount = document.getElementById('bls-video-mount');
      mount.innerHTML = '<div class="bls-loading">Loading…</div>';

      BLSPlayer.mount(mount, lesson, { title: lesson.title }).then((p) => {
        BLSPlayer._active = p;
        mount.querySelector('.bls-loading')?.remove();
      }).catch((err) => {
        mount.innerHTML = `<div class="blsp-error">${err.message || 'Player failed'}</div>`;
      });
    },

    closeModal() {
      const modal = document.getElementById('bls-video-modal');
      if (BLSPlayer._active) { BLSPlayer._active.destroy(); BLSPlayer._active = null; }
      if (modal) modal.style.display = 'none';
      document.body.classList.remove('bls-video-open');
      const mount = document.getElementById('bls-video-mount');
      if (mount) mount.innerHTML = '';
    },

    _active: null,
  };

  window.BLSPlayer = BLSPlayer;
})();
