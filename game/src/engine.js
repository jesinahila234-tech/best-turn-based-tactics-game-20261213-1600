// Battle rules: movement flood-fill, combat forecasts, damage, status effects
// and the enemy court's simple, readable AI. No DOM in here.
import { COLS, ROWS, TERRAIN, CLASSES, PARTY, CHAPTERS } from './data.js';

export function makeRng(seed) {
  let a = (seed >>> 0) || 1;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

let nextId = 1;
export function makeUnit(cls, name, side, x, y) {
  const c = CLASSES[cls];
  return {
    id: nextId++, cls, name, side, x, y, px: x, py: y, // px/py = drawn position (animated)
    hp: c.hp, maxHp: c.hp, atk: c.atk, def: c.def, move: c.move,
    minR: c.minR, maxR: c.maxR, spd: c.spd, glyph: c.glyph, title: c.title,
    moved: false, acted: false, cooldown: 0,
    status: { stun: 0, slow: 0, burn: 0 }, flash: 0, lunge: 0, dead: false,
    intent: null,
  };
}

export function newBattle(chapterIdx, seed, partyHp = null) {
  const ch = CHAPTERS[chapterIdx];
  const units = [];
  ch.partyAt.forEach(([x, y], i) => {
    const u = makeUnit(PARTY[i].cls, PARTY[i].name, 'player', x, y);
    if (partyHp && partyHp[i] > 0) u.hp = Math.min(u.maxHp, partyHp[i] + 8); // campfire rest
    units.push(u);
  });
  for (const f of ch.foes) units.push(makeUnit(f.cls, CLASSES[f.cls].title.replace(/^The /, ''), 'enemy', f.at[0], f.at[1]));
  return {
    chapterIdx, chapter: ch, map: ch.map, units, turn: 1, phase: 'player',
    rng: makeRng(seed + chapterIdx * 7919), log: [], telegraph: [],
    holdCount: 0, over: null, kills: 0, damageDealt: 0,
  };
}

export const inBounds = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;
export const tileAt = (st, x, y) => st.map[y][x];
export const unitAt = (st, x, y) => st.units.find(u => !u.dead && u.x === x && u.y === y) || null;
export const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
export const living = (st, side) => st.units.filter(u => !u.dead && (!side || u.side === side));

export function movePoints(u) {
  return Math.max(1, u.move - (u.status.slow > 0 ? 2 : 0));
}
export function rangeOf(st, u) {
  const hill = tileAt(st, u.x, u.y) === 'H' && u.maxR >= 2;
  return [u.minR, u.maxR + (hill ? 1 : 0)];
}
export function terrainDef(st, u) { return TERRAIN[tileAt(st, u.x, u.y)].def; }

// Dijkstra over terrain costs. Enemies block; allies can be passed but not stopped on.
export function reachableTiles(st, u, budget = movePoints(u)) {
  const cost = new Map(), prev = new Map();
  const key = (x, y) => y * COLS + x;
  cost.set(key(u.x, u.y), 0);
  const open = [[0, u.x, u.y]];
  while (open.length) {
    open.sort((a, b) => a[0] - b[0]);
    const [c, x, y] = open.shift();
    if (c > cost.get(key(x, y))) continue;
    for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1]]) {
      const nx = x + dx, ny = y + dy;
      if (!inBounds(nx, ny)) continue;
      const t = TERRAIN[tileAt(st, nx, ny)];
      let step = t.move;
      if (step >= 99) {
        if (u.cls === 'runner') step = 2; else continue;
      }
      const occ = unitAt(st, nx, ny);
      if (occ && occ.side !== u.side) continue;
      const nc = c + step;
      if (nc > budget) continue;
      if (nc < (cost.get(key(nx, ny)) ?? Infinity)) {
        cost.set(key(nx, ny), nc);
        prev.set(key(nx, ny), key(x, y));
        open.push([nc, nx, ny]);
      }
    }
  }
  const tiles = [];
  for (const [k, c] of cost) {
    const x = k % COLS, y = Math.floor(k / COLS);
    if (x === u.x && y === u.y) continue;
    if (unitAt(st, x, y)) continue;
    tiles.push({ x, y, cost: c });
  }
  return { tiles, prev, key };
}

export function pathTo(reach, u, tx, ty) {
  const path = [];
  let k = reach.key(tx, ty);
  const start = reach.key(u.x, u.y);
  while (k !== undefined && k !== start) {
    path.unshift({ x: k % COLS, y: Math.floor(k / COLS) });
    k = reach.prev.get(k);
  }
  return path;
}

export function targetsInRange(st, u, fromX = u.x, fromY = u.y) {
  const hill = tileAt(st, fromX, fromY) === 'H' && u.maxR >= 2;
  const lo = u.minR, hi = u.maxR + (hill ? 1 : 0);
  return living(st, u.side === 'player' ? 'enemy' : 'player')
    .filter(t => { const d = Math.abs(t.x - fromX) + Math.abs(t.y - fromY); return d >= lo && d <= hi; });
}

// The honest numbers shown before you commit: damage, hit chance, counter.
export function forecast(st, attacker, defender, bonus = 0) {
  const dmg = Math.max(1, attacker.atk + bonus - defender.def - terrainDef(st, defender));
  const hit = Math.max(55, Math.min(100, 92 - terrainDef(st, defender) * 6 - (defender.status.slow ? -5 : 0)));
  const [lo, hi] = rangeOf(st, defender);
  const d = dist(attacker, defender);
  const canCounter = !defender.dead && defender.status.stun === 0 && d >= lo && d <= hi;
  const counterDmg = canCounter
    ? Math.max(1, defender.atk - attacker.def - terrainDef(st, attacker)) : 0;
  const counterHit = canCounter
    ? Math.max(55, Math.min(100, 92 - terrainDef(st, attacker) * 6)) : 0;
  return { dmg, hit, crit: attacker.cls === 'runner' ? 25 : 10, canCounter, counterDmg, counterHit,
           kills: dmg >= defender.hp };
}

export function dealDamage(st, target, amount, events, label) {
  target.hp -= amount;
  target.flash = 1;
  events.push({ type: 'damage', unit: target, amount, label });
  if (target.hp <= 0 && !target.dead) {
    target.hp = 0; target.dead = true;
    events.push({ type: 'death', unit: target });
    if (target.side === 'enemy') st.kills++;
  }
}

// Resolve one attack (with counterattack). Returns animation/log events.
export function resolveAttack(st, attacker, defender, opts = {}) {
  const events = [];
  const f = forecast(st, attacker, defender, opts.bonus || 0);
  attacker.lunge = 1;
  const roll = st.rng() * 100;
  if (roll < f.hit) {
    const crit = st.rng() * 100 < f.crit;
    const dmg = crit ? Math.round(f.dmg * 1.6) : f.dmg;
    if (attacker.side === 'player') st.damageDealt += dmg;
    dealDamage(st, defender, dmg, events, crit ? 'CRIT' : null);
    if (opts.onHit && !defender.dead) opts.onHit(defender, events);
  } else {
    events.push({ type: 'miss', unit: defender });
  }
  if (!defender.dead && f.canCounter && !opts.noCounter) {
    const croll = st.rng() * 100;
    defender.lunge = 1;
    if (croll < f.counterHit) dealDamage(st, attacker, f.counterDmg, events, 'counter');
    else events.push({ type: 'miss', unit: attacker });
  }
  return events;
}

export function checkEnd(st) {
  if (st.over) return st.over;
  const party = living(st, 'player'), foes = living(st, 'enemy');
  if (party.length === 0) st.over = 'defeat';
  else if (st.chapter.win === 'boss' && !foes.some(u => u.cls === 'tyrant')) st.over = 'victory';
  else if (foes.length === 0) st.over = 'victory';
  else if (st.chapter.win === 'hold' && st.holdCount >= st.chapter.holdTurns) st.over = 'victory';
  return st.over;
}

// ---- Enemy intent: computed during the player phase so plans are telegraphed.
export function planIntents(st) {
  for (const e of living(st, 'enemy')) {
    if (e.status.stun > 0) { e.intent = { kind: 'stunned' }; continue; }
    const prey = living(st, 'player');
    if (!prey.length) { e.intent = null; continue; }
    // Prefer a target already in range (weakest first), else hunt the nearest.
    const inRange = targetsInRange(st, e).sort((a, b) => a.hp - b.hp);
    if (inRange.length) { e.intent = { kind: 'attack', target: inRange[0] }; continue; }
    const nearest = prey.slice().sort((a, b) => dist(e, a) - dist(e, b) || a.hp - b.hp)[0];
    e.intent = { kind: 'hunt', target: nearest };
  }
}

// One enemy activation: move toward prey, attack if possible. Mutates state,
// returns { path, events } for the animator.
export function enemyAct(st, e) {
  const events = [];
  let path = [];
  if (e.dead || e.status.stun > 0) return { path, events };
  const prey = living(st, 'player');
  if (!prey.length) return { path, events };
  let targets = targetsInRange(st, e);
  if (!targets.length) {
    // Pick the reachable tile that puts a prey in range, else closest approach.
    const reach = reachableTiles(st, e);
    let best = null, bestScore = Infinity;
    for (const t of reach.tiles) {
      for (const p of prey) {
        const d = Math.abs(p.x - t.x) + Math.abs(p.y - t.y);
        const [lo, hi] = [e.minR, e.maxR + (tileAt(st, t.x, t.y) === 'H' && e.maxR >= 2 ? 1 : 0)];
        const inR = d >= lo && d <= hi;
        const score = (inR ? -100 : 0) + d * 4 - TERRAIN[tileAt(st, t.x, t.y)].def * 2 + (p.hp < 10 ? -3 : 0);
        if (score < bestScore) { bestScore = score; best = t; }
      }
    }
    if (best) {
      path = pathTo(reach, e, best.x, best.y);
      e.x = best.x; e.y = best.y;
      targets = targetsInRange(st, e);
    }
  }
  if (targets.length) {
    const target = targets.sort((a, b) => a.hp - b.hp)[0];
    events.push(...resolveAttack(st, e, target));
  }
  return { path, events };
}

// The Tyrant's Ninth Wave: telegraph a cross of tiles, strike next phase.
export function tyrantTelegraph(st) {
  const boss = living(st, 'enemy').find(u => u.cls === 'tyrant');
  if (!boss) return [];
  const prey = living(st, 'player');
  if (!prey.length) return [];
  const centre = prey.slice().sort((a, b) => dist(boss, a) - dist(boss, b))[0];
  const tiles = [];
  for (const [dx, dy] of [[0,0],[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,-1],[1,-1],[-1,1]]) {
    const x = centre.x + dx, y = centre.y + dy;
    if (inBounds(x, y)) tiles.push({ x, y });
  }
  return tiles;
}

export function startOfTurnEffects(st, side) {
  const events = [];
  for (const u of living(st, side)) {
    if (u.status.burn > 0) { dealDamage(st, u, 3, events, 'burn'); u.status.burn--; }
    if (!u.dead && tileAt(st, u.x, u.y) === 'R' && u.hp < u.maxHp) {
      u.hp = Math.min(u.maxHp, u.hp + 2);
      events.push({ type: 'heal', unit: u, amount: 2 });
    }
    if (u.cooldown > 0) u.cooldown--;
  }
  return events;
}
