/**
 * Строка итогов одна на все игры: место · аватар · имя, под именем — числа.
 * Имя стоит своей строкой: рядом с суммами на 320–390 px оно сжималось в ноль (T-01, T-07, U-18).
 */
import { h } from './ui.js';
import { avatarEl } from './profile.js';
import { frameAvatar, nameWithMark } from './collections/look-view.js';

/** Места по порядку строк; у равных результатов место одно. `same(a, b)` — равны ли. */
export function placesOf(rows, same) {
  const out = [];
  rows.forEach((r, i) => out.push(i > 0 && same(r, rows[i - 1]) ? out[i - 1] : i + 1));
  return out;
}

/** «1 партия», «3 партии», «5 партий», «21 партия». */
export function gamesRu(n) {
  const a = n % 100;
  const b = n % 10;
  if (b === 1 && a !== 11) return `${n} партия`;
  if (b >= 2 && b <= 4 && (a < 12 || a > 14)) return `${n} партии`;
  return `${n} партий`;
}

/**
 * @param state  состояние стола (игроки — ради цвета и картинки аватара)
 * @param r      строка итога: name, frame, badge, isHost, kicked, left
 * @param o      place, stat (слева под именем), value (справа), tone 'up' | 'down' | '', extra (приписка к имени)
 */
export function resultRow(state, r, { place, stat, value, tone = '', extra = '' }) {
  const q = state.players?.find((x) => x.name === r.name);
  const av = avatarEl({ name: r.name, hue: q?.hue ?? 0, avatar: q?.avatar ?? null }, 'gr-res-av');
  return h('div.res-row.gr',
    h('span.res-no.num', { 'aria-label': `место ${place}` }, String(place)),
    h('span.gr-res-who', frameAvatar(av, r.frame)),
    h('span.n', { 'aria-label': r.name, title: r.name },
      nameWithMark(r.name, r.frame, r.badge) ?? h('span.gr-nm-t', r.name),
      h('span.res-tail', r.isHost ? ' 👑' : '', extra, r.kicked ? ' · удалён' : r.left ? ' · вышел' : '')),
    h('span.s.num', stat),
    h(`span.pl.num${tone ? `.${tone}` : ''}`, value));
}
