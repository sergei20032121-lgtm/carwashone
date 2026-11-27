'use strict';

const services = {
  contactless: { name: 'Бесконтактная мойка', price: '350–500 ₽' },
  full: { name: 'Комплексная мойка', price: '1 300–2 100 ₽' },
  bitumen: { name: 'Очистка от битума и металлических частиц', price: '3 000–5 000 ₽' },
  polish: { name: 'Полировка кузова', price: '6 000–14 000 ₽' },
  interior: { name: 'Химчистка салона', price: 'от 9 000 ₽' },
  fog: { name: 'Сухой туман', price: 'от 400 ₽' },
};

const diagrams = {
  body: {
    image: 'exterior.webp', alt: 'Схема кузова Toyota Mark II в профиль',
    zones: [
      { title: 'Диски и арки', x: 25, y: 65, service: 'full', quote: 'Смоем дорожную грязь с дисков и арок. Дальше можно посмотреть результат на настоящем фото.' },
      { title: 'Битум на порогах', x: 52, y: 71, service: 'bitumen', quote: 'Липкие точки на порогах обычная пена смывает с трудом. Для битума подбираем отдельный состав.' },
      { title: 'Тусклый лак', x: 68, y: 53, service: 'polish', quote: 'Под лампой лучше видно мелкие риски. Осмотр поможет понять, какая полировка подойдёт кузову.' },
    ],
  },
  inside: {
    image: 'interior.webp', alt: 'Схема салона Toyota Mark II с разрезом кузова',
    zones: [
      { title: 'Пятна на сиденьях', x: 54, y: 62, service: 'interior', quote: 'Сначала смотрим на материал и пятна. Затем подбираем состав для сидений и обивки.' },
      { title: 'Запах в салоне', x: 69, y: 39, service: 'fog', quote: 'Проверяем, откуда идёт запах. После очистки салона можно обработать его сухим туманом.' },
    ],
  },
};

const prefersReducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const heroPicture = document.getElementById('heroPicture');
try {
  if (!prefersReducedMotion.matches && !location.hash && !sessionStorage.getItem('box159-opened')) {
    heroPicture.classList.add('opening');
    sessionStorage.setItem('box159-opened', '1');
  }
} catch {
  // The cover stays visible when session storage is disabled.
}

const finalShot = document.getElementById('finalShot');
if ('IntersectionObserver' in window && !prefersReducedMotion.matches) {
  const observer = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) return;
    finalShot.classList.add('shine');
    observer.disconnect();
  }, { threshold: .55 });
  observer.observe(finalShot);
}

const diagram = document.getElementById('diagram');
const diagramImage = document.getElementById('diagramImage');
const pins = document.getElementById('pins');
const zoneButtons = document.getElementById('zoneButtons');
const viewButtons = document.querySelectorAll('button[data-view]');
const masterQuote = document.getElementById('masterQuote');
const recommendTitle = document.getElementById('recommendTitle');
const recommendPrice = document.getElementById('recommendPrice');
const recommendBook = document.getElementById('recommendBook');
const rememberedZone = { body: 0, inside: 0 };
let activeView = 'body';

function selectZone(index, touched = false) {
  const zone = diagrams[activeView].zones[index];
  const service = services[zone.service];
  rememberedZone[activeView] = index;
  [...pins.children, ...zoneButtons.children].forEach(button => {
    const active = Number(button.dataset.zone) === index;
    button.setAttribute('aria-pressed', String(active));
    button.classList.remove('pop');
    if (touched && active && button.classList.contains('pin')) {
      void button.offsetWidth;
      button.classList.add('pop');
    }
  });
  masterQuote.textContent = zone.quote;
  recommendTitle.textContent = service.name;
  recommendPrice.textContent = service.price;
  recommendBook.dataset.book = zone.service;
}

function createZoneButton(zone, index, isPin) {
  const button = document.createElement('button');
  const marker = document.createElement('span');
  const number = index + 1;
  button.type = 'button';
  button.dataset.zone = index;
  marker.textContent = number;
  marker.setAttribute('aria-hidden', 'true');
  button.append(marker);
  if (isPin) {
    button.className = 'pin';
    button.setAttribute('aria-label', zone.title);
    button.style.setProperty('--x', `${zone.x}%`);
    button.style.setProperty('--y', `${zone.y}%`);
  } else {
    button.append(document.createTextNode(zone.title));
  }
  button.addEventListener('click', () => selectZone(index, true));
  return button;
}

function showView(view) {
  activeView = view;
  const { image, alt, zones } = diagrams[view];
  diagram.dataset.view = view;
  diagramImage.src = `assets/${image}`;
  diagramImage.alt = alt;
  viewButtons.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.view === view)));
  pins.replaceChildren(...zones.map((zone, i) => createZoneButton(zone, i, true)));
  zoneButtons.replaceChildren(...zones.map((zone, i) => createZoneButton(zone, i, false)));
  selectZone(rememberedZone[view]);
}

viewButtons.forEach(button => button.addEventListener('click', () => showView(button.dataset.view)));
showView(activeView);

const washArt = document.getElementById('washArt');
const washSlider = document.getElementById('washSlider');
const washPlay = document.getElementById('washPlay');
let washProgress = Number(washSlider.value);
let washFrame = 0;
let dragStart = null;

function setWashProgress(value) {
  washProgress = Math.max(0, Math.min(100, Math.round(value)));
  washSlider.value = washProgress;
  washSlider.setAttribute('aria-valuetext', `${washProgress}% фотографии после мойки`);
  washArt.style.setProperty('--wash', `${washProgress}%`);
  washArt.dataset.end = String(washProgress === 0 || washProgress === 100);
}

function stopWash() {
  cancelAnimationFrame(washFrame);
  washFrame = 0;
  washArt.classList.remove('is-spraying');
}

function scrubAt(clientX) {
  const bounds = washArt.getBoundingClientRect();
  setWashProgress((clientX - bounds.left) / bounds.width * 100);
}

washArt.addEventListener('pointerdown', event => {
  if (!event.isPrimary || (event.pointerType === 'mouse' && event.button !== 0)) return;
  stopWash();
  dragStart = { x: event.clientX, y: event.clientY, id: event.pointerId };
  if (event.pointerType === 'mouse') {
    washArt.setPointerCapture(event.pointerId);
    washArt.classList.add('is-spraying');
    scrubAt(event.clientX);
  }
});

washArt.addEventListener('pointermove', event => {
  if (dragStart?.id !== event.pointerId) return;
  const horizontal = Math.abs(event.clientX - dragStart.x);
  const vertical = Math.abs(event.clientY - dragStart.y);
  if (!dragStart.scrubbing && event.pointerType !== 'mouse') {
    if (vertical > 8 && vertical > horizontal) { dragStart = null; return; }
    if (horizontal < 7) return;
    dragStart.scrubbing = true;
    washArt.setPointerCapture(event.pointerId);
    washArt.classList.add('is-spraying');
  }
  scrubAt(event.clientX);
});

washArt.addEventListener('pointerup', event => {
  if (dragStart?.id !== event.pointerId) return;
  scrubAt(event.clientX);
  dragStart = null;
  washArt.classList.remove('is-spraying');
});
washArt.addEventListener('pointercancel', () => {
  dragStart = null;
  washArt.classList.remove('is-spraying');
});
washSlider.addEventListener('input', () => { stopWash(); setWashProgress(Number(washSlider.value)); });
setWashProgress(washProgress);

washPlay.addEventListener('click', () => {
  stopWash();
  if (prefersReducedMotion.matches) {
    setWashProgress(washProgress === 100 ? 0 : 100);
    return;
  }
  const start = washProgress === 100 ? 0 : washProgress;
  setWashProgress(start);
  washArt.classList.add('is-spraying');
  const started = performance.now();
  const draw = (now) => {
    const elapsed = Math.min(1, (now - started) / 720);
    const eased = 1 - (1 - elapsed) ** 2;
    setWashProgress(start + (100 - start) * eased);
    if (elapsed < 1) washFrame = requestAnimationFrame(draw);
    else {
      washFrame = 0;
      washArt.classList.remove('is-spraying');
    }
  };
  washFrame = requestAnimationFrame(draw);
});

const pricesDialog = document.getElementById('pricesDialog');
const bookDialog = document.getElementById('bookDialog');
const priceList = document.getElementById('priceList');
const bookingForm = document.getElementById('bookingForm');
const bookingService = document.getElementById('bookingService');
const bookingTimes = document.getElementById('bookingTimes');
const bookingConfirm = document.getElementById('bookingConfirm');
const bookingResult = document.getElementById('bookingResult');
const bookingResultTitle = document.getElementById('bookingResultTitle');
const bookingResultText = document.getElementById('bookingResultText');
const sampleTimes = { Сегодня: ['15:00', '16:30', '18:00'], Завтра: ['10:00', '13:30', '17:00'] };
let bookingOpener = null;
let pricingOpener = null;

for (const [id, service] of Object.entries(services)) {
  const option = new Option(`${service.name} · ${service.price}`, id);
  bookingService.append(option);
  const row = document.createElement('button');
  const name = document.createElement('b');
  const price = document.createElement('span');
  name.textContent = service.name;
  price.textContent = service.price;
  row.className = 'price-row';
  row.type = 'button';
  row.dataset.book = id;
  row.append(name, price);
  priceList.append(row);
}

function showTimes() {
  const day = new FormData(bookingForm).get('day');
  bookingTimes.replaceChildren(...sampleTimes[day].map(time => {
    const label = document.createElement('label');
    const input = document.createElement('input');
    const text = document.createElement('span');
    input.type = 'radio';
    input.name = 'time';
    input.value = time;
    input.required = true;
    text.textContent = time;
    label.append(input, text);
    return label;
  }));
  bookingConfirm.disabled = true;
}

function openBooking(id, opener) {
  bookingOpener = pricesDialog.open ? pricingOpener : opener;
  if (pricesDialog.open) pricesDialog.close();
  bookingForm.reset();
  bookingService.value = id || 'full';
  bookingForm.hidden = false;
  bookingResult.hidden = true;
  showTimes();
  bookDialog.showModal();
  bookingService.focus();
}

document.addEventListener('click', event => {
  const priceButton = event.target.closest('[data-prices]');
  const bookButton = event.target.closest('[data-book]');
  if (priceButton) {
    pricingOpener = priceButton;
    pricesDialog.showModal();
    priceList.querySelector('button').focus();
  }
  if (bookButton) openBooking(bookButton.dataset.book, bookButton);
});

pricesDialog.addEventListener('close', () => { if (!bookDialog.open) pricingOpener?.focus(); });
bookDialog.addEventListener('close', () => { bookingOpener?.focus(); });
bookingForm.addEventListener('change', event => {
  if (event.target.name === 'day') showTimes();
  if (event.target.name === 'time') bookingConfirm.disabled = false;
});

bookingForm.addEventListener('submit', event => {
  event.preventDefault();
  const { day, time } = Object.fromEntries(new FormData(bookingForm));
  if (!day || !time) return;
  bookingResultText.textContent = `${services[bookingService.value].name} · ${day.toLowerCase()} в ${time} · Магистральная, 90/1`;
  bookingForm.hidden = true;
  bookingResult.hidden = false;
  bookingResultTitle.focus();
});
