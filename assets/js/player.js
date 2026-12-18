/* Bristol media player — YouTube (locked) + uploaded video (HTML5) + images.
 * All uploads load via authenticated /api/files/download (works in production).
 */
(function () {
  let apiLoading = null;
  const waiters = [];

  function loadApi() {
    if (window.YT && window.YT.Player) return Promise.resolve();
    if (apiLoading) return apiLoading;
    apiLoading = new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        apiLoading = null;
        reject(new Error('YouTube player script blocked or timed out'));
      }, 7000);
      waiters.push(() => { clearTimeout(timer); resolve(); });
      const prev = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = function () {
        if (typeof prev === 'function') { try { prev(); } catch (_) { /* ignore */ } }
        waiters.splice(0).forEach((cb) => cb());
      };
      if (!document.getElementById('yt-iframe-api')) {
        const tag = document.createElement('script');
        tag.id = 'yt-iframe-api';
        tag.src = 'https://www.youtube.com/iframe_api';
        tag.onerror = () => {
          clearTimeout(timer);
          apiLoading = null;
          reject(new Error('Could not load YouTube player'));
        };
        document.head.appendChild(tag);
      }
    });
    return apiLoading;
  }

  function ensureYtFallbackCss() {
    if (document.getElementById('blsp-yt-fallback-css')) return;
    const s = document.createElement('style');
    s.id = 'blsp-yt-fallback-css';
    s.textContent = '.blsp-yt-fallback .blsp-yt-inner{top:0;left:0;width:100%;height:100%;pointer-events:auto;}'
      + '.blsp-yt-fallback .blsp-overlay,.blsp-yt-fallback .blsp-bigplay,.blsp-yt-fallback .blsp-ctrls,'
      + '.blsp-yt-fallback .blsp-yt-mask-top,.blsp-yt-fallback .blsp-yt-mask-bottom{display:none!important;}'
      + '.blsp-yt-fallback .blsp-yt iframe{pointer-events:auto!important;width:100%;height:100%;border:0;}';
    document.head.appendChild(s);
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
    if (isUploadedImage(s) || isUploadedAudio(s)) return false;
    return /\.(mp4|webm|mov|m4v|3gp)(\?|$)/i.test(s);
  }

  function isUploadedAudio(url) {
    const s = String(url || '');
    return /\.(mp3|wav|m4a|aac|flac|ogg|opus|weba)(\?|$)/i.test(s);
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
    if (extractId(lesson.url || lesson.embedUrl)) return false;
    if (lesson.type === 'image' || isUploadedImage(lesson.url)) return true;
    if (lesson.url && String(lesson.url).startsWith('/uploads/')) return true;
    return false;
  }

  function isVideoLesson(lesson) {
    if (!lesson) return false;
    if (lesson.type === 'image' || isUploadedImage(lesson.url)) return false;
    if (lesson.type === 'audio' || isUploadedAudio(lesson.url)) return false;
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
        const msg = err.message || 'Download failed';
        if (window.BLS?.toast) BLS.toast(msg, /YouTube/i.test(msg) ? 'info' : 'error');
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

  async function lessonTokenUrl(lesson, { inline = false } = {}) {
    const auth = window.BLSAuth;
    if (!auth?.apiFetch) throw new Error('Not authenticated');
    const res = await auth.apiFetch(`/lessons/${lesson.id}/download-token`);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Could not prepare media');
    if (!data.token) throw new Error('Could not prepare download');
    const q = inline ? '&inline=1' : '';
    return `${auth.API_BASE}/lessons/${lesson.id}/download?dt=${encodeURIComponent(data.token)}${q}`;
  }

  function isMobileOrPwa() {
    const standalone = (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches)
      || navigator.standalone === true;
    return standalone || /iPhone|iPad|iPod|Android/i.test(navigator.userAgent || '');
  }

  function mimeForLessonName(name) {
    const n = String(name || '').split('?')[0].toLowerCase();
    if (/\.(png)$/.test(n)) return 'image/png';
    if (/\.jpe?g$/.test(n)) return 'image/jpeg';
    if (/\.webp$/.test(n)) return 'image/webp';
    if (/\.gif$/.test(n)) return 'image/gif';
    if (/\.(mp4|m4v|mov|3gp)$/.test(n)) return 'video/mp4';
    if (/\.webm$/.test(n)) return 'video/webm';
    return 'application/octet-stream';
  }

  const MAX_SHARE_BYTES = 40 * 1024 * 1024;

  function shareHint(name) {
    const ar = document.documentElement.lang === 'ar' || document.documentElement.dir === 'rtl';
    if (isUploadedImage(name) || /\.(png|jpe?g|webp|gif)$/i.test(name || '')) {
      return ar ? 'من شيت المشاركة اختري حفظ الصورة' : 'In the share sheet, choose Save Image';
    }
    return ar ? 'من شيت المشاركة اختري حفظ الفيديو' : 'In the share sheet, choose Save Video';
  }

  async function shareOrSaveBlob(blob, filename) {
    const name = filename || 'download';
    const mime = blob.type && blob.type !== 'application/octet-stream'
      ? blob.type
      : mimeForLessonName(name);
    if (typeof navigator.share === 'function' && typeof File !== 'undefined' && blob.size <= MAX_SHARE_BYTES) {
      try {
        const file = new File([blob], name, { type: mime });
        if (!navigator.canShare || navigator.canShare({ files: [file] })) {
          await navigator.share({ files: [file], title: name });
          if (window.BLS?.toast) BLS.toast(shareHint(name), 'info');
          return;
        }
      } catch (e) {
        if (e.name === 'AbortError') return;
      }
    }
    const typed = mime && blob.type !== mime ? new Blob([blob], { type: mime }) : blob;
    const blobUrl = URL.createObjectURL(typed);
    triggerDirectDownload(blobUrl);
    setTimeout(() => URL.revokeObjectURL(blobUrl), 120000);
  }

  async function downloadLesson(lesson) {
    if (!lesson?.id) throw new Error('Lesson unavailable');
    if (extractId(lesson.url || lesson.embedUrl)) {
      BLSPlayer.openModal(lesson);
      return;
    }
    const auth = window.BLSAuth;
    // Mobile / PWA: native <a> attachment downloads fail on iOS — share/save instead.
    if (isMobileOrPwa() && auth?.apiFetch) {
      const inlineUrl = await lessonTokenUrl(lesson, { inline: true });
      const res = await fetch(inlineUrl, { credentials: 'include' });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Could not download file');
      }
      const len = Number(res.headers.get('content-length') || 0);
      const fname = withLessonFilename(lesson);
      if (len > MAX_SHARE_BYTES) {
        window.open(inlineUrl, '_blank', 'noopener');
        if (window.BLS?.toast) BLS.toast(shareHint(fname), 'info');
        return;
      }
      const blob = await res.blob();
      await shareOrSaveBlob(blob, fname);
      return;
    }
    const url = await lessonTokenUrl(lesson, { inline: false });
    triggerDirectDownload(url);
  }

  function withLessonFilename(lesson) {
    const fromUrl = storedFilename(lesson.url || '');
    const title = String(lesson.title || '').trim();
    if (!fromUrl) return title || 'download';
    if (!title) return fromUrl;
    const ext = fromUrl.includes('.') ? fromUrl.slice(fromUrl.lastIndexOf('.')) : '';
    if (ext && !title.toLowerCase().endsWith(ext.toLowerCase())) return `${title}${ext}`;
    return title;
  }

  async function downloadStoredFile(storedUrl, filename) {
    const auth = window.BLSAuth;
    if (!auth?.downloadFile) throw new Error('Download unavailable');
    await auth.downloadFile(storedUrl, filename);
  }

  const fmt = (s) => {
    if (!Number.isFinite(s) || s < 0) return '--:--';
    s = Math.max(0, Math.floor(s));
    const m = Math.floor(s / 60);
    return `${m}:${String(s % 60).padStart(2, '0')}`;
  };

  function uiIsArabic() {
    return document.documentElement.lang === 'ar' || document.documentElement.dir === 'rtl';
  }

  function nativeVideoErrorMessage(video) {
    const ar = uiIsArabic();
    const code = video && video.error ? video.error.code : 0;
    // 1=ABORTED 2=NETWORK 3=DECODE 4=SRC_NOT_SUPPORTED
    if (code === 3 || code === 4) {
      return ar
        ? 'صيغة الفيديو غير مدعومة على هذا المتصفح. جرّب متصفحًا يدعم الصيغة أو اطلب من المدرس إعادة تصديره بصيغة H.264.'
        : 'This video format is not supported in this browser. Try another browser or ask the teacher to re-export as H.264 (MP4 — Most Compatible).';
    }
    if (code === 2) {
      return ar
        ? 'تعذّر تحميل الفيديو. تحقق من اتصال الإنترنت وحاول مرة أخرى.'
        : 'Could not load the video. Check your internet connection and try again.';
    }
    return ar
      ? 'الفيديو لم يعمل. حاول مرة أخرى، وإذا استمرت المشكلة تواصل مع المدرس.'
      : 'The video could not play. Try again, or contact your teacher if it keeps failing.';
  }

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
        <span class="blsp-time blsp-dur">--:--</span>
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
    return `<div class="blsp-top"></div>${videoBits}${imageBits}${mode === 'audio' ? `
      <div class="blsp-audio-wrap">
        <i class="ti ti-music" aria-hidden="true"></i>
        <audio class="blsp-audio" controls playsinline></audio>
      </div>` : ''}`;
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

  async function mountAudio(host, storedUrl, title, lesson) {
    const audio = host.querySelector('.blsp-audio');
    let blobUrl = null;
    try {
      if (lesson?.id) {
        const src = await lessonTokenUrl(lesson, { inline: true });
        if (src && audio) {
          audio.src = src;
          if (title) audio.setAttribute('title', title);
        }
      } else {
        const { blob } = await fetchMediaBlob(storedUrl);
        blobUrl = URL.createObjectURL(blob);
        if (audio) {
          audio.src = blobUrl;
          if (title) audio.setAttribute('title', title);
        }
      }
    } catch (err) {
      host.innerHTML = `<div class="blsp-error">${err.message || 'Could not load audio'}</div>`;
      return { destroy() {} };
    }
    const dlBtn = host.querySelector('.blsp-dl');
    wireDownloadButton(dlBtn, lesson, storedUrl, title);
    host.classList.add('blsp-ready', 'blsp-mode-audio');
    return {
      destroy() {
        if (audio) {
          audio.pause();
          audio.removeAttribute('src');
          audio.load();
        }
        if (blobUrl) URL.revokeObjectURL(blobUrl);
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
    let playSrc = null;
    let destroyed = false;
    let failed = false;
    let hasMeta = false;
    let waitTimer = null;
    const listeners = [];

    const on = (el, ev, fn) => {
      el.addEventListener(ev, fn);
      listeners.push([el, ev, fn]);
    };
    const clearWait = () => {
      if (waitTimer) { clearTimeout(waitTimer); waitTimer = null; }
    };
    const setStatus = (text) => {
      let el = host.querySelector('.blsp-status');
      if (!text) {
        if (el) el.remove();
        return;
      }
      if (!el) {
        el = document.createElement('div');
        el.className = 'blsp-status';
        el.style.cssText = 'position:absolute;left:12px;right:12px;bottom:56px;z-index:8;text-align:center;font-size:12px;color:#C9A84C;pointer-events:none;';
        host.appendChild(el);
      }
      el.textContent = text;
    };
    const clearErrorUi = () => {
      host.querySelector('.blsp-fail')?.remove();
      failed = false;
      host.classList.remove('blsp-failed');
    };
    const setPlayingUI = (playing) => {
      const icon = playing ? 'ti-player-pause-filled' : 'ti-player-play-filled';
      playBtn.innerHTML = `<i class="ti ${icon}"></i>`;
      bigplay.classList.toggle('hide', playing);
    };
    const showFailure = (message) => {
      if (destroyed) return;
      failed = true;
      clearWait();
      setStatus('');
      try { video.pause(); } catch (_) { /* ignore */ }
      setPlayingUI(false);
      host.classList.add('blsp-failed');
      let box = host.querySelector('.blsp-fail');
      if (!box) {
        box = document.createElement('div');
        box.className = 'blsp-fail blsp-error';
        box.style.cssText = 'position:absolute;inset:0;z-index:10;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;padding:20px;background:rgba(0,0,0,.82);text-align:center;';
        host.appendChild(box);
      }
      const ar = uiIsArabic();
      box.innerHTML = '';
      const p = document.createElement('p');
      p.style.cssText = 'margin:0;max-width:28rem;line-height:1.45;color:#fff;font-size:14px;';
      p.textContent = message;
      const retry = document.createElement('button');
      retry.type = 'button';
      retry.className = 'btn btn-sm btn-outline';
      retry.textContent = ar ? 'إعادة المحاولة' : 'Retry';
      retry.addEventListener('click', () => {
        if (destroyed || !playSrc) return;
        clearErrorUi();
        hasMeta = false;
        dur.textContent = '--:--';
        cur.textContent = '0:00';
        seek.value = 0;
        setPlayingUI(false);
        setStatus(ar ? 'جاري تحميل الفيديو...' : 'Loading video…');
        video.style.display = 'block';
        video.src = playSrc;
        video.load();
      });
      box.appendChild(p);
      box.appendChild(retry);
      if (window.BLS?.toast) BLS.toast(message, 'error');
    };

    try {
      if (lesson?.id) {
        playSrc = await lessonTokenUrl(lesson, { inline: true });
        video.style.display = 'block';
        video.preload = 'metadata';
        video.src = playSrc;
        if (title) video.setAttribute('title', title);
      } else {
        const { blob } = await fetchMediaBlob(storedUrl);
        blobUrl = URL.createObjectURL(blob);
        playSrc = blobUrl;
        video.style.display = 'block';
        video.src = blobUrl;
        if (title) video.setAttribute('title', title);
      }
    } catch (err) {
      host.innerHTML = `<div class="blsp-error">${err.message || 'Could not load video'}</div>`;
      return { destroy() {} };
    }

    let dragging = false;
    const showShield = (on) => {
      if (shield) shield.classList.toggle('show', !!on);
      host.classList.toggle('blsp-shielded', !!on);
    };
    const updateDuration = () => {
      const d = video.duration;
      if (Number.isFinite(d) && d > 0) {
        hasMeta = true;
        dur.textContent = fmt(d);
      } else if (!hasMeta) {
        dur.textContent = '--:--';
      }
    };
    const toggle = () => {
      if (failed) return;
      if (video.paused) {
        const p = video.play();
        if (p && typeof p.catch === 'function') {
          p.catch((err) => {
            if (destroyed) return;
            if (err && err.name === 'NotAllowedError') {
              setStatus(uiIsArabic()
                ? 'اضغط تشغيل مرة أخرى لبدء الفيديو'
                : 'Tap play again to start the video');
              return;
            }
            showFailure(nativeVideoErrorMessage(video) || (err && err.message) || 'Play failed');
          });
        }
      } else video.pause();
    };

    setStatus(uiIsArabic() ? 'جاري تحميل الفيديو...' : 'Loading video…');
    dur.textContent = '--:--';

    on(video, 'loadedmetadata', () => { updateDuration(); setStatus(''); });
    on(video, 'durationchange', updateDuration);
    on(video, 'canplay', () => { clearWait(); if (!failed) setStatus(''); });
    on(video, 'playing', () => { clearWait(); setStatus(''); setPlayingUI(true); });
    on(video, 'waiting', () => {
      clearWait();
      waitTimer = setTimeout(() => {
        if (!destroyed && !failed && video.readyState < 3) {
          setStatus(uiIsArabic() ? 'جاري تحميل الفيديو...' : 'Loading video…');
        }
      }, 1200);
    });
    on(video, 'stalled', () => {
      if (!failed) setStatus(uiIsArabic() ? 'جاري تحميل الفيديو...' : 'Loading video…');
    });
    on(video, 'emptied', () => {
      if (!failed && !hasMeta) dur.textContent = '--:--';
    });
    on(video, 'error', () => { showFailure(nativeVideoErrorMessage(video)); });
    on(video, 'timeupdate', () => {
      if (dragging || failed) return;
      cur.textContent = fmt(video.currentTime);
      if (Number.isFinite(video.duration) && video.duration > 0) {
        seek.value = (video.currentTime / video.duration) * 100;
      }
    });
    on(video, 'play', () => setPlayingUI(true));
    on(video, 'pause', () => setPlayingUI(false));
    on(video, 'ended', () => { setPlayingUI(false); seek.value = 0; cur.textContent = '0:00'; });

    on(overlay, 'click', toggle);
    on(bigplay, 'click', toggle);
    on(playBtn, 'click', toggle);
    on(seek, 'input', () => {
      dragging = true;
      const d = Number.isFinite(video.duration) ? video.duration : 0;
      cur.textContent = fmt((seek.value / 100) * d);
    });
    on(seek, 'change', () => {
      if (Number.isFinite(video.duration) && video.duration > 0) {
        video.currentTime = (seek.value / 100) * video.duration;
      }
      dragging = false;
    });

    wireDownloadButton(dlBtn, lesson, storedUrl, title);

    const fs = wireFullscreen(host, fsBtn);
    host.classList.add('blsp-ready', 'blsp-mode-video');
    return {
      destroy() {
        destroyed = true;
        clearWait();
        listeners.forEach(([el, ev, fn]) => el.removeEventListener(ev, fn));
        listeners.length = 0;
        video.pause();
        video.removeAttribute('src');
        video.load();
        if (blobUrl) URL.revokeObjectURL(blobUrl);
        host.classList.remove('blsp-fsfake', 'blsp-failed');
        host.querySelector('.blsp-fail')?.remove();
        host.querySelector('.blsp-status')?.remove();
        fs.destroy();
      },
    };
  }

  function mountYouTubeIframe(host, videoId, lesson) {
    ensureYtFallbackCss();
    const inner = host.querySelector('.blsp-yt-inner');
    if (inner) {
      inner.innerHTML = `<iframe src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(videoId)}?rel=0&modestbranding=1&playsinline=1" title="Video" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen" allowfullscreen></iframe>`;
    }
    host.classList.add('blsp-ready', 'blsp-mode-yt', 'blsp-yt-fallback');
    wireDownloadButton(host.querySelector('.blsp-dl'), lesson, null, lesson?.title);
    const fsBtn = host.querySelector('.blsp-fs');
    const fs = fsBtn ? wireFullscreen(host, fsBtn) : { destroy() {} };
    return {
      destroy() {
        host.classList.remove('blsp-fsfake', 'blsp-yt-fallback');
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
    try {
      await loadApi();
    } catch (_err) {
      return mountYouTubeIframe(host, videoId, lesson);
    }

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
    isUploadedAudio,

    isImageLesson(lesson) {
      if (!lesson?.url) return lesson?.type === 'image';
      return lesson.type === 'image' || isUploadedImage(lesson.url);
    },

    isAudioLesson(lesson) {
      if (!lesson) return false;
      if (lesson.type === 'audio') return true;
      return !!(lesson.url && isUploadedAudio(lesson.url));
    },

    isVideoLesson(lesson) {
      if (!lesson || BLSPlayer.isImageLesson(lesson) || BLSPlayer.isAudioLesson(lesson)) return false;
      return !!BLSPlayer.resolvePlayUrl(lesson);
    },

    isDownloadableLesson,
    isYouTubeLesson(lesson) {
      return !!(lesson && extractId(lesson.url || lesson.embedUrl));
    },
    downloadLesson,

    resolvePlayUrl(lesson) {
      if (!lesson || BLSPlayer.isImageLesson(lesson) || BLSPlayer.isAudioLesson(lesson)) return null;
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

      if (lesson && BLSPlayer.isAudioLesson(lesson)) {
        host.innerHTML = shellHtml('audio', { download: true });
        container.appendChild(host);
        return mountAudio(host, storedUrl || playUrl, title, lesson);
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
      const isAudio = BLSPlayer.isAudioLesson(lesson);
      const playUrl = BLSPlayer.resolvePlayUrl(lesson);
      if (!isImage && !isAudio && !playUrl) {
        if (window.BLS?.toast) BLS.toast('No playable media for this item', 'error');
        return;
      }

      const modal = BLSPlayer._ensureModal();
      modal.style.display = 'flex';
      document.body.classList.add('bls-video-open');

      const titleEl = document.getElementById('bls-video-title');
      const noteEl = document.getElementById('bls-video-note');
      const headDl = document.getElementById('bls-video-download');
      if (titleEl) titleEl.textContent = lesson.title || (isImage ? 'Image' : (isAudio ? 'Audio' : 'Video'));
      if (noteEl) {
        noteEl.innerHTML = isImage
          ? '<i class="ti ti-photo"></i> School media viewer'
          : isAudio
            ? '<i class="ti ti-music"></i> School audio player'
            : '<i class="ti ti-player-play"></i> School media player — content stays inside LMS.';
      }
      if (headDl) {
        const canDl = BLSPlayer.isDownloadableLesson(lesson);
        headDl.style.display = canDl ? 'inline-flex' : 'none';
        headDl.onclick = async () => {
          try {
            if (lesson.id && (BLSPlayer.isVideoLesson(lesson) || BLSPlayer.isImageLesson(lesson) || BLSPlayer.isAudioLesson(lesson))) {
              await downloadLesson(lesson);
            } else {
              await downloadStoredFile(lesson.url, lesson.title);
            }
            if (window.BLS?.toast) BLS.toast('Download started', 'success');
          } catch (err) {
            const msg = err.message || 'Download failed';
            if (window.BLS?.toast) BLS.toast(msg, /YouTube/i.test(msg) ? 'info' : 'error');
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
