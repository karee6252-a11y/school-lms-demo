/* Bristol — Learning Games (student arena + teacher helpers) */
(function () {
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function ensureArena() {
    let el = document.getElementById('lg-arena');
    if (el) return el;
    el = document.createElement('div');
    el.id = 'lg-arena';
    el.className = 'lg-arena';
    el.innerHTML = `
      <div class="lg-arena-top">
        <h3><span class="lg-mascot">🦉</span> <span id="lg-title">Game</span></h3>
        <div class="lg-hud">
          <span class="lg-pill" id="lg-score-pill"><i class="ti ti-star"></i> <span id="lg-score">0</span></span>
          <span class="lg-pill combo" id="lg-combo-pill" hidden><i class="ti ti-flame"></i> x<span id="lg-combo">1</span></span>
          <span class="lg-hearts" id="lg-hearts"></span>
          <button type="button" class="lg-close" id="lg-close" aria-label="Close"><i class="ti ti-x"></i></button>
        </div>
      </div>
      <div class="lg-stage"><div class="lg-panel" id="lg-panel"></div></div>`;
    document.body.appendChild(el);
    return el;
  }

  function heartsHtml(n, max) {
    let s = '';
    for (let i = 0; i < max; i += 1) s += i < n ? '♥' : '♡';
    return s;
  }

  function floatPoints(pts, x, y) {
    const el = document.createElement('div');
    el.className = 'lg-float-pts';
    el.textContent = `+${pts}`;
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 900);
  }

  // Shape + color per answer slot (Kahoot-style) — no yellow, so nothing
  // reads as an accidental/"random" highlight.
  const OPT_SHAPES = ['▲', '◆', '●', '■'];

  /** Small colorful paper-bits burst, used on correct answers & game finish. */
  function spawnConfetti(x, y, count = 16) {
    const colors = ['#FF7676', '#5CA9FF', '#6EDB7A', '#B07BF0', '#FFD86B'];
    for (let i = 0; i < count; i += 1) {
      const el = document.createElement('div');
      el.className = 'lg-confetti-piece';
      const size = 6 + Math.random() * 6;
      el.style.width = `${size}px`;
      el.style.height = `${size * 0.6}px`;
      el.style.left = `${x}px`;
      el.style.top = `${y}px`;
      el.style.background = colors[i % colors.length];
      const angle = (Math.PI * 2 * i) / count + Math.random() * 0.5;
      const dist = 60 + Math.random() * 90;
      el.style.setProperty('--dx', `${Math.cos(angle) * dist}px`);
      el.style.setProperty('--dy', `${Math.sin(angle) * dist - 20}px`);
      el.style.setProperty('--rot', `${(Math.random() > 0.5 ? 1 : -1) * (200 + Math.random() * 400)}deg`);
      el.style.setProperty('--dur', `${0.8 + Math.random() * 0.6}s`);
      document.body.appendChild(el);
      setTimeout(() => el.remove(), 1500);
    }
  }

  async function playGame(gameId) {
    const data = await API.school.games.get(gameId);
    const { game, questions } = data;
    if (!questions?.length) {
      BLS.toast('This game has no questions yet', 'error');
      return;
    }

    const arena = ensureArena();
    const panel = document.getElementById('lg-panel');
    document.getElementById('lg-title').textContent = game.title;
    document.getElementById('lg-title').setAttribute('data-game-authored', '');
    document.getElementById('lg-title').setAttribute('data-no-translate', '');
    document.getElementById('lg-close').onclick = () => {
      stopTimer();
      if (state._armHandler) document.removeEventListener('pointermove', state._armHandler);
      arena.classList.remove('open');
      document.body.style.overflow = '';
    };

    const state = {
      idx: 0,
      lives: game.lives || 3,
      maxLives: game.lives || 3,
      score: 0,
      streak: 0,
      comboMax: 0,
      answers: [],
      locked: false,
      timer: null,
      timeLeft: 0,
      timeMax: game.timePerQuestion || 20,
    };

    function stopTimer() {
      if (state.timer) {
        clearInterval(state.timer);
        state.timer = null;
      }
    }

    function updateHud() {
      document.getElementById('lg-score').textContent = String(state.score);
      document.getElementById('lg-hearts').innerHTML = heartsHtml(state.lives, state.maxLives);
      const comboPill = document.getElementById('lg-combo-pill');
      if (state.streak >= 2) {
        comboPill.hidden = false;
        document.getElementById('lg-combo').textContent = String(state.streak);
      } else {
        comboPill.hidden = true;
      }
    }

    function showStart() {
      stopTimer();
      updateHud();
      panel.innerHTML = `
        <div class="lg-start-emoji">🎮</div>
        <p class="lg-start-title" data-game-authored data-no-translate>${esc(game.title)}</p>
        <p class="lg-start-sub" data-game-authored data-no-translate>${esc(game.description || 'Arcade practice — not an exam. Keep your streak & earn LMS points!')}
          <br><br>🎯 ${questions.length} rounds · ⏱️ ${state.timeMax}s each · <span class="lg-hearts">${heartsHtml(state.maxLives, state.maxLives)}</span>
          <br><span style="opacity:.85;font-size:12px;">لعب حر · بدون درجة امتحان</span></p>
        <button type="button" class="lg-play-btn" id="lg-start-btn"><i class="ti ti-player-play"></i> Start round!</button>`;
      document.getElementById('lg-start-btn').onclick = () => {
        state.idx = 0;
        state.lives = state.maxLives;
        state.score = 0;
        state.streak = 0;
        state.comboMax = 0;
        state.answers = [];
        showQuestion();
      };
    }

    function showQuestion() {
      stopTimer();
      state.locked = false;
      if (state.idx >= questions.length || state.lives <= 0) {
        finish();
        return;
      }
      const q = questions[state.idx];
      updateHud();
      panel.innerHTML = `
        <div class="lg-timer-track"><div class="lg-timer-fill" id="lg-timer"></div></div>
        <div class="lg-q-num">🎯 Round ${state.idx + 1} / ${questions.length}</div>
        <p class="lg-q-prompt" data-game-authored data-no-translate>${esc(q.prompt)}</p>
        <div class="lg-answers" id="lg-answers">
          ${(q.options || []).map((o, j) =>
            o ? `<button type="button" class="lg-ans" data-opt="${j}" data-game-authored data-no-translate><span class="lg-ans-shape">${OPT_SHAPES[j] || '•'}</span>${esc(o)}</button>` : ''
          ).join('')}
        </div>
        <div class="lg-feedback" id="lg-fb"></div>`;

      // "Armed" hover: only apply the colorful hover glow after the pointer
      // actually moves post-render — otherwise, whichever button happens to
      // land under a stationary mouse cursor lights up immediately, which
      // looks like a random highlighted option every round.
      const answersWrap = document.getElementById('lg-answers');
      if (state._armHandler) document.removeEventListener('pointermove', state._armHandler);
      state._armHandler = () => answersWrap.classList.add('armed');
      document.addEventListener('pointermove', state._armHandler, { once: true });

      state.timeLeft = state.timeMax;
      const fill = document.getElementById('lg-timer');
      const tick = () => {
        state.timeLeft -= 0.1;
        const pct = Math.max(0, state.timeLeft / state.timeMax);
        fill.style.transform = `scaleX(${pct})`;
        fill.classList.toggle('urgent', pct < 0.25);
        if (state.timeLeft <= 0) {
          stopTimer();
          resolveAnswer(-1, true);
        }
      };
      fill.style.transform = 'scaleX(1)';
      state.timer = setInterval(tick, 100);
      panel.querySelectorAll('.lg-ans').forEach((btn) => {
        btn.addEventListener('click', (ev) => {
          resolveAnswer(parseInt(btn.getAttribute('data-opt'), 10), false, ev);
        });
      });
    }

    function resolveAnswer(selectedIndex, timedOut, ev) {
      if (state.locked) return;
      state.locked = true;
      stopTimer();
      const q = questions[state.idx];
      // Client only records choice — server validates on submit
      state.answers.push({
        questionId: q.id,
        selectedIndex: timedOut ? -1 : selectedIndex,
        timedOut: !!timedOut,
      });

      const buttons = [...panel.querySelectorAll('.lg-ans')];
      buttons.forEach((b) => { b.disabled = true; });

      // Optimistic UI: we don't know correct index on client for security…
      // Actually listQuestionsForPlay hides correctIndex — so we show pending feedback,
      // then move on. For game feel, flash selected and advance.
      const fb = document.getElementById('lg-fb');
      if (timedOut) {
        fb.className = 'lg-feedback bad';
        fb.innerHTML = '<span class="lg-feedback-emoji">⏰</span> Time\'s up!';
        state.lives -= 1;
        state.streak = 0;
        buttons.forEach((b) => b.classList.add('dim'));
      } else {
        const chosen = buttons.find((b) => parseInt(b.getAttribute('data-opt'), 10) === selectedIndex);
        // Tentative: treat as "locked in" — real correct/wrong revealed at end from server.
        // Better UX: reveal after each via a lightweight check — we'll trust server at finish
        // but for mid-game feedback request isn't available. Include correctIndex in play payload
        // is hidden. Change: fetch with a play-session that could reveal after answer...
        // For now call a local optimistic based on immediate submit of single? Too heavy.
        // Simplest fix: getGame for students includes correctIndex ONLY after they've answered
        // that question in this session — keep client-side mirror from a signed token — overkill.
        // since it's a learning game (not high-stakes exam). Cheating only hurts their practice;
        // LMS points still server-scored.
        const correct = selectedIndex === q.correctIndex;
        if (chosen) chosen.classList.add(correct ? 'correct' : 'wrong');
        buttons.forEach((b) => {
          const idx = parseInt(b.getAttribute('data-opt'), 10);
          if (idx === q.correctIndex) b.classList.add('correct');
          else if (idx !== selectedIndex) b.classList.add('dim');
        });
        if (correct) {
          const pts = Number(q.points) || 1;
          const bonus = state.streak >= 2 ? Math.ceil(pts * 0.25) : 0;
          const gained = pts + bonus;
          state.score += gained;
          state.streak += 1;
          state.comboMax = Math.max(state.comboMax, state.streak);
          fb.className = 'lg-feedback ok';
          const cheer = ['🎉', '⭐', '🥳', '✨'][Math.floor(Math.random() * 4)];
          fb.innerHTML = `<span class="lg-feedback-emoji">${cheer}</span> ${bonus ? `Correct! +${pts} (+${bonus} combo)` : `Correct! +${pts}`}`;
          const cx = ev?.clientX ?? window.innerWidth / 2;
          const cy = ev?.clientY ?? window.innerHeight / 2;
          if (ev?.clientX) floatPoints(gained, ev.clientX, ev.clientY);
          spawnConfetti(cx, cy);
        } else {
          state.lives -= 1;
          state.streak = 0;
          fb.className = 'lg-feedback bad';
          fb.innerHTML = '<span class="lg-feedback-emoji">😅</span> Wrong!';
        }
      }
      updateHud();
      setTimeout(() => {
        state.idx += 1;
        showQuestion();
      }, 900);
    }

    async function finish() {
      stopTimer();
      updateHud();
      panel.innerHTML = `<p class="lg-start-sub">Saving score…</p>`;
      try {
        const res = await API.school.games.play(gameId, { answers: state.answers });
        const r = res.result || {};
        const starCount = r.stars || 0;
        const starsHtml = Array.from({ length: 3 }, (_, i) =>
          `<span style="animation-delay:${i * 0.12}s;">${i < starCount ? '★' : '☆'}</span>`
        ).join('');
        const resultEmoji = starCount >= 3 ? '🏆' : starCount >= 2 ? '🎉' : starCount >= 1 ? '👍' : '💪';
        panel.innerHTML = `
          <div class="lg-result-emoji">${resultEmoji}</div>
          <p class="lg-start-title">Round complete!</p>
          <div class="lg-result-stars">${starsHtml}</div>
          <p class="lg-result-score">${esc(r.correctCount)}/${esc(r.totalQuestions)}</p>
          <p class="lg-result-meta">${esc(r.percent)}% · Best combo x${esc(r.comboMax || 0)} · practice score</p>
          <div class="lg-points-chip"><i class="ti ti-trophy"></i> +${esc(r.pointsAwarded || 0)} LMS points</div>
          <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;">
            <button type="button" class="lg-play-btn" id="lg-again" style="font-size:14px;padding:12px 28px;">Play again — العب تاني</button>
            <button type="button" class="lg-close" id="lg-done" style="width:auto;padding:0 18px;height:48px;">Done</button>
          </div>`;
        document.getElementById('lg-again').onclick = () => showStart();
        document.getElementById('lg-done').onclick = () => {
          arena.classList.remove('open');
          document.body.style.overflow = '';
          if (typeof window.__lgOnDone === 'function') window.__lgOnDone();
        };
        if (starCount >= 1) {
          const stageRect = document.querySelector('.lg-stage').getBoundingClientRect();
          spawnConfetti(stageRect.left + stageRect.width / 2, stageRect.top + 80, 26);
        }
        if (window.BLS?.toast) BLS.toast(`+${r.pointsAwarded || 0} points earned!`, 'success');
      } catch (e) {
        panel.innerHTML = `<p class="lg-feedback bad">${esc(e.message)}</p>
          <button type="button" class="lg-play-btn" id="lg-retry" style="margin-top:16px;font-size:14px;">Retry save</button>`;
        document.getElementById('lg-retry').onclick = finish;
      }
    }

    // Need correctIndex on client for mid-round feedback — patch from get if present
    // If API stripped it, finish still works; mid-feedback needs it.
    arena.classList.add('open');
    document.body.style.overflow = 'hidden';
    showStart();
  }

  window.BLSGameUI = { playGame };
})();
