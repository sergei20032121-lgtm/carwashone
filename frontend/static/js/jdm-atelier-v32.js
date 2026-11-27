/* ==========================================================================
   CarWashOne — JDM Atelier v32 Choreography Engine
   Шторка входа в бокс, прогресс прокрутки, параллакс Hero, скролл-навигация
   по японским главам и переключение сцен «Ритуала ухода».
   ========================================================================== */
(function () {
  'use strict';

  const isReducedMotion = () =>
    window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function initOpeningShutter() {
    const curtain = document.getElementById('atelierCurtain');
    if (!curtain) return;

    let seen = false;
    try {
      seen = sessionStorage.getItem('carwash1_atelier_seen') === '1';
    } catch (_) {}

    if (seen || isReducedMotion()) {
      curtain.style.display = 'none';
      return;
    }

    try {
      sessionStorage.setItem('carwash1_atelier_seen', '1');
    } catch (_) {}

    requestAnimationFrame(() => {
      setTimeout(() => {
        curtain.classList.add('open');
        setTimeout(() => {
          curtain.style.display = 'none';
        }, 900);
      }, 180);
    });
  }

  function initScrollChoreography() {
    const rootStyle = document.documentElement.style;
    const desktopMq = window.matchMedia('(min-width: 981px)');
    let ticking = false;

    const updateOnScroll = () => {
      ticking = false;
      const doc = document.documentElement;
      const maxScroll = Math.max(1, doc.scrollHeight - window.innerHeight);
      const progress = Math.max(0, Math.min(1, window.scrollY / maxScroll));
      rootStyle.setProperty('--scroll-p', progress.toFixed(4));

      if (!isReducedMotion() && desktopMq.matches) {
        const heroOffset = Math.min(52, Math.round(window.scrollY * 0.11));
        rootStyle.setProperty('--hero-y', `${heroOffset}px`);
      } else {
        rootStyle.setProperty('--hero-y', '0px');
      }
    };

    window.addEventListener(
      'scroll',
      () => {
        if (!ticking) {
          ticking = true;
          requestAnimationFrame(updateOnScroll);
        }
      },
      { passive: true }
    );
    updateOnScroll();

    // Подсветка разделителей глав и финала при появлении в кадре
    const revealTargets = document.querySelectorAll('.jp-divider, .finale-mark');
    if (revealTargets.length) {
      if ('IntersectionObserver' in window) {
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
      } else {
        revealTargets.forEach(el => el.classList.add('jp-in-view'));
      }
    }

    // Активный маркер в вертикальном рельсе глав
    const rail = document.getElementById('jpChapterRail');
    if (rail && 'IntersectionObserver' in window) {
      const links = [...rail.querySelectorAll('a[data-chapter]')];
      const chapterIds = links.map(a => a.dataset.chapter);
      const setActiveChapter = id => {
        links.forEach(a => a.classList.toggle('active', a.dataset.chapter === id));
      };
      const sectionObserver = new IntersectionObserver(
        entries => {
          const visible = entries
            .filter(e => e.isIntersecting)
            .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
          if (visible && visible.target && visible.target.id) {
            setActiveChapter(visible.target.id);
          }
        },
        { rootMargin: '-32% 0px -48% 0px', threshold: [0.05, 0.25, 0.5] }
      );
      chapterIds.forEach(id => {
        const el = document.getElementById(id);
        if (el) sectionObserver.observe(el);
      });
    }
  }

  function initRitualStageCinema() {
    const list = document.getElementById('ritualList');
    const visual = document.getElementById('ritualVisual');
    const kanjiEl = document.getElementById('ritualKanji');
    const stageBox = visual?.querySelector('.ritual-stage');
    if (!list || !visual) return;

    const kanjiStages = ['零壱', '零弐', '零参', '零肆'];

    list.addEventListener('click', event => {
      const btn = event.target.closest('button[data-stage]');
      if (!btn) return;
      const idx = Number(btn.dataset.stage || 0);
      visual.dataset.activeStage = String(idx);
      if (kanjiEl && kanjiStages[idx]) kanjiEl.textContent = kanjiStages[idx];
      if (stageBox && !isReducedMotion()) {
        stageBox.classList.add('is-switching');
        clearTimeout(stageBox._swTimer);
        stageBox._swTimer = setTimeout(() => stageBox.classList.remove('is-switching'), 160);
      }
    });
  }

  function boot() {
    initOpeningShutter();
    initScrollChoreography();
    initRitualStageCinema();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }
})();
