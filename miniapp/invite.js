/**
 * «Пригласить» на пустом месте за столом. Кнопка есть только когда сервер
 * разрешил (`state.canInvite`: есть свободное место, партия не идёт, это не стол
 * с ботами, не турнир и не рейтинговый стол). Нажатие — просьба серверу; он
 * готовит сообщение со ссылкой на стол, а Telegram даёт выбрать чат
 * (net.js → ui.js:openShare, там же запасной путь «скопировать ссылку»).
 */
import { h, haptic } from './ui.js';
import { send } from './net.js';

export function invite() {
  haptic.tap();
  send({ t: 'invite' }, { lock: false });
}

/**
 * Имя на месте в лобби: обычное — до двух строк, а с одним длинным словом («Константинопольский») — одной строкой
 * с «…», чтобы слово не рвалось посреди. Класс `.one` к `div.nm`.
 */
export const LONG_WORD = 10;
export const nameCls = (name) => (String(name ?? '').split(/[\s-]+/).some((w) => [...w].length > LONG_WORD) ? '.one' : '');

/** Пустое место: кнопка «Пригласить», если можно, иначе просто «свободно». */
export function emptySeat(state) {
  if (!state?.canInvite) return h('div.lseat.empty', h('div.av', '+'), h('div.nm', 'свободно'));
  // Одно слово во всех играх (U-04). Раньше в сетке на 4 колонки было «Позвать»: на 320 px месту
  // доставалось ~58 px; теперь на экранах уже 380 px мест три в ряд (~80 px) — «Пригласить» помещается.
  return h('button.lseat.empty.invite', { type: 'button', onclick: invite, 'aria-label': 'Пригласить за стол' },
    h('div.av', '+'), h('div.nm', 'Пригласить'));
}
