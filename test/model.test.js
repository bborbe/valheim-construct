'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
require('../model.js');
const { MATERIALS, KINDS, piece, solve, build, buildHouse, buildShelter, buildHall, raycast, place, same, toFile, fromFile, pack, unpack } = globalThis.ValheimTower;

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
  assert.ok(house.pieces.filter(p => p.y < 5).every(p => p.mat === 'stone'), 'the ground floor is all stone');
  assert.equal(house.pieces.filter(p => p.kind === 'stonePillar').length, 8);
  const base = house.pieces.filter(p => p.kind === 'stoneFloor');
  const width = Math.max(...base.map(p => p.x + p.hx)) - Math.min(...base.map(p => p.x - p.hx));
  const walls = house.pieces.filter(p => p.kind === 'stoneWall4' && p.yaw === 0);
  assert.equal(width, 12);
  assert.equal(Math.max(...walls.map(p => p.x + p.hx)) - Math.min(...walls.map(p => p.x - p.hx)), 10);
});

const near = (p, x, y, z) => assert.ok(Math.hypot(p.x - x, p.y - y, p.z - z) < 1e-6, `${p.x}, ${p.y}, ${p.z}`);

test('the shelter holds with 12, 4 and 2 pillars, but not with one', () => {
  for (const [pillars, stone] of [[12, 320], [4, 258], [2, 232]]) {
    const shelter = buildShelter(pillars);
    assert.equal(shelter.broken, 0);
    assert.deepEqual(shelter.cost, { Stone: stone, Wood: 72 });
  }
  const tops = [12, 4].flatMap(n => buildShelter(n).pieces).filter((p, i, all) => p.y > 1 && p.mat === 'stone' &&
    !all.some(q => q.mat === 'stone' && q.x === p.x && q.z === p.z && q.y > p.y));
  assert.equal(tops.length, 16);
  for (const { kind, x, y, z, hx, hy } of tops) {
    const underside = at => 6.4 - 0.1 - at / 2, top = y + hy; // the roof is lowest at the pillar's outer edge
    assert.ok(top >= underside(Math.abs(x) + hx) - 0.1, `${kind} ${x},${z} does not reach the roof`);
    assert.ok(top <= underside(Math.max(0, Math.abs(x) - hx)) + 0.1, `${kind} ${x},${z} sticks through the roof`);
  }
  const one = buildShelter(2).pieces.filter(p => !(p.x === 4.5 && ['stonePillar', 'stoneWall1'].includes(p.kind)));
  assert.ok(solve(one) > 0);
});

test('the shelter roof can be built piece by piece without scaffolding', () => {
  for (const pillars of [12, 4, 2]) {
    const { pieces } = buildShelter(pillars);
    const built = pieces.filter(p => p.kind !== 'roof'), left = pieces.filter(p => p.kind === 'roof');
    while (left.length) {
      const next = left.findIndex(p => solve([...built, p]) === 0);
      assert.ok(next >= 0, `${pillars} pillars: ${left.length} roof pieces cannot be placed`);
      built.push(...left.splice(next, 1));
    }
  }
});

test('the pillar tower needs no iron or walls, and one more log per pillar is too high', () => {
  for (const logs of [5, 6]) {
    const hall = buildHall(logs);
    assert.equal(hall.broken, 0);
    assert.equal(hall.cost.Iron, undefined);
    assert.ok(hall.pieces.every(p => !['stoneWall4', 'stoneWall2', 'woodWall', 'woodHalf'].includes(p.kind)));
  }
  assert.ok(buildHall(7).broken > 0);
});

test('a stone tile spans a gap only between two supported sides', () => {
  const pillars = [-4, 4].map(x => piece('stonePillar', x, 1, 0, 0));
  const tile = x => piece('stoneFloor', x, 2.5, 0, 0);
  assert.equal(solve([...pillars, tile(-4), tile(4), tile(-2), tile(0), tile(2)]), 0);
  assert.ok(solve([...pillars, tile(-4), tile(4), tile(-2)]) > 0);
});

test('a ray finds the nearest face, or the ground', () => {
  const wall = piece('stoneWall4', 0, 1, 0, 0), behind = piece('stoneWall4', 0, 1, -3, 0);
  const hit = raycast([behind, wall], [0, 1, 10], [0, 0, -1]);
  assert.equal(hit.piece, wall);
  assert.deepEqual([hit.axis, hit.sign, hit.z], [2, 1, 0.5]);
  assert.equal(raycast([wall], [9, 5, 0], [0, -1, 0]).piece, null);
  assert.equal(raycast([wall], [9, 5, 0], [0, 1, 0]), null);
});

test('pieces are placed on the ground, on top and beside others', () => {
  near(place('stoneFloor', raycast([], [1.1, 9, 0.9], [0, -1, 0]), 0), 1, 0.5, 1);
  const wall = piece('stoneWall4', 1, 1, 1, 0);
  near(place('stoneWall4', raycast([wall], [1.1, 9, 1.1], [0, -1, 0]), 0), 1, 3, 1);
  const beside = place('stoneWall4', raycast([wall], [9, 1.1, 1.1], [-1, 0, 0]), 0);
  near(beside, 5, 1, 1);
  assert.equal(solve([wall, beside]), 0);
});

test('placing against a turned piece follows its direction', () => {
  const wall = piece('stoneWall4', 3, 1, 2, Math.PI / 6);
  const p = place('stoneWall4', raycast([wall], [3, 9, 2], [0, -1, 0]), 4);
  near(p, 3, 3, 2);
  assert.ok(Math.abs(p.yaw - (Math.PI / 6 + Math.PI / 2)) < 1e-9);
  assert.ok(same(p, piece('stoneWall4', 3, 3, 2, p.yaw + 2 * Math.PI)));
  assert.ok(!same(p, wall));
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
    file({ pieces: [['floor', 0, null, 0, 0]] }), file({ pieces: [[['floor'], 0, 0, 0, 0]] })]) assert.throws(() => fromFile(text));
});

test('every example building survives being shared in a link', async () => {
  const dir = path.join(__dirname, '../buildings');
  for (const name of fs.readdirSync(dir)) {
    const building = fromFile(fs.readFileSync(path.join(dir, name), 'utf8')), text = await pack(building.pieces);
    assert.match(text, /^[\w-]+$/);
    assert.ok(text.length < 8000, `${name} needs ${text.length} characters`);
    const opened = await unpack(text);
    assert.equal(toFile('', opened.pieces), toFile('', building.pieces));
    assert.equal(opened.broken, 0);
  }
});

test('damaged or oversized links are refused', async () => {
  const good = await pack(buildShelter(2).pieces);
  const deflate = async s => Buffer.from(await new Response(new Blob([s]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer()).toString('base64url');
  for (const text of ['', '%%%', good.slice(0, -20), await deflate('[["foo",0,0,0,0]]'), await deflate('[' + ' '.repeat(3e6) + ']')]) {
    await assert.rejects(unpack(text));
  }
});

test('every example building opens and is stable', () => {
  const dir = path.join(__dirname, '../buildings');
  for (const name of fs.readdirSync(dir)) {
    assert.equal(fromFile(fs.readFileSync(path.join(dir, name), 'utf8')).broken, 0, name);
  }
});
