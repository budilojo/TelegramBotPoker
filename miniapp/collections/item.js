/**
 * Карточка предмета или комплекта и общие детали экранов коллекций
 * (переключатель цвета, отметки, кнопки, подписи). Остальные экраны берут их отсюда.
 *
 * Выбранный цвет понятен без различения цвета: светлый нейтральный контур + галочка + слово «выбран».
 * Цены — демонстрационные (SPEC), только в демо и всегда с пометкой.
 */
import { COLORS, COLLECTION, BASE, itemById, itemsOfBundle } from './catalog.js';
import { artImg, itemArt } from './art.js';
import { DEMO_NOTE } from './state.js';
import { buyBlock, confirmSheet } from './purchase.js';
import { gameNames, personal, sourceText } from './shop-model.js';
export { DEMO_NOTE };
export const SLOT_TABS = [['cardback', 'Карты'], ['table', 'Столы'], ['profile', 'Профиль'], ['frame', 'Рамки'], ['badge', 'Значки'], ['chess-board', 'Шахматы'], ['checkers-board', 'Шашки'], ['nardy-board', 'Нарды'], ['battleship-panel', 'Морской бой'], ['unoq-cardback', 'UNOQ'], ['talisman', 'Талисманы']];

export const colorTitle = (id) => COLORS.find((c) => c.id === id)?.title || '';

/** Назначение — одной фразой. Рубашка — только для покера. */
export const PURPOSE = {
  cardback: 'Рубашка закрытых карт за покерным столом. Друзья видят оформление ваших закрытых карт.',
  table: 'Оформление стола, который создаёте вы: покер и дурак. Его видят все за этим столом.',
  profile: 'Рамка аватара и знак рядом с именем в лобби и в итогах игры. Их видят участники.',
  bundle: 'Три предмета одной коллекции: рубашка, стол и знак профиля.',
};
export const WHERE = { cardback: 'Покер', table: 'Покер и дурак', profile: 'Лобби и итоги' };
export const WHEN = {
  cardback: 'Применится со следующей раздачи',
  table: 'Применится со следующей раздачи',
  profile: 'Применится сразу',
};

export const slotTitle = (slot) => SLOT_TABS.find(([s]) => s === slot)?.[1] || '';
export const itemTitle = (id) => itemById(id)?.title || id;

/** Только демо: «99 Stars · цена демонстрационная». Цены нет — строки нет (ничего не придумываем). */
export const priceNote = (it) => it.price == null ? '' : `${it.price} Stars · цена демонстрационная`;
/** Цена в звёздах с точками: 1.000 ⭐. */
export const starsText = (n) => `${String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.')} ⭐`;
/** Цена сервера, только если продажи открыты; иначе null — показываем «Скоро». */
export const openPrice = (snap, id) => (snap.shop?.open && snap.shop.offers?.[id]?.price) || null;

/** Отметка состояния предмета для витрины и карточки. */
export function stateOf(store, snap, id) {
  const it = itemById(id);
  if (!it) return { key: 'none', text: '' };
  // Продажи закрыты или цены нет — «Скоро»: ни цены, ни служебных пометок.
  const free = () => (snap.demo || !snap.shop ? { key: 'free', text: 'Доступно' }
    : openPrice(snap, id) ? { key: 'free', text: starsText(openPrice(snap, id)) } : { key: 'free', text: 'Скоро' });
  if (it.kind === 'bundle') {
    const have = itemsOfBundle(id).filter((x) => snap.owned.includes(x)).length;
    const all = itemsOfBundle(id).length;
    if (have === all) return { key: 'owned', text: 'В коллекции' };
    if (have > 0) return { key: 'partial', text: `${snap.demo ? 'Получено' : 'Есть'} ${have} из ${all}` };
    return free();
  }
  const c = snap.choice[it.slot];
  if (snap.owned.includes(id) && c?.item === id) return snap.pending[it.slot] ? { key: 'pending', text: 'Применится со следующей партии' } : { key: 'applied', text: 'Надето' };
  if (snap.owned.includes(id)) return { key: 'owned', text: 'В коллекции' };
  return free();
}

/** Плашка-отметка. Значок в тексте — чтобы состояние не держалось на цвете. */
export function badge(h, state) {
  const mark = { owned: '✓ ', applied: '✓ ', pending: '◷ ', partial: '◐ ' }[state.key] || '';
  return h(`span.col-badge.${state.key}`, mark + state.text);
}

/** Одна из четырёх подписанных кнопок цвета; выбранная — контур и галочка. */
export function swatches(h, { value, onPick, disabled = false, label = 'Цвет', owned = 'Входит в предмет' }) {
  const group = h('div.col-swatches', { role: 'radiogroup', 'aria-label': label });
  for (const c of COLORS) {
    const on = c.id === value;
    const b = h('button.col-sw', {
      type: 'button',
      role: 'radio',
      'aria-checked': on ? 'true' : 'false',
      'data-color': c.id,
      disabled: disabled || null,
      onclick: () => { if (!on) onPick(c.id); },
    },
    h('span.col-sw-chip', { style: { background: c.bg, '--ink': c.ink }, 'aria-hidden': 'true' }),
    h('span.col-sw-name', c.title),
    h('span.col-check', { 'aria-hidden': 'true', html: on ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>' : '' }),
    on ? h('span.col-sr', ' (выбран)') : null);
    group.append(b);
  }
  void owned;
  return group;
}

/** Кнопка с занятостью: пока ждём ответ — «Ждём ответ…», повторное нажатие невозможно. */
export function btn(h, { text, cls = '', onClick, disabled = false, busy = false, aria }) {
  return h(`button.col-btn${cls ? '.' + cls : ''}`, {
    type: 'button',
    disabled: disabled || busy || null,
    'aria-busy': busy ? 'true' : null,
    'aria-disabled': disabled || busy ? 'true' : null,
    onclick: (e) => { if (disabled || busy) return e.preventDefault(); onClick?.(e); },
    ...(aria ? { 'aria-label': aria } : {}),
  }, busy ? 'Ждём ответ сервера…' : text);
}

/** Картинка предмета (миниатюра) в выбранном цвете. */
export function thumb(h, id, color) {
  const it = itemById(id);
  if (!it) return artImg(h, 'x', color, {});
  if (it.collection) return itemArt(h, id);
  const kind = it.kind === 'bundle' ? 'bundle' : `thumb-${it.slot}`;
  return artImg(h, kind, color, { cls: `thumb-${it.kind === 'bundle' ? 'bundle' : it.slot}` });
}

/** Крупная картинка предмета. */
export function hero(h, id, color) {
  const it = itemById(id);
  if (it?.collection) return itemArt(h, id, true);
  if (it?.kind === 'bundle') return artImg(h, 'bundle', color, { cls: 'hero-bundle' });
  if (it?.slot === 'cardback') return artImg(h, 'cardback', color, { detail: true, cls: 'hero-card' });
  if (it?.slot === 'table') return artImg(h, 'thumb-table', color, { cls: 'hero-table' });
  return artImg(h, 'frame', color, { detail: true, cls: 'hero-frame' });
}

/** Состав комплекта: три строки с отметкой «в коллекции / не получено». */
export function composition(h, snap, onOpen, bundle = 'graphit-bundle') {
  return h('ul.col-list', itemsOfBundle(bundle).map((id) => {
    const owned = snap.owned.includes(id);
    return h('li', h('button.col-row', { type: 'button', onclick: () => onOpen(id) },
      h('span.col-row-title', itemTitle(id)),
      h('span.col-row-state', owned ? '✓ В вашей коллекции' : 'Не получено')));
  }));
}

/** Описание карточки предмета; то, что одинаково для предмета и комплекта. */
export function facts(h, id) {
  const it = itemById(id);
  if (!it) return null;
  const slot = it.kind === 'bundle' ? 'bundle' : it.slot;
  const row = (term, text) => h('div.col-fact', h('dt', term), h('dd', text));
  return h('div.col-facts',
    h('p.col-purpose', it.description || PURPOSE[slot]),
    h('dl.col-facts-list',
      row('Где видно', gameNames(it)),
      row('Срок', 'Пока работает приложение'),
      it.collection ? null : row('Цвета', 'Все 4 цвета включены')));
}

export { BASE, COLLECTION };

/* ------------------------------------------------------------ экран карточки */

/**
 * Карточка предмета/комплекта. `ctx` — из index.js: { h, store, snap, go, color, setColor, route }.
 * Выдача — только запросом к серверу; успех покажет `index.js` после ответа (экран «Получено»).
 */
export function renderItem(ctx) {
  const { h, store, snap } = ctx;
  const id = ctx.route.id;
  const it = itemById(id);
  if (!it) return h('div.col-empty', h('p', 'Такого предмета нет.'));
  const color = ctx.color(id);
  const st = stateOf(store, snap, id);
  const bundle = it.kind === 'bundle';
  const own = store.own(id);
  const partial = bundle && st.key === 'partial';
  const waiting = !!snap.busy;
  const grantBusy = snap.busy?.op === 'grant' && snap.busy.item === id;
  const locked = snap.link !== 'ok' || !snap.visible;

  const actions = [];
  // Одна главная кнопка: своё — «Надеть», можно купить — кнопка покупки (purchase.js), иначе — «Примерить».
  // Примерка ничего не отправляет и прав не даёт (fitting.js).
  const buyable = !own && !snap.demo && !partial && !!openPrice(snap, id) && !itemsOfBundle(id).some((x) => snap.owned.includes(x));
  const tryOn = btn(h, { text: 'Примерить', cls: own || buyable || snap.demo ? 'secondary' : 'primary', onClick: () => ctx.go({ name: 'fit', id }), disabled: locked && !snap.loaded });
  if (!own && !buyable) actions.push(tryOn);
  if (own) {
    actions.push(h('p.col-owned', { role: 'status' }, '✓ Уже в вашей коллекции',
      sourceText(snap.sources[id] || (bundle ? snap.sources[it.includes[0]] : [])) ? h('span.col-owned-src', ` · ${sourceText(snap.sources[id] || (bundle ? snap.sources[it.includes[0]] : []))}`) : null));
    if (!bundle) {
      const same = snap.choice[it.slot]?.item === id && snap.choice[it.slot]?.color === color;
      actions.push(btn(h, { text: same ? 'Надето' : 'Надеть', cls: 'primary', busy: snap.busy?.op === 'apply', disabled: locked || waiting || same || (!!it.collection && snap.v !== 2), onClick: () => store.apply(it.slot, id, color) }));
      if (same) actions.push(btn(h, { text: 'Снять', cls: 'secondary', disabled: locked || waiting, onClick: () => store.clear(it.slot) }));
      actions.push(h('p.col-note', `${slotTitle(it.slot)} · ${snap.pending[it.slot] ? 'Применится со следующей партии' : 'В лобби — сразу; в начатой партии — со следующей партии'}`));
      if (!personal(it.slot)) actions.push(h('p.col-note', 'Общий стол выбирает хост. Ваш выбор сохранится для ваших столов.'));
    }
    if (bundle && snap.v === 2) {
      const applied = it.includes.every(x => snap.choice[itemById(x).slot]?.item === x && snap.choice[itemById(x).slot]?.color === color);
      actions.push(btn(h, { text: applied ? 'Комплект надет' : 'Надеть комплект', cls: 'primary', disabled: locked || waiting || applied, onClick: () => store.applyBundle(id, color) }));
      if (applied) actions.push(h('p.col-note', { role: 'status' }, it.includes.some(x => snap.pending[itemById(x).slot]) ? 'Применится со следующей партии' : 'Комплект применён'));
    }
    actions.push(tryOn);
    actions.push(btn(h, { text: 'Открыть в «Моих вещах»', cls: 'ghost', onClick: () => ctx.go({ name: 'inventory', tab: bundle ? 'cardback' : it.slot }) }));
  } else if (!snap.demo) {
    // Магазин: состав, цена сервера и условия до кнопки покупки (purchase.js); без цены — без кнопки.
    actions.push(...buyBlock(ctx, it));
    if (buyable) actions.push(tryOn);
  } else if (partial) {
    const miss = store.missing(id).map(itemTitle).join(', ');
    actions.push(h('p.col-note', { role: 'status' }, `Уже есть: ${itemsOfBundle(id).filter((x) => snap.owned.includes(x)).map(itemTitle).join(', ')}. Не хватает: ${miss}.`));
    actions.push(btn(h, { text: 'Получить комплект', disabled: true }));
    actions.push(h('p.col-note', 'Получить весь комплект сразу сейчас нельзя: цена дополнения комплекта ещё не утверждена. Получите недостающие предметы по одному — откройте их из состава ниже.'));
  } else {
    actions.push(btn(h, { text: 'Получить для демонстрации', cls: 'primary', busy: grantBusy, disabled: locked || waiting, onClick: () => ctx.grant(id) }));
    actions.push(h('p.col-note.demo', DEMO_NOTE));
  }

  if (it.collection && snap.v !== 2) actions.push(h('p.col-note', { role: 'status' }, 'Сервер ещё не поддерживает эти вещи. Переоткройте Mini App после обновления.'));
  return h('div.col-item',
    h('div.col-hero', hero(h, id, color)),
    h('div.col-titlebar', h('h2.col-name', it.title), h('span', { role: 'status', 'aria-live': 'polite' }, badge(h, st)),
      h('p.col-kind', bundle ? `Набор · ${it.includes.length} ${it.includes.length === 3 ? 'вещи' : 'вещей'}` : slotTitle(it.slot))),
    facts(h, id),
    // Цвет: у комплекта его нет — у каждого предмета свой (внутри состава).
    bundle || it.collection ? null : h('section.col-block',
      h('h3.col-cap', 'Цвет'),
      swatches(h, { value: color, onPick: (c) => ctx.setColor(id, c), label: `Цвет: ${it.title}` }),
      h('p.col-note', 'Выберите цвет — картинка изменится. Все 4 цвета входят в предмет, доплаты за цвет нет.')),
    bundle ? h('section.col-block',
      h('h3.col-cap', 'Состав'),
      composition(h, snap, (x) => ctx.go({ name: 'item', id: x }), id)) : null,
    snap.demo && priceNote(it) ? h('p.col-price', priceNote(it)) : null,
    h('div.col-actions', actions),
    buyable && ctx.route.confirm === id ? confirmSheet(ctx, it, openPrice(snap, id)) : null);
}
