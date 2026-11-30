/** Итоги: места и слова — чистая часть строки результата (miniapp/results.js). */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'miniapp');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
// Модуль тянет за собой страницу (ui.js) — чистые функции берём из текста.
const src = read('results.js');
const pick = (name) => {
  const i = src.indexOf(`export function ${name}`);
  return new Function(`${src.slice(i, src.indexOf('\n}\n', i) + 2).replace('export ', '')}; return ${name};`)();
};

test('места: у равных результатов место одно, следующий — по порядку', () => {
  const same = (a, b) => a.n === b.n;
  assert.deepEqual(pick('placesOf')([{ n: 5 }, { n: 3 }, { n: 3 }, { n: 1 }], same), [1, 2, 2, 4]);
  assert.deepEqual(pick('placesOf')([], same), []);
});

test('«партия / партии / партий» — по правилам русского языка', () => {
  const g = pick('gamesRu');
  assert.deepEqual([1, 2, 4, 5, 11, 12, 21, 22, 25, 111].map(g),
    ['1 партия', '2 партии', '4 партии', '5 партий', '11 партий', '12 партий', '21 партия', '22 партии', '25 партий', '111 партий']);
});

test('строка итогов одна на шесть игр; экран уровня её не трогает', () => {
  for (const g of ['poker', 'durak', 'chess', 'checkers', 'nardy', 'battleship']) assert.match(read(`games/${g}.js`), /resultRow\(/, g);
  // Общий `.pl { display: flex }` из тренировки протекал в колонку итогов: точка вставала строкой выше числа (T-07).
  assert.ok(!/(^|\n)\.pl\s*\{/.test(read('train/placement.css')), 'класс .pl тренировки ограничен своим экраном');
});

test('главная: турниры — после каталога игр, а не над ним', () => {
  for (const f of ['hub.js', 'solo.js']) {
    const s = read(f);
    assert.ok(s.indexOf('gameCatalog({') < s.indexOf('tournamentEntry(s)'), f);
  }
});
