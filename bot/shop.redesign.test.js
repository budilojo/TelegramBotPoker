/**
 * Магазин пятого пакета (W): сетка, «Скоро» при закрытых продажах, одна главная кнопка,
 * окно подтверждения покупки и «Мои вещи». Экраны строятся на маленьком поддельном DOM —
 * так видно всё, что получил бы игрок, без браузера. Браузер — tools/e2e-cosmetics-shop.mjs,
 * покупка целиком — tools/e2e-payments.mjs; «на зубы» — node tools/cosmetics-shop-teeth.mjs.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

/* -------- поддельный DOM: ровно то, чем пользуются экраны магазина -------- */
class Node {
  constructor(tag) { this.tag = tag; this.attrs = {}; this.kids = []; this.on = {}; this.classList = { add: (c) => { this.cls.push(c); } }; this.cls = []; this.dataset = {}; this.style = { setProperty() {} }; }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  getAttribute(k) { return this.attrs[k] ?? null; }
  addEventListener(k, f) { this.on[k] = f; }
  append(...xs) { this.kids.push(...xs); }
  replaceChildren(...xs) { this.kids = xs; }
  get firstChild() { return this.kids[0]; }
}
globalThis.document = { createElementNS: (_, tag) => new Node(tag) };
const h = (tag, attrs, ...kids) => {
  const [name, ...cls] = tag.split('.');
  const el = new Node(name || 'div');
  el.cls = cls;
  if (attrs && (typeof attrs !== 'object' || attrs instanceof Node || Array.isArray(attrs))) { kids.unshift(attrs); attrs = null; }
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.on[k.slice(2)] = v;
    else if (k !== 'style' && k !== 'html') el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) if (kid != null && kid !== false) el.kids.push(kid instanceof Node ? kid : String(kid));
  return el;
};
const walk = (n, out = []) => { if (n instanceof Node) { out.push(n); n.kids.forEach((k) => walk(k, out)); } return out; };
const text = (n) => typeof n === 'string' ? n : n instanceof Node ? n.kids.map(text).join(' ') : '';
const find = (root, pred) => walk(root).filter(pred);
const byAct = (root, act) => find(root, (n) => n.attrs['data-act'] === act);
const buttons = (root, name) => find(root, (n) => n.tag === 'button' && text(n).trim() === name);

const { renderShowcase } = await import('../miniapp/collections/showcase.js');
const { renderItem, stateOf } = await import('../miniapp/collections/item.js');
const { renderInventory } = await import('../miniapp/collections/inventory.js');
const { CATEGORIES, filteredItems, sections } = await import('../miniapp/collections/shop-model.js');
const { ITEMS, itemById } = await import('../miniapp/collections/catalog.js');
const { SHOP_NOTE } = await import('../miniapp/collections/state.js');

const OFFERS = Object.fromEntries(ITEMS.map((it) => [it.id, { price: 1000 }]));
function setup({ open = false, owned = [], sources = {}, choice = {}, route = { name: 'showcase' }, filters = {}, appearance = { frame: null, badge: null } } = {}) {
  const calls = [];
  const snap = {
    link: 'ok', loaded: true, visible: true, v: 2, demo: false, shopEnabled: true,
    shop: { open, test: false, terms: '1.0', offers: OFFERS },
    owned, sources: Object.fromEntries(owned.map((id) => [id, sources[id] || ['purchase']])), choice, pending: {}, appearance, busy: null,
  };
  const store = {
    own: (id) => owned.includes(id), missing: () => [],
    apply: (...a) => calls.push(['apply', ...a]), clear: (...a) => calls.push(['clear', ...a]), grant: (...a) => calls.push(['grant', ...a]),
  };
  const pay = { phase: { name: 'idle' }, busy: () => false, buy: (id) => calls.push(['buy', id]) };
  const ctx = {
    h, store, pay, snap, route, filters: { game: '', category: '', collection: '', ...filters },
    color: (id) => itemById(id)?.collection ? 'default' : 'graphite', go: (r) => calls.push(['go', r]), replace: (r) => calls.push(['replace', r]),
    setFilters: (p) => calls.push(['filters', p]), setColor() {},
    askBuy: (id) => calls.push(['ask', id]), cancelBuy: () => calls.push(['cancel']), trap() {}, thumb: () => h('span.col-art'),
  };
  return { ctx, calls, snap };
}

test('магазин: продажи закрыты — ни одной цены, у каждой вещи «Скоро», служебных строк нет', () => {
  const { ctx } = setup();
  const view = renderShowcase(ctx);
  const all = text(view);
  assert.equal(find(view, (n) => n.cls.includes('col-card')).length, ITEMS.length, 'все позиции каталога видны');
  assert.doesNotMatch(all, /⭐|Stars|\d+\s*звёзд/, 'цены при закрытых продажах не показываются');
  for (const card of find(view, (n) => n.cls.includes('col-card'))) assert.match(text(card), /Скоро/, card.attrs['data-item']);
  assert.doesNotMatch(all, /Найдено|Цена не утверждена|Можно примерить|Доступ владельца|Комплект ·/);
  assert.match(all, new RegExp(SHOP_NOTE.closed));
  assert.equal(stateOf(ctx.store, ctx.snap, 'graphit-table').text, 'Скоро');
});

test('магазин: продажи открыты — цена только из предложений сервера, с точками', () => {
  const { ctx } = setup({ open: true });
  const view = renderShowcase(ctx);
  for (const card of find(view, (n) => n.cls.includes('col-card'))) assert.match(text(card), /1\.000 ⭐/);
  const { ctx: none } = setup({ open: true });
  none.snap.shop.offers = {};
  assert.equal(stateOf(none.store, none.snap, 'graphit-table').text, 'Скоро', 'нет предложения — нет цены, а не выдуманная');
  assert.doesNotMatch(text(renderShowcase(none)), /⭐/);
});

test('магазин: сетка разбита на коллекции, вкладки типа — только непустые, талисманы — вкладка', () => {
  for (const [id] of CATEGORIES) assert.ok(filteredItems({ category: id }).length > 0, `вкладка ${id} не пустая`);
  assert.equal(filteredItems({ category: 'talismans' }).length, 12);
  assert.equal(filteredItems({ category: 'talismans' }).every((it) => it.slot === 'talisman'), true);
  const groups = sections(ITEMS);
  assert.deepEqual(groups.map((g) => g.items.length).reduce((a, b) => a + b, 0), ITEMS.length, 'каждая вещь ровно в одной секции');
  const view = renderShowcase(setup().ctx);
  assert.equal(find(view, (n) => n.cls.includes('col-section')).length, groups.length);
});

test('магазин: метка «Владелец» — только владельцу', () => {
  const guest = text(renderShowcase(setup().ctx));
  assert.doesNotMatch(guest, /Владелец/);
  const owner = setup({ owned: ['graphit-table'], sources: { 'graphit-table': ['owner'] } });
  assert.equal(find(renderShowcase(owner.ctx), (n) => n.cls.includes('col-owner')).length, 1);
});

test('карточка: продажи закрыты — главная кнопка «Примерить», покупки нет; примерка ничего не выдаёт', () => {
  const { ctx, calls } = setup({ route: { name: 'item', id: 'sever-frame' } });
  const view = renderItem(ctx);
  assert.doesNotMatch(text(view), /⭐|Цена не утверждена/);
  assert.equal(byAct(view, 'buy').length, 0);
  const [tryOn] = buttons(view, 'Примерить');
  assert.ok(tryOn.cls.includes('primary'), 'одна главная кнопка');
  assert.equal(find(view, (n) => n.cls.includes('primary')).length, 1);
  tryOn.on.click({ preventDefault() {} });
  assert.deepEqual(calls, [['go', { name: 'fit', id: 'sever-frame' }]], 'примерка — только переход на экран, ни права, ни запроса');
});

test('карточка: «Купить» лишь открывает окно подтверждения; счёт просит только «Купить» в окне', () => {
  const { ctx, calls } = setup({ open: true, route: { name: 'item', id: 'graphit-table' } });
  let view = renderItem(ctx);
  assert.equal(find(view, (n) => n.cls.includes('col-sheet')).length, 0, 'окна нет, пока не нажали');
  assert.equal(buttons(view, 'Примерить').length, 1, 'примерить можно и при открытых продажах');
  byAct(view, 'buy')[0].on.click();
  assert.deepEqual(calls, [['ask', 'graphit-table']], 'нажатие «Купить» на карточке не создаёт счёт');
  ctx.route.confirm = 'graphit-table';
  view = renderItem(ctx);
  const [sheet] = find(view, (n) => n.attrs.role === 'dialog');
  assert.ok(sheet, 'окно подтверждения');
  assert.match(text(sheet), /Подтвердите покупку/);
  assert.match(text(sheet), /Стол «Графит»/);
  assert.match(text(sheet), /1\.000 ⭐/);
  byAct(sheet, 'buy-cancel')[0].on.click();
  assert.deepEqual(calls.at(-1), ['cancel']);
  assert.equal(calls.filter((c) => c[0] === 'buy').length, 0, '«Отмена» ничего не покупает');
  byAct(sheet, 'buy-confirm')[0].on.click();
  assert.deepEqual(calls.filter((c) => c[0] === 'buy'), [['buy', 'graphit-table']]);
});

test('карточка: окно подтверждения не открывается при закрытых продажах даже со старым маршрутом', () => {
  const { ctx } = setup({ route: { name: 'item', id: 'graphit-table', confirm: 'graphit-table' } });
  const view = renderItem(ctx);
  assert.equal(find(view, (n) => n.attrs.role === 'dialog').length, 0);
  assert.equal(byAct(view, 'buy-confirm').length, 0);
});

test('мои вещи: надетое — крупно и с «Снять», остальное — «Надеть» одной кнопкой; пусто — шаг в каталог', () => {
  const empty = setup({ route: { name: 'inventory' } });
  const none = renderInventory(empty.ctx);
  assert.match(text(none), /Пока у вас только базовое оформление/);
  const [go] = buttons(none, 'Перейти в каталог');
  go.on.click({ preventDefault() {} });
  assert.deepEqual(empty.calls, [['replace', { name: 'showcase' }]]);

  const { ctx, calls } = setup({ route: { name: 'inventory' }, owned: ['sever-frame', 'obsidian-frame'], choice: { frame: { item: 'sever-frame', color: 'default' } }, appearance: { frame: { item: 'sever-frame', color: 'default' }, badge: null } });
  const view = renderInventory(ctx);
  const worn = find(view, (n) => n.attrs['data-item'] === 'sever-frame')[0];
  assert.ok(worn.cls.includes('on'));
  assert.match(text(worn), /Надето/);
  assert.equal(buttons(worn, 'Снять').length, 1);
  assert.equal(buttons(worn, 'Надеть').length, 0);
  const other = find(view, (n) => n.attrs['data-item'] === 'obsidian-frame')[0];
  assert.equal(buttons(other, 'Надеть').length, 1);
  assert.equal(buttons(other, 'Снять').length, 0);
  buttons(other, 'Надеть')[0].on.click({ preventDefault() {} });
  assert.deepEqual(calls, [['apply', 'frame', 'obsidian-frame', 'default']]);
});
