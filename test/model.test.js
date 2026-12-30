'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
require('../model.js');
const { MATERIALS, KINDS, piece, solve, build, buildHouse, toFile, fromFile } = globalThis.ValheimTower;

function columnHeight(kind) {
  const h = KINDS[kind].size[1];
  const pieces = Array.from({ length: 60 }, (_, i) => piece(kind, 0, h * (i + 0.5), 0, 0));
  solve(pieces);
  return pieces.filter(p => !p.broken).length * h;
}

test('a piece on the ground has full support', () => {
  const p = [piece('stoneWall4', 0, 1, 0, 0)];
  assert.equal(solve(p), 0);
  assert.equal(p[0].support, MATERIALS.stone.max);
});

test('loss counts per metre between centres plus 0.1 m', () => {
  const p = [piece('ironPole', 0, 1, 0, 0), piece('ironPole', 0, 3, 0, 0)];
  solve(p);
  assert.ok(Math.abs(p[1].support - 1500 * (1 - 2.1 / 13)) < 0.01);
});

test('free-standing columns reach the expected height', () => {
  assert.deepEqual(['woodWall', 'corePole', 'stoneWall4', 'ironPole'].map(columnHeight), [16, 24, 16, 50]);
});

test('a floating piece breaks', () => {
  assert.equal(solve([piece('floor', 0, 5, 0, 0)]), 1);
});

test('the default tower is stable, an all-stone 40 m tower is not', () => {
  const tower = build({});
  assert.equal(tower.broken, 0);
  assert.equal(tower.stoneHeight, 30);
  assert.ok(build({ stoneHeight: 40 }).broken > 0);
});

test('the house is stable and needs no iron', () => {
  const house = buildHouse();
  assert.equal(house.broken, 0);
  assert.equal(house.cost.Iron, undefined);
  assert.ok(house.pieces.filter(p => p.kind === 'corePole').every(p => p.y > 5), 'no posts in the stone room');
  const base = house.pieces.filter(p => p.kind === 'stoneFloor');
  const width = Math.max(...base.map(p => p.x + p.hx)) - Math.min(...base.map(p => p.x - p.hx));
  const walls = house.pieces.filter(p => p.kind === 'stoneWall4' && p.yaw === 0);
  assert.equal(width, 12);
  assert.equal(Math.max(...walls.map(p => p.x + p.hx)) - Math.min(...walls.map(p => p.x - p.hx)), 10);
});

test('a building survives saving and opening', () => {
  const tower = build({ height: 30 });
  const text = toFile('Test', tower.pieces, tower.options);
  const opened = fromFile(text);
  assert.equal(opened.name, 'Test');
  assert.equal(opened.broken, tower.broken);
  assert.deepEqual(opened.cost, tower.cost);
  assert.equal(toFile('Test', opened.pieces, tower.options), text);
});

test('bad files are refused', () => {
  const file = f => JSON.stringify({ format: 'valheim-building', version: 1, ...f });
  for (const text of ['nope', '{}', file({ version: 2 }), file({ pieces: [] }), file({ pieces: [['foo', 0, 0, 0, 0]] }),
    file({ pieces: [['floor', 0, null, 0, 0]] })]) assert.throws(() => fromFile(text));
});

test('every example building opens and is stable', () => {
  const dir = path.join(__dirname, '../buildings');
  for (const name of fs.readdirSync(dir)) {
    assert.equal(fromFile(fs.readFileSync(path.join(dir, name), 'utf8')).broken, 0, name);
  }
});
