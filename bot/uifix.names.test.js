/** Имя на месте в лобби: длинное слово — одной строкой с «…», а не разрывом посреди слова (скан T, режим длинных имён). */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'miniapp');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const INV = read('invite.js');
const nameCls = new Function(`${INV.match(/export const LONG_WORD = .*;/)[0].replace('export ', '')}
${INV.match(/export const nameCls = .*;/)[0].replace('export ', '')} return nameCls;`)();

test('одно длинное слово — класс .one; обычные имена и составные через дефис — нет', () => {
  assert.equal(nameCls('Константинопольский'), '.one');
  assert.equal(nameCls('WWWWWWWWWWWWWW'), '.one');
  assert.equal(nameCls('Ростислав Щукин'), '');
  assert.equal(nameCls('Александра-Мария'), '');
  assert.equal(nameCls('Иван'), '');
  assert.equal(nameCls(undefined), '');
});

test('все семь игр рисуют имя места через nameCls, стиль для .one и три колонки на узком экране есть', () => {
  for (const g of ['poker', 'durak', 'colors', 'chess', 'checkers', 'nardy', 'battleship']) {
    assert.match(read(`games/${g}.js`), /h\(`div\.nm\$\{nameCls\(p\.name\)\}`/, g);
  }
  const css = read('style.css');
  assert.match(css, /\.lseat \.nm\.one[^{]*\{[^}]*white-space: nowrap;[^}]*text-overflow: ellipsis;/);
  assert.match(css, /@media \(max-width: 380px\) \{ \.seats-grid:not\(\.duo\):not\(\.six\) \{ grid-template-columns: repeat\(3, 1fr\); \} \}/);
});
