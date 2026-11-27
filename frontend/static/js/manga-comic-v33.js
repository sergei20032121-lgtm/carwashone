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
      seen = sessionStorage.getItem('carwash1_manga_v34_seen') === '1';
    } catch (_) {}

    if (seen || reducedMotion()) return;

    try {
      sessionStorage.setItem('carwash1_manga_v34_seen', '1');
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

  function boot() {
    initMangaOpeningShutter();
    initWeatherSpeechBubble();
    initRitualComicDirector();
    initDiagAndActionSfx();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }
})();
