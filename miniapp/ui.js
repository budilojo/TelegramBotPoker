/**
 * What every screen of the Mini App shares: a tiny DOM builder, numbers as
 * 1.000.000, card pictures, haptics, motion (rolling counters, one-shot
 * animations, things in flight), the toast, the bottom sheets and the
 * clocks. No game in here — the hub, the poker table and the durak table
 * all build on it.
 */
const DEFAULT_BACK = '/cards/back.svg';

export const tg = window.Telegram?.WebApp || null;
export const $app = document.getElementById('app');
const $sheets = document.getElementById('sheet-root');
const $toast = document.getElementById('toast');

/* ---------------------------------------------------------------- helpers */

/** h('div.a.b', {attrs}, ...children) — a tiny DOM builder. */
export function h(tag, attrs, ...kids) {
  const [name, ...cls] = tag.split('.');
  const el = document.createElement(name || 'div');
  if (cls.length) el.className = cls.join(' ');
  if (attrs && (typeof attrs !== 'object' || attrs instanceof Node || Array.isArray(attrs))) {
    kids.unshift(attrs);
    attrs = null;
  }
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className += (el.className ? ' ' : '') + v;
    else if (k === 'style' && typeof v === 'object') {
      // CSS custom properties (--h) only take setProperty; plain keys go straight in.
      for (const [sk, sv] of Object.entries(v)) {
        if (sk.startsWith('--')) el.style.setProperty(sk, String(sv));
        else el.style[sk] = sv;
      }
    }
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'html') el.innerHTML = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) {
    if (kid == null || kid === false) continue;
    el.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
  }
  return el;
}

/** 1000000 -> "1.000.000": the same grouping as the bot's messages in the group. */
export const fmt = (n) => {
  const v = Math.round(Number(n) || 0);
  return (v < 0 ? '−' : '') + String(Math.abs(v)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
};
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const cardImg = (code, cls = '') => h(`img.card${cls ? '.' + cls : ''}`, { src: `/cards/${code}.svg`, alt: code, draggable: 'false' });
/** Базовая рубашка. Публичную рубашку места добавляет collections/look-view.js. */
export const backImg = (cls = '') => cardImg('back', cls);
// Первый СИМВОЛ, а не первая половина пары: у «🤖 Вася» name[0] — обрубок эмодзи, на аватаре «�».
export const initial = (name) => ([...String(name || '?').trim()][0] || '?').toUpperCase();
export const STAGE = { preflop: 'Префлоп', flop: 'Флоп', turn: 'Тёрн', river: 'Ривер' };

export const haptic = {
  tap: () => tg?.HapticFeedback?.impactOccurred?.('medium'),
  soft: () => tg?.HapticFeedback?.selectionChanged?.(),
  turn: () => tg?.HapticFeedback?.notificationOccurred?.('warning'),
  win: () => tg?.HapticFeedback?.notificationOccurred?.('success'),
  err: () => tg?.HapticFeedback?.notificationOccurred?.('error'),
};

/* ----------------------------------------------------------------- motion */

/*
 * The whole screen is rebuilt from every state the server sends, so motion
 * cannot live in the DOM. It lives here, keyed by WHAT is moving (this hand's
 * second board card, this seat's stack): a rebuilt element picks up the same
 * animation where the old one left off instead of restarting or snapping.
 */
export const REDUCED = !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
export const EASE = 'cubic-bezier(0.22, 1, 0.36, 1)';
const easeOut = (t) => 1 - Math.pow(1 - t, 3);
const $fx = document.getElementById('fx');

/** Numbers that roll to their new value: stacks, the pot. */
const counters = new Map(); // key -> { value, from, to, t0, dur, delay }
let raf = 0;

/** The value to print for `key` right now; starts rolling toward `target` if it moved. */
export function countTo(key, target, { up = {}, down = {} } = {}) {
  let c = counters.get(key);
  if (!c) {
    counters.set(key, { value: target, to: target });
    return target;
  }
  if (c.to !== target) {
    const o = target > c.value ? up : down;
    Object.assign(c, { from: c.value, to: target, t0: performance.now(), dur: o.dur ?? 400, delay: o.delay ?? 0 });
    if (REDUCED) c.value = target;
    else if (!raf) raf = requestAnimationFrame(rollCounters);
  }
  return c.value;
}

export function rollCounters(now) {
  raf = 0;
  let busy = false;
  for (const [key, c] of counters) {
    if (c.value === c.to) continue;
    const p = clamp((now - c.t0 - c.delay) / c.dur, 0, 1);
    c.value = p >= 1 ? c.to : c.from + (c.to - c.from) * easeOut(p);
    const rising = c.to > c.from && p > 0 && p < 1;
    for (const el of document.querySelectorAll(`[data-ctr="${key}"]`)) {
      el.textContent = fmt(c.value);
      el.classList.toggle('up', rising);
    }
    if (c.value !== c.to) busy = true;
  }
  if (busy) raf = requestAnimationFrame(rollCounters);
}

/** A counting number element. */
export const counter = (tag, key, target, opts) => h(tag, { 'data-ctr': key }, fmt(countTo(key, target, opts)));

/** One-shot animations, keyed so a rebuilt element continues instead of replaying. */
const started = new Map(); // key -> start time
let queued = [];

/** Animate `el` once per `key`; `frames` may be a function of the laid-out page. */
export function animateOnce(el, key, frames, opts) {
  if (!REDUCED && el) queued.push({ el, key, frames, opts });
  return el;
}

/**
 * Run after the screen is in the DOM: positions exist, and animations attach
 * to live nodes. `still`: the first picture after opening the table shows
 * things as they are — a hand dealt a minute ago is not dealt again.
 */
export function flushAnimations({ still = false } = {}) {
  const now = performance.now();
  for (const { el, key, frames, opts } of queued) {
    if (!el.isConnected) continue;
    let t0 = started.get(key);
    if (t0 == null) started.set(key, (t0 = still ? -Infinity : now));
    const elapsed = now - t0;
    if (elapsed >= (opts.delay || 0) + opts.duration) continue;
    const a = el.animate(typeof frames === 'function' ? frames(el) : frames, { easing: EASE, fill: 'backwards', ...opts });
    a.currentTime = elapsed;
  }
  // Forget only what is no longer on screen: forgetting a key that is would play it again.
  if (started.size > 400) {
    const onScreen = new Set(queued.map((q) => q.key));
    for (const k of started.keys()) if (!onScreen.has(k)) started.delete(k);
  }
  queued = [];
}

/** Centre of an element, in viewport pixels. */
export function centerOf(el) {
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}

/** Offset from `el` to `target`, for "fly in from there" keyframes. */
export function offsetTo(el, target) {
  if (!target) return { dx: 0, dy: -40 };
  const a = centerOf(el);
  const b = centerOf(target);
  return { dx: b.x - a.x, dy: b.y - a.y };
}

/** Something drawn on the effects layer, above the table, gone when it has played. */
export function spawn(tag, at, frames, opts, attrs = null) {
  if (REDUCED || !$fx) return null;
  const el = h(tag, attrs);
  el.style.left = `${at.x}px`;
  el.style.top = `${at.y}px`;
  $fx.append(el);
  // 'forwards', not 'both': an effect waiting for its turn must not sit on screen.
  const a = el.animate(frames, { easing: EASE, fill: 'forwards', ...opts });
  a.onfinish = () => el.remove();
  a.oncancel = () => el.remove();
  return el;
}

/** Chips flying from one place to another in a little arc. */
export function flyChips(fromEl, toEl, { n = 4, delay = 0, dur = 620, stagger = 60 } = {}) {
  if (!fromEl || !toEl) return;
  const a = centerOf(fromEl);
  const b = centerOf(toEl);
  for (let i = 0; i < n; i++) {
    const jx = (Math.random() - 0.5) * 22;
    const jy = (Math.random() - 0.5) * 12;
    const mx = (b.x - a.x) / 2 + jx;
    const my = (b.y - a.y) / 2 - 26 + jy;
    spawn(`div.fx-chip.c${i % 3}`, a, [
      { transform: 'translate(0, 0) scale(0.5)', opacity: 0 },
      { transform: `translate(${mx}px, ${my}px) scale(1)`, opacity: 1, offset: 0.45 },
      { transform: `translate(${b.x - a.x}px, ${b.y - a.y}px) scale(0.85)`, opacity: 1, offset: 0.88 },
      { transform: `translate(${b.x - a.x}px, ${b.y - a.y}px) scale(0.3)`, opacity: 0 },
    ], { duration: dur, delay: delay + i * stagger, easing: 'cubic-bezier(0.3, 0.7, 0.4, 1)' });
  }
}

/** A player folds: their two cards slide into the middle and vanish. */
export function muck(fromEl, toEl) {
  if (!fromEl || !toEl) return;
  const a = centerOf(fromEl);
  const b = centerOf(toEl);
  [-1, 1].forEach((side, i) => {
    spawn('img.card.fx-card', { x: a.x + side * 6, y: a.y + 14 }, [
      { transform: `rotate(${side * 8}deg)`, opacity: 0.95 },
      { transform: `translate(${b.x - a.x}px, ${b.y - a.y}px) rotate(${side * 40 + 90}deg) scale(0.6)`, opacity: 0 },
    ], { duration: 520, delay: i * 50, easing: 'cubic-bezier(0.5, 0, 0.75, 0)' }, { src: DEFAULT_BACK, alt: '' });
  });
}

/** A gold ring and sparks around a winner. */
export function celebrate(el, { sparks = 0, delay = 0 } = {}) {
  if (!el) return;
  const c = centerOf(el);
  spawn('div.fx-burst', c, [
    { transform: 'scale(0.3)', opacity: 0.95 },
    { transform: 'scale(2.6)', opacity: 0 },
  ], { duration: 900, delay });
  for (let i = 0; i < sparks; i++) {
    const ang = (i / sparks) * Math.PI * 2 + Math.random() * 0.4;
    const dist = 38 + Math.random() * 34;
    spawn('div.fx-spark', c, [
      { transform: 'translate(0, 0) scale(1)', opacity: 1 },
      { transform: `translate(${Math.cos(ang) * dist}px, ${Math.sin(ang) * dist}px) scale(0.2)`, opacity: 0 },
    ], { duration: 750 + Math.random() * 250, delay: delay + Math.random() * 120, easing: 'cubic-bezier(0.1, 0.8, 0.3, 1)' });
  }
}

/** Your turn: the edges of the screen breathe green once. */
export function edgeGlow() {
  spawn('div.fx-edge', { x: 0, y: 0 }, [{ opacity: 0 }, { opacity: 1, offset: 0.3 }, { opacity: 0 }], { duration: 1100 });
}

let toastTimer = null;
export function toast(text, ms = 2600) {
  $toast.textContent = text;
  $toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $toast.classList.remove('show'), ms);
}

/* ------------------------------------------------------------------- share */

/**
 * «Поделиться»: сервер прислал заготовку сообщения (`id`) и запасные текст со
 * ссылкой. Лучший путь — `shareMessage`: Telegram даёт выбрать чат и отправляет
 * сообщение ОТ ИМЕНИ человека, а внизу — имя бота и кнопка «играть».
 * Не вышло (старый клиент Telegram, заготовки нет) — обычное «поделиться
 * ссылкой» с тем же текстом: тоже от имени человека, тоже с адресом бота.
 */
export function openShare({ id, text, link }) {
  if (id && typeof tg?.shareMessage === 'function') {
    try {
      tg.shareMessage(id, (sent) => { if (sent) haptic.win(); });
      return;
    } catch {
      /* клиент не умеет — запасной путь ниже */
    }
  }
  const url = `https://t.me/share/url?url=${encodeURIComponent(link || '')}&text=${encodeURIComponent(text || '')}`;
  if (tg?.openTelegramLink) tg.openTelegramLink(url);
  else if (link && navigator.clipboard?.writeText) {
    // Совсем без Telegram-клиента: пересылать нечем — кладём ссылку в буфер и говорим об этом.
    navigator.clipboard.writeText(link).then(
      () => toast('Ссылка скопирована — отправьте её другу.'),
      () => window.open(url, '_blank', 'noopener'));
  } else window.open(url, '_blank', 'noopener');
}

/* ------------------------------------------------------------------ clocks */

/** Deadlines tick on the page; the server keeps the real time (`now` is its clock). */
export function tickClocks(now) {
  for (const el of document.querySelectorAll('[data-count]')) {
    const left = Math.max(0, Number(el.dataset.count) - now);
    const sec = Math.ceil(left / 1000);
    el.textContent = `${el.dataset.prefix || ''}${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
    el.closest('.your-turn, .dk-role, .ch-clock')?.classList.toggle('urgent', left > 0 && left < 10_000);
  }
  for (const svg of document.querySelectorAll('svg.ring')) {
    const total = Number(svg.dataset.total) || 1;
    const left = Math.max(0, Number(svg.dataset.deadline) - now);
    const C = 2 * Math.PI * 25;
    svg.firstChild.setAttribute('stroke-dashoffset', (C * (1 - left / total)).toFixed(2));
    svg.classList.toggle('low', left < 10_000);
  }
}

/** A ring around an avatar that runs down with the turn timer. */
export function ringSvg(deadline, total) {
  const C = 2 * Math.PI * 25;
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'ring');
  svg.setAttribute('viewBox', '0 0 54 54');
  svg.dataset.deadline = deadline;
  svg.dataset.total = total * 1000;
  const c = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
  c.setAttribute('cx', 27);
  c.setAttribute('cy', 27);
  c.setAttribute('r', 25);
  c.setAttribute('stroke-dasharray', C.toFixed(2));
  svg.append(c);
  return svg;
}

/* --------------------------------------------------------------- клавиатура */

/*
 * Высота экранной клавиатуры — одним числом на всё приложение.
 *
 * Шторка прибита к низу, но к низу РАЗМЕТОЧНОГО окна, а клавиатура ужимает
 * видимое: шторка остаётся под клавиатурой и не знает об этом. Прокручивать
 * к кнопке бесполезно — она не в прокрутке, она за краем.
 *
 * Поэтому меряем высоту клавиатуры и поднимаем шторку ровно на неё. Два
 * источника, берём больший: visualViewport знает любой браузер, а Telegram
 * сообщает свою устойчивую высоту — ту, что остаётся под клавиатурой, — и в
 * его webview она надёжнее.
 *
 * Единственное место, где клавиатура вообще появляется, — ручной ввод суммы
 * в шторке рейза. Поэтому решение нужно одно и навсегда, а не там.
 */
function watchKeyboard() {
  const vv = window.visualViewport;
  const apply = () => {
    const w = tg;
    const byViewport = vv ? window.innerHeight - vv.height - vv.offsetTop : 0;
    const byTelegram = w?.viewportHeight && w?.viewportStableHeight
      ? w.viewportHeight - w.viewportStableHeight : 0;
    const kb = Math.round(Math.max(0, byViewport, byTelegram));
    // Мелочь в пару пикселей — это не клавиатура, а округление адресной строки.
    document.documentElement.style.setProperty('--kb', `${kb > 80 ? kb : 0}px`);
  };
  vv?.addEventListener('resize', apply);
  vv?.addEventListener('scroll', apply);
  tg?.onEvent?.('viewportChanged', apply);
  apply();
}
watchKeyboard();

/* -------------------------------------------------------------- пересчёт */

/*
 * Раскладка стола (покер, дурак) меряет экран и то, что на нём лежит. Если
 * мерить посреди анимации, плашка в полёте ещё маленькая, карта ещё у
 * колоды — и раскладка выбирает масштаб по картинке, которой через полсекунды
 * не будет; а следующий пересчёт — только с новым состоянием. Поэтому:
 * пересчитать сразу (окно уже другое) и ещё раз, когда всё, что сейчас
 * движется, доиграет. Плюс возврат из фона: пока приложение было свёрнуто,
 * окно могло поменяться без события resize (iPhone, Telegram).
 */
const relayouts = new Set();
let settleWait = 0;

function runRelayouts() {
  for (const fn of relayouts) fn();
}

/** Конечные анимации на странице, кроме эффектов поверх стола (они не на столе). */
function movingNow() {
  return document.getAnimations().filter((a) => {
    const t = a.effect?.getComputedTiming?.();
    return a.playState !== 'finished' && t && Number.isFinite(t.endTime) && !a.effect.target?.closest?.('#fx');
  });
}

/** Пересчитать раскладку сейчас и ещё раз, когда доиграет то, что движется. */
export function relayoutSoon() {
  runRelayouts();
  const n = ++settleWait;
  const moving = movingNow();
  if (!moving.length) return;
  const later = () => n === settleWait && runRelayouts();
  // finished у отменённой анимации отклоняется — нам всё равно, чем кончилась.
  Promise.allSettled(moving.map((a) => a.finished)).then(() => requestAnimationFrame(later));
}

/** Экран стола сообщает, как разложить себя заново. */
export function onRelayout(fn) {
  relayouts.add(fn);
}

/**
 * Раскладка зависит от размера самого стола, а не от события окна: в Telegram на
 * iPhone окно раскрывается и меняется без resize (а viewportChanged приходит до того,
 * как вёрстка применила новую высоту), и тогда сукно остаётся нарисованным по
 * старой высоте, а борд и банк — по новой, внизу, мимо сукна. Поэтому экран стола
 * просит следить за самой коробкой (`watchBox`): поменялся размер — пересчитать.
 */
let boxWatcher = null;
let boxWatched = null;
let boxSize = '';
export function watchBox(el) {
  if (!el || el === boxWatched || typeof ResizeObserver === 'undefined') return;
  boxWatcher ??= new ResizeObserver(() => {
    const r = boxWatched?.getBoundingClientRect();
    const size = r ? `${Math.round(r.width)}x${Math.round(r.height)}` : '';
    if (size === boxSize) return;
    boxSize = size;
    relayoutSoon();
  });
  if (boxWatched) boxWatcher.unobserve(boxWatched);
  boxWatched = el;
  const r = el.getBoundingClientRect();
  boxSize = `${Math.round(r.width)}x${Math.round(r.height)}`;
  boxWatcher.observe(el);
}

window.addEventListener('resize', relayoutSoon);
tg?.onEvent?.('viewportChanged', relayoutSoon);
document.addEventListener('visibilitychange', () => { if (!document.hidden) relayoutSoon(); });

/* ------------------------------------------------------------------ sheets */

/*
 * Everything that is not the main screen slides up over it and goes away.
 * `build()` is called again whenever a new state arrives, so a sheet always
 * shows the truth; returning null closes it.
 */
let openSheet = null;
let sheetOpts = {};
export const sheetRenderers = {};

/** The name of the sheet on screen, or null. */
export const currentSheet = () => openSheet;

/**
 * «Оболочка» шторки — затемнение, сама `.sheet` (она и прокручивается) и
 * ручка — создаётся один раз и живёт, пока шторка открыта. Перерисовка
 * заменяет только содержимое внутри неё, поэтому браузер сам сохраняет
 * `scrollTop`, а анимация появления не играет заново (docs/scroll.md).
 */
let shell = null; // { sheet, content }
let sheetOpener = null;

/** Только верхний слой доступен клавиатуре и средствам чтения экрана. */
export function syncLayers() {
  const collections = !!document.querySelector('.col-root');
  $app.inert = collections || !!shell;
  $sheets.inert = collections;
}

const TABBABLE = 'button, a[href], input, textarea, select, [tabindex]';
export function trapFocus(e, root, dismiss) {
  if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); dismiss(); return; }
  if (e.key !== 'Tab') return;
  const els = [...root.querySelectorAll(TABBABLE)].filter(el => !el.disabled && el.tabIndex >= 0 && el.getClientRects().length && !el.closest('[inert]'));
  const at = els.indexOf(document.activeElement);
  if (!els.length) { e.preventDefault(); root.focus({ preventScroll: true }); }
  else if (e.shiftKey && at <= 0) { e.preventDefault(); els.at(-1).focus(); }
  else if (!e.shiftKey && (at < 0 || at === els.length - 1)) { e.preventDefault(); els[0].focus(); }
}

export function showSheet(name, build, opts = {}) {
  // Та же шторка уже открыта (например, «К урокам» в форме) — оболочка остаётся.
  // Прежнее сообщение не висит поверх только что открытого окна (T-22); новые — показываются как обычно.
  if (!openSheet) { sheetOpener = document.activeElement; $toast?.classList.remove('show'); }
  if (openSheet !== name) shell = null;
  openSheet = name;
  sheetOpts = opts;
  sheetRenderers[name] = () => {
    if (openSheet !== name) return;
    const body = build();
    if (!body) return closeSheet();
    if (shell && shell.sheet.isConnected) {
      // Шторку пересобирают на каждое обновление стола. Человек в это время мог
      // печатать в поле (настройки стола): без этого поле теряло фокус, клавиатура
      // закрывалась и курсор прыгал в начало. Запоминаем, какое поле в фокусе,
      // и возвращаем фокус и курсор в то же поле новой копии.
      const keep = focusMemo(shell.content);
      const scroll = shell.sheet.scrollTop;
      shell.content.replaceWith(body);
      shell.content = body;
      shell.sheet.setAttribute('aria-label', body.querySelector('h3, h2, h1')?.textContent || 'Окно игры');
      restoreFocus(body, keep);
      shell.sheet.scrollTop = scroll;
      return;
    }
    const sheet = h('div.sheet', {
      role: 'dialog', 'aria-modal': 'true', tabindex: '-1',
      'aria-label': body.querySelector('h3, h2, h1')?.textContent || 'Окно игры',
      onkeydown: e => trapFocus(e, sheet, () => closeSheet(true)),
    }, h('div.grab', { 'aria-hidden': 'true' }), body,
    h('button.btn.sheet-dismiss', { type: 'button', onclick: () => closeSheet(true) }, 'Закрыть окно'));
    shell = { sheet, content: body };
    $sheets.replaceChildren(h('div.backdrop', { onclick: () => closeSheet(true) }), sheet);
    syncLayers();
    sheet.focus({ preventScroll: true });
    document.dispatchEvent(new Event('navigationchange'));
  };
  sheetRenderers[name]();
}

const FIELDS = 'input, textarea, select, button, [tabindex]';

/** Какое поле шторки сейчас в фокусе (порядковый номер) и где в нём курсор. */
export function focusMemo(root) {
  const a = document.activeElement;
  if (!a || !root.contains(a) || !a.matches?.(FIELDS)) return null;
  const idx = [...root.querySelectorAll(FIELDS)].indexOf(a);
  if (idx < 0) return null;
  let start = null; let end = null;
  try { start = a.selectionStart; end = a.selectionEnd; } catch { /* number: курсора нет */ }
  return { idx, start, end };
}

/** Вернуть фокус полю с тем же номером в пересобранной шторке; недоступное поле — не трогаем. */
export function restoreFocus(root, memo) {
  if (!memo) return;
  const el = root.querySelectorAll(FIELDS)[memo.idx];
  if (!el || el.disabled) return;
  el.focus({ preventScroll: true });
  if (memo.start != null) {
    try { el.setSelectionRange(memo.start, memo.end); } catch { /* number */ }
  } else if (el.matches('input, textarea')) {
    // У числового поля курсора для чтения нет, а новая копия ставит его в начало:
    // человек печатает в конец, так что переписанное значение уводит курсор в конец.
    const v = el.value; el.value = ''; el.value = v;
  }
}

/** @param byUser  swiped or tapped away (then `onDismiss` is told) */
export function closeSheet(byUser = false) {
  if (byUser) sheetOpts.onDismiss?.();
  openSheet = null;
  sheetOpts = {};
  shell = null;
  $sheets.replaceChildren();
  syncLayers();
  if (sheetOpener?.isConnected) sheetOpener.focus({ preventScroll: true });
  sheetOpener = null;
  document.dispatchEvent(new Event('navigationchange'));
}

/** Redraw the open sheet from the current state. */
export function refreshSheet() {
  if (openSheet && sheetRenderers[openSheet]) sheetRenderers[openSheet]();
}

/**
 * Initials in a coloured circle — the same avatar at every table. With an
 * `avatarId` from the fixed set (av01…av12) a picture lies on top of the
 * initial: first /avatars/<id>.png, if it is missing /avatars/<id>.svg, if
 * that is missing too the picture goes away and the initial stays. The id is
 * checked against the pattern here as well — no path ever comes from data.
 */
export const AVATAR_ID = /^av\d{2}$/;
/**
 * Настоящие PNG лежат в `miniapp/avatars/` (av01…av04, av06…av12; `av05` нет).
 * `true` — клиент берёт PNG, при ошибке загрузки — временный SVG, потом инициал.
 * Если файлов нет совсем, поставить `false`, иначе 404 на каждый аватар
 * (`docs/profile.md`, «подключить аватарки»).
 */
export const AVATAR_PNG = true;
/** Версия набора картинок: заменили файлы — поднять число, и кэш телефона обновится (`docs/profile.md`). */
export const AVATAR_VER = 1;
export function avatar(name, hue, cls = '', avatarId = null) {
  const el = h(`div.av${cls ? '.' + cls : ''}`, { style: { '--h': hue } }, initial(name));
  if (typeof avatarId === 'string' && AVATAR_ID.test(avatarId)) {
    const img = h('img.av-img', { src: `/avatars/${avatarId}.${AVATAR_PNG ? 'png?v=' + AVATAR_VER : 'svg'}`, alt: '', draggable: 'false' });
    let tried = AVATAR_PNG ? 'png' : 'svg';
    img.addEventListener('error', () => {
      if (tried === 'png') {
        tried = 'svg';
        img.src = `/avatars/${avatarId}.svg`;
      } else img.remove();
    });
    el.append(img);
  }
  return el;
}
