// Valheim building model: piece layouts, the game's support rules, and the shopping list.
// Support rules follow WearNTear.UpdateSupport / GetMaterialProperties of the installed game (Dec 2026).
(function (root) {
  'use strict';

  const MATERIALS = { // max, min, sideways loss and upward loss per metre
    wood: { max: 100, min: 10, side: 0.2, up: 0.125 },
    core: { max: 140, min: 10, side: 1 / 6, up: 0.1 },
    stone: { max: 1000, min: 100, side: 1, up: 0.125 },
    iron: { max: 1500, min: 20, side: 1 / 13, up: 1 / 13 },
  };
  // size = along, height, across. A sloped piece rises by `slope` per metre across; `thick` is its drawn thickness,
  // while support uses the full box.
  const KINDS = {
    stoneWall4: { name: 'Stone wall 4x2', mat: 'stone', size: [4, 2, 1], cost: { Stone: 6 } },
    stoneWall2: { name: 'Stone wall 2x1', mat: 'stone', size: [2, 1, 1], cost: { Stone: 4 } },
    stoneWall1: { name: 'Stone wall 1x1', mat: 'stone', size: [1, 1, 1], cost: { Stone: 3 } },
    woodWall: { name: 'Wood wall 2x2', mat: 'wood', size: [2, 2, 0.2], cost: { Wood: 2 } },
    floor: { name: 'Wood floor 2x2', mat: 'wood', size: [2, 0.2, 2], cost: { Wood: 2 } },
    woodHalf: { name: 'Wood wall 2x1', mat: 'wood', size: [2, 1, 0.2], cost: { Wood: 1 } },
    roof: { name: 'Thatch roof 26°', mat: 'wood', size: [2, 1.2, 2], slope: 0.5, thick: 0.2, cost: { Wood: 2 } },
    stonePillar: { name: 'Stone pillar 1x2', mat: 'stone', size: [1, 2, 1], cost: { Stone: 5 } },
    stoneFloor: { name: 'Stone floor 2x2', mat: 'stone', size: [2, 1, 2], cost: { Stone: 6 } },
    ironPole: { name: 'Wood iron pole 2 m', mat: 'iron', size: [0.4, 2, 0.4], cost: { Wood: 2, Iron: 1 } },
    ironBeam: { name: 'Wood iron beam 2 m', mat: 'iron', size: [2, 0.4, 0.4], cost: { Wood: 2, Iron: 1 } },
    corePole: { name: 'Log pole 2 m', mat: 'core', size: [0.4, 2, 0.4], cost: { 'Core wood': 1 } },
    coreBeam: { name: 'Log beam 2 m', mat: 'core', size: [2, 0.4, 0.4], cost: { 'Core wood': 1 } },
  };
  const TOUCH = 0.1; // pieces this close count as connected

  function piece(kind, x, y, z, yaw) {
    const k = KINDS[kind];
    return { kind, mat: k.mat, x, y, z, yaw: yaw || 0, c: Math.cos(yaw || 0), s: Math.sin(yaw || 0),
      hx: k.size[0] / 2, hy: k.size[1] / 2, hz: k.size[2] / 2, support: 0, broken: false, ground: false };
  }

  function layout(o) {
    const list = [];
    const add = (...a) => list.push(piece(...a));
    const sides = Math.max(6, 2 * Math.round(Math.PI * o.diameter / 8)); // even, so spokes meet in the middle
    const r = 2 / Math.tan(Math.PI / sides); // centre line of the wall ring
    const rows = Math.round(o.height / 2);
    const pole = o.iron ? 'ironPole' : 'corePole';
    const beam = o.iron ? 'ironBeam' : 'coreBeam';
    for (let i = 0; i < sides; i++) {
      const a = 2 * Math.PI * i / sides, ca = Math.cos(a), sa = Math.sin(a), t = a + Math.PI / 2;
      const at = (kind, along, y) => add(kind, r * ca - along * sa, y, r * sa + along * ca, t);
      for (let row = 0; row < rows; row++) {
        const y = row * 2, door = i === 0 && row < 2 && rows > 3;
        if (door) {
          at(pole, -2, y + 1); at(pole, 2, y + 1);
          if (row === 1) { at(beam, -1, 4); at(beam, 1, 4); }
          continue;
        }
        at(pole, 0, y + 1);
        if (y >= o.stoneHeight) { at('woodWall', -1, y + 1); at('woodWall', 1, y + 1); continue; }
        const window = o.windows && i % 4 === 2 && y > 2 && y % o.floorEvery === 2 && y < o.stoneHeight * 0.6;
        if (window) {
          for (const along of [-1.5, 1.5]) for (const up of [0.5, 1.5]) at('stoneWall1', along, y + up);
        } else at('stoneWall4', 0, y + 1);
      }
      if (i % 2) { // battlements
        if (o.stoneHeight >= o.height) { at('stoneWall2', -1, o.height + 0.5); at('stoneWall2', 1, o.height + 0.5); }
        else { at('woodWall', -1, o.height + 1); at('woodWall', 1, o.height + 1); }
      }
    }
    const levels = [];
    for (let y = o.floorEvery; y <= o.height - 4; y += o.floorEvery) levels.push(y);
    levels.push(rows * 2);
    for (const y of levels) {
      for (let i = 0; i < sides; i++) {
        const a = 2 * Math.PI * i / sides;
        const inner = sides > 12 && i % 2 ? r / 2 : -0.5; // wide towers: every second spoke stops halfway
        for (let d = r - 1; d > inner; d -= 2) add(beam, d * Math.cos(a), y - 0.3, d * Math.sin(a), a);
      }
      const n = Math.ceil(r / 2);
      for (let gx = -n; gx < n; gx++) for (let gz = -n; gz < n; gz++) {
        const x = gx * 2 + 1, z = gz * 2 + 1;
        if (Math.hypot(x, z) < r - 0.4) add('floor', x, y, z, 0);
      }
    }
    return { pieces: list, sides, radius: r, levels };
  }

  // 12x12 m stone base, 10x10 m all-stone ground floor with four pillars along two sides, wooden upper walls and
  // thatch roof. No iron. The stone ceiling holds because its middle tiles are supported from two opposite sides.
  function houseLayout() {
    const list = [], add = (...a) => list.push(piece(...a)), quarter = Math.PI / 2;
    const base = 1, upper = base + 4, eaves = upper + 4;
    for (let x = -5; x <= 5; x += 2) for (let z = -5; z <= 5; z += 2) add('stoneFloor', x, base / 2, z);
    for (const y of [base + 1, base + 3]) {
      for (const side of [-1, 1]) {
        for (const x of [-3, 3]) add('stoneWall4', x, y, side * 4.5);
        for (const z of [-2, 2]) add('stoneWall4', side * 4.5, y, z, quarter);
        if (side === 1 && y === base + 1) continue; // the door, 2 m wide and high
        for (const up of [-0.5, 0.5]) add('stoneWall2', 0, y + up, side * 4.5);
      }
    }
    for (const z of [-2, 2]) {
      for (let y = upper + 1; y < eaves + 2; y += 2) add('corePole', 0, y, z); // posts to the ridge, none in the stone room
    }
    for (let x = -3; x <= 3; x += 2) for (let z = -3; z <= 3; z += 2) {
      if (x !== 1 || z !== -3) add('stoneFloor', x, upper - 0.5, z); // the gap is the hatch for stairs
    }
    for (const x of [-3.5, 3.5]) for (let z = -3; z <= 3; z += 2) {
      add('stonePillar', x, base + 1, z); add('stoneWall1', x, base + 2.5, z);
    }
    for (const y of [upper + 1, upper + 3]) {
      for (const x of [-4.9, 4.9]) for (const z of [-4.9, 4.9]) add('corePole', x, y, z);
      for (let i = -4; i <= 4; i += 2) for (const side of [-1, 1]) {
        for (const [x, z, turn] of [[i, side * 4.9, 0], [side * 4.9, i, quarter]]) {
          if (i === 0 && y === upper + 1) add('woodHalf', x, y - 0.5, z, turn); // window above it
          else add('woodWall', x, y, z, turn);
        }
      }
    }
    for (const side of [-1, 1]) { // gables; the small triangles left open take 26° wall pieces
      add('woodWall', 0, eaves + 1, side * 4.9);
      for (const x of [-2, 2]) add('woodHalf', x, eaves + 0.5, side * 4.9);
    }
    for (let z = -4; z <= 4; z += 2) add('coreBeam', 0, eaves + 2.2, z, quarter);
    for (let z = -5; z <= 5; z += 2) for (const x of [1, 3, 5]) {
      const y = eaves + 2.6 - x / 2;
      add('roof', x, y, z, quarter); add('roof', -x, y, z, -quarter);
    }
    return list;
  }

  // Only what is needed: 12x12 m stone base, stone pillars and a thatch roof whose two halves hold each other up.
  // The pillars stand on a 10x10 m outline: 12 (four on every side, corners shared), 4 (one in the middle of each side)
  // or 2 (under the eaves only, the fewest that hold).
  function shelterLayout(pillars) {
    const list = [], add = (...a) => list.push(piece(...a)), quarter = Math.PI / 2, grid = [-5, -3, -1, 1, 3, 5];
    for (const x of grid) for (const z of grid) add('stoneFloor', x, 0.5, z);
    for (const side of [-4.5, 4.5]) {
      if (pillars === 12) {
        for (const along of [-4.5, -2, 2, 4.5]) { add('stonePillar', side, 2, along); add('stoneWall1', side, 3.5, along); }
        for (const along of [-2, 2]) { add('stonePillar', along, 2, side); add('stonePillar', along, 4, side); } // higher under the slope
        continue;
      }
      add('stonePillar', side, 2, 0); add('stoneWall1', side, 3.5, 0);
      if (pillars === 4) { add('stonePillar', 0, 2, side); add('stonePillar', 0, 4, side); add('stoneWall1', 0, 5.5, side); } // up to the ridge
    }
    for (const z of grid) for (const x of [5, 3, 1]) {
      const y = 6.4 - x / 2; // the underside rests on the pillar tops
      add('roof', x, y, z, quarter); add('roof', -x, y, z, -quarter);
    }
    return list;
  }

  // As high as possible without iron or walls: 12 pillars, 12 m of stone below and logs above, since wood on strong stone
  // starts again at its own maximum. Six logs per pillar are the limit under a roof, five leave more margin.
  function hallLayout(logs) {
    const list = [], add = (...a) => list.push(piece(...a)), quarter = Math.PI / 2, grid = [-5, -3, -1, 1, 3, 5];
    for (const x of grid) for (const z of grid) add('stoneFloor', x, 0.5, z);
    const column = (x, z, y) => {
      for (let i = 0; i < 6; i++, y += 2) add('stonePillar', x, y + 1, z);
      for (let i = 0; i < logs; i++, y += 2) add('corePole', x, y + 1, z);
    };
    for (const side of [-4.5, 4.5]) {
      for (const z of [-4.5, -2, 2, 4.5]) column(side, z, 1);
      for (const x of [-2.4, 2.4]) { add('stoneWall1', x, 1.5, side); column(x, side, 2); } // 1 m higher, under the slope
    }
    const eaves = 13 + 2 * logs;
    for (const level of [9, 17, eaves]) {
      for (const z of [-2, 2]) for (let x = -4; x <= 4; x += 2) add('coreBeam', x, level - 0.4, z);
      for (let x = -3; x <= 3; x += 2) for (let z = -3; z <= 3; z += 2) {
        if (x !== 1 || z !== -3) add('floor', x, level - 0.1, z); // the gap is the hatch for stairs
      }
    }
    for (const z of grid) for (const x of [5, 3, 1]) {
      const y = eaves + 2.4 - x / 2;
      add('roof', x, y, z, quarter); add('roof', -x, y, z, -quarter);
    }
    return list;
  }

  const buildHall = logs => finished(hallLayout(logs));
  const buildHouse = () => finished(houseLayout());
  const buildShelter = pillars => finished(shelterLayout(pillars));

  function finished(pieces) {
    return Object.assign({ pieces, broken: solve(pieces), options: null }, totals(pieces));
  }

  function touching(a, b) {
    if (Math.abs(a.y - b.y) > a.hy + b.hy + TOUCH) return false;
    const dx = b.x - a.x, dz = b.z - a.z;
    for (const [ux, uz] of [[a.c, a.s], [-a.s, a.c], [b.c, b.s], [-b.s, b.c]]) {
      const reach = p => p.hx * Math.abs(p.c * ux + p.s * uz) + p.hz * Math.abs(-p.s * ux + p.c * uz);
      if (Math.abs(dx * ux + dz * uz) > reach(a) + reach(b) + TOUCH) return false;
    }
    return true;
  }

  const clamp = (v, h) => Math.max(-h, Math.min(h, v));

  // Everything about "b supports a" that does not depend on b's current support.
  function link(a, b) {
    const m = MATERIALS[a.mat];
    const dist = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) + 0.1;
    let best = 1 - m.side * dist, pair = null;
    const dx = a.x - b.x, dz = a.z - b.z; // closest point on b to the centre of a
    const lx = clamp(dx * b.c + dz * b.s, b.hx), lz = clamp(-dx * b.s + dz * b.c, b.hz);
    const px = b.x + lx * b.c - lz * b.s - a.x, pz = b.z + lx * b.s + lz * b.c - a.z;
    const py = b.y + clamp(a.y - b.y, b.hy) - a.y;
    if (py < 0.05) {
      const len = Math.hypot(px, py, pz), ny = len > 1e-5 ? py / len : 0;
      if (ny < 0) {
        const blend = Math.acos(1 - Math.min(1, Math.abs(ny))) / (Math.PI / 2);
        best = Math.max(best, 1 - (m.side + (m.up - m.side) * blend) * dist);
      }
      pair = { x: px, z: pz, factor: 1 - m.up * dist };
    }
    return { from: b, best, pair };
  }

  function solve(pieces) {
    const cells = new Map(), size = 4;
    const key = (x, y, z) => x + ',' + y + ',' + z;
    pieces.forEach((p, i) => {
      p.i = i; p.links = []; p.feeds = []; p.broken = false;
      p.ground = p.y - p.hy <= 0.05;
      const k = key(Math.floor(p.x / size), Math.floor(p.y / size), Math.floor(p.z / size));
      if (!cells.has(k)) cells.set(k, []);
      cells.get(k).push(p);
    });
    for (const p of pieces) {
      const cx = Math.floor(p.x / size), cy = Math.floor(p.y / size), cz = Math.floor(p.z / size);
      for (let x = -2; x <= 2; x++) for (let y = -1; y <= 1; y++) for (let z = -2; z <= 2; z++) {
        for (const q of cells.get(key(cx + x, cy + y, cz + z)) || []) {
          if (q === p || !touching(p, q)) continue;
          p.links.push(link(p, q)); q.feeds.push(p);
        }
      }
      p.pairs = []; // supports from opposite sides (100 degrees or more apart) are averaged
      const below = p.links.filter(l => l.pair);
      for (let i = 0; i < below.length; i++) for (let j = i + 1; j < below.length; j++) {
        const u = below[i].pair, v = below[j].pair, lu = Math.hypot(u.x, u.z), lv = Math.hypot(v.x, v.z);
        if (lu < 1e-4 || lv < 1e-4) continue;
        if ((u.x * v.x + u.z * v.z) / (lu * lv) <= Math.cos(100 * Math.PI / 180)) p.pairs.push([below[i], below[j]]);
      }
    }
    for (;;) { // pieces that break stop supporting others, so repeat until nothing more falls
      for (const p of pieces) p.support = 0;
      let queue = pieces.filter(p => p.ground && !p.broken);
      for (const p of queue) p.support = MATERIALS[p.mat].max;
      while (queue.length) {
        const next = new Set();
        for (const q of queue) for (const p of q.feeds) if (!p.ground && !p.broken) next.add(p);
        queue = [];
        for (const p of next) {
          let v = 0;
          for (const l of p.links) if (!l.from.broken) v = Math.max(v, l.best * l.from.support);
          for (const [s, t] of p.pairs) if (!s.from.broken && !t.from.broken) {
            v = Math.max(v, (s.pair.factor * s.from.support + t.pair.factor * t.from.support) / 2);
          }
          v = Math.min(v, MATERIALS[p.mat].max);
          if (v > p.support + 1e-3) { p.support = v; queue.push(p); }
        }
      }
      const falling = pieces.filter(p => !p.broken && p.support < MATERIALS[p.mat].min);
      if (!falling.length) break;
      for (const p of falling) p.broken = true;
    }
    return pieces.filter(p => p.broken).length;
  }

  function build(options) {
    const o = Object.assign({ diameter: 16, height: 40, stoneHeight: 'auto', floorEvery: 8, iron: true, windows: true }, options);
    const attempt = stoneHeight => {
      const t = layout(Object.assign({}, o, { stoneHeight }));
      t.broken = solve(t.pieces); t.stoneHeight = stoneHeight;
      return t;
    };
    let tower = null;
    if (o.stoneHeight === 'auto') { // the highest stone section with nothing breaking, else the fewest breaks
      for (let h = Math.min(o.height, 36); h >= 0; h -= 2) {
        const t = attempt(h);
        if (!tower || t.broken < tower.broken) tower = t;
        if (!t.broken) break;
      }
    } else tower = attempt(Math.min(o.stoneHeight, o.height));
    tower.options = o;
    return Object.assign(tower, totals(tower.pieces));
  }

  function totals(pieces) {
    const cost = {}, count = {};
    for (const p of pieces) {
      const k = KINDS[p.kind];
      count[k.name] = (count[k.name] || 0) + 1;
      for (const [m, n] of Object.entries(k.cost)) cost[m] = (cost[m] || 0) + n;
    }
    return { cost, count };
  }

  // First thing a ray hits: { piece, x, y, z, axis, sign }. Axis and sign name the face in the piece's own frame.
  // The ground (y = 0) is returned with piece null.
  function raycast(pieces, eye, dir) {
    let near = dir[1] < 0 ? -eye[1] / dir[1] : Infinity, hit = Number.isFinite(near) ? { piece: null, axis: 1, sign: 1 } : null;
    for (const p of pieces) {
      const ox = eye[0] - p.x, oy = eye[1] - p.y, oz = eye[2] - p.z;
      const o = [ox * p.c + oz * p.s, oy, -ox * p.s + oz * p.c];
      const d = [dir[0] * p.c + dir[2] * p.s, dir[1], -dir[0] * p.s + dir[2] * p.c], h = [p.hx, p.hy, p.hz];
      let lo = 0, hi = near, axis = -1;
      for (let i = 0; i < 3; i++) {
        if (Math.abs(d[i]) < 1e-9) { if (Math.abs(o[i]) > h[i]) hi = -1; continue; }
        const enter = (-Math.sign(d[i]) * h[i] - o[i]) / d[i], leave = (Math.sign(d[i]) * h[i] - o[i]) / d[i];
        if (enter > lo) { lo = enter; axis = i; }
        hi = Math.min(hi, leave);
      }
      if (axis >= 0 && lo < hi) { near = lo; hit = { piece: p, axis, sign: -Math.sign(d[axis]) }; }
    }
    return hit && Object.assign(hit, { x: eye[0] + dir[0] * near, y: eye[1] + dir[1] * near, z: eye[2] + dir[2] * near });
  }

  // New piece against the face that was hit, on a 0.5 m grid of the hit piece. `turn` counts 22.5 degree steps.
  function place(kind, hit, turn) {
    const b = hit.piece || { x: 0, y: 0, z: 0, c: 1, s: 0, yaw: 0, hx: 0, hy: 0, hz: 0 };
    const p = piece(kind, 0, 0, 0, b.yaw + turn * Math.PI / 8), rel = turn * Math.PI / 8;
    const c = Math.abs(Math.cos(rel)), s = Math.abs(Math.sin(rel));
    const reach = [c * p.hx + s * p.hz, p.hy, s * p.hx + c * p.hz], size = [b.hx, b.hy, b.hz];
    const dx = hit.x - b.x, dz = hit.z - b.z, local = [dx * b.c + dz * b.s, hit.y - b.y, -dx * b.s + dz * b.c];
    const snap = v => Math.round(v * 2) / 2;
    const at = local.map((v, i) => i === hit.axis ? hit.sign * (size[i] + reach[i])
      : i === 1 ? snap(v - p.hy + b.hy) - b.hy + p.hy : snap(v));
    p.x = b.x + at[0] * b.c - at[2] * b.s; p.z = b.z + at[0] * b.s + at[2] * b.c;
    p.y = Math.max(p.hy, b.y + at[1]); // never below the ground
    return p;
  }

  const same = (a, b) => a.kind === b.kind && Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) < 0.01 &&
    Math.abs(Math.sin((a.yaw - b.yaw) / 2)) < 0.01;

  // Building file: JSON. Each piece is [kind, x, y, z, turn]: centre in metres (y is up, ground is 0), turn in degrees.
  function toFile(name, pieces, options) {
    const n = v => Math.round(v * 1000) / 1000;
    const rows = pieces.map(p => '    ' + JSON.stringify([p.kind, n(p.x), n(p.y), n(p.z), n(p.yaw * 180 / Math.PI)]));
    const head = { format: 'valheim-building', version: 1, name };
    if (options) head.tower = options; // the sliders that produced it; the pieces below are what counts
    return JSON.stringify(head, null, 2).slice(0, -2) + ',\n  "pieces": [\n' + rows.join(',\n') + '\n  ]\n}\n';
  }

  function fromFile(text) {
    const f = JSON.parse(text);
    if (!f || f.format !== 'valheim-building') throw new Error('not a valheim-building file');
    if (f.version !== 1) throw new Error('unsupported version ' + f.version);
    if (!Array.isArray(f.pieces) || !f.pieces.length || f.pieces.length > 20000) throw new Error('needs 1 to 20000 pieces');
    const pieces = f.pieces.map((row, i) => {
      const ok = Array.isArray(row) && row.length === 5 && typeof row[0] === 'string' && Object.hasOwn(KINDS, row[0]) &&
        row.slice(1).every(v => Number.isFinite(v) && Math.abs(v) <= 1000);
      if (!ok) throw new Error('piece ' + (i + 1) + ' is invalid: ' + JSON.stringify(row));
      return piece(row[0], row[1], row[2], row[3], row[4] * Math.PI / 180);
    });
    const broken = solve(pieces);
    return Object.assign({ name: String(f.name || 'building'), pieces, broken }, totals(pieces));
  }

  // Pieces as short text for a link: the rows of the building file, deflated and base64url encoded.
  async function pack(pieces) {
    const rows = JSON.stringify(JSON.parse(toFile('', pieces)).pieces);
    const bytes = new Uint8Array(await new Response(new Blob([rows]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer());
    let text = '';
    for (const b of bytes) text += String.fromCharCode(b);
    return btoa(text).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  async function unpack(text) {
    const bytes = Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
    const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
    const decoder = new TextDecoder();
    let rows = '';
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      rows += decoder.decode(value, { stream: true });
      if (rows.length > 2e6) { await reader.cancel(); throw new Error('the building is too large'); }
    }
    return fromFile(JSON.stringify({ format: 'valheim-building', version: 1, name: '', pieces: JSON.parse(rows) }));
  }

  root.ValheimTower = { MATERIALS, KINDS, piece, solve, build, buildHouse, buildShelter, buildHall, totals, raycast, place, same, toFile, fromFile, pack, unpack };
})(typeof window === 'undefined' ? globalThis : window);
