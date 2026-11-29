/**
 * Витрина: сетка в две колонки, крупное превью, под ним название, одна строка и один статус
 * («В коллекции» / «Надето» / цена в ⭐ / «Скоро»). Видна и при закрытых продажах.
 * Цены — только из предложений сервера и только при открытых продажах (item.js: openPrice).
 * Коллекции — заголовки секций; нажатие на заголовок оставляет одну коллекцию (тот же фильтр, что в «Фильтре»).
 */
import { filteredItems, sections } from './shop-model.js';
import { badge, stateOf, thumb, slotTitle } from './item.js';
import { noteOf } from './state.js';

/** Подпись под названием: что это за вещь. */
export const kindLine = (it) => it.kind === 'bundle' ? `Набор · ${it.includes.length} ${it.includes.length >= 2 && it.includes.length <= 4 ? 'вещи' : 'вещей'}` : slotTitle(it.slot);

export function renderShowcase(ctx) {
  const { h, store, snap } = ctx;
  const items = filteredItems(ctx.filters);
  const owner = Object.values(snap.sources).some(s => s.includes('owner'));
  const card = (it) => h(`button.col-card${it.kind === 'bundle' ? '.bundle' : ''}`, {
    type: 'button', 'data-item': it.id, onclick: () => ctx.go({ name: 'item', id: it.id }) },
  h('span.col-card-art', thumb(h, it.id, ctx.color(it.id))),
  h('span.col-card-body',
    h('span.col-card-name', it.title),
    h('span.col-card-sub', kindLine(it)),
    badge(h, stateOf(store, snap, it.id))));
  const one = ctx.filters.collection;
  const groups = sections(items);
  return h('div.col-show',
    noteOf(snap) || owner ? h('div.col-intro',
      // Владельцу — одна небольшая метка, остальные её не видят.
      owner ? h('span.col-tag.col-owner', { title: 'Вам как владельцу все вещи доступны без оплаты' }, 'Владелец') : null,
      noteOf(snap) ? h('p.col-note', noteOf(snap)) : null) : null,
    items.length ? groups.map(({ id, title, items: list }) => h('section.col-section', { 'data-section': id },
      groups.length > 1 || one ? h('div.col-section-head',
        h('h2.col-section-title', title),
        id === 'graphit' ? null : h('button.col-chip.col-section-more', {
          type: 'button', 'data-act': 'only-collection', 'data-value': one ? '' : id,
          'aria-label': one ? 'Показать все коллекции' : `Только коллекция «${title}»`,
          onclick: () => ctx.setFilters({ collection: one ? '' : id }),
        }, one ? 'Все коллекции' : 'Только эта')) : null,
      h('div.col-grid', list.map(card))))
      : h('div.col-empty', h('p', 'Здесь пока ничего нет. Попробуйте другую вкладку или сбросьте фильтр.'),
        h('button.col-btn.secondary', { type: 'button', onclick: () => ctx.setFilters({ game: '', category: '', collection: '' }) }, 'Показать всё')),
    h('div.col-actions', h('button.col-btn.ghost', { type: 'button', 'data-act': 'purchases', onclick: () => ctx.go({ name: 'purchases' }) }, 'Мои покупки и поддержка')));
}
