/* ==========================================================================
   CarWashOne — Manga / Anime Interactive Engine (v33)
   Шторка эпизода v33, живые манга-облачка по погоде, звуковые SFX-вспышки
   при тапе по зонам Mark II и режиссура этапов «Ритуала ухода».
   ========================================================================== */
(function () {
  'use strict';

  const reducedMotion = () =>
    window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function initMangaOpeningShutter() {
    const curtain = document.getElementById('atelierCurtain');
    if (!curtain) return;

    let seen = false;
    try {
      seen = sessionStorage.getItem('carwash1_manga_v36_seen') === '1';
    } catch (_) {}

    if (seen || reducedMotion()) return;

    try {
      sessionStorage.setItem('carwash1_manga_v36_seen', '1');
    } catch (_) {}

    // Перезапускаем шторку один раз для новой сессии комикс-версии
    curtain.classList.remove('open');
    curtain.style.display = 'grid';

    requestAnimationFrame(() => {
      setTimeout(() => {
        curtain.classList.add('open');
        setTimeout(() => {
          curtain.style.display = 'none';
        }, 920);
      }, 240);
    });
  }

  let lastSfxAt = 0;
  function spawnMangaSfx(x, y, text) {
    if (reducedMotion()) return;
    if (typeof x !== 'number' || typeof y !== 'number') return;
    const now = Date.now();
    if (now - lastSfxAt < 180) return;
    lastSfxAt = now;

    const pool = ['ピカッ!', 'シュワッ!', 'バシッ!', 'ドン!', 'キュッ!'];
    const label = text || pool[Math.floor(Math.random() * pool.length)];

    const node = document.createElement('span');
    node.className = 'manga-click-sfx';
    node.textContent = label;
    node.style.left = `${Math.round(x)}px`;
    node.style.top = `${Math.round(y)}px`;
    document.body.appendChild(node);

    setTimeout(() => node.remove(), 650);
  }

  function initWeatherSpeechBubble() {
    const quoteEl = document.getElementById('mangaHeroQuote');
    if (!quoteEl) return;

    window.addEventListener('carwash:weatherLoaded', event => {
      const data = event.detail || {};
      const idx = Number(data.clean_index || 6);
      const icon = String(data.icon || '');
      const night = Boolean(data.is_night);

      if (icon === 'rain' || idx <= 4) {
        quoteEl.textContent = '«На дорогах слякоть? Освежим кузов с воском или закроем стёкла антидождём — грязь не прилипнет!»';
      } else if (icon === 'snow' || icon === 'frost') {
        quoteEl.textContent = '«Мороз и реагенты кусают пороги? Тёплый бокс на Магистральной смоет соль без единой царапины!»';
      } else if (night) {
        quoteEl.textContent = '«Вечерний прохват по Закамску начинается с чистого кузова и белых Shogun!»';
      } else if (idx >= 8) {
        quoteEl.textContent = '«Погода шепчет: сегодня блеск продержится надолго — идеальный день заехать в бокс!»';
      } else {
        quoteEl.textContent = '«Грязь Закамска? Не сегодня. Выкатишься из бокса как с обложки!»';
      }
    });
  }

  let cutInTimer = null;
  function triggerMangaCutIn(tag, text) {
    if (reducedMotion()) return;
    const el = document.getElementById('mangaCutIn');
    const tagEl = document.getElementById('mangaCutInTag');
    const txtEl = document.getElementById('mangaCutInText');
    if (!el || !tagEl || !txtEl) return;

    tagEl.textContent = tag || 'БОКС №1';
    txtEl.textContent = text || 'ДЕТЕЙЛИНГ';
    el.classList.add('show');
    clearTimeout(cutInTimer);
    cutInTimer = setTimeout(() => el.classList.remove('show'), 1150);
  }

  function initRitualComicDirector() {
    const list = document.getElementById('ritualList');
    const stamp = document.getElementById('ritualSfxStamp');
    const bubble = document.getElementById('ritualComicBubble');
    const bubbleText = document.getElementById('ritualComicText');
    if (!list || !stamp || !bubble) return;

    const stages = [
      {
        sfx: '視認!',
        cutin: 'ЭТАП 01 · ОСМОТР',
        quote: '«Сначала смотрим кузов под светом — лишнего не навяжем!»'
      },
      {
        sfx: 'シュワッ!',
        cutin: 'ЭТАП 02 · ПЕНА',
        quote: '«Густая пена сбивает песок и реагенты ещё до первого касания!»'
      },
      {
        sfx: 'ピカッ!',
        cutin: 'ЭТАП 03 · РУЧНАЯ МОЙКА',
        quote: '«Каждая спица дисков, арки и проёмы — всё доводим вручную!»'
      },
      {
        sfx: '完了!',
        cutin: 'ЭТАП 04 · КОНТРОЛЬ',
        quote: '«Контроль при жёстком свете. Можно смело лететь в ночь!»'
      }
    ];

    list.addEventListener('click', event => {
      const btn = event.target.closest('button[data-stage]');
      if (!btn) return;
      const idx = Number(btn.dataset.stage || 0);
      const item = stages[idx] || stages[0];

      stamp.textContent = item.sfx;
      if (bubbleText) bubbleText.textContent = item.quote;
      else bubble.textContent = item.quote;
      triggerMangaCutIn('РИТУАЛ', item.cutin);

      if (!reducedMotion()) {
        stamp.classList.remove('pop');
        bubble.classList.remove('pop');
        void stamp.offsetWidth;
        stamp.classList.add('pop');
        bubble.classList.add('pop');
      }

      const rect = btn.getBoundingClientRect();
      spawnMangaSfx(rect.right - 20, rect.top + 8, item.sfx);
    });
  }

  function initDiagAndActionSfx() {
    document.getElementById('diagViewExterior')?.addEventListener('click', () => {
      triggerMangaCutIn('ДИАГНОСТИКА', 'КУЗОВ JZX90');
    });
    document.getElementById('diagViewInterior')?.addEventListener('click', () => {
      triggerMangaCutIn('ДИАГНОСТИКА', 'САЛОН JZX90');
    });

    window.addEventListener('carwash:diagAction', event => {
      const d = event.detail || {};
      const map = {
        wheels: 'ピカッ!',
        bitum: 'シュワッ!',
        scratches: 'キュッ!',
        ceramic: 'キラン!',
        stains: 'シュワッ!',
        odor: 'フワッ!',
        noise: 'ドン!'
      };
      if (typeof d.x === 'number' && typeof d.y === 'number') {
        spawnMangaSfx(d.x, d.y, d.active ? (map[d.id] || 'バシッ!') : 'オフ');
      }
    });

    document.addEventListener('click', event => {
      const target = event.target.closest('#diagBookBtn, #goalBook, .service-book-btn');
      if (!target) return;
      spawnMangaSfx(event.clientX, event.clientY, 'ドン!');
      triggerMangaCutIn('ЗАКАЗ-НАРЯД', 'ЗАПИСЬ В БОКС №1');
    });
  }

  function initHeroEasterEggs() {
    const hotspot = document.getElementById('heroCarHotspot');
    const quipBtn = document.getElementById('heroQuipBtn');
    const gleam = document.getElementById('heroGleamFlash');
    const quoteEl = document.getElementById('mangaHeroQuote');
    const sfxBadge = document.querySelector('.hero-sfx');
    if (!hotspot && !quipBtn) return;

    const quips = [
      '«Грязь Закамска? Не сегодня. Выкатишься из бокса как с обложки!»',
      '«Тот самый кирпичный бокс на Магистральной 90/1 — за жёлтыми воротами ждём с 09:00.»',
      '«Белые 6-спицевые Shogun очистим без кислоты — даже тормозная пыль сдаётся!»',
      '«Машина с характером достойна ручной кисточки на решётке, шильдах и арках.»',
      '«На трассе слякоть? Положим твёрдый воск и антидождь — вода сама сбежит с лобового!»',
      '«6-й ананас даёт −50%, а 12-й — мойку бесплатно. Залетай в Клуб 159!»'
    ];
    const sfxPool = ['ピカッ!', 'КЛАК! · ゴゴゴ', 'シュワッ!', 'ドン!'];
    let idx = 0;

    const triggerEgg = event => {
      idx = (idx + 1) % quips.length;
      if (quoteEl) quoteEl.textContent = quips[idx];
      if (sfxBadge) sfxBadge.textContent = sfxPool[idx % sfxPool.length];
      if (gleam && !reducedMotion()) {
        gleam.classList.remove('flashing');
        void gleam.offsetWidth;
        gleam.classList.add('flashing');
      }
      const rect = event?.currentTarget?.getBoundingClientRect?.();
      const sx = event?.clientX || (rect ? rect.left + rect.width * 0.5 : window.innerWidth * 0.65);
      const sy = event?.clientY || (rect ? rect.top + rect.height * 0.4 : 240);
      spawnMangaSfx(sx, sy, 'ピカッ!');
    };

    hotspot?.addEventListener('click', triggerEgg);
    quipBtn?.addEventListener('click', triggerEgg);
  }

  function initMangaWashInteractive() {
    const frame = document.getElementById('mangaWashFrame');
    const range = document.getElementById('mangaWashRange');
    const pctEl = document.getElementById('mangaWashPct');
    const sfxEl = document.getElementById('mangaWashSfx');
    const autoBtn = document.getElementById('mangaWashAutoBtn');
    if (!frame || !range) return;

    let animFrame = 0;
    let cleanCutInFired = false;

    const applyValue = raw => {
      const val = Math.max(0, Math.min(100, Math.round(Number(raw) || 0)));
      range.value = String(val);
      frame.style.setProperty('--wash-p', `${val}%`);
      const isClean = val >= 96;
      frame.classList.toggle('is-clean', isClean);

      if (pctEl) {
        pctEl.textContent = isClean ? 'ЧИСТОТА: 100% · БЛЕСК!' : `ЧИСТОТА: ${val}%`;
      }
      if (sfxEl) {
        sfxEl.textContent = isClean ? 'ピカッ!' : (val >= 55 ? 'シュワッ!' : 'Ш-Ш-Ш!');
      }
      if (autoBtn) {
        autoBtn.textContent = isClean ? 'Испачкать снова ↺' : 'Смыть одним движением →';
      }
      if (isClean && !cleanCutInFired) {
        cleanCutInFired = true;
        triggerMangaCutIn('СМЫВ', 'ЗЕРКАЛЬНЫЙ БЛЕСК!');
      } else if (!isClean && val < 85) {
        cleanCutInFired = false;
      }
    };

    const animateTo = target => {
      cancelAnimationFrame(animFrame);
      const start = Number(range.value || 0);
      if (reducedMotion() || Math.abs(target - start) < 1) {
        applyValue(target);
        return;
      }
      const duration = target > start ? 850 : 420;
      const t0 = performance.now();
      const tick = now => {
        const p = Math.min(1, (now - t0) / duration);
        const eased = 1 - Math.pow(1 - p, 3);
        applyValue(start + (target - start) * eased);
        if (p < 1) {
          animFrame = requestAnimationFrame(tick);
        }
      };
      animFrame = requestAnimationFrame(tick);
    };

    let wipeTimer = 0;
    range.addEventListener('input', () => {
      cancelAnimationFrame(animFrame);
      frame.classList.add('wiping');
      clearTimeout(wipeTimer);
      wipeTimer = setTimeout(() => frame.classList.remove('wiping'), 260);
      applyValue(range.value);
    });
    range.addEventListener('pointerup', () => frame.classList.remove('wiping'));
    range.addEventListener('change', () => frame.classList.remove('wiping'));

    autoBtn?.addEventListener('click', event => {
      const current = Number(range.value || 0);
      const next = current >= 96 ? 18 : 100;
      const rect = autoBtn.getBoundingClientRect();
      spawnMangaSfx(
        event.clientX || rect.left + rect.width / 2,
        event.clientY || rect.top,
        next === 100 ? 'シュワッ!' : 'ゴゴゴ!'
      );
      animateTo(next);
    });

    applyValue(range.value || 18);
  }

  function initMangaPanelSequencer() {
    const targets = document.querySelectorAll(
      '.manga-narrator, .diag-stage, .diag-recipe, .manga-wash-card, .manga-strip-card, .strip-caption-box, .ba-slider, .holo-card, .finale-grid'
    );
    if (!targets.length) return;

    if (reducedMotion() || !('IntersectionObserver' in window)) {
      targets.forEach(el => el.classList.add('manga-shown'));
      return;
    }

    targets.forEach((el, idx) => {
      const rect = el.getBoundingClientRect();
      if (rect.top < window.innerHeight * 0.92) {
        el.classList.add('manga-shown');
      } else {
        el.classList.add('manga-seq');
        el.style.setProperty('--seq-d', `${(idx % 3) * 75}ms`);
      }
    });

    const io = new IntersectionObserver(
      entries => {
        entries.forEach(entry => {
          if (entry.isIntersecting) {
            entry.target.classList.add('manga-shown');
            io.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.08, rootMargin: '0px 0px -24px 0px' }
    );
    document.querySelectorAll('.manga-seq:not(.manga-shown)').forEach(el => io.observe(el));
  }

  function initBeforeAfterSfx() {
    document.querySelectorAll('[data-ba-slider]').forEach(slider => {
      let wipeTimer = null;
      const activate = () => {
        slider.classList.add('wiping');
        clearTimeout(wipeTimer);
        wipeTimer = setTimeout(() => slider.classList.remove('wiping'), 260);
      };
      slider.addEventListener('pointerdown', activate);
      slider.addEventListener('pointermove', event => {
        if (event.buttons > 0 || event.pointerType === 'touch') activate();
      });
    });
  }

  function boot() {
    initMangaOpeningShutter();
    initWeatherSpeechBubble();
    initHeroEasterEggs();
    initMangaWashInteractive();
    initRitualComicDirector();
    initDiagAndActionSfx();
    initMangaPanelSequencer();
    initBeforeAfterSfx();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }
})();
