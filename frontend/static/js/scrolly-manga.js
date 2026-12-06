/* ==========================================================================
   CarWashOne Variant 2 — 3D Gates + Physics Kärcher & Foam + 2.5D Engine
   ZERO Audio · Clean 60fps Canvas & Scroll Physics
   ========================================================================== */
(function () {
  'use strict';

  const reducedMotion = () =>
    window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ------------------------------------------------------------------------
     АКТ I: 3D Жёлтые ворота + физика дождя и тёплого бокса на Canvas
     ------------------------------------------------------------------------ */
  function initGatesAct() {
    const track = document.getElementById('actGates');
    const stage = document.getElementById('gateStage');
    const fxCanvas = document.getElementById('gateFxCanvas');
    const sfxEl = document.getElementById('gateSfx');
    const angleEl = document.getElementById('gateAngleLabel');
    const stateEl = document.getElementById('gateStateLabel');
    const fillEl = document.getElementById('gateHudFill');
    const cueEl = document.getElementById('gateScrollCue');
    const autoOpenBtn = document.getElementById('gateAutoOpenBtn');
    const topProgress = document.getElementById('scTopProgress');
    const navLinks = [...document.querySelectorAll('#scrollyNav a[data-act]')];

    if (!track || !stage) return;

    let gateOpen = 0;
    let rainDrops = [];
    let motes = [];
    let gateVisible = true;
    let gateRaf = 0;
    const fxCtx = fxCanvas ? fxCanvas.getContext('2d') : null;

    const resizeFx = () => {
      if (!fxCanvas) return;
      const w = fxCanvas.clientWidth || window.innerWidth;
      const h = fxCanvas.clientHeight || window.innerHeight;
      if (fxCanvas.width !== w || fxCanvas.height !== h) {
        fxCanvas.width = w;
        fxCanvas.height = h;
      }
      if (!rainDrops.length) {
        rainDrops = Array.from({ length: 65 }, () => ({
          x: Math.random() * w,
          y: Math.random() * h,
          len: 16 + Math.random() * 24,
          speed: 9 + Math.random() * 7,
        }));
      }
      if (!motes.length) {
        motes = Array.from({ length: 28 }, () => ({
          x: Math.random() * w,
          y: Math.random() * h,
          r: 1.5 + Math.random() * 2.5,
          vx: (Math.random() - 0.5) * 0.4,
          vy: -0.35 - Math.random() * 0.4,
        }));
      }
    };

    const drawGateFx = () => {
      gateRaf = 0;
      if (!fxCtx || !fxCanvas || !gateVisible || document.hidden) return;
      const w = fxCanvas.width;
      const h = fxCanvas.height;
      if (!w || !h) return;
      fxCtx.clearRect(0, 0, w, h);

      // Косой дождь идёт НА УЛИЦЕ перед фасадом и полностью стихает до въезда в тёплый бокс
      const rainAlpha = Math.max(0, 1 - gateOpen * 1.85);
      if (rainAlpha > 0.02) {
        fxCtx.strokeStyle = `rgba(198, 240, 255, ${(0.36 * rainAlpha).toFixed(2)})`;
        fxCtx.lineWidth = 1.4;
        fxCtx.beginPath();
        for (const d of rainDrops) {
          fxCtx.moveTo(d.x, d.y);
          fxCtx.lineTo(d.x - d.len * 0.32, d.y + d.len);
          if (!reducedMotion()) {
            d.x -= d.speed * 0.32;
            d.y += d.speed;
            if (d.y > h + 24 || d.x < -30) {
              d.x = Math.random() * (w + 80);
              d.y = -24;
            }
          }
        }
        fxCtx.stroke();
      }

      // Тёплые пылинки света в боксе проявляются уже при въезде внутрь
      const moteAlpha = Math.max(0, (gateOpen - 0.35) / 0.65);
      if (moteAlpha > 0.02) {
        fxCtx.fillStyle = `rgba(246, 201, 69, ${(0.45 * moteAlpha).toFixed(2)})`;
        for (const m of motes) {
          fxCtx.beginPath();
          fxCtx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
          fxCtx.fill();
          if (!reducedMotion()) {
            m.x += m.vx;
            m.y += m.vy;
            if (m.y < -10) m.y = h + 10;
            if (m.x < 0) m.x = w;
            if (m.x > w) m.x = 0;
          }
        }
      }
      if (!reducedMotion() && gateVisible && !document.hidden) {
        gateRaf = requestAnimationFrame(drawGateFx);
      }
    };

    const startGateFx = () => {
      if (!fxCtx || reducedMotion() || document.hidden || !gateVisible || gateRaf) return;
      resizeFx();
      gateRaf = requestAnimationFrame(drawGateFx);
    };

    const stopGateFx = () => {
      if (gateRaf) {
        cancelAnimationFrame(gateRaf);
        gateRaf = 0;
      }
    };

    const updateScroll = () => {
      const docMax = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      const docP = Math.max(0, Math.min(1, window.scrollY / docMax));
      if (topProgress) topProgress.style.width = `${(docP * 100).toFixed(1)}%`;

      const rect = track.getBoundingClientRect();
      const range = Math.max(1, track.offsetHeight - window.innerHeight);
      const p = Math.max(0, Math.min(1, -rect.top / range));

      // Двери распахиваются на первых 65% трека, затем камера въезжает сквозь проём внутрь бокса
      gateOpen = Math.min(1, p / 0.65);
      const portalPush = Math.max(0, (p - 0.56) / 0.44);
      const portalScale = 1 + Math.pow(portalPush, 1.35) * 3.1;
      const portalOpacity = portalPush > 0.68 ? Math.max(0, 1 - (portalPush - 0.68) / 0.32) : 1;

      stage.style.setProperty('--gate-open', gateOpen.toFixed(4));
      stage.style.setProperty('--gate-scale', portalScale.toFixed(4));
      stage.style.setProperty('--portal-opacity', portalOpacity.toFixed(3));

      const deg = Math.round(gateOpen * 116);
      if (angleEl) angleEl.textContent = `${deg}° / 116°`;
      if (fillEl) fillEl.style.height = `${Math.round(p * 100)}%`;
      if (cueEl) cueEl.classList.toggle('is-hidden', p > 0.12);

      if (sfxEl) {
        if (gateOpen < 0.08) sfxEl.textContent = 'ВОРОТА · 0°';
        else if (gateOpen < 0.78) sfxEl.textContent = `ОТКРЫТИЕ · ${deg}°`;
        else sfxEl.textContent = 'ОТКРЫТО · ЗАЕЗЖАЙ';
      }
      if (stateEl) {
        if (gateOpen < 0.08) stateEl.textContent = 'ВОРОТА ЗАКРЫТЫ';
        else if (gateOpen < 0.78) stateEl.textContent = 'СТВОРКИ ИДУТ';
        else stateEl.textContent = 'ЗАЕЗД В БОКС';
      }

      // Активный пункт в верхнем навигаторе
      const actIds = ['actGates', 'actWash', 'actPanels', 'actEpilogue'];
      let activeAct = 0;
      const midY = window.innerHeight * 0.42;
      actIds.forEach((id, idx) => {
        const sec = document.getElementById(id);
        if (sec && sec.getBoundingClientRect().top <= midY) activeAct = idx;
      });
      navLinks.forEach((a, idx) => a.classList.toggle('is-active', idx === activeAct));
    };

    // 2.5D параллакс по движению мыши внутри сцены ворот
    if (!reducedMotion() && window.matchMedia?.('(hover: hover) and (pointer: fine)').matches) {
      stage.addEventListener('pointermove', e => {
        const rect = stage.getBoundingClientRect();
        const nx = ((e.clientX - rect.left) / Math.max(1, rect.width) - 0.5) * 2;
        const ny = ((e.clientY - rect.top) / Math.max(1, rect.height) - 0.5) * 2;
        stage.style.setProperty('--tilt-x', nx.toFixed(3));
        stage.style.setProperty('--tilt-y', ny.toFixed(3));
      });
      stage.addEventListener('pointerleave', () => {
        stage.style.setProperty('--tilt-x', '0');
        stage.style.setProperty('--tilt-y', '0');
      });
    }

    autoOpenBtn?.addEventListener('click', () => {
      const range = Math.max(1, track.offsetHeight - window.innerHeight);
      const top = track.getBoundingClientRect().top + window.scrollY + range * 0.96;
      window.scrollTo({ top: Math.round(top), behavior: reducedMotion() ? 'auto' : 'smooth' });
    });

    if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver(
        entries => {
          gateVisible = Boolean(entries[0]?.isIntersecting);
          if (gateVisible) startGateFx();
          else stopGateFx();
        },
        { threshold: 0.01 }
      );
      io.observe(track);
    }

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) stopGateFx();
      else if (gateVisible) startGateFx();
    });

    window.addEventListener('scroll', updateScroll, { passive: true });
    window.addEventListener('resize', () => {
      updateScroll();
      resizeFx();
    }, { passive: true });

    updateScroll();
    resizeFx();
    if (reducedMotion()) {
      drawGateFx();
    } else {
      startGateFx();
    }
  }

  /* ------------------------------------------------------------------------
     АКТ II: 60 FPS Кёрхер + пена с каплями и брызгами на 3 слоях Canvas
     ------------------------------------------------------------------------ */
  function initKarcherPhysics() {
    const dirtCanvas = document.getElementById('karcherDirtLayer');
    const foamCanvas = document.getElementById('karcherFoamLayer');
    const fxCanvas = document.getElementById('karcherParticleLayer');
    const pctBadge = document.getElementById('karcherPctBadge');
    const doneStamp = document.getElementById('karcherDoneStamp');
    const waterBtn = document.getElementById('toolWaterBtn');
    const foamBtn = document.getElementById('toolFoamBtn');
    const autoBtn = document.getElementById('karcherAutoBtn');
    const resetBtn = document.getElementById('karcherResetBtn');

    if (!dirtCanvas || !foamCanvas || !fxCanvas) return;

    const washSection = document.getElementById('actWash');
    const W = 1376;
    const H = 768;
    const dCtx = dirtCanvas.getContext('2d');
    const fCtx = foamCanvas.getContext('2d');
    const pCtx = fxCanvas.getContext('2d');

    const measureCanvas = document.createElement('canvas');
    measureCanvas.width = 44;
    measureCanvas.height = 24;
    const mCtx = measureCanvas.getContext('2d', { willReadFrequently: true });

    let tool = 'water'; // 'water' | 'foam'
    let dirtReady = false;
    let isDrawing = false;
    let lastPt = null;
    let activePtr = null;
    let lastPctAt = 0;
    let cleanPct = 0;
    let autoAnimId = 0;
    let washVisible = true;
    let particleRaf = 0;
    let initialDirtPixels = 0;

    const droplets = [];
    const foamDrips = [];
    const sparkles = Array.from({ length: 12 }, (_, i) => ({
      x: 210 + (i % 6) * 185,
      y: 295 + Math.floor(i / 6) * 155,
      phase: i * 0.55,
    }));

    const dirtImg = new Image();
    dirtImg.src = 'static/img/manga/scrolly-side-dirty.png?v=47';

    const countOpaqueMeasurePixels = () => {
      if (!mCtx) return 0;
      mCtx.clearRect(0, 0, 44, 24);
      mCtx.drawImage(dirtCanvas, 135, 225, 1130, 375, 0, 0, 44, 24);
      const data = mCtx.getImageData(0, 0, 44, 24).data;
      let opaque = 0;
      for (let i = 3; i < data.length; i += 4) {
        if (data[i] >= 45) opaque += 1;
      }
      return opaque;
    };

    const ensureParticles = () => {
      if (reducedMotion() || document.hidden || !washVisible || particleRaf) return;
      particleRaf = requestAnimationFrame(tickParticles);
    };

    const syncCleanUI = pct => {
      cleanPct = Math.max(0, Math.min(100, pct));
      const isDone = cleanPct >= 90;
      if (pctBadge) {
        pctBadge.textContent = isDone ? 'ЧИСТОТА: 100% · БЛЕСК!' : `ЧИСТОТА: ${cleanPct}%`;
      }
      doneStamp?.classList.toggle('is-shown', isDone);
      if (isDone) ensureParticles();
    };

    const resetDirt = () => {
      cancelAnimationFrame(autoAnimId);
      autoAnimId = 0;
      fCtx.clearRect(0, 0, W, H);
      pCtx.clearRect(0, 0, W, H);
      foamDrips.length = 0;
      droplets.length = 0;
      dCtx.globalCompositeOperation = 'source-over';
      dCtx.clearRect(0, 0, W, H);
      if (dirtReady && dirtImg.naturalWidth > 0) {
        dCtx.drawImage(dirtImg, 0, 0, W, H);
      } else {
        dCtx.fillStyle = '#333029';
        dCtx.fillRect(135, 225, 1130, 375);
      }
      initialDirtPixels = countOpaqueMeasurePixels() || (44 * 24);
      cleanPct = 0;
      syncCleanUI(0);
    };

    // Считаем процент очищенного кузова и колёс Mark II через уменьшенный буфер 44x24
    const measureCleanliness = (force = false) => {
      const now = performance.now();
      if (!force && now - lastPctAt < 110) return cleanPct;
      lastPctAt = now;
      if (!dirtReady || !mCtx) return cleanPct;

      const remaining = countOpaqueMeasurePixels();
      const base = initialDirtPixels || (44 * 24);
      const cleared = Math.max(0, base - remaining);
      const rawPct = (cleared / base) * 100;
      const scaled = rawPct >= 86 ? 100 : Math.min(99, Math.round((rawPct / 86) * 100));
      syncCleanUI(scaled);
      return cleanPct;
    };

    const paintFoamAt = (x, y) => {
      const count = 4;
      for (let i = 0; i < count; i += 1) {
        const ox = x + (Math.random() - 0.5) * 44;
        const oy = y + (Math.random() - 0.5) * 34;
        const rad = 14 + Math.random() * 20;

        fCtx.save();
        fCtx.fillStyle = 'rgba(249, 253, 255, 0.94)';
        fCtx.strokeStyle = 'rgba(17, 19, 23, 0.45)';
        fCtx.lineWidth = 2;
        fCtx.beginPath();
        fCtx.arc(ox, oy, rad, 0, Math.PI * 2);
        fCtx.fill();
        fCtx.stroke();
        fCtx.restore();

        if (foamDrips.length < 75 && Math.random() < 0.22) {
          foamDrips.push({ x: ox, y: oy, vy: 0.7 + Math.random() * 0.9, r: 4 + Math.random() * 4, life: 55 });
        }
      }
      for (let i = 0; i < 3; i += 1) {
        droplets.push({
          x,
          y,
          vx: (Math.random() - 0.5) * 6,
          vy: (Math.random() - 0.7) * 5,
          r: 3 + Math.random() * 4,
          life: 24,
          foam: true,
        });
      }
    };

    const washAt = (x, y) => {
      // Мягкая кисть со струйными разводами на слое грязи
      dCtx.save();
      dCtx.globalCompositeOperation = 'destination-out';
      const grad = dCtx.createRadialGradient(x, y, 22, x, y, 76);
      grad.addColorStop(0, 'rgba(0, 0, 0, 1)');
      grad.addColorStop(0.7, 'rgba(0, 0, 0, 0.92)');
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      dCtx.fillStyle = grad;
      dCtx.beginPath();
      dCtx.arc(x, y, 76, 0, Math.PI * 2);
      dCtx.fill();
      dCtx.restore();

      // Сбиваем пену более широким конусом Кёрхера
      fCtx.save();
      fCtx.globalCompositeOperation = 'destination-out';
      const fGrad = fCtx.createRadialGradient(x, y, 32, x, y, 96);
      fGrad.addColorStop(0, 'rgba(0, 0, 0, 1)');
      fGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      fCtx.fillStyle = fGrad;
      fCtx.beginPath();
      fCtx.arc(x, y, 96, 0, Math.PI * 2);
      fCtx.fill();
      fCtx.restore();

      // Капли-брызги
      for (let i = 0; i < 6; i += 1) {
        const angle = Math.random() * Math.PI * 2;
        const spd = 2.5 + Math.random() * 6.5;
        droplets.push({
          x,
          y,
          vx: Math.cos(angle) * spd,
          vy: Math.sin(angle) * spd - 2.2,
          r: 2 + Math.random() * 3.2,
          life: 22 + Math.random() * 14,
          foam: false,
        });
      }
    };

    const applySegment = (x1, y1, x2, y2, mode) => {
      const dist = Math.hypot(x2 - x1, y2 - y1);
      const steps = Math.max(1, Math.ceil(dist / 18));
      for (let i = 0; i <= steps; i += 1) {
        const t = i / steps;
        const ix = x1 + (x2 - x1) * t;
        const iy = y1 + (y2 - y1) * t;
        if (mode === 'foam') paintFoamAt(ix, iy);
        else washAt(ix, iy);
      }
      if (mode === 'water') measureCleanliness(false);
    };

    const toCanvasCoords = (clientX, clientY) => {
      const rect = fxCanvas.getBoundingClientRect();
      return {
        x: ((clientX - rect.left) / Math.max(1, rect.width)) * W,
        y: ((clientY - rect.top) / Math.max(1, rect.height)) * H,
      };
    };

    fxCanvas.addEventListener('pointerdown', e => {
      cancelAnimationFrame(autoAnimId);
      autoAnimId = 0;
      isDrawing = true;
      const pt = toCanvasCoords(e.clientX, e.clientY);
      lastPt = pt;
      activePtr = pt;
      fxCanvas.setPointerCapture?.(e.pointerId);
      applySegment(pt.x, pt.y, pt.x, pt.y, tool);
      ensureParticles();
    });

    fxCanvas.addEventListener('pointermove', e => {
      const pt = toCanvasCoords(e.clientX, e.clientY);
      activePtr = pt;
      ensureParticles();
      if (!isDrawing) return;
      const prev = lastPt || pt;
      applySegment(prev.x, prev.y, pt.x, pt.y, tool);
      lastPt = pt;
    });

    const endDraw = () => {
      if (isDrawing) measureCleanliness(true);
      isDrawing = false;
      lastPt = null;
    };
    fxCanvas.addEventListener('pointerup', endDraw);
    fxCanvas.addEventListener('pointercancel', endDraw);
    fxCanvas.addEventListener('pointerleave', () => {
      if (!isDrawing) activePtr = null;
      endDraw();
      ensureParticles();
    });

    // Главный 60fps цикл частиц воды, струи Кёрхера, подтёков пены и бликов (спит в покое)
    const tickParticles = () => {
      particleRaf = 0;
      pCtx.clearRect(0, 0, W, H);

      // Подтёки пены медленно стекают по дверям
      for (let i = foamDrips.length - 1; i >= 0; i -= 1) {
        const d = foamDrips[i];
        d.y += d.vy;
        d.life -= 1;
        fCtx.save();
        fCtx.fillStyle = 'rgba(249, 253, 255, 0.72)';
        fCtx.beginPath();
        fCtx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
        fCtx.fill();
        fCtx.restore();
        if (d.life <= 0 || d.y > H - 40) foamDrips.splice(i, 1);
      }

      // Активная струя Кёрхера от пистолета к точке наведения
      if (activePtr && (isDrawing || autoAnimId)) {
        const originX = Math.min(W - 80, Math.max(80, activePtr.x + (W * 0.5 - activePtr.x) * 0.25));
        const originY = H + 12;

        pCtx.save();
        const beamGrad = pCtx.createLinearGradient(originX, originY, activePtr.x, activePtr.y);
        beamGrad.addColorStop(0, tool === 'foam' ? 'rgba(255,255,255,0.65)' : 'rgba(59, 232, 223, 0.78)');
        beamGrad.addColorStop(1, 'rgba(255, 255, 255, 0.16)');
        pCtx.fillStyle = beamGrad;
        pCtx.beginPath();
        pCtx.moveTo(originX - 28, originY);
        pCtx.lineTo(originX + 28, originY);
        pCtx.lineTo(activePtr.x + 8, activePtr.y);
        pCtx.lineTo(activePtr.x - 8, activePtr.y);
        pCtx.closePath();
        pCtx.fill();

        // Ореол давления в точке удара струи
        pCtx.strokeStyle = tool === 'foam' ? '#fff' : '#3be8df';
        pCtx.lineWidth = 2.5;
        pCtx.beginPath();
        pCtx.arc(activePtr.x, activePtr.y, 18 + Math.sin(performance.now() * 0.03) * 4, 0, Math.PI * 2);
        pCtx.stroke();
        pCtx.restore();
      } else if (activePtr) {
        // Лёгкий прицел пистолета при наведении
        pCtx.save();
        pCtx.strokeStyle = tool === 'foam' ? 'rgba(14,138,148,0.85)' : 'rgba(59,232,223,0.9)';
        pCtx.lineWidth = 2.5;
        pCtx.beginPath();
        pCtx.arc(activePtr.x, activePtr.y, 26, 0, Math.PI * 2);
        pCtx.stroke();
        pCtx.restore();
      }

      // Капли и брызги с гравитацией
      for (let i = droplets.length - 1; i >= 0; i -= 1) {
        const dr = droplets[i];
        dr.x += dr.vx;
        dr.y += dr.vy;
        dr.vy += 0.34;
        dr.life -= 1;

        pCtx.fillStyle = dr.foam
          ? `rgba(255, 255, 255, ${Math.min(1, dr.life / 14).toFixed(2)})`
          : `rgba(182, 249, 255, ${Math.min(1, dr.life / 14).toFixed(2)})`;
        pCtx.beginPath();
        pCtx.arc(dr.x, dr.y, dr.r, 0, Math.PI * 2);
        pCtx.fill();

        if (dr.life <= 0) droplets.splice(i, 1);
      }

      // Блики зеркального блеска при >= 90% чистоты
      if (cleanPct >= 90) {
        const t = performance.now() * 0.004;
        for (const sp of sparkles) {
          const s = 9 + Math.sin(t + sp.phase) * 6;
          pCtx.save();
          pCtx.translate(sp.x, sp.y);
          pCtx.fillStyle = '#f6c945';
          pCtx.strokeStyle = '#111317';
          pCtx.lineWidth = 1.5;
          pCtx.beginPath();
          pCtx.moveTo(0, -s);
          pCtx.lineTo(s * 0.28, -s * 0.28);
          pCtx.lineTo(s, 0);
          pCtx.lineTo(s * 0.28, s * 0.28);
          pCtx.lineTo(0, s);
          pCtx.lineTo(-s * 0.28, s * 0.28);
          pCtx.lineTo(-s, 0);
          pCtx.lineTo(-s * 0.28, -s * 0.28);
          pCtx.closePath();
          pCtx.fill();
          pCtx.stroke();
          pCtx.restore();
        }
      }

      if (
        !reducedMotion() &&
        washVisible &&
        !document.hidden &&
        (isDrawing || autoAnimId || activePtr || droplets.length > 0 || foamDrips.length > 0 || cleanPct >= 90)
      ) {
        particleRaf = requestAnimationFrame(tickParticles);
      }
    };

    const setTool = next => {
      tool = next;
      waterBtn?.classList.toggle('is-active', next === 'water');
      foamBtn?.classList.toggle('is-active', next === 'foam');
    };

    waterBtn?.addEventListener('click', () => setTool('water'));
    foamBtn?.addEventListener('click', () => setTool('foam'));
    resetBtn?.addEventListener('click', resetDirt);

    // Автоматический проход пеной и смыв Кёрхером
    autoBtn?.addEventListener('click', () => {
      cancelAnimationFrame(autoAnimId);
      resetDirt();
      const duration = reducedMotion() ? 50 : 2500;
      const t0 = performance.now();
      let prevPt = null;

      const step = now => {
        const p = Math.min(1, (now - t0) / duration);
        if (p < 0.42) {
          setTool('foam');
          const fp = p / 0.42;
          const x = 150 + fp * 1110;
          const y = 390 + Math.sin(fp * Math.PI * 5) * 115;
          activePtr = { x, y };
          if (prevPt) applySegment(prevPt.x, prevPt.y, x, y, 'foam');
          prevPt = { x, y };
        } else {
          if (prevPt && tool === 'foam') prevPt = null;
          setTool('water');
          const wp = (p - 0.42) / 0.58;
          const x = 140 + wp * 1140;
          const y = 415 + Math.sin(wp * Math.PI * 7) * 135;
          activePtr = { x, y };
          if (prevPt) applySegment(prevPt.x, prevPt.y, x, y, 'water');
          // Гарантированный чистый смыв по высоте кузова и лужам под колёсами в текущей колонке
          applySegment(x, 220, x, 640, 'water');
          prevPt = { x, y };
        }

        if (p < 1) {
          autoAnimId = requestAnimationFrame(step);
        } else {
          autoAnimId = 0;
          activePtr = null;
          foamDrips.length = 0;
          fCtx.clearRect(0, 0, W, H);
          dCtx.globalCompositeOperation = 'destination-out';
          dCtx.fillRect(0, 0, W, H);
          measureCleanliness(true);
        }
      };
      autoAnimId = requestAnimationFrame(step);
      ensureParticles();
    });

    if (washSection && 'IntersectionObserver' in window) {
      const washIo = new IntersectionObserver(
        entries => {
          washVisible = Boolean(entries[0]?.isIntersecting);
          if (washVisible) {
            ensureParticles();
          } else if (particleRaf) {
            cancelAnimationFrame(particleRaf);
            particleRaf = 0;
          }
        },
        { threshold: 0.01 }
      );
      washIo.observe(washSection);
    }

    document.addEventListener('visibilitychange', () => {
      if (document.hidden && particleRaf) {
        cancelAnimationFrame(particleRaf);
        particleRaf = 0;
      } else if (!document.hidden && washVisible) {
        ensureParticles();
      }
    });

    dirtImg.onload = () => {
      dirtReady = true;
      resetDirt();
    };
    dirtImg.onerror = () => {
      dirtReady = true;
      resetDirt();
    };
    if (dirtImg.complete) {
      dirtReady = true;
      resetDirt();
    }

    // Хук для детерминированной проверки интерактива в авто-аудите
    window.__karcherDemo = {
      setTool,
      resetDirt,
      sprayStroke(x1, y1, x2, y2, mode = 'water') {
        applySegment(x1, y1, x2, y2, mode);
        return measureCleanliness(true);
      },
      getCleanPct() {
        return cleanPct;
      },
    };
  }

  /* ------------------------------------------------------------------------
     АКТ III & IV: 2.5D-наклон панелей, переключатель ритуала и живой API
     ------------------------------------------------------------------------ */
  function initTiltPanelsAndRitual() {
    if (!reducedMotion() && window.matchMedia?.('(hover: hover) and (pointer: fine)').matches) {
      document.querySelectorAll('[data-tilt]').forEach(card => {
        card.addEventListener('pointermove', e => {
          const rect = card.getBoundingClientRect();
          const x = (e.clientX - rect.left) / Math.max(1, rect.width) - 0.5;
          const y = (e.clientY - rect.top) / Math.max(1, rect.height) - 0.5;
          card.style.setProperty('--ry', `${(x * 7).toFixed(2)}deg`);
          card.style.setProperty('--rx', `${(-y * 5.5).toFixed(2)}deg`);
        });
        card.addEventListener('pointerleave', () => {
          card.style.setProperty('--rx', '0deg');
          card.style.setProperty('--ry', '0deg');
        });
      });

      const epArt = document.getElementById('epilogueArt');
      epArt?.addEventListener('pointermove', e => {
        const rect = epArt.getBoundingClientRect();
        const x = ((e.clientX - rect.left) / Math.max(1, rect.width) - 0.5) * -14;
        const y = ((e.clientY - rect.top) / Math.max(1, rect.height) - 0.5) * -10;
        epArt.style.setProperty('--ex', `${x.toFixed(1)}px`);
        epArt.style.setProperty('--ey', `${y.toFixed(1)}px`);
      });
      epArt?.addEventListener('pointerleave', () => {
        epArt.style.setProperty('--ex', '0px');
        epArt.style.setProperty('--ey', '0px');
      });
    }

    const tabs = document.getElementById('ritualMiniTabs');
    const imgEl = document.getElementById('ritualMiniImg');
    const titleEl = document.getElementById('ritualMiniTitle');
    const textEl = document.getElementById('ritualMiniText');
    const sfxEl = document.getElementById('ritualMiniSfx');
    const stages = [
      {
        img: 'static/img/manga/manga-ritual-foam.webp',
        alt: 'Крупный план фары, лака и 6-спицевого диска Shogun',
        sfx: '02 · ДИСКИ',
        title: 'КАДР 02 · ДИСКИ И ДЕТАЛИ',
        text: 'Мягкой кистью и щёткой вымываем арки, суппорты, проёмы и каждую из 6 спиц белых Shogun.',
      },
      {
        img: 'static/img/manga/manga-interior-cockpit.jpg',
        alt: 'Чистый салон Toyota Mark II JZX90 в разрезе',
        sfx: '03 · САЛОН',
        title: 'КАДР 03 · УБОРКА САЛОНА',
        text: 'Пылесосим ковролин и багажник, протираем торпедо, стёкла и дверные карты без липкого блеска.',
      },
      {
        img: 'static/img/manga/manga-3panel-strip.jpg',
        alt: 'Три кадра преображения Mark II: грязь под дождём, пена и зеркальный блеск',
        sfx: '04 · ФИНИШ',
        title: 'КАДР 04 · ПРОДУВКА И БЛЕСК',
        text: 'Продуваем воздухом зеркала, ручки и замки, проверяем лак под светом — машина выезжает без подтёков.',
      },
    ];

    const preloadSecondary = () => {
      stages.slice(1).forEach(st => {
        const pre = new Image();
        pre.src = st.img;
      });
    };
    if ('requestIdleCallback' in window) window.requestIdleCallback(preloadSecondary, { timeout: 2500 });
    else setTimeout(preloadSecondary, 1200);

    tabs?.addEventListener('click', e => {
      const btn = e.target.closest('button[data-r]');
      if (!btn) return;
      const idx = Number(btn.dataset.r || 0);
      const item = stages[idx] || stages[0];
      tabs.querySelectorAll('button').forEach(b => b.classList.toggle('is-active', b === btn));
      if (sfxEl) sfxEl.textContent = item.sfx;
      if (titleEl) titleEl.textContent = item.title;
      if (textEl) textEl.textContent = item.text;
      if (imgEl && !imgEl.getAttribute('src')?.endsWith(item.img)) {
        imgEl.style.opacity = '0.25';
        const showImg = () => {
          imgEl.style.opacity = '1';
        };
        imgEl.onload = showImg;
        imgEl.src = item.img;
        imgEl.alt = item.alt;
        if (imgEl.complete) requestAnimationFrame(showImg);
      }
    });

    if (typeof api === 'function') {
      api('/public/weather')
        .then(w => {
          const wEl = document.getElementById('scAfterWeather');
          const lEl = document.getElementById('scAfterLoad');
          const hEl = document.getElementById('scAfterHours');
          if (wEl && w.temp_c !== null && w.temp_c !== undefined) {
            const sign = w.temp_c > 0 ? '+' : '';
            wEl.textContent = `${sign}${w.temp_c}°C · Индекс чистоты ${w.clean_index || 6}/10`;
          }
          if (lEl && w.advice) lEl.textContent = w.advice;
          if (hEl && w.hours_label) hEl.textContent = w.hours_label;
        })
        .catch(() => {});

      api('/services?category=wash')
        .then(list => {
          const ul = document.getElementById('scAfterPrices');
          if (!ul || !Array.isArray(list) || !list.length) return;
          ul.innerHTML = list.slice(0, 4).map(s => {
            const price = s.price_negotiable
              ? 'договорная'
              : (s.price_to
                ? `${Math.round(s.price_from).toLocaleString('ru-RU')}–${Math.round(s.price_to).toLocaleString('ru-RU')} ₽`
                : `от ${Math.round(s.price_from).toLocaleString('ru-RU')} ₽`);
            return `<li><span>${escapeHtml(s.name)}</span><b>${escapeHtml(price)}</b></li>`;
          }).join('');
        })
        .catch(() => {});
    }
  }

  /* ------------------------------------------------------------------------
     Выдвижная шторка заказа-наряда (реальный API)
     ------------------------------------------------------------------------ */
  function initDrawerBooking() {
    const drawer = document.getElementById('demoBookDrawer');
    const backdrop = document.getElementById('demoBookBackdrop');
    const closeBtn = document.getElementById('demoBookClose');
    const serviceSelect = document.getElementById('scServiceSelect');
    const daysWrap = document.getElementById('scBookingDays');
    const slotsWrap = document.getElementById('scBookingSlots');
    const dtInput = document.getElementById('scDateTimeInput');
    const continueBtn = document.getElementById('scContinueBtn');
    const statusEl = document.getElementById('scBookStatus');
    const otpPhoneBox = document.getElementById('scOtpStepPhone');
    const otpCodeBox = document.getElementById('scOtpStepCode');
    const formStage = document.getElementById('scBookFormStage');
    const doneStage = document.getElementById('scBookDoneStage');

    if (!drawer || !serviceSelect || !daysWrap || !slotsWrap) return;

    let selectedDay = '';
    let otpStep = 'pick';
    let servicesCache = [];

    const setStatus = (msg, cls = '') => {
      if (!statusEl) return;
      statusEl.textContent = msg;
      statusEl.className = `sc-status-msg ${cls}`.trim();
    };

    const loadAllServices = async () => {
      if (servicesCache.length || typeof api !== 'function') return;
      try {
        const [w, d, det] = await Promise.all([
          api('/services?category=wash'),
          api('/dry-cleaning/services'),
          api('/detailing/services'),
        ]);
        servicesCache = [...w, ...d, ...det];
        serviceSelect.innerHTML = servicesCache.map(s => {
          const price = s.price_negotiable
            ? 'цена договорная'
            : (s.price_to ? `${Math.round(s.price_from)}–${Math.round(s.price_to)} ₽` : `от ${Math.round(s.price_from)} ₽`);
          return `<option value="${s.id}">${escapeHtml(s.name)} — ${escapeHtml(price)}</option>`;
        }).join('');
      } catch (_) {}
    };

    const selectDay = async (day, btn) => {
      selectedDay = day;
      dtInput.value = '';
      daysWrap.querySelectorAll('button').forEach(b => b.classList.toggle('active', b === btn));
      slotsWrap.innerHTML = '<span class="sc-slot-hint">Загружаем окна…</span>';
      try {
        const data = await api(`/bookings/slots?day=${encodeURIComponent(day)}`);
        const now = new Date();
        let availCount = 0;
        slotsWrap.innerHTML = data.slots.map(slot => {
          const past = new Date(`${day}T${slot.time}:00`) <= now;
          const disabled = !slot.available || past || !data.within_online_window;
          if (!disabled) availCount += 1;
          return `<button type="button" data-time="${slot.time}" ${disabled ? 'disabled' : ''}>${slot.time}</button>`;
        }).join('') || '<span class="sc-slot-hint">Нет свободных окон</span>';
        return availCount;
      } catch (_) {
        slotsWrap.innerHTML = '<span class="sc-slot-hint">Не удалось загрузить окна</span>';
        return -1;
      }
    };

    const renderDays = () => {
      const days = Array.from({ length: 4 }, (_, i) => {
        const d = new Date();
        d.setHours(12, 0, 0, 0);
        d.setDate(d.getDate() + i);
        return d;
      });
      daysWrap.innerHTML = days.map((d, i) => {
        const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        const wd = i === 0 ? 'Сегодня' : new Intl.DateTimeFormat('ru-RU', { weekday: 'short' }).format(d);
        const lb = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short' }).format(d);
        return `<button type="button" data-day="${iso}"><b>${wd}</b><span>${lb}</span></button>`;
      }).join('');
    };

    const openDrawer = async () => {
      document.body.classList.add('sc-drawer-open');
      loadAllServices();

      if (doneStage.style.display === 'block') {
        doneStage.style.display = 'none';
        formStage.style.display = 'block';
        otpStep = 'pick';
        if (otpPhoneBox) otpPhoneBox.style.display = 'none';
        if (otpCodeBox) otpCodeBox.style.display = 'none';
        if (continueBtn) continueBtn.textContent = 'Далее — подтвердить время →';
        setStatus('');
        const activeBtn = daysWrap.querySelector('button.active') || daysWrap.querySelector('button[data-day]');
        if (selectedDay && activeBtn) await selectDay(selectedDay, activeBtn);
        return;
      }

      if (!selectedDay) {
        const dayBtns = [...daysWrap.querySelectorAll('button[data-day]')];
        const first = dayBtns[0];
        if (first) {
          const count = await selectDay(first.dataset.day, first);
          if (count === 0 && dayBtns[1]) {
            await selectDay(dayBtns[1].dataset.day, dayBtns[1]);
          }
        }
      }
    };

    const closeDrawer = () => document.body.classList.remove('sc-drawer-open');

    document.getElementById('scrollyOpenBook')?.addEventListener('click', openDrawer);
    document.getElementById('washBookBtn')?.addEventListener('click', openDrawer);
    document.getElementById('washDoneBookBtn')?.addEventListener('click', openDrawer);
    document.getElementById('epilogueBookBtn')?.addEventListener('click', openDrawer);
    closeBtn?.addEventListener('click', closeDrawer);
    backdrop?.addEventListener('click', closeDrawer);
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && document.body.classList.contains('sc-drawer-open')) closeDrawer();
    });

    daysWrap.addEventListener('click', e => {
      const btn = e.target.closest('button[data-day]');
      if (btn) selectDay(btn.dataset.day, btn);
    });

    slotsWrap.addEventListener('click', e => {
      const btn = e.target.closest('button[data-time]:not(:disabled)');
      if (!btn || !selectedDay) return;
      slotsWrap.querySelectorAll('button').forEach(b => b.classList.toggle('active', b === btn));
      dtInput.value = `${selectedDay}T${btn.dataset.time}`;
    });

    const finalizeBooking = async () => {
      const service_id = parseInt(serviceSelect.value, 10);
      const scheduled_at = dtInput.value;
      const comment = document.getElementById('scBookComment')?.value.trim() || null;
      await api('/bookings', {
        method: 'POST',
        body: JSON.stringify({ service_id, scheduled_at, comment }),
      });
      const svc = servicesCache.find(s => s.id === service_id);
      document.getElementById('scDoneService').textContent = svc ? svc.name : 'Мойка автомобиля';
      document.getElementById('scDoneWhen').textContent = new Intl.DateTimeFormat('ru-RU', {
        weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit',
      }).format(new Date(scheduled_at));
      formStage.style.display = 'none';
      doneStage.style.display = 'block';
    };

    continueBtn?.addEventListener('click', async () => {
      setStatus('');
      if (otpStep === 'pick') {
        if (!serviceSelect.value || !dtInput.value) {
          setStatus('Выберите услугу, день и свободное время.', 'err');
          return;
        }
        if (typeof getAuthToken === 'function' && getAuthToken()) {
          continueBtn.disabled = true;
          try {
            await finalizeBooking();
          } catch (e) {
            setStatus(e.message || 'Не удалось оформить запись', 'err');
          } finally {
            continueBtn.disabled = false;
          }
          return;
        }
        otpStep = 'phone';
        otpPhoneBox.style.display = 'block';
        continueBtn.textContent = 'Получить код по SMS →';
        return;
      }

      if (otpStep === 'phone') {
        const phone = document.getElementById('scPhoneInput').value.trim();
        if (phone.replace(/\D/g, '').length < 10) {
          setStatus('Введите корректный номер телефона.', 'err');
          return;
        }
        if (!document.getElementById('scPhoneConsent').checked) {
          setStatus('Подтвердите согласие на обработку данных.', 'err');
          return;
        }
        continueBtn.disabled = true;
        try {
          const resp = await api('/auth/otp/request', {
            method: 'POST',
            body: JSON.stringify({ phone, consent: true, policy_version: '2026-07-31' }),
          });
          otpStep = 'code';
          otpCodeBox.style.display = 'block';
          continueBtn.textContent = 'Подтвердить и записаться';
          const codeInput = document.getElementById('scCodeInput');
          if (resp?.dev_code && codeInput) {
            codeInput.value = String(resp.dev_code);
            setStatus(`Тестовый режим: код ${resp.dev_code} подставлен.`, 'ok');
          } else {
            setStatus('Код отправлен по SMS.', 'ok');
          }
          codeInput?.focus();
        } catch (e) {
          setStatus(e.message || 'Не удалось отправить SMS', 'err');
        } finally {
          continueBtn.disabled = false;
        }
        return;
      }

      if (otpStep === 'code') {
        const phone = document.getElementById('scPhoneInput').value.trim();
        const code = document.getElementById('scCodeInput').value.trim();
        continueBtn.disabled = true;
        try {
          const auth = await api('/auth/otp/verify', {
            method: 'POST',
            body: JSON.stringify({ phone, code }),
          });
          if (typeof setAuthToken === 'function') setAuthToken(auth.access_token, auth.role);
          await finalizeBooking();
        } catch (e) {
          setStatus(e.message || 'Неверный код', 'err');
        } finally {
          continueBtn.disabled = false;
        }
      }
    });

    document.getElementById('scPhoneInput')?.addEventListener('keydown', e => {
      if (e.key === 'Enter') { e.preventDefault(); continueBtn?.click(); }
    });
    document.getElementById('scCodeInput')?.addEventListener('keydown', e => {
      if (e.key === 'Enter') { e.preventDefault(); continueBtn?.click(); }
    });

    renderDays();
  }

  function boot() {
    initGatesAct();
    initKarcherPhysics();
    initTiltPanelsAndRitual();
    initDrawerBooking();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }
})();
