/** «Управление столом»: удалить игрока и передать права — только через подтверждение и только тому, кого выбрали. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'miniapp');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const HOST = read('host.js');
const GAMES = ['poker', 'durak', 'colors', 'chess', 'checkers', 'nardy', 'battleship'];
const samePerson = new Function(`${HOST.match(/export const samePerson = .*;/)[0].replace('export ', '')} return samePerson;`)();

test('подтверждение относится к человеку, а не к номеру места: сдвинулся список — никого не трогаем', () => {
  const before = [{ seat: 0, name: 'Иван', isMe: true }, { seat: 1, name: 'Макс' }, { seat: 2, name: 'Лена' }];
  const after = [{ seat: 0, name: 'Иван', isMe: true }, { seat: 1, name: 'Лена' }];
  assert.equal(samePerson(before, 1, 'Макс')?.name, 'Макс');
  assert.equal(samePerson(after, 1, 'Макс'), null, 'под тем же номером уже другой');
  assert.equal(samePerson(before, 0, 'Иван'), null, 'себя нельзя');
});

test('команды kick и host уходят только из окна подтверждения, во всех семи играх', () => {
  for (const g of GAMES) {
    const s = read(`games/${g}.js`);
    assert.match(s, /openHostPlayers\(\(\) => state, kind/, `${g}: список общий`);
    assert.ok(!/t: kind|t: 'kick'|t: 'host'/.test(s), `${g}: сам команду не шлёт`);
    assert.match(s, /'Управление столом', h\('small'/, `${g}: кнопка лобби`);
  }
  const list = HOST.slice(HOST.indexOf('export function openHostPlayers'), HOST.indexOf('function confirmHost'));
  assert.ok(!/send\(/.test(list), 'тап по имени ничего не отправляет');
  const confirm = HOST.slice(HOST.indexOf('function confirmHost'), HOST.indexOf('/** Окно из лобби'));
  assert.equal((confirm.match(/send\(/g) || []).length, 1);
  assert.match(confirm, /const ok = samePerson\(get\(\)\.players, seat, name\);[\s\S]*if \(ok\) send\(/);
});

test('лобби дуэлей: кнопка открывает окно с обоими действиями, а не сразу передачу прав', () => {
  for (const g of ['chess', 'checkers', 'nardy', 'battleship']) assert.match(read(`games/${g}.js`), /openHostMenu\(openPlayers, confirmDrop\)/, g);
  const c = read('games/colors.js');
  for (const k of ['host', 'kick']) assert.match(c, new RegExp(`openPlayers\\('${k}'\\)`), `UNOQ: ${k}`);
});

test('покер: «Встать» с картами в игре переспрашивает', () => {
  assert.match(read('games/poker.js'), /me\.inHand && !me\.folded \? confirmStand :/);
});
