/* ==========================================================================
   CarWashOne — Пролог обложки: плавный 60 FPS скролл-движок (v44)
   Набросок → тушь → цвет (грязь) → пена «ПШШШ!» → смыв → «ВЖУХ!» → Hero
   ========================================================================== */
(function () {
  'use strict';

  const stage = document.getElementById('prologueStage');
  const fx = document.getElementById('prologueFx');
  const hero = document.getElementById('top');
  const stepEl = document.getElementById('prologueStep');
  const barEl = document.getElementById('prologueBar');
  const skipBtn = document.getElementById('prologueSkip');
  const replayBtn = document.getElementById('prologueReplay');
  const rainCanvas = document.getElementById('prologueRain');
  const body = document.body;
  if (!stage || !fx || !hero || !body.classList.contains('has-prologue')) return;

  const INTRO_END = 0.28;
  const DONE_KEY = 'carwash1_prologue_v44_done';
  const reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const images = [
    'static/img/manga/prologue-01-sketch.jpg',
    'static/img/manga/prologue-02-ink.jpg',
    'static/img/manga/prologue-03-dirty.jpg',
    'static/img/manga/prologue-04-foam.jpg',
    'static/img/manga/manga-hero-splash.jpg'
  ];

  function disable() {
    body.classList.remove('has-prologue');
    body.classList.add('prologue-done');
  }

  if (reducedMotion) {
    disable();
    return;
  }

  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const seg = (p, a, b) => clamp((p - a) / (b - a));
  const ease = t => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
  const bump = (p, a, b, c, d) => seg(p, a, b) * (1 - seg(p, c, d));

  let target = 0;
  let current = 0;
  let rafId = 0;
  let autoTimer = 0;
  let autoAnim = null;
  let userTookControl = false;
  let headlightFired = false;
  let wheelLockUntil = 0;
  let lastRendered = -1;
  let lastLabel = '';

  const isBookMode = () => body.classList.contains('comic-book-mode');
  const coverActive = () => {
    if (!body.classList.contains('has-prologue')) return false;
    if (body.classList.contains('booking-open') || body.classList.contains('lightbox-open')) return false;
    if (isBookMode()) return (body.dataset.activeSpread || '0') === '0';
    return true;
  };
  const coverSpread = () => hero.closest('.comic-spread');

  function stepLabel(p) {
    if (p < 0.15) return '01 · НАБРОСОК';
    if (p < 0.30) return '02 · ТУШЬ';
    if (p < 0.46) return '03 · ДОРОГИ ЗАКАМСКА';
    if (p < 0.64) return '04 · АКТИВНАЯ ПЕНА';
    if (p < 0.84) return '05 · СМЫВ';
    return '06 · ГОТОВО';
  }

  /* ---------- Рендер кадра (только GPU-свойства) ---------- */
  function render(p) {
    const s1 = ease(seg(p, 0.0, 0.16));
    const ink = ease(seg(p, 0.12, 0.28));
    const linesO = 1 - ease(seg(p, 0.28, 0.44));
    const rainO = bump(p, 0.30, 0.38, 0.50, 0.58) * 0.78;
    const foamIn = ease(seg(p, 0.45, 0.62));
    const foamO = seg(p, 0.44, 0.49);
    const rinse = ease(seg(p, 0.64, 0.84));
    const edgeO = bump(p, 0.64, 0.68, 0.80, 0.84);
    const shine = seg(p, 0.82, 0.96);
    const shineO = Math.sin(shine * Math.PI) * 0.85;

    const st = stage.style;
    st.setProperty('--s1', s1.toFixed(4));
    st.setProperty('--ink', ink.toFixed(4));
    st.setProperty('--lines-o', linesO.toFixed(4));
    st.setProperty('--rain-o', rainO.toFixed(4));
    st.setProperty('--foam-in', foamIn.toFixed(4));
    st.setProperty('--foam-o', foamO.toFixed(4));
    st.setProperty('--rinse', rinse.toFixed(4));
    st.setProperty('--edge-o', edgeO.toFixed(4));
    st.setProperty('--shine', shine.toFixed(4));
    st.setProperty('--shine-o', shineO.toFixed(4));

    const f = fx.style;
    f.setProperty('--sfx1', bump(p, 0.48, 0.53, 0.60, 0.65).toFixed(4));
    f.setProperty('--speed', bump(p, 0.80, 0.84, 0.90, 0.96).toFixed(4));
    f.setProperty('--sfx2', bump(p, 0.83, 0.87, 0.93, 0.97).toFixed(4));
    f.setProperty('--neon', seg(p, 0.88, 1.0).toFixed(4));

    if (barEl) barEl.style.setProperty('--prog', p.toFixed(4));
    if (stepEl) {
      const label = stepLabel(p);
      if (label !== lastLabel) {
        lastLabel = label;
        stepEl.textContent = label;
      }
    }

    const done = p >= 0.96;
    body.classList.toggle('prologue-done', done);
    if (done && !headlightFired) {
      headlightFired = true;
      const trigger = document.getElementById('heroHeadlightTrigger');
      if (trigger && getComputedStyle(trigger).display !== 'none') trigger.click();
    } else if (p < 0.8) {
      headlightFired = false;
    }

    setRainActive(p > 0.30 && p < 0.58);
    if (p >= 0.999) {
      try { sessionStorage.setItem(DONE_KEY, '1'); } catch (_) {}
    }
  }

  function loop() {
    rafId = 0;
    const diff = target - current;
    if (Math.abs(diff) < 0.0005) {
      current = target;
    } else {
      current += diff * 0.085;
    }
    if (Math.abs(current - lastRendered) > 0.00015) {
      lastRendered = current;
      render(current);
    }
    if (current !== target || autoAnim) rafId = requestAnimationFrame(loop);
  }
  function kick() {
    if (!rafId) rafId = requestAnimationFrame(loop);
  }
  function setTarget(v) {
    target = clamp(v);
    kick();
  }

  /* ---------- Автопроигрывание (интро и мягкое завершение без участия) ---------- */
  function stopAuto() {
    clearTimeout(autoTimer);
    autoTimer = 0;
    autoAnim = null;
  }
  function playTo(to, duration, onDone) {
    stopAuto();
    const from = current;
    const start = performance.now();
    autoAnim = { to };
    const step = now => {
      if (!autoAnim) return;
      const t = clamp((now - start) / duration);
      const val = from + (to - from) * ease(t);
      target = val;
      current = val;
      lastRendered = val;
      render(val);
      if (t < 1) {
        requestAnimationFrame(step);
      } else {
        autoAnim = null;
        if (typeof onDone === 'function') onDone();
      }
    };
    requestAnimationFrame(step);
  }
  function scheduleIdleContinue(delay) {
    clearTimeout(autoTimer);
    autoTimer = setTimeout(() => {
      if (userTookControl || target >= 0.999 || !coverActive()) return;
      playTo(1, Math.max(1200, (1 - target) * 5500));
    }, delay);
  }
  function takeControl() {
    if (!userTookControl) userTookControl = true;
    stopAuto();
  }

  /* ---------- Колесо мыши в режиме «Комикс» ---------- */
  window.addEventListener(
    'wheel',
    event => {
      if (!isBookMode() || !coverActive()) return;
      const raw = event.deltaMode === 1 ? event.deltaY * 16 : event.deltaY;
      if (Math.abs(raw) < 1) return;
      const dy = Math.max(-160, Math.min(160, raw));
      const now = Date.now();
      if (dy > 0) {
        if (target < 1 || now < wheelLockUntil) {
          event.preventDefault();
          event.stopImmediatePropagation();
          if (target < 1) {
            takeControl();
            setTarget(target + dy / 1800);
            if (target >= 1) wheelLockUntil = now + 650;
          }
        }
      } else if (target > INTRO_END) {
        event.preventDefault();
        event.stopImmediatePropagation();
        takeControl();
        setTarget(Math.max(INTRO_END, target + dy / 1800));
      }
    },
    { passive: false, capture: true }
  );

  /* ---------- Свайп вверх на телефоне в режиме «Комикс» ---------- */
  let touch = null;
  hero.addEventListener(
    'touchstart',
    event => {
      if (!isBookMode() || !coverActive() || event.touches.length !== 1) return;
      const t = event.touches[0];
      touch = { x: t.clientX, y: t.clientY, lastY: t.clientY, axis: null };
    },
    { passive: true }
  );
  hero.addEventListener(
    'touchmove',
    event => {
      if (!touch || !isBookMode() || !coverActive()) return;
      const t = event.touches[0];
      const totalX = t.clientX - touch.x;
      const totalY = t.clientY - touch.y;
      if (!touch.axis) {
        if (Math.abs(totalX) < 8 && Math.abs(totalY) < 8) return;
        touch.axis = Math.abs(totalY) > Math.abs(totalX) ? 'y' : 'x';
      }
      if (touch.axis !== 'y') return;
      const dy = touch.lastY - t.clientY;
      touch.lastY = t.clientY;
      const spread = coverSpread();
      const atTop = !spread || spread.scrollTop <= 0;
      const k = 1 / Math.max(460, window.innerHeight * 0.85);
      if (dy > 0 && target < 1) {
        event.preventDefault();
        takeControl();
        setTarget(target + dy * k);
      } else if (dy < 0 && target > INTRO_END && atTop) {
        event.preventDefault();
        takeControl();
        setTarget(Math.max(INTRO_END, target + dy * k));
      }
    },
    { passive: false }
  );
  hero.addEventListener('touchend', () => { touch = null; }, { passive: true });

  /* ---------- Клавиатура: ↓ / Пробел двигают пролог ---------- */
  document.addEventListener('keydown', event => {
    if (!isBookMode() || !coverActive()) return;
    const tag = (event.target?.tagName || '').toLowerCase();
    if (['input', 'textarea', 'select', 'button', 'a'].includes(tag)) return;
    if ((event.key === 'ArrowDown' || event.key === ' ') && target < 1) {
      event.preventDefault();
      takeControl();
      setTarget(target + 0.12);
    } else if (event.key === 'ArrowUp' && target > INTRO_END) {
      event.preventDefault();
      takeControl();
      setTarget(Math.max(INTRO_END, target - 0.12));
    }
  });

  /* ---------- «Пропустить →» и «↺ Пролог» ---------- */
  skipBtn?.addEventListener('click', () => {
    takeControl();
    playTo(1, 450);
  });

  replayBtn?.addEventListener('click', () => {
    stopAuto();
    userTookControl = false;
    headlightFired = false;
    target = 0;
    current = 0;
    lastRendered = -1;
    try { sessionStorage.removeItem(DONE_KEY); } catch (_) {}
    body.classList.remove('prologue-done');
    startIntro();
  });

  /* ---------- Косой дождь на грязном кадре ---------- */
  let rainOn = false;
  let rainRaf = 0;
  let drops = [];
  const rainCtx = rainCanvas ? rainCanvas.getContext('2d') : null;
  function sizeRain() {
    if (!rainCanvas || !rainCtx) return;
    const rect = rainCanvas.getBoundingClientRect();
    if (!rect.width) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    rainCanvas.width = Math.round(rect.width * dpr);
    rainCanvas.height = Math.round(rect.height * dpr);
    rainCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const count = rect.width < 700 ? 36 : 64;
    drops = Array.from({ length: count }, () => ({
      x: Math.random() * rect.width,
      y: Math.random() * rect.height,
      len: 14 + Math.random() * 20,
      v: 500 + Math.random() * 280,
      a: 0.24 + Math.random() * 0.36
    }));
  }
  function rainTick(ts) {
    if (!rainOn || !rainCtx) {
      rainRaf = 0;
      return;
    }
    const w = rainCanvas.clientWidth;
    const h = rainCanvas.clientHeight;
    const dt = Math.min(0.05, (ts - (rainTick.last || ts)) / 1000);
    rainTick.last = ts;
    rainCtx.clearRect(0, 0, w, h);
    rainCtx.lineWidth = 1.3;
    rainCtx.lineCap = 'round';
    for (const d of drops) {
      d.x -= d.v * 0.22 * dt;
      d.y += d.v * dt;
      if (d.y > h + 20 || d.x < -20) {
        d.x = Math.random() * (w + 80);
        d.y = -20;
      }
      rainCtx.strokeStyle = `rgba(224, 242, 248, ${d.a.toFixed(2)})`;
      rainCtx.beginPath();
      rainCtx.moveTo(d.x, d.y);
      rainCtx.lineTo(d.x - d.len * 0.22, d.y + d.len);
      rainCtx.stroke();
    }
    rainRaf = requestAnimationFrame(rainTick);
  }
  function setRainActive(on) {
    if (!rainCtx) return;
    if (on && !rainOn) {
      rainOn = true;
      if (!drops.length) sizeRain();
      rainTick.last = 0;
      if (!rainRaf) rainRaf = requestAnimationFrame(rainTick);
    } else if (!on && rainOn) {
      rainOn = false;
      rainCtx.clearRect(0, 0, rainCanvas.width, rainCanvas.height);
    }
  }
  window.addEventListener('resize', () => { if (rainOn) sizeRain(); }, { passive: true });

  /* ---------- Старт ---------- */
  function startIntro() {
    headlightFired = false;
    render(0);
    playTo(INTRO_END, 1500, () => {
      if (!isBookMode()) {
        autoTimer = setTimeout(() => {
          if (!userTookControl) playTo(1, 5200);
        }, 700);
      } else {
        scheduleIdleContinue(3500);
      }
    });
  }

  function preload() {
    const loaders = images.map(src => new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => (img.decode ? img.decode().then(resolve, resolve) : resolve());
      img.onerror = reject;
      img.src = src;
    }));
    const timeout = new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 6000));
    return Promise.race([Promise.all(loaders), timeout]);
  }

  let alreadySeen = false;
  try { alreadySeen = sessionStorage.getItem(DONE_KEY) === '1'; } catch (_) {}
  const hash = (window.location.hash || '').replace('#', '');
  const deepLink = hash && hash !== 'top';

  render(0);
  preload()
    .then(() => {
      if (alreadySeen || deepLink) {
        userTookControl = true;
        target = current = 1;
        render(1);
        return;
      }
      startIntro();
    })
    .catch(() => {
      disable();
    });

  const observer = new MutationObserver(() => {
    if (!coverActive()) {
      stopAuto();
      setRainActive(false);
    } else {
      render(current);
    }
  });
  observer.observe(body, { attributes: true, attributeFilter: ['data-active-spread', 'class'] });
})();
