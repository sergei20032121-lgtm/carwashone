/* ==========================================================================
   CarWashOne Experience v31 — Interactive Studio & Club Card Engine
   ========================================================================== */
(function () {
  'use strict';

  const reducedMotion = () =>
    window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function findServiceByTerm(term) {
    const list = window.__carwashServices || [];
    if (!list.length) return null;
    const lower = String(term || '').toLowerCase();
    return (
      list.find(s => String(s.name || '').toLowerCase().includes(lower)) ||
      list.find(s => s.counts_towards_loyalty) ||
      list[0]
    );
  }

  /* ------------------------------------------------------------------------
     1. Индекс чистоты Закамска (/public/weather) + ночной режим
     ------------------------------------------------------------------------ */
  function initWeatherAdvisor() {
    const hud = document.getElementById('weatherHud');
    if (!hud || typeof api !== 'function') return;

    const iconGlyph = {
      sun: '☀',
      cloud: '⛅',
      rain: '🌧',
      snow: '❄',
      frost: '🥶',
    };

    let lastWeather = null;
    api('/public/weather')
      .then(data => {
        lastWeather = data;
        document.body.classList.toggle('perm-night', Boolean(data.is_night));

        const glyph = iconGlyph[data.icon] || '⛅';
        const tempPart = data.temp_c !== null && data.temp_c !== undefined
          ? `${data.temp_c > 0 ? '+' : ''}${data.temp_c}°C · `
          : '';
        document.getElementById('weatherTemp').textContent = `${glyph} ${tempPart}${data.condition || ''}`;
        document.getElementById('weatherIndexNum').textContent = `${data.clean_index || 6}/10`;
        document.getElementById('weatherIndexFill').style.width = `${Math.min(100, Math.max(10, (data.clean_index || 6) * 10))}%`;
        document.getElementById('weatherVerdict').textContent = data.verdict_title || 'Отличный день заехать';
        document.getElementById('weatherAdvice').textContent = data.advice || '';

        const boxEl = document.getElementById('weatherBoxStatus');
        boxEl.classList.toggle('closed', !data.box_open);
        boxEl.querySelector('span').textContent = data.hours_label || '';

        const btn = document.getElementById('weatherActionBtn');
        btn.textContent = data.recommended_cta || 'Записаться →';
        window.dispatchEvent(new CustomEvent('carwash:weatherLoaded', { detail: data }));
      })
      .catch(() => {
        hud.style.display = 'none';
      });

    document.getElementById('weatherActionBtn')?.addEventListener('click', () => {
      const term = lastWeather?.recommended_term || 'комплексная';
      const svc = findServiceByTerm(term);
      if (typeof window.openBooking === 'function') {
        window.openBooking(svc ? svc.id : null);
      }
    });
  }

  /* ------------------------------------------------------------------------
     2. Интерактивная диагностика «Тапни, где болит» + калькулятор каталога
     ------------------------------------------------------------------------ */
  function initCarDiagnostics() {
    const modeDiagBtn = document.getElementById('pickModeDiagBtn');
    const modeQuizBtn = document.getElementById('pickModeQuizBtn');
    const diagPanel = document.getElementById('diagPanel');
    const quizPanel = document.getElementById('quizPanel');
    if (!diagPanel || !modeDiagBtn || !modeQuizBtn) return;

    modeDiagBtn.addEventListener('click', () => {
      modeDiagBtn.classList.add('active');
      modeQuizBtn.classList.remove('active');
      diagPanel.style.display = 'grid';
      quizPanel.style.display = 'none';
    });
    modeQuizBtn.addEventListener('click', () => {
      modeQuizBtn.classList.add('active');
      modeDiagBtn.classList.remove('active');
      diagPanel.style.display = 'none';
      quizPanel.style.display = 'grid';
    });

    const diagSpecs = {
      wheels: {
        num: '1',
        label: 'Диски и арки',
        view: 'exterior',
        px: '24.9%',
        py: '65.6%',
        term: 'комплексная',
        quote: 'Белые Shogun без тормозной пыли — это святое. Вымоем каждую спицу и арки без жёсткой кислоты!'
      },
      bitum: {
        num: '2',
        label: 'Битум и налёт',
        view: 'exterior',
        px: '50%',
        py: '71%',
        term: 'битум',
        quote: 'Чёрные точки битума на порогах и обвесе? Снимаем деликатно — лак даже не чихнёт!'
      },
      scratches: {
        num: '3',
        label: 'Тусклый лак и паутинка',
        view: 'exterior',
        px: '53%',
        py: '47%',
        term: 'полировка',
        quote: 'Уберём паутинку и вернём глубину цвета — кузов засияет круче, чем с завода!'
      },
      ceramic: {
        num: '4',
        label: 'Защита и гидрофоб',
        view: 'exterior',
        px: '79%',
        py: '43%',
        align: 'right',
        term: 'керамическ',
        quote: 'Закроем кузов и стёкла гидрофобом — пермский дождь будет сам слетать на ходу!'
      },
      stains: {
        num: '1',
        label: 'Пятна в салоне',
        view: 'interior',
        px: '56%',
        py: '69%',
        term: 'химчистка салона',
        quote: 'Экстрактор и профильная химия — вытянем пятна из ткани, кожи и ковролина дочиста!'
      },
      odor: {
        num: '2',
        label: 'Запах / дым / сырость',
        view: 'interior',
        px: '72%',
        py: '38%',
        align: 'right',
        term: 'сухой туман',
        quote: 'Запускаем «Сухой туман» — убьём запах на уровне молекул, а не перебьём вонючкой!'
      },
      noise: {
        num: '3',
        label: 'Шум и штатный звук',
        view: 'interior',
        px: '41%',
        py: '38%',
        term: 'шумоизоляц',
        quote: 'Уложим вибро и шумку по-взрослому — в салоне останется музыка, а не гул асфальта!'
      }
    };

    let currentView = 'exterior';
    let currentVehicle = 'sedan';
    let lastTouchedId = 'wheels';
    const selected = new Set(['bitum', 'wheels']);

    function estimateForVehicle(service, vehicle) {
      if (service.price_negotiable) return { text: 'Цена договорная', numeric: 0 };
      const from = Number(service.price_from || 0);
      const to = Number(service.price_to || 0);
      if (!to || to <= from) return { text: `от ${Math.round(from).toLocaleString('ru-RU')} ₽`, numeric: from };
      if (vehicle === 'large') return { text: `≈ ${Math.round(to).toLocaleString('ru-RU')} ₽`, numeric: to };
      if (vehicle === 'suv') {
        const mid = Math.round(((from + to) / 2) / 50) * 50;
        return { text: `≈ ${mid.toLocaleString('ru-RU')} ₽`, numeric: mid };
      }
      return { text: `≈ ${Math.round(from).toLocaleString('ru-RU')} ₽`, numeric: from };
    }

    function updateMasterQuote(focusId) {
      const quoteEl = document.getElementById('diagMasterQuote');
      if (!quoteEl) return;
      const pickedInView = Object.entries(diagSpecs).find(([id, item]) => id === focusId && item.view === currentView)
        || Object.entries(diagSpecs).find(([id, item]) => selected.has(id) && item.view === currentView)
        || Object.entries(diagSpecs).find(([, item]) => item.view === currentView);
      if (pickedInView) {
        quoteEl.textContent = pickedInView[1].quote;
      }
    }

    function renderDiagStage() {
      const stage = document.getElementById('diagBlueprint');
      const mobileList = document.getElementById('diagMobilePins');
      const imgExt = document.getElementById('diagImgExterior') || document.getElementById('diagSvgExterior');
      const imgInt = document.getElementById('diagImgInterior') || document.getElementById('diagSvgInterior');
      if (!stage || !mobileList) return;

      if (imgExt) imgExt.style.display = currentView === 'exterior' ? 'block' : 'none';
      if (imgInt) imgInt.style.display = currentView === 'interior' ? 'block' : 'none';

      stage.querySelectorAll('.diag-pin').forEach(n => n.remove());
      mobileList.innerHTML = '';

      Object.entries(diagSpecs).forEach(([id, item]) => {
        if (item.view === currentView) {
          const pin = document.createElement('button');
          pin.type = 'button';
          pin.className = `diag-pin ${selected.has(id) ? 'active' : ''}`;
          pin.style.setProperty('--px', item.px);
          pin.style.setProperty('--py', item.py);
          if (item.align) pin.dataset.align = item.align;
          pin.setAttribute('aria-label', item.label);

          const numSpan = document.createElement('span');
          numSpan.className = 'diag-pin-num';
          numSpan.textContent = item.num;
          const tipSpan = document.createElement('span');
          tipSpan.className = 'diag-pin-tip';
          tipSpan.textContent = item.label;
          pin.appendChild(numSpan);
          pin.appendChild(tipSpan);

          pin.addEventListener('click', e => toggleDiag(id, e));
          stage.appendChild(pin);

          const mobBtn = document.createElement('button');
          mobBtn.type = 'button';
          mobBtn.className = selected.has(id) ? 'active' : '';
          const cNum = document.createElement('span');
          cNum.className = 'diag-chip-num';
          cNum.textContent = item.num;
          const cText = document.createElement('span');
          cText.textContent = item.label;
          mobBtn.appendChild(cNum);
          mobBtn.appendChild(cText);
          mobBtn.addEventListener('click', e => toggleDiag(id, e));
          mobileList.appendChild(mobBtn);
        }
      });

      updateMasterQuote(lastTouchedId);
      renderRecipe();
    }

    function setView(view) {
      currentView = view;
      document.getElementById('diagViewExterior')?.classList.toggle('active', view === 'exterior');
      document.getElementById('diagViewInterior')?.classList.toggle('active', view === 'interior');
      const stage = document.getElementById('diagBlueprint');
      if (stage) {
        stage.classList.remove('is-flipping');
        void stage.offsetWidth;
        stage.classList.add('is-flipping');
      }
      renderDiagStage();
    }

    function toggleDiag(id, ev) {
      if (selected.has(id) && selected.size > 1) selected.delete(id);
      else selected.add(id);
      lastTouchedId = id;
      renderDiagStage();
      const target = ev?.currentTarget || null;
      const rect = target && typeof target.getBoundingClientRect === 'function' ? target.getBoundingClientRect() : null;
      window.dispatchEvent(new CustomEvent('carwash:diagAction', {
        detail: {
          id,
          active: selected.has(id),
          view: currentView,
          x: rect ? rect.left + rect.width / 2 : null,
          y: rect ? rect.top + rect.height / 2 : null
        }
      }));
    }

    function renderRecipe() {
      const chipsEl = document.getElementById('diagSelectedChips');
      const listEl = document.getElementById('diagMatchedList');
      const totalEl = document.getElementById('diagTotalPrice');
      const loyaltyEl = document.getElementById('diagLoyaltyBadge');
      const bookBtn = document.getElementById('diagBookBtn');
      if (!chipsEl || !listEl || !totalEl) return;

      const selectedItems = [...selected].map(id => diagSpecs[id]).filter(Boolean);
      chipsEl.innerHTML = selectedItems.map(i => `<span class="diag-chip">${escapeHtml(i.label)}</span>`).join('');

      const services = window.__carwashServices || [];
      if (!services.length) {
        listEl.innerHTML = '<li>Загружаем актуальный прайс…<span>—</span></li>';
        return;
      }

      const matched = [];
      const seenIds = new Set();
      selectedItems.forEach(item => {
        const svc = findServiceByTerm(item.term);
        if (svc && !seenIds.has(svc.id)) {
          seenIds.add(svc.id);
          matched.push(svc);
        }
      });

      let total = 0;
      let hasNegotiable = false;
      let earnsPineapple = false;
      listEl.innerHTML = matched.map(svc => {
        const est = estimateForVehicle(svc, currentVehicle);
        total += est.numeric;
        if (svc.price_negotiable) hasNegotiable = true;
        if (svc.counts_towards_loyalty) earnsPineapple = true;
        return `<li><b>${escapeHtml(svc.name)}</b><span>${escapeHtml(est.text)}</span></li>`;
      }).join('');

      totalEl.textContent = hasNegotiable && total === 0
        ? 'По осмотру'
        : `≈ ${Math.round(total).toLocaleString('ru-RU')} ₽${hasNegotiable ? ' +' : ''}`;
      if (loyaltyEl) loyaltyEl.style.display = earnsPineapple ? 'inline-flex' : 'none';

      if (bookBtn) {
        bookBtn.dataset.primaryId = matched[0] ? String(matched[0].id) : '';
        bookBtn.dataset.summary = selectedItems.map(i => i.label).join(', ');
      }
    }

    document.getElementById('diagViewExterior')?.addEventListener('click', () => setView('exterior'));
    document.getElementById('diagViewInterior')?.addEventListener('click', () => setView('interior'));

    document.getElementById('diagVehicleButtons')?.addEventListener('click', event => {
      const btn = event.target.closest('button[data-diag-vehicle]');
      if (!btn) return;
      currentVehicle = btn.dataset.diagVehicle;
      document.querySelectorAll('#diagVehicleButtons button').forEach(b => b.classList.toggle('active', b === btn));
      renderRecipe();
    });

    document.getElementById('diagBookBtn')?.addEventListener('click', function () {
      const sid = parseInt(this.dataset.primaryId || '0', 10) || null;
      const comment = this.dataset.summary ? `Задачи: ${this.dataset.summary}` : '';
      if (typeof window.openBooking === 'function') window.openBooking(sid, comment);
    });

    window.addEventListener('carwash:servicesLoaded', renderDiagStage);
    renderDiagStage();

    // Переключатель класса кузова в основном каталоге
    const catalogBar = document.getElementById('catalogVehicleBar');
    if (catalogBar) {
      catalogBar.addEventListener('click', event => {
        const btn = event.target.closest('button[data-catalog-vehicle]');
        if (!btn) return;
        const veh = btn.dataset.catalogVehicle;
        catalogBar.querySelectorAll('button').forEach(b => b.classList.toggle('active', b === btn));
        const svcs = window.__carwashServices || [];
        document.querySelectorAll('.service-card[data-service-id]').forEach(card => {
          const svc = svcs.find(s => String(s.id) === String(card.dataset.serviceId));
          const priceEl = card.querySelector('.price');
          if (!svc || !priceEl) return;
          if (veh === 'all') {
            priceEl.textContent = svc.price_negotiable
              ? 'Цена договорная'
              : (svc.price_to
                ? `${Math.round(svc.price_from).toLocaleString('ru-RU')}–${Math.round(svc.price_to).toLocaleString('ru-RU')} ₽`
                : `от ${Math.round(svc.price_from).toLocaleString('ru-RU')} ₽`);
          } else {
            priceEl.textContent = estimateForVehicle(svc, veh).text;
          }
        });
      });
    }
  }

  /* ------------------------------------------------------------------------
     5. 3D-голография клубной карты и генератор сторис-карточки (Canvas PNG)
     ------------------------------------------------------------------------ */
  function initHoloCards() {
    if (reducedMotion()) return;
    if (!window.matchMedia || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    document.querySelectorAll('.holo-card').forEach(card => {
      card.addEventListener('pointermove', event => {
        const rect = card.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        const x = (event.clientX - rect.left) / rect.width;
        const y = (event.clientY - rect.top) / rect.height;
        card.style.setProperty('--mx', `${(x * 100).toFixed(1)}%`);
        card.style.setProperty('--my', `${(y * 100).toFixed(1)}%`);
        card.style.setProperty('--ry', `${((x - 0.5) * 9).toFixed(2)}deg`);
        card.style.setProperty('--rx', `${((0.5 - y) * 7).toFixed(2)}deg`);
      });
      card.addEventListener('pointerleave', () => {
        card.style.setProperty('--rx', '0deg');
        card.style.setProperty('--ry', '0deg');
        card.style.setProperty('--mx', '50%');
        card.style.setProperty('--my', '50%');
      });
    });
  }

  function loadCanvasImage(src, timeoutMs = 2000) {
    return new Promise(resolve => {
      const img = new Image();
      const timer = setTimeout(() => resolve(null), timeoutMs);
      img.onload = () => {
        clearTimeout(timer);
        resolve(img);
      };
      img.onerror = () => {
        clearTimeout(timer);
        resolve(null);
      };
      img.src = src;
    });
  }

  function initStoryCardExporter() {
    const btn = document.getElementById('shareStoryCardBtn');
    if (!btn) return;

    btn.addEventListener('click', async () => {
      const state = window.__cabCardState || {
        name: document.getElementById('cabCardHolder')?.textContent || 'Клубный участник',
        car: document.getElementById('cabCardCar')?.textContent || 'Пермь · 159',
        punchCount: parseInt(document.getElementById('statPunch')?.textContent || '0', 10) || 0,
        referralCode: (document.getElementById('referralLink')?.value || '').split('ref=')[1] || '',
      };

      const canvas = document.createElement('canvas');
      canvas.width = 1080;
      canvas.height = 1920;
      const ctx = canvas.getContext('2d');
      const ink = '#111317';
      const red = '#e03b2d';
      const yellow = '#f6c945';
      const cyan = '#3be8df';

      // Тёплая бумага манги и лёгкий полутоновый растр
      ctx.fillStyle = '#f5f1e6';
      ctx.fillRect(0, 0, 1080, 1920);
      ctx.fillStyle = 'rgba(17, 19, 23, 0.065)';
      for (let gx = 64; gx < 1020; gx += 26) {
        for (let gy = 64; gy < 1860; gy += 26) {
          ctx.fillRect(gx, gy, 3, 3);
        }
      }

      // Внешняя рамка комикса
      ctx.strokeStyle = ink;
      ctx.lineWidth = 10;
      ctx.strokeRect(42, 42, 996, 1836);

      // Колонтитул тома и красная печать Ханько №1
      ctx.fillStyle = ink;
      ctx.font = '700 28px monospace';
      ctx.fillText('ТОМ 01 · КЛУБ 159 · ЗАКАМСК', 84, 124);

      ctx.save();
      ctx.translate(936, 128);
      ctx.rotate(-0.08);
      ctx.fillStyle = ink;
      ctx.fillRect(-48, -48, 108, 108);
      ctx.fillStyle = red;
      ctx.strokeStyle = ink;
      ctx.lineWidth = 5;
      ctx.fillRect(-56, -56, 108, 108);
      ctx.strokeRect(-56, -56, 108, 108);
      ctx.fillStyle = '#ffffff';
      ctx.font = '800 50px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('№1', -2, 0);
      ctx.restore();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';

      // Заголовок и данные владельца
      ctx.fillStyle = ink;
      ctx.font = '800 74px sans-serif';
      ctx.fillText('АНАНАСОВАЯ КАРТА', 84, 224);

      ctx.fillStyle = ink;
      ctx.font = '700 40px sans-serif';
      ctx.fillText(String(state.name || 'Клубный участник').slice(0, 26), 84, 294);

      const carText = String(state.car || 'Пермь · 159').slice(0, 30);
      ctx.font = '700 30px monospace';
      const carBoxW = Math.min(890, Math.max(300, ctx.measureText(carText).width + 44));
      ctx.fillStyle = yellow;
      ctx.strokeStyle = ink;
      ctx.lineWidth = 4;
      ctx.fillRect(84, 324, carBoxW, 56);
      ctx.strokeRect(84, 324, carBoxW, 56);
      ctx.fillStyle = ink;
      ctx.fillText(carText, 106, 362);

      // Панель с манга-артом Mark II (и резервной векторной заливкой при таймауте)
      const px = 84;
      const py = 414;
      const pw = 912;
      const ph = 372;
      ctx.fillStyle = ink;
      ctx.fillRect(px + 10, py + 10, pw, ph);
      ctx.fillStyle = '#111317';
      ctx.fillRect(px, py, pw, ph);

      const heroImg = await loadCanvasImage('static/img/manga/manga-side-profile.webp');
      if (heroImg && heroImg.naturalWidth > 0) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(px, py, pw, ph);
        ctx.clip();
        const scale = Math.max(pw / heroImg.naturalWidth, ph / heroImg.naturalHeight);
        const dw = heroImg.naturalWidth * scale;
        const dh = heroImg.naturalHeight * scale;
        ctx.drawImage(heroImg, px + (pw - dw) / 2, py + (ph - dh) * 0.56, dw, dh);
        ctx.restore();
      } else {
        ctx.fillStyle = cyan;
        ctx.font = '800 54px sans-serif';
        ctx.fillText('MARK II JZX90 · 159', px + 44, py + 205);
      }
      ctx.strokeStyle = ink;
      ctx.lineWidth = 6;
      ctx.strokeRect(px, py, pw, ph);

      // Стикер «ピカッ! · БОКС №1»
      ctx.fillStyle = yellow;
      ctx.strokeStyle = ink;
      ctx.lineWidth = 4;
      ctx.fillRect(px + 20, py + 20, 260, 48);
      ctx.strokeRect(px + 20, py + 20, 260, 48);
      ctx.fillStyle = ink;
      ctx.font = '700 24px monospace';
      ctx.fillText('ピカッ! · БОКС №1', px + 36, py + 53);

      // 12 ячеек 4x3 карты Ханько
      const startX = 84;
      const startY = 824;
      const cellW = 213;
      const cellH = 186;
      const gap = 20;
      for (let i = 0; i < 12; i += 1) {
        const col = i % 4;
        const row = Math.floor(i / 4);
        const cx = startX + col * (cellW + gap);
        const cy = startY + row * (cellH + gap);
        const filled = i + 1 <= (state.punchCount || 0);
        const isReward = i === 5 || i === 11;

        ctx.fillStyle = ink;
        ctx.beginPath();
        ctx.roundRect(cx + 7, cy + 7, cellW, cellH, 16);
        ctx.fill();

        ctx.fillStyle = filled ? yellow : (isReward ? '#fff0ec' : '#fffdf8');
        ctx.strokeStyle = isReward && !filled ? red : ink;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.roundRect(cx, cy, cellW, cellH, 16);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = isReward && !filled ? red : ink;
        ctx.font = '700 24px monospace';
        ctx.fillText(String(i + 1).padStart(2, '0'), cx + 18, cy + 38);

        ctx.textAlign = 'center';
        if (filled) {
          ctx.fillStyle = ink;
          ctx.font = '68px sans-serif';
          ctx.fillText('🍍', cx + cellW / 2, cy + 132);
        } else if (i === 5 || i === 11) {
          ctx.fillStyle = red;
          ctx.font = '800 38px monospace';
          ctx.fillText(i === 5 ? '-50%' : 'FREE', cx + cellW / 2, cy + 124);
        }
        ctx.textAlign = 'left';
      }

      // Финальный тёмный блок с итогами и адресом Закамска
      const fx = 84;
      const fy = 1468;
      const fw = 912;
      const fh = 342;
      ctx.fillStyle = ink;
      ctx.fillRect(fx, fy, fw, fh);
      ctx.strokeStyle = yellow;
      ctx.lineWidth = 4;
      ctx.strokeRect(fx + 10, fy + 10, fw - 20, fh - 20);

      const toNext = state.punchCount < 6 ? 6 - state.punchCount : 12 - state.punchCount;
      const rewardWord = state.punchCount < 6 ? 'скидки 50%' : 'бесплатной мойки';
      ctx.fillStyle = '#ffffff';
      ctx.font = '800 48px sans-serif';
      ctx.fillText(`${state.punchCount} / 12 АНАНАСОВ`, fx + 40, fy + 84);

      ctx.fillStyle = cyan;
      ctx.font = '700 32px sans-serif';
      ctx.fillText(`Осталось ${toNext} до ${rewardWord}`, fx + 40, fy + 142);

      if (state.referralCode) {
        ctx.fillStyle = yellow;
        ctx.font = '700 28px monospace';
        ctx.fillText(`Промо-ссылка: carwashone.ru/?ref=${state.referralCode}`, fx + 40, fy + 216);
      }
      ctx.fillStyle = '#d8d0be';
      ctx.font = '700 26px sans-serif';
      ctx.fillText('АВТОМОЙКА №1 · ЗАКАМСК · МАГИСТРАЛЬНАЯ, 90/1', fx + 40, fy + 286);

      canvas.toBlob(blob => {
        if (!blob) return;
        const file = typeof File === 'function' ? new File([blob], 'avtomoyka1-card.png', { type: 'image/png' }) : null;
        if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
          navigator.share({ files: [file], title: 'Моя карта Автомойки №1' }).catch(() => {});
          return;
        }
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'avtomoyka1-card.png';
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1500);
      }, 'image/png');
    });
  }

  /* ------------------------------------------------------------------------
     Инициализация
     ------------------------------------------------------------------------ */
  function boot() {
    initWeatherAdvisor();
    initCarDiagnostics();
    initHoloCards();
    initStoryCardExporter();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }
})();
