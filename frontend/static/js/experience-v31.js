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

    const iconSvg = {
      sun: '<svg class="weather-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/></svg>',
      cloud: '<svg class="weather-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17.5 19H7a4.5 4.5 0 0 1-.4-8.98A5.5 5.5 0 0 1 17.4 11a4 4 0 0 1 .1 8Z"/></svg>',
      rain: '<svg class="weather-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17.5 16H7a4.5 4.5 0 0 1-.4-8.98A5.5 5.5 0 0 1 17.4 8a4 4 0 0 1 .1 8Z"/><path d="M9 19l-1 3M13 19l-1 3M17 19l-1 3"/></svg>',
      snow: '<svg class="weather-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 2v20M4.93 6.5l14.14 11M19.07 6.5L4.93 17.5M9.5 4.5L12 7l2.5-2.5M9.5 19.5L12 17l2.5 2.5"/></svg>',
      frost: '<svg class="weather-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 2v20M2 12h20M5 5l14 14M19 5L5 19"/></svg>',
    };

    let lastWeather = null;
    api('/public/weather')
      .then(data => {
        lastWeather = data;
        document.body.classList.toggle('perm-night', Boolean(data.is_night));

        const svgMarkup = iconSvg[data.icon] || iconSvg.cloud;
        const tempPart = data.temp_c !== null && data.temp_c !== undefined
          ? `${data.temp_c > 0 ? '+' : ''}${data.temp_c}°C · `
          : '';
        const tempEl = document.getElementById('weatherTemp');
        if (tempEl) {
          tempEl.innerHTML = `${svgMarkup}<span>${escapeHtml(tempPart + (data.condition || ''))}</span>`;
        }
        document.getElementById('weatherIndexNum').textContent = `${data.clean_index || 6}/10`;
        document.getElementById('weatherIndexFill').style.width = `${Math.min(100, Math.max(10, (data.clean_index || 6) * 10))}%`;
        document.getElementById('weatherVerdict').textContent = data.verdict_title || 'Бокс открыт';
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
        quote: 'Белые спицы и арки собирают тормозную пыль быстрее всего. Проходим составом для дисков и кистью.'
      },
      bitum: {
        num: '2',
        label: 'Битум и налёт',
        view: 'exterior',
        px: '50%',
        py: '71%',
        term: 'битум',
        quote: 'Липкие точки битума обычная пена не берёт. Снимаем отдельным составом без жёсткого трения.'
      },
      scratches: {
        num: '3',
        label: 'Тусклый лак и паутинка',
        view: 'exterior',
        px: '53%',
        py: '47%',
        term: 'полировка',
        quote: 'Мелкую паутинку хорошо видно под лампой. После осмотра подберём мягкую или восстановительную полировку.'
      },
      ceramic: {
        num: '4',
        label: 'Защита и гидрофоб',
        view: 'exterior',
        px: '79%',
        py: '43%',
        align: 'right',
        term: 'керамическ',
        quote: 'Гидрофоб или керамика упрощают следующие мойки — вода и грязь меньше держатся на лаке.'
      },
      stains: {
        num: '1',
        label: 'Пятна в салоне',
        view: 'interior',
        px: '56%',
        py: '69%',
        term: 'химчистка салона',
        quote: 'Смотрим тип ткани или кожи и подбираем состав. Экстрактором вытягиваем загрязнение из глубины.'
      },
      odor: {
        num: '2',
        label: 'Запах / дым / сырость',
        view: 'interior',
        px: '72%',
        py: '38%',
        align: 'right',
        term: 'сухой туман',
        quote: 'После чистки салона обрабатываем сухим туманом — убирает сам источник запаха, а не маскирует его.'
      },
      noise: {
        num: '3',
        label: 'Шум и штатный звук',
        view: 'interior',
        px: '41%',
        py: '38%',
        term: 'шумоизоляц',
        quote: 'Вибро- и шумоизоляция дверей и арок заметно снижают гул асфальта, а штатный звук становится чище.'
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

    let lastDiagTotal = null;
    let diagPriceAnimId = 0;

    function animateDiagTotal(el, nextTotal, hasNegotiable) {
      cancelAnimationFrame(diagPriceAnimId);
      if (hasNegotiable && nextTotal === 0) {
        el.textContent = 'По осмотру';
        lastDiagTotal = 0;
        return;
      }
      const suffix = hasNegotiable ? ' +' : '';
      const fromVal = lastDiagTotal === null ? nextTotal : lastDiagTotal;
      lastDiagTotal = nextTotal;
      if (reducedMotion() || fromVal === nextTotal) {
        el.textContent = `≈ ${Math.round(nextTotal).toLocaleString('ru-RU')} ₽${suffix}`;
        return;
      }
      const startTs = performance.now();
      const duration = 240;
      const tick = now => {
        const t = Math.min(1, (now - startTs) / duration);
        const eased = 1 - Math.pow(1 - t, 3);
        const val = Math.round(fromVal + (nextTotal - fromVal) * eased);
        el.textContent = `≈ ${val.toLocaleString('ru-RU')} ₽${suffix}`;
        if (t < 1) {
          diagPriceAnimId = requestAnimationFrame(tick);
        }
      };
      diagPriceAnimId = requestAnimationFrame(tick);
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

      if (!reducedMotion()) {
        listEl.classList.remove('just-updated');
        void listEl.offsetWidth;
        listEl.classList.add('just-updated');
      }

      animateDiagTotal(totalEl, Math.round(total), hasNegotiable);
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

  function initStoryCardExporter() {
    const btn = document.getElementById('shareStoryCardBtn');
    if (!btn) return;

    btn.addEventListener('click', () => {
      const state = window.__cabCardState || {
        name: document.getElementById('cabCardHolder')?.textContent || 'Клиент',
        car: document.getElementById('cabCardCar')?.textContent || 'Пермь · 159',
        punchCount: parseInt(document.getElementById('statPunch')?.textContent || '0', 10) || 0,
        referralCode: (document.getElementById('referralLink')?.value || '').split('ref=')[1] || '',
      };

      const canvas = document.createElement('canvas');
      canvas.width = 1080;
      canvas.height = 1920;
      const ctx = canvas.getContext('2d');

      const bg = ctx.createLinearGradient(0, 0, 1080, 1920);
      bg.addColorStop(0, '#070c11');
      bg.addColorStop(0.5, '#0b1821');
      bg.addColorStop(1, '#06090d');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, 1080, 1920);

      // Акцент свечения
      const glow = ctx.createRadialGradient(840, 340, 20, 840, 340, 540);
      glow.addColorStop(0, 'rgba(59, 232, 223, 0.28)');
      glow.addColorStop(1, 'rgba(59, 232, 223, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, 1080, 1920);

      ctx.fillStyle = '#3be8df';
      ctx.font = '700 30px monospace';
      ctx.fillText('АВТОМОЙКА №1 · ЗАКАМСК · 159', 96, 170);

      ctx.fillStyle = '#ffffff';
      ctx.font = '700 84px sans-serif';
      ctx.fillText('БОНУСНАЯ', 96, 280);
      ctx.fillText('КАРТА КЛИЕНТА', 96, 376);

      ctx.fillStyle = '#9aa8b4';
      ctx.font = '600 36px sans-serif';
      ctx.fillText(String(state.name || 'Клиент').slice(0, 28), 96, 470);
      if (state.car) {
        ctx.fillStyle = '#2bf2a2';
        ctx.font = '700 32px monospace';
        ctx.fillText(String(state.car).slice(0, 32), 96, 528);
      }

      // 12 слотов 4x3
      const startX = 96;
      const startY = 640;
      const cellW = 205;
      const cellH = 210;
      const gap = 22;
      for (let i = 0; i < 12; i += 1) {
        const col = i % 4;
        const row = Math.floor(i / 4);
        const cx = startX + col * (cellW + gap);
        const cy = startY + row * (cellH + gap);
        const filled = i + 1 <= (state.punchCount || 0);

        ctx.fillStyle = filled ? 'rgba(43, 242, 162, 0.16)' : 'rgba(255, 255, 255, 0.05)';
        ctx.strokeStyle = filled ? '#2bf2a2' : (i === 5 || i === 11 ? '#f5b942' : 'rgba(255, 255, 255, 0.14)');
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.roundRect(cx, cy, cellW, cellH, 24);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#9aa8b4';
        ctx.font = '700 24px monospace';
        ctx.fillText(String(i + 1), cx + 22, cy + 40);

        ctx.textAlign = 'center';
        if (filled) {
          const px = cx + cellW / 2;
          const py = cy + 128;
          ctx.save();
          ctx.strokeStyle = '#3be8df';
          ctx.lineWidth = 4;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.beginPath();
          ctx.moveTo(px, py - 24); ctx.lineTo(px, py - 46);
          ctx.moveTo(px, py - 24); ctx.lineTo(px - 14, py - 42);
          ctx.moveTo(px, py - 24); ctx.lineTo(px + 14, py - 42);
          ctx.moveTo(px - 6, py - 22); ctx.lineTo(px - 22, py - 32);
          ctx.moveTo(px + 6, py - 22); ctx.lineTo(px + 22, py - 32);
          ctx.stroke();
          ctx.beginPath();
          ctx.roundRect(px - 21, py - 22, 42, 52, 21);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(px - 14, py - 10); ctx.lineTo(px + 14, py + 18);
          ctx.moveTo(px - 4, py - 20); ctx.lineTo(px + 18, py + 2);
          ctx.moveTo(px + 14, py - 10); ctx.lineTo(px - 14, py + 18);
          ctx.moveTo(px + 4, py - 20); ctx.lineTo(px - 18, py + 2);
          ctx.stroke();
          ctx.restore();
        } else if (i === 5 || i === 11) {
          ctx.fillStyle = '#f5b942';
          ctx.font = '700 38px monospace';
          ctx.fillText(i === 5 ? '-50%' : 'FREE', cx + cellW / 2, cy + 132);
        }
        ctx.textAlign = 'left';
      }

      const toNext = state.punchCount < 6 ? 6 - state.punchCount : 12 - state.punchCount;
      const rewardWord = state.punchCount < 6 ? 'скидки 50%' : 'бесплатной мойки';
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 44px sans-serif';
      ctx.fillText(`${state.punchCount} / 12 ананасов на карте`, 96, 1440);
      ctx.fillStyle = '#3be8df';
      ctx.font = '600 32px sans-serif';
      ctx.fillText(`Осталось ${toNext} до ${rewardWord}`, 96, 1502);

      if (state.referralCode) {
        ctx.fillStyle = '#9aa8b4';
        ctx.font = '600 28px monospace';
        ctx.fillText(`Промо-ссылка: carwashone.ru/?ref=${state.referralCode}`, 96, 1660);
      }
      ctx.fillStyle = '#9aa8b4';
      ctx.font = '600 28px sans-serif';
      ctx.fillText('Пермь · Закамск · ул. Магистральная, 90/1 · +7 996 323-77-84', 96, 1740);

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
