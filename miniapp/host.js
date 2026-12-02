/**
 * «Управление столом»: удалить игрока и передать права — одинаково во всех играх и всегда с подтверждением
 * (UX-02, UX-17). Раньше тап по имени удалял сразу посреди партии, а в лобби дуэлей кнопка «удалить, передать»
 * открывала только передачу. Сервер, как и был, пускает только хоста.
 */
import { h, haptic, showSheet, closeSheet } from './ui.js';
import { send } from './net.js';

/** Кому это можно предложить: все за столом, кроме себя. */
const others = (s) => s.players.filter((p) => !p.isMe && !p.kicked && p.status !== 'left' && (p.seated || p.inDeal || p.role === 'player' || p.role === 'dealer'));

/**
 * Тот же ли человек всё ещё на этом месте. Место — номер в списке: пока хост думал, кто-то мог выйти,
 * и под тем же номером оказался бы другой. Имя не совпало — окно закрывается, никого не удаляем.
 */
export const samePerson = (players, seat, name) => players.find((p) => p.seat === seat && p.name === name && !p.isMe) ?? null;

/** Список имён. `get()` — свежее состояние; `about` — чем обернётся удаление; `sub(p)` — приписка к имени. */
export function openHostPlayers(get, kind, { about = '', sub = null } = {}) {
  const kick = kind === 'kick';
  showSheet(`players-${kind}`, () => {
    const list = others(get());
    return h('div',
      h('h3', kick ? 'Удалить игрока' : 'Передать права хоста'),
      h('div.sub', kick ? about : 'Хост меняет настройки и завершает игру.'),
      list.length
        ? h('div.menu-list', list.map((p) => h(`button.menu-item${kick ? '.danger' : ''}`, {
          onclick: () => confirmHost(get, kind, p, about),
        }, p.name, sub ? h('small.num', sub(p)) : null)))
        : h('div.hint', 'Кроме вас, за столом никого нет.'));
  });
}

function confirmHost(get, kind, who, about) {
  haptic.soft();
  const kick = kind === 'kick';
  const { seat, name } = who;
  showSheet(`confirm-${kind}`, () => {
    if (!samePerson(get().players, seat, name)) return null;
    return h('div',
      h('h3', kick ? `Удалить: ${name}?` : `Передать права: ${name}?`),
      h('div.sub', kick ? about : 'Дальше столом управляет этот игрок. Вернуть права сможет только он.'),
      h('div.grid2',
        h('button.btn', { onclick: () => closeSheet() }, kick ? 'Оставить' : 'Отмена'),
        h(`button.btn.${kick ? 'danger' : 'primary'}`, {
          onclick: () => {
            const ok = samePerson(get().players, seat, name);
            closeSheet();
            if (ok) send({ t: kind, seat }, { lock: false });
          },
        }, kick ? 'Удалить' : 'Передать')));
  });
}

/** Окно из лобби: оба действия рядом — то, что обещает кнопка «удалить, передать». */
export function openHostMenu(openPlayers, drop) {
  showSheet('host', () => h('div',
    h('h3', 'Управление столом'),
    h('div.menu-list',
      h('button.menu-item', { onclick: () => openPlayers('host') }, 'Передать права хоста', h('small', 'столом будет управлять другой')),
      h('button.menu-item.danger', { onclick: () => openPlayers('kick') }, 'Удалить игрока', h('small', 'место освободится')),
      drop ? h('button.menu-item.danger', { onclick: drop }, 'Удалить игру', h('small', 'без итогов и рейтинга')) : null)));
}
