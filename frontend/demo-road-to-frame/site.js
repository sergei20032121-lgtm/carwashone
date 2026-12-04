'use strict';

const services = {
  full: { name: 'Комплексная мойка', price: '1 300–2 100 ₽' },
  bitumen: { name: 'Очистка от битума', price: '3 000–5 000 ₽' },
  polish: { name: 'Полировка кузова', price: '6 000–14 000 ₽' },
  interior: { name: 'Химчистка салона', price: 'от 9 000 ₽' },
  fog: { name: 'Сухой туман', price: 'от 400 ₽' },
};
const views = {
  body: { image: 'exterior.webp', alt: 'Mark II в профиль, схема осмотра кузова', zones: [
    { title: 'Диски и арки', service: 'full', x: 25, y: 65, quote: 'Начнём с дисков и арок. Смоем дорожную грязь и уделим внимание каждой спице.' },
    { title: 'Битум на порогах', service: 'bitumen', x: 51, y: 71, quote: 'Для липких точек нужен свой состав. Сначала осмотрим покрытие и уточним объём работы.' },
    { title: 'Тусклый лак', service: 'polish', x: 69, y: 51, quote: 'Посмотрим лак под светом. Это поможет подобрать полировку для вашего кузова.' },
  ] },
  inside: { image: 'interior.webp', alt: 'Схема салона Mark II', zones: [
    { title: 'Пятна на сиденьях', service: 'interior', x: 54, y: 62, quote: 'Ткань, кожа и ковролин требуют своего подхода. Осмотрим пятна и подберём обработку.' },
    { title: 'Запах в салоне', service: 'fog', x: 69, y: 39, quote: 'Выясним источник запаха. После очистки салона можно добавить обработку сухим туманом.' },
  ] },
};
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const viewButtons = document.querySelectorAll('button[data-view]');
const diagram = document.getElementById('diagramImage');
const pins = document.getElementById('pins');
const choices = document.getElementById('zoneChoices');
let activeView = 'body';
const selectedZones = { body: 0, inside: 0 };

function selectZone(index) {
  selectedZones[activeView] = index;
  const zone = views[activeView].zones[index];
  const service = services[zone.service];
  for (const button of [...pins.children, ...choices.children]) {
    button.setAttribute('aria-pressed', String(Number(button.dataset.zone) === index));
  }
  document.getElementById('masterQuote').textContent = zone.quote;
  document.getElementById('serviceName').textContent = service.name;
  document.getElementById('servicePrice').textContent = service.price;
  document.getElementById('serviceBook').dataset.book = zone.service;
}

function zoneButton(zone, index, isPin) {
  const button = document.createElement('button');
  button.type = 'button';
  button.dataset.zone = index;
  if (isPin) {
    button.className = 'pin';
    button.style.setProperty('--x', `${zone.x}%`);
    button.style.setProperty('--y', `${zone.y}%`);
    button.setAttribute('aria-label', zone.title);
    const marker = document.createElement('span');
    marker.textContent = index + 1;
    marker.setAttribute('aria-hidden', 'true');
    button.append(marker);
  } else button.textContent = zone.title;
  button.addEventListener('click', () => selectZone(index));
  return button;
}

function showView(view) {
  activeView = view;
  diagram.src = `assets/${views[view].image}`;
  diagram.alt = views[view].alt;
  viewButtons.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.view === view)));
  pins.replaceChildren(...views[view].zones.map((zone, i) => zoneButton(zone, i, true)));
  choices.replaceChildren(...views[view].zones.map((zone, i) => zoneButton(zone, i, false)));
  selectZone(selectedZones[view]);
}
viewButtons.forEach(button => button.addEventListener('click', () => showView(button.dataset.view)));
showView(activeView);

// The canvas is a drawing of the video's opening frame. Erasing reveals that same frame.
const canvas = document.getElementById('inkCanvas');
const ctx = canvas.getContext('2d', { willReadFrequently: true });
const inkBase = document.createElement('canvas');
inkBase.width = canvas.width;
inkBase.height = canvas.height;
const baseCtx = inkBase.getContext('2d');
const frame = document.getElementById('revealFrame');
const video = document.getElementById('revealVideo');
const range = document.getElementById('washRange');
const output = document.getElementById('washOutput');
const status = document.getElementById('revealStatus');
const toggle = document.getElementById('sprayToggle');
const finish = document.getElementById('finishSpray');
const auto = document.getElementById('autoWash');
const after = document.getElementById('afterReveal');
const replay = document.getElementById('replayVideo');
const measureCanvas = document.createElement('canvas');
measureCanvas.width = 27;
measureCanvas.height = 48;
const measureCtx = measureCanvas.getContext('2d', { willReadFrequently: true });
let inkReady = false;
let spraying = false;
let pointerId = null;
let previousPoint = null;
let progress = 0;
let isLive = false;
let animation = 0;

function stopAnimation() {
  cancelAnimationFrame(animation);
  animation = 0;
  frame.classList.remove('spraying');
}

function setSpraying(enabled) {
  spraying = enabled && !isLive;
  frame.classList.toggle('spray-mode', spraying);
  toggle.setAttribute('aria-pressed', String(spraying));
  toggle.textContent = spraying ? 'Убрать пистолет' : 'Взять пистолет';
  finish.hidden = !spraying;
  pointerId = null;
  previousPoint = null;
  frame.classList.remove('spraying');
}

function updateProgress(value) {
  progress = Math.max(0, Math.min(100, Math.round(value)));
  range.value = progress;
  range.setAttribute('aria-valuetext', `${progress}% рисунка смыто`);
  output.textContent = `${progress}%`;
}

function playReveal() {
  video.play().catch(() => {
    status.textContent = 'Результат открыт. Нажми «Повторить видео», чтобы оживить кадр.';
  });
}

function completeReveal() {
  if (isLive) return;
  isLive = true;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  updateProgress(100);
  setSpraying(false);
  frame.classList.add('is-live');
  after.hidden = false;
  status.textContent = 'Вот теперь — в кадр. Это ваш настоящий Mark II.';
  document.getElementById('frameLabel').textContent = 'ЖИВОЙ КАДР';
  toggle.disabled = true;
  auto.textContent = 'Показать ещё раз';
  if (!motion.matches) playReveal();
}

function resetReveal() {
  stopAnimation();
  isLive = false;
  setSpraying(false);
  video.pause();
  if (video.readyState) video.currentTime = 0;
  ctx.globalCompositeOperation = 'source-over';
  ctx.drawImage(inkBase, 0, 0);
  frame.classList.remove('is-live');
  after.hidden = true;
  toggle.disabled = false;
  auto.textContent = 'Смыть одним движением';
  status.textContent = 'Пока это рисунок. Проведи по нему струёй.';
  document.getElementById('frameLabel').textContent = 'КАДР ЖДЁТ СТРУЮ';
  updateProgress(0);
}

const poster = new Image();
poster.onload = () => {
  baseCtx.filter = 'grayscale(1) contrast(1.7) brightness(1.14)';
  baseCtx.drawImage(poster, 0, 0, canvas.width, canvas.height);
  baseCtx.filter = 'none';
  baseCtx.fillStyle = 'rgba(12, 14, 17, .50)';
  baseCtx.beginPath();
  for (let y = 2; y < canvas.height; y += 6) {
    for (let x = 2; x < canvas.width; x += 6) {
      baseCtx.moveTo(x + 1, y);
      baseCtx.arc(x, y, 1, 0, Math.PI * 2);
    }
  }
  baseCtx.fill();
  inkReady = true;
  resetReveal();
};
poster.onerror = () => {
  toggle.disabled = true;
  status.textContent = 'Рисунок не загрузился. Видео можно открыть кнопкой ниже.';
  after.hidden = false;
};
poster.src = 'assets/wheel.webp';

function pointAt(event) {
  const rect = frame.getBoundingClientRect();
  const x = (event.clientX - rect.left) / rect.width * canvas.width;
  const y = (event.clientY - rect.top) / rect.height * canvas.height;
  frame.style.setProperty('--spray-x', `${event.clientX - rect.left}px`);
  frame.style.setProperty('--spray-y', `${event.clientY - rect.top}px`);
  return { x, y };
}

function eraseSegment(from, to) {
  ctx.globalCompositeOperation = 'destination-out';
  ctx.lineWidth = 100;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(from.x, from.y);
  ctx.lineTo(to.x, to.y);
  ctx.stroke();
  measureCtx.clearRect(0, 0, 27, 48);
  measureCtx.drawImage(canvas, 0, 0, 27, 48);
  const pixels = measureCtx.getImageData(0, 0, 27, 48).data;
  let sum = 0;
  for (let i = 3; i < pixels.length; i += 4) sum += pixels[i];
  updateProgress(100 - sum / (27 * 48 * 255) * 100);
  if (progress >= 65) completeReveal();
}

frame.addEventListener('pointerdown', event => {
  if (!spraying || !inkReady || !event.isPrimary || event.target.closest('button')) return;
  if (event.pointerType === 'mouse' && event.button !== 0) return;
  stopAnimation();
  frame.setPointerCapture(event.pointerId);
  pointerId = event.pointerId;
  previousPoint = pointAt(event);
  frame.classList.add('spraying');
  eraseSegment(previousPoint, { x: previousPoint.x + .1, y: previousPoint.y });
});
frame.addEventListener('pointermove', event => {
  if (pointerId !== event.pointerId || !spraying) return;
  const point = pointAt(event);
  eraseSegment(previousPoint, point);
  previousPoint = point;
});
function endStroke() {
  pointerId = null;
  previousPoint = null;
  frame.classList.remove('spraying');
}
frame.addEventListener('pointerup', endStroke);
frame.addEventListener('pointercancel', endStroke);
toggle.addEventListener('click', () => {
  setSpraying(!spraying);
  if (spraying && innerWidth <= 720) frame.scrollIntoView({ block: 'center', behavior: motion.matches ? 'instant' : 'smooth' });
});
finish.addEventListener('click', () => setSpraying(false));
document.addEventListener('keydown', event => { if (event.key === 'Escape') setSpraying(false); });

function linearReveal(value) {
  if (!inkReady) return;
  if (isLive && value < 100) resetReveal();
  ctx.globalCompositeOperation = 'source-over';
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(inkBase, 0, 0);
  ctx.clearRect(0, 0, canvas.width * value / 100, canvas.height);
  updateProgress(value);
  if (value >= 100) completeReveal();
}
range.addEventListener('input', () => { stopAnimation(); linearReveal(Number(range.value)); });
auto.addEventListener('click', () => {
  if (!inkReady) { playReveal(); return; }
  resetReveal();
  if (motion.matches) { completeReveal(); return; }
  frame.classList.add('spraying');
  const started = performance.now();
  const draw = now => {
    const p = Math.min(1, (now - started) / 850);
    linearReveal((1 - (1 - p) ** 2) * 100);
    frame.style.setProperty('--spray-x', `${p * frame.clientWidth}px`);
    frame.style.setProperty('--spray-y', '50%');
    if (p < 1) animation = requestAnimationFrame(draw);
    else stopAnimation();
  };
  animation = requestAnimationFrame(draw);
});
document.getElementById('resetWash').addEventListener('click', resetReveal);
replay.addEventListener('click', () => {
  if (!video.paused) { video.pause(); return; }
  if (video.ended) video.currentTime = 0;
  playReveal();
});
video.addEventListener('play', () => { replay.textContent = 'Пауза'; });
video.addEventListener('pause', () => { replay.textContent = video.ended ? 'Повторить видео' : 'Продолжить видео'; });
video.addEventListener('ended', () => { replay.textContent = 'Повторить видео'; });

const videoButtons = document.querySelectorAll('[data-video]');
videoButtons.forEach(button => {
  const clip = document.getElementById(button.dataset.video);
  const original = button.textContent;
  const originalLabel = button.getAttribute('aria-label');
  button.addEventListener('click', () => {
    if (clip.paused) {
      if (clip.ended) clip.currentTime = 0;
      clip.play().catch(() => { button.textContent = 'Повторить запуск'; });
    } else clip.pause();
  });
  clip.addEventListener('play', () => { button.textContent = 'Пауза'; button.setAttribute('aria-label', 'Остановить видео'); });
  clip.addEventListener('pause', () => { button.textContent = original; button.setAttribute('aria-label', originalLabel); });
  clip.addEventListener('ended', () => { button.textContent = original; button.setAttribute('aria-label', originalLabel); });
});
if ('IntersectionObserver' in window) {
  const observer = new IntersectionObserver(entries => {
    entries.forEach(entry => { if (!entry.isIntersecting) entry.target.pause(); });
  }, { threshold: .12 });
  document.querySelectorAll('video').forEach(clip => observer.observe(clip));
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) document.querySelectorAll('video').forEach(clip => clip.pause());
});

const pricesDialog = document.getElementById('pricesDialog');
const bookDialog = document.getElementById('bookDialog');
const priceList = document.getElementById('priceList');
const bookingForm = document.getElementById('bookingForm');
const bookingService = document.getElementById('bookingService');
const bookingTimes = document.getElementById('bookingTimes');
const bookingConfirm = document.getElementById('bookingConfirm');
const bookingDone = document.getElementById('bookingDone');
let bookOpener = null;
let priceOpener = null;

Object.entries(services).forEach(([id, service]) => {
  bookingService.append(new Option(`${service.name} · ${service.price}`, id));
  const row = document.createElement('button');
  row.type = 'button';
  row.className = 'price-row';
  row.dataset.book = id;
  const name = document.createElement('b');
  const price = document.createElement('span');
  name.textContent = service.name;
  price.textContent = service.price;
  row.append(name, price);
  priceList.append(row);
});

function renderTimes() {
  const day = new FormData(bookingForm).get('day');
  const times = day === 'Сегодня' ? ['15:00', '16:30', '18:00'] : ['10:00', '13:30', '17:00'];
  bookingTimes.replaceChildren(...times.map(time => {
    const label = document.createElement('label');
    const input = document.createElement('input');
    input.type = 'radio'; input.name = 'time'; input.value = time; input.required = true;
    const text = document.createElement('span');
    text.textContent = time;
    label.append(input, text);
    return label;
  }));
  bookingConfirm.disabled = true;
}

document.addEventListener('click', event => {
  const priceButton = event.target.closest('[data-prices]');
  const bookButton = event.target.closest('[data-book]');
  if (priceButton) {
    priceOpener = priceButton;
    pricesDialog.showModal();
  }
  if (bookButton) {
    bookOpener = pricesDialog.open ? priceOpener : bookButton;
    if (pricesDialog.open) pricesDialog.close();
    bookingForm.reset();
    bookingService.value = bookButton.dataset.book || 'full';
    bookingForm.hidden = false;
    bookingDone.hidden = true;
    renderTimes();
    bookDialog.showModal();
    bookingService.focus();
  }
});
pricesDialog.addEventListener('close', () => { if (!bookDialog.open) priceOpener?.focus(); });
bookDialog.addEventListener('close', () => { bookOpener?.focus(); });
bookingForm.addEventListener('change', event => {
  if (event.target.name === 'day') renderTimes();
  if (event.target.name === 'time') bookingConfirm.disabled = false;
});
bookingForm.addEventListener('submit', event => {
  event.preventDefault();
  const { day, time } = Object.fromEntries(new FormData(bookingForm));
  if (!day || !time) return;
  document.getElementById('bookingSummary').textContent = `${services[bookingService.value].name} · ${day.toLowerCase()} в ${time} · Магистральная, 90/1`;
  bookingForm.hidden = true;
  bookingDone.hidden = false;
  document.getElementById('bookingDoneTitle').focus();
});
