/**
 * «Мои вещи»: только подтверждённые сервером права. Слоты независимы.
 * Сверху — что надето (крупно, с одной кнопкой «Снять»), базовые слоты — компактной сеткой,
 * ниже — свои вещи по слотам с одной кнопкой «Надеть». Пусто — понятный шаг в каталог.
 */
import { ITEMS, SLOTS, itemById } from './catalog.js';
import { thumb, btn, slotTitle, swatches, stateOf } from './item.js';
import { personal, gamesOf, sourceText } from './shop-model.js';
export function renderInventory(ctx) {
  const { h, snap, store } = ctx, game = ctx.filters.game;
  const slots = SLOTS.filter(slot => ITEMS.some(it => it.slot === slot && (!game || gamesOf(it).includes(game))));
  const owned = ITEMS.filter(it => it.kind === 'item' && snap.owned.includes(it.id) && (!game || gamesOf(it).includes(game)));
  const remaining = owned.filter(it => snap.choice[it.slot]?.item !== it.id);
  const who = slot => personal(slot) ? 'личное' : 'общая тема хоста';
  function card(it) {
    const color = ctx.color(it.id), worn = snap.choice[it.slot]?.item === it.id, same = worn && snap.choice[it.slot]?.color === color;
    const busy = !!snap.busy, locked = busy || snap.link !== 'ok' || (!!it.collection && snap.v !== 2);
    const st = stateOf(store, snap, it.id);
    return h(`article.col-inv${same ? '.on' : ''}`, { 'data-slot': it.slot, 'data-item': it.id },
      h('div.col-inv-head',
        h('button.col-inv-art', { type: 'button', 'aria-label': `Открыть: ${it.title}`, onclick: () => ctx.go({ name: 'item', id: it.id }) }, thumb(h, it.id, color)),
        h('div.col-inv-title', h('h3.col-inv-name', it.title),
          h('p.col-inv-sub', `${slotTitle(it.slot)} · ${who(it.slot)}`),
          same ? h(`span.col-badge.${st.key}`, { role: 'status' }, `${st.key === 'pending' ? '◷' : '✓'} ${st.text}`) : null,
          sourceText(snap.sources[it.id]) ? h('p.col-inv-sub', sourceText(snap.sources[it.id])) : null)),
      h('div.col-inv-body',
        it.collection ? null : swatches(h, { value: color, onPick: c => ctx.setColor(it.id, c), label: `Цвет: ${it.title}` }),
        // Одна кнопка: надетое — «Снять» (или «Сменить цвет», если выбран другой цвет), остальное — «Надеть».
        same ? btn(h, { text: 'Снять', cls: 'secondary', disabled: locked, onClick: () => store.clear(it.slot) })
          : btn(h, { text: worn ? 'Сменить цвет' : 'Надеть', cls: 'primary', busy: snap.busy?.item === it.id, disabled: locked, onClick: () => store.apply(it.slot, it.id, color) }),
        same && !snap.pending[it.slot] ? null : h('p.col-note', snap.pending[it.slot] ? 'Применится со следующей партии' : 'В лобби — сразу; в начатой партии — со следующей партии')));
  }
  const worn = [], base = [];
  for (const slot of slots) {
    // Effective paired Graphit profile may supply either component until explicitly cleared.
    const entry = ['frame', 'badge'].includes(slot) ? snap.appearance[slot] : snap.choice[slot];
    const it = itemById(entry?.item);
    if (it && snap.owned.includes(it.id)) {
      worn.push(it.slot === slot ? card(it) : h('article.col-inv', { 'data-slot': slot }, h('h3.col-inv-name', it.title),
        h('p.col-note', `${slotTitle(slot)} · часть знака «Графит»`), btn(h, { text: 'Снять', cls: 'secondary', disabled: !!snap.busy || snap.link !== 'ok' || snap.v !== 2, onClick: () => store.clear(slot) })));
    } else {
      base.push(h('article.col-inv.col-inv-base.on', { 'data-slot': slot, 'data-base': '1' },
        // Без пустой картинки-заглушки (U-25): название слота и «Классика».
        h('div.col-inv-title', h('h3.col-inv-name', slotTitle(slot)), h('span.col-badge.applied', '✓ Классика'),
          snap.pending[slot] ? h('p.col-note', 'Применится со следующей партии') : null)));
    }
  }
  const bySlot = SLOTS.map(slot => [slot, remaining.filter(it => it.slot === slot)]).filter(([, list]) => list.length);
  return h('div.col-inventory',
    h('p.col-note', 'Своё оформление видят другие игроки. Стол и доску для всех выбирает хост.'),
    worn.length ? h('section.col-block', h('h2.col-name', 'Надето сейчас'), worn) : null,
    !owned.length ? h('div.col-empty',
      h('p', 'Пока у вас только базовое оформление — оно всегда доступно.'),
      snap.shopEnabled ? h('p.col-note', 'Загляните в каталог: там можно примерить любую вещь.') : null,
      snap.shopEnabled ? btn(h, { text: 'Перейти в каталог', cls: 'primary', onClick: () => ctx.replace({ name: 'showcase' }) }) : null) : null,
    bySlot.length ? h('section.col-block', h('h2.col-name', 'Ваши вещи'),
      bySlot.map(([slot, list]) => h('section.col-block', h('h3.col-cap', slotTitle(slot)), list.map(card)))) : null,
    base.length ? h('section.col-block', h('h2.col-name', worn.length ? 'Остальное — базовое' : 'Надето сейчас'),
      h('div.col-inv-grid', base)) : null,
    h('div.col-actions',
      btn(h, { text: 'Мои покупки и поддержка', cls: 'ghost', onClick: () => ctx.go({ name: 'purchases' }) })));
}
