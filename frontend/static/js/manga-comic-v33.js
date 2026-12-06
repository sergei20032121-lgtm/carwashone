/* ==========================================================================
   CarWashOne — 3D Comic Book & Interactive Manga Engine (v36)
   1. Режим книги-комикса с 3D-переворотом листа («Комикс | Лента»)
   2. Въезд в бокс Hero, пар и кликабельная вспышка фары Mark II
   3. Погодные реплики мастера бокса
   4. Рентген-срез диагностики #pick и кольцо фокуса на зоне Mark II
   5. Живой 3-кадровый комикс (дождь + брызги при смыве пены + блеск)
   6. 4 сцены в «Ритуале ухода» + авто-тур по этапам и печать «ПРИНЯТО»
   7. Интерактивный штамп ананасов на клубной карте
   8. Ночной дождь, габариты и выхлоп в финале
   ========================================================================== */
(function () {
  'use strict';

  const reducedMotion = () =>
    window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const isWideViewport = () =>
    window.matchMedia && window.matchMedia('(min-width: 640px)').matches;

  /* ------------------------------------------------------------------------
     1. Движок 3D-книги-комикса + переключатель «Комикс | Лента»
     ------------------------------------------------------------------------ */
  function initComicBookMode(hooks) {
    const stage = document.getElementById('comicStage');
    const spreads = stage ? [...stage.querySelectorAll('.comic-spread')] : [];
    const switchEl = document.getElementById('readingModeSwitch');
    const pagerEl = document.getElementById('comicPager');
    const prevBtn = document.getElementById('comicPrevBtn');
    const nextBtn = document.getElementById('comicNextBtn');
    const cornerBtn = document.getElementById('comicCornerNext');
    const counterEl = document.getElementById('comicPageCounter');
    const titleEl = document.getElementById('comicPageTitle');
    const dotsWrap = document.getElementById('comicPagerDots');
    const dotBtns = dotsWrap ? [...dotsWrap.querySelectorAll('button[data-spread-dot]')] : [];
    const railLinks = [...document.querySelectorAll('#jpChapterRail a[data-chapter]')];
    const navLinks = [...document.querySelectorAll('.navlinks a[href^="#"]')];

    if (!stage || !spreads.length) return { isBookActive: () => false, getActiveIndex: () => 0 };

    const total = spreads.length;
    let preferredMode = 'book';
    try {
      const saved = localStorage.getItem('carwash1_reading_mode');
      if (saved === 'scroll' || saved === 'book') preferredMode = saved;
    } catch (_) {}

    let activeIndex = 0;
    let isTurning = false;
    let turnTimer = 0;
    let wheelAccum = 0;
    let wheelResetTimer = 0;
    let lastFlipAt = 0;

    const isBookActive = () => preferredMode === 'book';

    function findSpreadForId(id) {
      if (!id) return -1;
      const clean = id.replace(/^#/, '');
      for (let i = 0; i < spreads.length; i += 1) {
        const ids = (spreads[i].dataset.spreadIds || '').split(',').map(s => s.trim());
        if (ids.includes(clean)) return i;
        if (spreads[i].querySelector(`#${CSS.escape(clean)}`)) return i;
      }
      return -1;
    }

    function updateBookChrome(idx) {
      const spread = spreads[idx];
      const numStr = String(idx + 1).padStart(2, '0');
      const totalStr = String(total).padStart(2, '0');
      document.body.dataset.activeSpread = String(idx);

      if (counterEl) counterEl.textContent = `${numStr} / ${totalStr}`;
      if (titleEl) titleEl.textContent = spread?.dataset.spreadTitle || '';
      const isLast = idx >= total - 1;
      if (prevBtn) prevBtn.disabled = idx <= 0;
      if (nextBtn) {
        nextBtn.disabled = false;
        nextBtn.textContent = isLast ? '↺ В начало' : 'Дальше →';
        nextBtn.setAttribute('aria-label', isLast ? 'Вернуться на обложку' : 'Следующая страница');
        nextBtn.classList.toggle('is-restart', isLast);
      }
      dotBtns.forEach(dot => {
        const active = Number(dot.dataset.spreadDot) === idx;
        dot.classList.toggle('active', active);
        dot.setAttribute('aria-selected', String(active));
      });
      if (cornerBtn) cornerBtn.style.visibility = isLast ? 'hidden' : 'visible';

      const pct = total > 1 ? idx / (total - 1) : 0;
      document.documentElement.style.setProperty('--scroll-p', pct.toFixed(4));

      const ids = (spread?.dataset.spreadIds || '').split(',').map(s => s.trim());
      railLinks.forEach(a => {
        const targetIdx = Number(a.dataset.spreadTarget ?? -1);
        a.classList.toggle('active', targetIdx === idx || ids.includes(a.dataset.chapter));
      });
      navLinks.forEach(a => {
        const targetId = (a.getAttribute('href') || '').slice(1);
        a.classList.toggle('active', ids.includes(targetId));
      });
    }

    function markSpreadRevealed(spread) {
      if (!spread) return;
      spread.querySelectorAll('.reveal').forEach(el => el.classList.add('in'));
      spread.querySelectorAll('.comic-panel').forEach(el => el.classList.add('is-in'));
      spread.querySelectorAll('.jp-divider, .finale-mark').forEach(el => el.classList.add('jp-in-view'));
    }

    function notifySpreadEntered(idx) {
      markSpreadRevealed(spreads[idx]);
      if (typeof hooks.onSpreadEnter === 'function') hooks.onSpreadEnter(idx);
    }

    function clearTurnClasses() {
      spreads.forEach(s => {
        s.classList.remove('is-underneath', 'is-flip-out-next', 'is-flip-in-prev');
      });
    }

    function syncAnchorInSpread(spreadEl, anchorId) {
      if (!spreadEl) return;
      if ((anchorId === 'dry-cleaning' || anchorId === 'detailing') && typeof window.setCatalogFilter === 'function') {
        window.setCatalogFilter(anchorId === 'dry-cleaning' ? 'dry_cleaning' : 'detailing');
        spreadEl.scrollTop = 0;
        return;
      }
      if (anchorId) {
        const anchor = spreadEl.querySelector(`#${CSS.escape(anchorId)}`);
        spreadEl.scrollTop = anchor ? Math.max(0, anchor.offsetTop - 16) : 0;
      } else {
        spreadEl.scrollTop = 0;
      }
    }

    function goToSpread(targetIndex, opts = {}) {
      const nextIdx = Math.max(0, Math.min(total - 1, Number(targetIndex)));
      if (!isBookActive()) {
        if ((opts.anchorId === 'dry-cleaning' || opts.anchorId === 'detailing') && typeof window.setCatalogFilter === 'function') {
          window.setCatalogFilter('all');
        }
        const anchor = opts.anchorId ? document.getElementById(opts.anchorId) : spreads[nextIdx];
        anchor?.scrollIntoView({ behavior: opts.instant ? 'auto' : 'smooth', block: 'start' });
        return;
      }

      if (opts.instant || nextIdx === activeIndex || reducedMotion()) {
        clearTimeout(turnTimer);
        clearTurnClasses();
        isTurning = false;
        spreads.forEach((s, i) => s.classList.toggle('is-active', i === nextIdx));
        activeIndex = nextIdx;
        syncAnchorInSpread(spreads[nextIdx], opts.anchorId);
        updateBookChrome(nextIdx);
        notifySpreadEntered(nextIdx);
        return;
      }

      if (isTurning) return;
      isTurning = true;
      lastFlipAt = Date.now();

      const prevIdx = activeIndex;
      const forward = Boolean(opts.wrapForward) || nextIdx > prevIdx;
      const outgoing = spreads[prevIdx];
      const incoming = spreads[nextIdx];

      clearTimeout(turnTimer);
      clearTurnClasses();
      spreads.forEach(s => s.classList.remove('is-active'));

      if (incoming) {
        syncAnchorInSpread(incoming, opts.anchorId);
        markSpreadRevealed(incoming);
      }

      if (forward) {
        incoming?.classList.add('is-underneath');
        outgoing?.classList.add('is-flip-out-next');
      } else {
        outgoing?.classList.add('is-underneath');
        incoming?.classList.add('is-flip-in-prev');
      }

      activeIndex = nextIdx;
      updateBookChrome(nextIdx);

      const primaryId = (incoming?.dataset.spreadIds || '').split(',')[0]?.trim();
      if (primaryId && window.history?.replaceState) {
        try {
          window.history.replaceState(null, '', primaryId === 'top' ? '#top' : `#${primaryId}`);
        } catch (_) {}
      }

      turnTimer = setTimeout(() => {
        clearTurnClasses();
        spreads.forEach((s, i) => s.classList.toggle('is-active', i === nextIdx));
        isTurning = false;
        notifySpreadEntered(nextIdx);
      }, 650);
    }

    function applyReadingMode() {
      const book = isBookActive();
      document.body.classList.toggle('comic-book-mode', book);
      if (switchEl) {
        switchEl.querySelectorAll('button[data-reading-mode]').forEach(btn => {
          const active = btn.dataset.readingMode === (book ? 'book' : 'scroll');
          btn.classList.toggle('active', active);
          btn.setAttribute('aria-pressed', String(active));
        });
      }

      if (book) {
        goToSpread(activeIndex, { instant: true });
      } else {
        clearTimeout(turnTimer);
        clearTurnClasses();
        isTurning = false;
        spreads.forEach(s => s.classList.remove('is-active'));
        document.documentElement.style.setProperty('--hero-y', '0px');
        if (window.innerWidth <= 760) {
          document.querySelectorAll('.reveal').forEach(el => el.classList.add('in'));
          document.querySelectorAll('.comic-panel').forEach(el => el.classList.add('is-in'));
        }
        if (typeof window.setCatalogFilter === 'function') window.setCatalogFilter('all');
        if (typeof hooks.onScrollModeSync === 'function') hooks.onScrollModeSync();
      }
    }

    if (switchEl) {
      switchEl.addEventListener('click', event => {
        const btn = event.target.closest('button[data-reading-mode]');
        if (!btn) return;
        preferredMode = btn.dataset.readingMode === 'scroll' ? 'scroll' : 'book';
        try {
          localStorage.setItem('carwash1_reading_mode', preferredMode);
        } catch (_) {}
        if (preferredMode === 'book' && typeof window.setCatalogFilter === 'function') {
          window.setCatalogFilter('wash');
        }
        applyReadingMode();
      });
    }

    prevBtn?.addEventListener('click', () => goToSpread(activeIndex - 1));
    nextBtn?.addEventListener('click', () => {
      if (activeIndex >= total - 1) goToSpread(0, { wrapForward: true });
      else goToSpread(activeIndex + 1);
    });
    cornerBtn?.addEventListener('click', () => goToSpread(activeIndex + 1));
    dotsWrap?.addEventListener('click', event => {
      const dot = event.target.closest('button[data-spread-dot]');
      if (!dot) return;
      goToSpread(Number(dot.dataset.spreadDot));
    });

    // Перехват внутренних ссылок (#services, #pick, #ritual и т.д.)
    document.addEventListener('click', event => {
      if (!isBookActive()) return;
      const link = event.target.closest('a[href^="#"]');
      if (!link) return;
      const href = link.getAttribute('href') || '';
      if (href === '#booking' || href === '#') return;
      const id = href.slice(1);
      const targetSpread = findSpreadForId(id);
      if (targetSpread >= 0) {
        event.preventDefault();
        goToSpread(targetSpread, { anchorId: id });
      }
    });

    // Клавиатура ← / → / PageUp / PageDown
    document.addEventListener('keydown', event => {
      if (!isBookActive()) return;
      if (document.body.classList.contains('booking-open') || document.body.classList.contains('lightbox-open')) return;
      const tag = (event.target?.tagName || '').toLowerCase();
      if (['input', 'textarea', 'select'].includes(tag)) return;

      if (event.key === 'ArrowRight' || event.key === 'PageDown') {
        event.preventDefault();
        goToSpread(activeIndex + 1);
      } else if (event.key === 'ArrowLeft' || event.key === 'PageUp') {
        event.preventDefault();
        goToSpread(activeIndex - 1);
      }
    });

    // Аккуратное перелистывание колёсиком мыши только на границах разворота
    stage.addEventListener(
      'wheel',
      event => {
        if (!isBookActive() || isTurning) return;
        if (document.body.classList.contains('booking-open') || document.body.classList.contains('lightbox-open')) return;
        if (Math.abs(event.deltaY) < 4) return;
        if (Date.now() - lastFlipAt < 780) return;

        const spread = spreads[activeIndex];
        if (!spread) return;
        const canScrollDown = spread.scrollTop + spread.clientHeight < spread.scrollHeight - 4;
        const canScrollUp = spread.scrollTop > 4;

        if ((event.deltaY > 0 && canScrollDown) || (event.deltaY < 0 && canScrollUp)) {
          wheelAccum = 0;
          return;
        }

        wheelAccum += event.deltaY;
        clearTimeout(wheelResetTimer);
        wheelResetTimer = setTimeout(() => {
          wheelAccum = 0;
        }, 220);

        if (wheelAccum >= 110 && activeIndex < total - 1) {
          wheelAccum = 0;
          goToSpread(activeIndex + 1);
        } else if (wheelAccum <= -110 && activeIndex > 0) {
          wheelAccum = 0;
          goToSpread(activeIndex - 1);
        }
      },
      { passive: true }
    );

    // Горизонтальный свайп (не мешает слайдерам До/После и смыву в комиксе)
    let swipeStart = null;
    stage.addEventListener(
      'pointerdown',
      event => {
        if (!isBookActive() || !event.isPrimary) return;
        if (event.target.closest('#comicWashArt, .ba-slider, .hero-slots-list, .booking-days, #comicPager, .nav, .book-widget, input, button, a, select')) return;
        swipeStart = { x: event.clientX, y: event.clientY, t: Date.now() };
      },
      { passive: true }
    );
    stage.addEventListener(
      'pointerup',
      event => {
        if (!swipeStart || !isBookActive()) {
          swipeStart = null;
          return;
        }
        const dx = event.clientX - swipeStart.x;
        const dy = event.clientY - swipeStart.y;
        const dt = Date.now() - swipeStart.t;
        swipeStart = null;
        if (dt < 600 && Math.abs(dx) > 54 && Math.abs(dx) > Math.abs(dy) * 1.35) {
          if (dx < 0) goToSpread(activeIndex + 1);
          else goToSpread(activeIndex - 1);
        }
      },
      { passive: true }
    );

    // Скролл в режиме «Лента»
    let scrollTicking = false;
    const syncScrollMode = () => {
      scrollTicking = false;
      if (isBookActive()) return;
      const doc = document.documentElement;
      const maxScroll = Math.max(1, doc.scrollHeight - window.innerHeight);
      const progress = Math.max(0, Math.min(1, window.scrollY / maxScroll));
      document.documentElement.style.setProperty('--scroll-p', progress.toFixed(4));
      if (!reducedMotion() && isWideViewport()) {
        document.documentElement.style.setProperty('--hero-y', `${Math.min(44, Math.round(window.scrollY * 0.1))}px`);
      } else {
        document.documentElement.style.setProperty('--hero-y', '0px');
      }
    };
    window.addEventListener(
      'scroll',
      () => {
        if (!isBookActive() && !scrollTicking) {
          scrollTicking = true;
          requestAnimationFrame(syncScrollMode);
        }
      },
      { passive: true }
    );

    // Observer для разделителей глав и финала в режиме «Лента»
    const revealTargets = document.querySelectorAll('.jp-divider, .finale-mark');
    if (revealTargets.length && 'IntersectionObserver' in window) {
      const io = new IntersectionObserver(
        entries => {
          entries.forEach(entry => {
            if (entry.isIntersecting) {
              entry.target.classList.add('jp-in-view');
              io.unobserve(entry.target);
            }
          });
        },
        { threshold: 0.14 }
      );
      revealTargets.forEach(el => io.observe(el));
    }

    // Привязка к хэшу URL на старте
    const initialHash = (window.location.hash || '').slice(1);
    if (initialHash) {
      const found = findSpreadForId(initialHash);
      if (found >= 0) activeIndex = found;
    }

    window.addEventListener('resize', () => {
      const shouldBeBook = isBookActive();
      if (document.body.classList.contains('comic-book-mode') !== shouldBeBook) {
        applyReadingMode();
      }
    });

    // Для внешних скриптов (например, catalogTabs в «Химчистку»/«Детейлинг»)
    window.__comicGoToId = id => {
      const idx = findSpreadForId(id);
      if (idx >= 0) goToSpread(idx, { anchorId: id });
    };

    applyReadingMode();
    return {
      isBookActive,
      getActiveIndex: () => activeIndex,
      goToSpread
    };
  }

  /* ------------------------------------------------------------------------
     2. Въезд в бокс Hero + параллакс + кликабельная вспышка фары Mark II
     ------------------------------------------------------------------------ */
  function initHeroComicStage() {
    const hero = document.querySelector('.hero');
    const shutter = document.getElementById('heroGarageShutter');
    const lamp = document.getElementById('heroLampFlash');
    const headlightBtn = document.getElementById('heroHeadlightTrigger');
    const primaryCta = document.querySelector('.hero-cta .btn-primary');

    function triggerHeadlightFlash() {
      if (!headlightBtn || reducedMotion()) return;
      headlightBtn.classList.remove('is-flashing');
      void headlightBtn.offsetWidth;
      headlightBtn.classList.add('is-flashing');
    }

    if (headlightBtn) {
      headlightBtn.addEventListener('click', () => triggerHeadlightFlash());
    }
    if (primaryCta) {
      let lastHoverAt = 0;
      primaryCta.addEventListener('mouseenter', () => {
        const now = Date.now();
        if (now - lastHoverAt > 1200) {
          lastHoverAt = now;
          triggerHeadlightFlash(false);
        }
      });
    }

    if (shutter && !reducedMotion()) {
      let seen = false;
      try {
        seen = sessionStorage.getItem('carwash1_shutter_v36') === '1';
      } catch (_) {}

      if (!seen) {
        try {
          sessionStorage.setItem('carwash1_shutter_v36', '1');
        } catch (_) {}

        shutter.classList.add('active');
        requestAnimationFrame(() => {
          setTimeout(() => {
            shutter.classList.add('open');
            if (lamp) lamp.classList.add('flicker');
            setTimeout(() => triggerHeadlightFlash(false), 540);
            setTimeout(() => shutter.remove(), 950);
          }, 140);
        });
      } else {
        shutter.remove();
        setTimeout(() => triggerHeadlightFlash(false), 320);
      }
    } else if (shutter) {
      shutter.remove();
    }

    if (!hero || reducedMotion()) return { triggerHeadlightFlash };
    if (!window.matchMedia || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
      return { triggerHeadlightFlash };
    }

    let rafId = 0;
    let targetX = 0;
    let targetY = 0;
    hero.addEventListener('pointermove', event => {
      const rect = hero.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const nx = (event.clientX - rect.left) / rect.width - 0.5;
      const ny = (event.clientY - rect.top) / rect.height - 0.5;
      targetX = Math.round(-nx * 14);
      targetY = Math.round(-ny * 8);
      if (!rafId) {
        rafId = requestAnimationFrame(() => {
          rafId = 0;
          hero.style.setProperty('--hx', `${targetX}px`);
          hero.style.setProperty('--hy', `${targetY}px`);
        });
      }
    });
    hero.addEventListener('pointerleave', () => {
      hero.style.setProperty('--hx', '0px');
      hero.style.setProperty('--hy', '0px');
    });

    return { triggerHeadlightFlash };
  }

  /* ------------------------------------------------------------------------
     3. Погодные реплики мастера бокса
     ------------------------------------------------------------------------ */
  function initWeatherSpeechBubble() {
    const quoteEl = document.getElementById('mangaHeroQuote');
    if (!quoteEl) return;

    window.addEventListener('carwash:weatherLoaded', event => {
      const data = event.detail || {};
      const idx = Number(data.clean_index || 6);
      const icon = String(data.icon || '');
      const night = Boolean(data.is_night);

      if (icon === 'rain' || idx <= 4) {
        quoteEl.textContent = '«На дорогах слякоть. Сбиваем соль и грязь с арок, при желании закроем стёкла антидождём.»';
      } else if (icon === 'snow' || icon === 'frost') {
        quoteEl.textContent = '«В мороз моем аккуратно в тёплом боксе, затем продуваем замки и резинки дверей.»';
      } else if (night) {
        quoteEl.textContent = '«Работаем до 22:00 — можно спокойно заехать вечером и выехать на чистом кузове.»';
      } else if (idx >= 8) {
        quoteEl.textContent = '«Впереди сухие дни: после полного комплекса с воском машина дольше останется чистой.»';
      } else {
        quoteEl.textContent = '«Заезжай на Магистральную, 90/1 — посмотрим кузов при свете и назовём цену до начала.»';
      }
    });
  }

  /* ------------------------------------------------------------------------
     4. X-Ray диагностика кузова/салона (#pick) + кольцо фокуса Mark II
     ------------------------------------------------------------------------ */
  function initDiagXRayEffects() {
    const blueprint = document.getElementById('diagBlueprint');
    const focusRing = document.getElementById('diagZoneFocus');

    const triggerScan = () => {
      if (!blueprint || reducedMotion()) return;
      blueprint.classList.remove('is-flipping');
      void blueprint.offsetWidth;
      blueprint.classList.add('is-flipping');
    };

    document.getElementById('diagViewExterior')?.addEventListener('click', () => {
      triggerScan();
      if (focusRing) focusRing.classList.remove('visible');
    });
    document.getElementById('diagViewInterior')?.addEventListener('click', () => {
      triggerScan();
      if (focusRing) focusRing.classList.remove('visible');
    });

    function moveFocusToPin(pin) {
      if (!focusRing || !pin) return;
      const px = pin.style.getPropertyValue('--px') || '50%';
      const py = pin.style.getPropertyValue('--py') || '50%';
      focusRing.style.setProperty('--fx', px);
      focusRing.style.setProperty('--fy', py);
      focusRing.classList.add('visible');
    }

    if (blueprint) {
      blueprint.addEventListener('pointerover', event => {
        const pin = event.target.closest('.diag-pin');
        if (pin) moveFocusToPin(pin);
      });
    }

    window.addEventListener('carwash:diagAction', event => {
      const detail = event.detail || {};
      if (reducedMotion()) return;
      const pins = [...document.querySelectorAll('#diagBlueprint .diag-pin')];
      const activePins = pins.filter(p => p.classList.contains('active'));
      const target = pins.find(p => p.matches(':hover, :focus')) || activePins[activePins.length - 1];
      if (target) {
        moveFocusToPin(target);
        target.classList.remove('just-picked');
        void target.offsetWidth;
        target.classList.add('just-picked');
      } else if (focusRing && !detail.active) {
        focusRing.classList.remove('visible');
      }
    });

    return { triggerScan };
  }

  /* ------------------------------------------------------------------------
     5. Дождь canvas + брызги при смыве пены + 3-кадровый комикс
     ------------------------------------------------------------------------ */
  function startSlantedRain(canvas, count, speedMul) {
    if (!canvas || reducedMotion()) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let drops = [];
    let rafId = 0;
    let visible = false;
    let lastTs = 0;

    function resize() {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.round(rect.width * dpr));
      canvas.height = Math.max(1, Math.round(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drops = Array.from({ length: count }, () => ({
        x: Math.random() * rect.width,
        y: Math.random() * rect.height,
        len: 12 + Math.random() * 18,
        speed: (320 + Math.random() * 220) * speedMul,
        alpha: 0.25 + Math.random() * 0.42
      }));
    }

    function tick(ts) {
      if (!visible) {
        rafId = 0;
        return;
      }
      if (ts - lastTs < 30) {
        rafId = requestAnimationFrame(tick);
        return;
      }
      const dt = Math.min(0.05, (ts - (lastTs || ts)) / 1000);
      lastTs = ts;

      const w = canvas.clientWidth || 300;
      const h = canvas.clientHeight || 400;
      if (!drops.length) resize();
      ctx.clearRect(0, 0, w, h);
      ctx.lineWidth = 1.3;
      ctx.lineCap = 'round';

      for (let i = 0; i < drops.length; i += 1) {
        const d = drops[i];
        d.x -= d.speed * 0.22 * dt;
        d.y += d.speed * dt;
        if (d.y > h + 20 || d.x < -20) {
          d.x = Math.random() * (w + 60);
          d.y = -20;
        }
        ctx.strokeStyle = `rgba(224, 242, 248, ${d.alpha.toFixed(2)})`;
        ctx.beginPath();
        ctx.moveTo(d.x, d.y);
        ctx.lineTo(d.x - d.len * 0.22, d.y + d.len);
        ctx.stroke();
      }
      rafId = requestAnimationFrame(tick);
    }

    resize();
    window.addEventListener('resize', resize, { passive: true });

    if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver(
        entries => {
          visible = Boolean(entries[0]?.isIntersecting);
          if (visible) {
            resize();
            if (!rafId) {
              lastTs = 0;
              rafId = requestAnimationFrame(tick);
            }
          }
        },
        { threshold: 0.05 }
      );
      io.observe(canvas);
    } else {
      visible = true;
      rafId = requestAnimationFrame(tick);
    }
  }

  function createSprayEmitter(canvas) {
    if (!canvas || reducedMotion()) return () => {};
    const ctx = canvas.getContext('2d');
    if (!ctx) return () => {};

    const particles = [];
    let rafId = 0;
    let lastTs = 0;

    function syncSize() {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetW = Math.round(rect.width * dpr);
      const targetH = Math.round(rect.height * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function loop(ts) {
      const dt = Math.min(0.04, (ts - (lastTs || ts)) / 1000);
      lastTs = ts;
      const w = canvas.clientWidth || 300;
      const h = canvas.clientHeight || 400;
      ctx.clearRect(0, 0, w, h);

      for (let i = particles.length - 1; i >= 0; i -= 1) {
        const p = particles[i];
        p.life -= dt;
        if (p.life <= 0) {
          particles.splice(i, 1);
          continue;
        }
        p.vy += 420 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        const alpha = Math.max(0, p.life / p.maxLife);
        ctx.fillStyle = p.dark
          ? `rgba(17, 19, 23, ${(alpha * 0.45).toFixed(2)})`
          : `rgba(255, 255, 255, ${(alpha * 0.92).toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }

      if (particles.length) {
        rafId = requestAnimationFrame(loop);
      } else {
        rafId = 0;
      }
    }

    return function emit(pct, clientYRatio) {
      syncSize();
      const w = canvas.clientWidth || 300;
      const h = canvas.clientHeight || 400;
      const originX = (pct / 100) * w;
      const originY = typeof clientYRatio === 'number' ? clientYRatio * h : h * (0.25 + Math.random() * 0.5);

      for (let i = 0; i < 5; i += 1) {
        if (particles.length > 90) break;
        const life = 0.25 + Math.random() * 0.2;
        particles.push({
          x: originX + (Math.random() - 0.5) * 6,
          y: originY + (Math.random() - 0.5) * 32,
          vx: (Math.random() - 0.2) * 140,
          vy: -60 - Math.random() * 120,
          r: 1.8 + Math.random() * 2.6,
          life,
          maxLife: life,
          dark: i === 4
        });
      }

      if (!rafId) {
        lastTs = 0;
        rafId = requestAnimationFrame(loop);
      }
    };
  }

  function initComicSpread() {
    const panels = [...document.querySelectorAll('#mangaStrip .comic-panel')];
    const panel3Art = document.querySelector('#comicPanel3 .comic-panel-art');
    let shinePlayedOnce = false;

    function playShine() {
      if (!panel3Art || reducedMotion()) return;
      panel3Art.classList.remove('is-shining');
      void panel3Art.offsetWidth;
      panel3Art.classList.add('is-shining');
    }

    if (panels.length) {
      if ('IntersectionObserver' in window && !reducedMotion()) {
        const io = new IntersectionObserver(
          entries => {
            entries.forEach(entry => {
              if (!entry.isIntersecting) return;
              entry.target.classList.add('is-in');
              if (entry.target.id === 'comicPanel3' && !shinePlayedOnce) {
                shinePlayedOnce = true;
                setTimeout(playShine, 260);
              }
              io.unobserve(entry.target);
            });
          },
          { threshold: 0.2 }
        );
        panels.forEach(p => io.observe(p));
      } else {
        panels.forEach(p => p.classList.add('is-in'));
      }
    }

    startSlantedRain(document.getElementById('comicRainCanvas'), 38, 1);

    const washArt = document.getElementById('comicWashArt');
    const washRange = document.getElementById('comicWashRange');
    const washAutoBtn = document.getElementById('comicWashAutoBtn');
    const emitSpray = createSprayEmitter(document.getElementById('comicSprayCanvas'));
    if (!washArt || !washRange) return { playShine };

    let washPct = Number(washRange.value || 18);
    let washAnimId = 0;
    let dragging = false;
    let shineNotified = false;

    function setWash(val, activeWash, yRatio) {
      const prev = washPct;
      washPct = Math.max(0, Math.min(100, Math.round(val)));
      washRange.value = String(washPct);
      washArt.style.setProperty('--wash', `${washPct}%`);
      washArt.classList.toggle('is-washing', Boolean(activeWash));
      if (activeWash && Math.abs(washPct - prev) >= 1) {
        emitSpray(washPct, yRatio);
      }
      if (washPct >= 80 && !shineNotified) {
        shineNotified = true;
        playShine();
      } else if (washPct < 55) {
        shineNotified = false;
      }
    }

    function scrubFromPointer(clientX, clientY) {
      const rect = washArt.getBoundingClientRect();
      if (!rect.width) return;
      const yRatio = rect.height ? Math.max(0.08, Math.min(0.92, (clientY - rect.top) / rect.height)) : 0.5;
      setWash(((clientX - rect.left) / rect.width) * 100, true, yRatio);
    }

    washArt.addEventListener('pointerdown', event => {
      if (!event.isPrimary || (event.pointerType === 'mouse' && event.button !== 0)) return;
      cancelAnimationFrame(washAnimId);
      dragging = true;
      washArt.setPointerCapture(event.pointerId);
      scrubFromPointer(event.clientX, event.clientY);
    });
    washArt.addEventListener('pointermove', event => {
      if (!dragging) return;
      scrubFromPointer(event.clientX, event.clientY);
    });
    const endDrag = () => {
      if (!dragging) return;
      dragging = false;
      washArt.classList.remove('is-washing');
    };
    washArt.addEventListener('pointerup', endDrag);
    washArt.addEventListener('pointercancel', endDrag);

    washRange.addEventListener('input', () => {
      cancelAnimationFrame(washAnimId);
      setWash(Number(washRange.value), true);
      clearTimeout(washRange._t);
      washRange._t = setTimeout(() => washArt.classList.remove('is-washing'), 320);
    });

    if (washAutoBtn) {
      washAutoBtn.addEventListener('click', () => {
        cancelAnimationFrame(washAnimId);
        const startVal = washPct >= 95 ? 0 : washPct;
        const targetVal = 100;
        if (reducedMotion()) {
          setWash(targetVal, false);
          return;
        }
        const startTs = performance.now();
        const duration = 900;
        const step = now => {
          const t = Math.min(1, (now - startTs) / duration);
          const eased = 1 - Math.pow(1 - t, 3);
          setWash(startVal + (targetVal - startVal) * eased, t < 0.96);
          if (t < 1) {
            washAnimId = requestAnimationFrame(step);
          } else {
            washArt.classList.remove('is-washing');
          }
        };
        washAnimId = requestAnimationFrame(step);
      });
    }

    setWash(washPct, false);
    return { playShine };
  }

  /* ------------------------------------------------------------------------
     6. 4 живые сцены «Ритуала ухода» + авто-тур и печать «ПРИНЯТО»
     ------------------------------------------------------------------------ */
  function initRitualDirector() {
    const list = document.getElementById('ritualList');
    const visual = document.getElementById('ritualVisual');
    const stamp = document.getElementById('ritualSfxStamp');
    const indexEl = document.getElementById('ritualStageIndex');
    const bubble = document.getElementById('ritualComicBubble');
    const bubbleText = document.getElementById('ritualComicText');
    const approved = document.getElementById('ritualApprovedStamp');
    const tourBtn = document.getElementById('ritualTourBtn');
    if (!list || !visual || !stamp || !bubble) return { stopTour: () => {} };

    const stages = [
      {
        index: '01 / 04',
        sfx: '01 · ОСМОТР',
        quote: '«Сразу покажем, где битум или свежие сколы — без сюрпризов на выдаче.»'
      },
      {
        index: '02 / 04',
        sfx: '02 · ПЕНА',
        quote: '«Ждём 2–3 минуты, пока пена поднимет дорожный налёт, и сбиваем высоким давлением.»'
      },
      {
        index: '03 / 04',
        sfx: '03 · КИСТИ И ГУБКА',
        quote: '«Для белых дисков и эмблем — отдельная мягкая кисть и щадящий состав без кислоты.»'
      },
      {
        index: '04 / 04',
        sfx: '04 · ВЫДАЧА',
        quote: '«Проходим зеркала и уплотнители воздухом — зимой двери и замки не прихватит.»'
      }
    ];

    function applyStageUI(idx) {
      const item = stages[idx] || stages[0];
      visual.dataset.activeStage = String(idx);
      stamp.textContent = item.sfx;
      if (indexEl) indexEl.textContent = item.index;
      if (bubbleText) bubbleText.textContent = item.quote;

      if (!reducedMotion()) {
        stamp.classList.remove('pop');
        bubble.classList.remove('pop');
        void stamp.offsetWidth;
        stamp.classList.add('pop');
        bubble.classList.add('pop');

        if (idx === 3) {
          if (approved) {
            approved.style.animation = 'none';
            void approved.offsetWidth;
            approved.style.animation = '';
          }
          visual.classList.remove('is-shaking');
          void visual.offsetWidth;
          visual.classList.add('is-shaking');
          setTimeout(() => visual.classList.remove('is-shaking'), 180);
        }
      }
    }

    let tourTimer = 0;
    function stopTour() {
      if (tourTimer) {
        clearInterval(tourTimer);
        tourTimer = 0;
      }
      if (tourBtn) {
        tourBtn.classList.remove('playing');
        tourBtn.textContent = '▶ Показать по шагам';
      }
    }

    list.addEventListener('click', event => {
      const btn = event.target.closest('button[data-stage]');
      if (!btn) return;
      if (event.isTrusted) stopTour();
      applyStageUI(Number(btn.dataset.stage || 0));
    });

    if (tourBtn) {
      tourBtn.addEventListener('click', () => {
        if (tourTimer) {
          stopTour();
          return;
        }
        let step = 0;
        const buttons = [...list.querySelectorAll('button[data-stage]')];
        const triggerStep = idx => {
          const btn = buttons[idx];
          if (btn) btn.click();
          else applyStageUI(idx);
        };
        tourBtn.classList.add('playing');
        tourBtn.textContent = '⏹ Пауза';
        triggerStep(step);
        tourTimer = setInterval(() => {
          step += 1;
          if (step >= stages.length) {
            stopTour();
            return;
          }
          triggerStep(step);
        }, 2100);
      });
    }

    if (!reducedMotion()) {
      visual.addEventListener('pointermove', event => {
        if (visual.dataset.activeStage !== '0') return;
        const rect = visual.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        const x = ((event.clientX - rect.left) / rect.width) * 100;
        const y = ((event.clientY - rect.top) / rect.height) * 100;
        visual.style.setProperty('--lx', `${Math.max(8, Math.min(92, x)).toFixed(1)}%`);
        visual.style.setProperty('--ly', `${Math.max(8, Math.min(92, y)).toFixed(1)}%`);
      });
    }

    return { stopTour };
  }

  /* ------------------------------------------------------------------------
     7. Интерактивный штамп на клубной карте
     ------------------------------------------------------------------------ */
  function initLoyaltyInteractiveDemo() {
    const card = document.getElementById('punchCard');
    const hint = document.getElementById('loyaltyDemoHint');
    if (!card || typeof window.renderPunchCard !== 'function') return;

    let demoCount = 0;

    function updateHint(count) {
      if (!hint) return;
      if (count <= 0) {
        hint.textContent = 'Нажмите на ячейки — проверьте, как копятся отметки.';
      } else if (count < 6) {
        hint.textContent = `Отметок: ${count} из 12 — до скидки 50% осталось ${6 - count}.`;
      } else if (count === 6) {
        hint.textContent = 'Отметок: 6 из 12 — на эту мойку действует скидка 50%.';
      } else if (count < 12) {
        hint.textContent = `Отметок: ${count} из 12 — до бесплатной мойки осталось ${12 - count}.`;
      } else {
        hint.textContent = 'Отметок: 12 из 12 — эта мойка бесплатно, дальше карта начинается заново.';
      }
    }

    card.addEventListener('click', event => {
      if (card.dataset.realAuth === '1') return;
      const slot = event.target.closest('.punch-slot');
      if (!slot) return;
      const allSlots = [...card.querySelectorAll('.punch-slot')];
      const clickedIndex = allSlots.indexOf(slot) + 1;
      if (clickedIndex < 1) return;

      const nextCount = clickedIndex === demoCount ? 0 : clickedIndex;
      demoCount = nextCount;
      window.renderPunchCard('punchCard', demoCount);
      updateHint(demoCount);

      if (demoCount > 0 && !reducedMotion()) {
        const updatedSlots = [...card.querySelectorAll('.punch-slot')];
        for (let i = 0; i < demoCount; i += 1) {
          const node = updatedSlots[i];
          if (node) node.classList.add('stamp-pop');
        }
      }
    });
  }

  /* ------------------------------------------------------------------------
     8. Ночной дождь в финале
     ------------------------------------------------------------------------ */
  function initFinaleAtmosphere() {
    startSlantedRain(document.getElementById('finaleRainCanvas'), 32, 0.85);
  }

  function boot() {
    const heroApi = initHeroComicStage();
    initWeatherSpeechBubble();
    const diagApi = initDiagXRayEffects();
    const spreadApi = initComicSpread();
    const ritualApi = initRitualDirector();
    initLoyaltyInteractiveDemo();
    initFinaleAtmosphere();

    initComicBookMode({
      onSpreadEnter(idx) {
        if (idx !== 5) ritualApi.stopTour();
        if (idx === 0) setTimeout(() => heroApi.triggerHeadlightFlash(false), 180);
        if (idx === 1) setTimeout(() => diagApi.triggerScan(), 220);
        if (idx === 2) setTimeout(() => spreadApi.playShine(), 280);
      },
      onScrollModeSync() {
        ritualApi.stopTour();
      }
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }
})();
