// Boot, input and the turn flow: select → move → strike, telegraphed enemy
// phase, abilities, chapter progression and the ?shot= screenshot scenes.
import { COLS, ROWS, CLASSES } from './data.js';
import {
  newBattle, unitAt, living, reachableTiles, pathTo, targetsInRange, forecast,
  resolveAttack, dealDamage, enemyAct, planIntents, tyrantTelegraph,
  startOfTurnEffects, checkEnd, dist,
} from './engine.js';
import { drawBoard, TILE } from './render.js';
import * as ui from './ui.js';
import { sfx, setSound, soundOn } from './audio.js';

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || 7) || 7;
const shot = params.get('shot');
const canvas = document.getElementById('board');
const ctx = canvas.getContext('2d');

let st = null;
let partyHp = null;
let busy = false;          // animating: input locked
let mode = 'idle';         // 'idle' | 'ability'
let undoState = null;      // { unit, x, y } before the last move
const view = {
  selected: null, moveTiles: null, attackTargets: null, areaTiles: null,
  pathPreview: null, cursor: null, hoverUnit: null, hoverTile: null,
  particles: [], floaters: [], shake: 0,
};
let reachCache = null;

const sleep = ms => new Promise(r => setTimeout(r, ms));
function log(text, cls) { st.log.push({ text, cls }); if (st.log.length > 60) st.log.shift(); }
function announce(text) { document.getElementById('status').textContent = text; }

// ---------- effects ----------
function burst(u, color, n = 16) {
  const cx = u.px * TILE + 40, cy = u.py * TILE + 40;
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, sp = 0.6 + Math.random() * 2.4;
    view.particles.push({ x: cx, y: cy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 0.8,
      r: 2 + Math.random() * 3.4, life: 1, color });
  }
}
function floater(u, text, color, big = false) {
  view.floaters.push({ x: u.px * TILE + 40, y: u.py * TILE + 6, text, color, big, life: 1.25 });
}
function playEvents(events, actor) {
  for (const ev of events) {
    if (ev.type === 'damage') {
      const crit = ev.label === 'CRIT';
      floater(ev.unit, `${crit ? 'CRIT ' : ''}-${ev.amount}`, crit ? '#ffd23d' : ev.unit.side === 'player' ? '#ff8a7a' : '#ffe9b0', crit);
      burst(ev.unit, ev.unit.side === 'player' ? '#ff9d7a' : '#ffc46b', crit ? 26 : 15);
      view.shake = Math.max(view.shake, crit ? 0.7 : 0.35);
      crit ? sfx.crit() : sfx.hit();
      log(`${actor ? actor.name + ' hits ' : ''}${ev.unit.name} for ${ev.amount}${crit ? ' (crit!)' : ''}.`,
        ev.unit.side === 'enemy' ? 'good' : 'bad');
    } else if (ev.type === 'miss') {
      floater(ev.unit, 'MISS', '#b9c4c9'); sfx.miss();
      log(`${ev.unit.name} slips the blow.`);
    } else if (ev.type === 'heal') {
      floater(ev.unit, `+${ev.amount}`, '#7ee08a'); burst(ev.unit, '#9be15d', 12); sfx.heal();
    } else if (ev.type === 'death') {
      floater(ev.unit, 'FELLED', ev.unit.side === 'enemy' ? '#ffd23d' : '#ff6b6b', true);
      burst(ev.unit, ev.unit.side === 'enemy' ? '#b79cff' : '#ffb648', 34);
      sfx.death();
      log(`${ev.unit.name} is felled!`, ev.unit.side === 'enemy' ? 'gold' : 'bad');
    }
  }
}

// ---------- selection & panels ----------
function refresh() {
  ui.renderHeader(st, seed);
  ui.renderOrderBar(st, view.selected);
  ui.renderUnitCard(st, view.hoverUnit && view.hoverUnit !== view.selected ? view.hoverUnit : view.selected);
  ui.renderLog(st);
  document.getElementById('abilityBtn').disabled =
    busy || !view.selected || view.selected.acted || view.selected.cooldown > 0 || st.phase !== 'player' || !!st.over;
  document.getElementById('abilityBtn').textContent = view.selected
    ? `✦ ${CLASSES[view.selected.cls].ability}${view.selected.cooldown > 0 ? ` (${view.selected.cooldown})` : ''}`
    : '✦ Ability';
  document.getElementById('waitBtn').disabled = busy || !view.selected || view.selected.acted || st.phase !== 'player';
  document.getElementById('undoBtn').disabled = busy || !undoState;
  updateForecast();
}

function updateForecast() {
  const sel = view.selected, hov = view.hoverUnit;
  if (sel && hov && hov.side === 'enemy' && !sel.acted && st.phase === 'player') {
    if (mode === 'ability' && sel.cls === 'tidecaller' && targetsInRange(st, sel).includes(hov)) {
      ui.renderForecast(st, null, null, null,
        `Riptide: ${hov.name} and every foe beside them take 6 and are slowed (−2 move). Click to unleash.`);
      return;
    }
    if (view.attackTargets && view.attackTargets.includes(hov)) {
      const bonus = mode === 'ability' && sel.cls === 'archer' ? 5 : 0;
      ui.renderForecast(st, sel, hov, forecast(st, sel, hov, bonus));
      return;
    }
  }
  if (mode === 'ability' && sel) {
    ui.renderForecast(st, null, null, null, abilityHint(sel));
    return;
  }
  ui.renderForecast(st, null, null, null);
}
function abilityHint(u) {
  return {
    warden: 'Shield Bash: click an adjacent foe — 6 damage and stun.',
    archer: 'Starfall Shot: click a foe in range — +5 damage and burning.',
    tidecaller: 'Riptide: click a foe in range — splash 6 + slow around them.',
    mender: 'Kindle: click an ally within 3 tiles — heal 12, cleanse all.',
    runner: 'Slipstream: click a blue tile to dash up to 4 (water is fine), then attack.',
  }[u.cls];
}

function select(u, silent = false) {
  view.selected = u;
  mode = 'idle';
  view.areaTiles = null;
  if (u && u.side === 'player' && !u.acted && st.phase === 'player') {
    reachCache = u.moved ? null : reachableTiles(st, u);
    view.moveTiles = reachCache ? reachCache.tiles : null;
    view.attackTargets = targetsInRange(st, u);
    if (!silent) sfx.select();
  } else {
    reachCache = null; view.moveTiles = null; view.attackTargets = null;
  }
  refresh();
}

function nextUnacted() {
  return living(st, 'player').find(u => !u.acted) || null;
}
function afterAct(u) {
  u.acted = true;
  undoState = null;
  planIntents(st);
  if (checkEnd(st)) return finishBattle();
  const nxt = nextUnacted();
  select(nxt, true);
  if (!nxt) log('All keepers have acted — End Turn when ready.', 'gold');
  refresh();
}

// ---------- actions ----------
async function animatePath(u, path) {
  for (const step of path) {
    const sx = u.px, sy = u.py, t0 = performance.now();
    await new Promise(res => {
      const tick = now => {
        const k = Math.min(1, (now - t0) / 95);
        u.px = sx + (step.x - sx) * k;
        u.py = sy + (step.y - sy) * k;
        k < 1 ? requestAnimationFrame(tick) : res();
      };
      requestAnimationFrame(tick);
    });
  }
  u.px = u.x; u.py = u.y;
}

async function doMove(u, tile) {
  busy = true; refresh();
  undoState = { unit: u, x: u.x, y: u.y };
  const path = pathTo(reachCache, u, tile.x, tile.y);
  u.x = tile.x; u.y = tile.y; u.moved = true;
  sfx.move();
  view.moveTiles = null; view.pathPreview = null;
  await animatePath(u, path);
  busy = false;
  planIntents(st);
  select(u, true);
}

async function doAttack(u, target) {
  busy = true; refresh();
  const ability = mode === 'ability';
  let events;
  if (ability && u.cls === 'warden') {
    sfx.ability();
    events = [];
    dealDamage(st, target, 6, events);
    if (!target.dead) { target.status.stun = 1; floater(target, 'STUNNED', '#ffe873', true); }
    u.cooldown = 3;
    log(`Bram's shield bash stuns ${target.name}!`, 'good');
  } else if (ability && u.cls === 'archer') {
    sfx.ability();
    events = resolveAttack(st, u, target, {
      bonus: 5,
      onHit: t => { t.status.burn = 2; floater(t, 'BURNING', '#ff9d5c'); },
    });
    u.cooldown = 3;
  } else if (ability && u.cls === 'tidecaller') {
    sfx.wave();
    events = [];
    const victims = living(st, 'enemy').filter(e => dist(e, target) <= 1);
    for (const v of victims) {
      dealDamage(st, v, 6, events);
      if (!v.dead) { v.status.slow = 2; floater(v, 'SLOWED', '#7ad4ff'); }
    }
    st.damageDealt += 6 * victims.length;
    u.cooldown = 3;
    log(`Nessa's riptide crashes over ${victims.length} foe${victims.length > 1 ? 's' : ''}!`, 'good');
  } else {
    events = resolveAttack(st, u, target);
  }
  playEvents(events, u);
  view.areaTiles = null;
  await sleep(520);
  busy = false;
  afterAct(u);
}

async function doHeal(u, ally) {
  busy = true; refresh();
  const amount = Math.min(12, ally.maxHp - ally.hp);
  ally.hp += amount;
  ally.status = { stun: 0, slow: 0, burn: 0 };
  u.cooldown = 2;
  floater(ally, `+${amount}`, '#7ee08a', true);
  burst(ally, '#9be15d', 22);
  sfx.heal();
  log(`Pell kindles ${ally.name} back to ${ally.hp}♥.`, 'good');
  await sleep(480);
  busy = false;
  afterAct(u);
}

async function doDash(u, tile) {
  busy = true; refresh();
  const path = pathTo(reachCache, u, tile.x, tile.y);
  u.x = tile.x; u.y = tile.y; u.moved = true; u.cooldown = 2;
  sfx.ability();
  view.moveTiles = null; view.pathPreview = null;
  burst(u, '#7ad4ff', 18);
  await animatePath(u, path);
  log('Ivo slipstreams across the water!', 'good');
  busy = false;
  planIntents(st);
  select(u, true);
}

function enterAbilityMode() {
  const u = view.selected;
  if (!u || u.acted || u.cooldown > 0 || busy) return;
  if (mode === 'ability') { select(u, true); return; }
  mode = 'ability';
  sfx.select();
  if (u.cls === 'runner') {
    reachCache = reachableTiles(st, u, 4);
    view.moveTiles = reachCache.tiles;
    view.attackTargets = null;
  } else if (u.cls === 'mender') {
    view.moveTiles = null;
    view.areaTiles = living(st, 'player')
      .filter(a => dist(u, a) <= 3).map(a => ({ x: a.x, y: a.y }));
    view.attackTargets = null;
  } else {
    view.moveTiles = null;
    view.attackTargets = targetsInRange(st, u);
  }
  refresh();
}

// ---------- enemy phase ----------
async function endTurn() {
  if (busy || st.phase !== 'player' || st.over) return;
  busy = true;
  select(null, true);
  undoState = null;
  // Beacon holding counts at the close of your turn.
  if (st.chapter.win === 'hold') {
    const holder = living(st, 'player').find(u => st.map[u.y][u.x] === 'B');
    if (holder) {
      st.holdCount++;
      log(`${holder.name} holds the beacon — ${st.holdCount}/${st.chapter.holdTurns}.`, 'gold');
      burst(holder, '#ffd873', 24);
    }
  }
  if (checkEnd(st)) { busy = false; return finishBattle(); }
  st.phase = 'enemy';
  log('— The Drowned Court moves —', 'bad');
  refresh();
  await sleep(420);
  // The telegraphed Ninth Wave lands first: you had a turn to step away.
  if (st.telegraph.length) {
    sfx.wave(); view.shake = 1;
    const events = [];
    for (const t of st.telegraph) {
      const u = unitAt(st, t.x, t.y);
      if (u && u.side === 'player') dealDamage(st, u, 10, events, 'wave');
      view.particles.push(...Array.from({ length: 7 }, () => ({
        x: t.x * TILE + 12 + Math.random() * 56, y: t.y * TILE + 66,
        vx: (Math.random() - 0.5) * 1.4, vy: -2.4 - Math.random() * 2,
        r: 3 + Math.random() * 4, life: 1, color: '#8fd8ff',
      })));
    }
    st.telegraph = [];
    playEvents(events, null);
    log('The Ninth Wave crashes down!', 'bad');
    await sleep(650);
    if (checkEnd(st)) { busy = false; return finishBattle(); }
  }
  playEvents(startOfTurnEffects(st, 'enemy'), null);
  const foes = living(st, 'enemy').slice().sort((a, b) => b.spd - a.spd);
  for (const e of foes) {
    if (e.dead || st.over) continue;
    if (e.status.stun > 0) { log(`${e.name} is stunned and cannot move.`); continue; }
    const { path, events } = enemyAct(st, e);
    if (path.length) { sfx.move(); await animatePath(e, path); }
    if (events.length) { playEvents(events, e); await sleep(520); }
    else if (path.length) await sleep(140);
    refresh();
    if (checkEnd(st)) { busy = false; return finishBattle(); }
  }
  for (const e of living(st, 'enemy')) {
    if (e.status.stun > 0) e.status.stun--;
    if (e.status.slow > 0) e.status.slow--;
  }
  // Telegraph the next wave, then hand the turn back.
  if (st.chapter.win === 'boss' && st.turn % 2 === 1) {
    st.telegraph = tyrantTelegraph(st);
    if (st.telegraph.length) log('⚠ The water glows — the Ninth Wave falls next turn. Move!', 'bad');
  }
  st.turn++;
  st.phase = 'player';
  for (const u of living(st, 'player')) { u.moved = false; u.acted = false; }
  playEvents(startOfTurnEffects(st, 'player'), null);
  for (const u of living(st, 'player')) if (u.status.slow > 0) u.status.slow--;
  planIntents(st);
  sfx.turn();
  log(`— Turn ${st.turn}: your move —`, 'gold');
  busy = false;
  if (checkEnd(st)) return finishBattle();
  select(nextUnacted(), true);
  announce(`Turn ${st.turn}. Your move.`);
}

function starsFor() {
  const standing = living(st, 'player').length;
  return standing >= 5 && st.turn <= 8 ? 3 : standing >= 4 ? 2 : 1;
}

function finishBattle() {
  refresh();
  const isFinal = st.chapterIdx === 2;
  if (st.over === 'victory') {
    sfx.victory();
    for (const u of living(st, 'player')) burst(u, '#ffd873', 26);
    ui.showBanner(ui.victoryHtml(st, isFinal, starsFor()));
    ui.bannerButton().onclick = () => {
      ui.hideBanner();
      if (isFinal) { partyHp = null; startChapter(0, true); }
      else {
        partyHp = st.units.filter(u => u.side === 'player').map(u => u.dead ? 12 : u.hp);
        startChapter(st.chapterIdx + 1, true);
      }
    };
  } else {
    sfx.defeat();
    ui.showBanner(ui.defeatHtml(st));
    ui.bannerButton().onclick = () => { ui.hideBanner(); startChapter(st.chapterIdx, true); };
  }
}

function startChapter(idx, withIntro) {
  st = newBattle(idx, seed, partyHp);
  view.selected = null; view.particles = []; view.floaters = [];
  view.moveTiles = view.attackTargets = view.areaTiles = view.pathPreview = null;
  undoState = null; busy = false; mode = 'idle';
  planIntents(st);
  log(st.chapter.title, 'gold');
  log(st.chapter.objective);
  select(nextUnacted(), true);
  if (withIntro && !shot) {
    ui.showBanner(ui.chapterIntroHtml(idx));
    ui.bannerButton().onclick = () => { ui.hideBanner(); sfx.turn(); };
  }
}

// ---------- input ----------
function tileFromEvent(ev) {
  const r = canvas.getBoundingClientRect();
  const x = Math.floor((ev.clientX - r.left) / r.width * COLS);
  const y = Math.floor((ev.clientY - r.top) / r.height * ROWS);
  return (x >= 0 && y >= 0 && x < COLS && y < ROWS) ? { x, y } : null;
}

function handleTile(tile) {
  if (busy || st.over || st.phase !== 'player' || !tile) return;
  const clicked = unitAt(st, tile.x, tile.y);
  const sel = view.selected;
  if (sel && !sel.acted) {
    if (mode === 'ability') {
      if (sel.cls === 'runner' && view.moveTiles?.some(t => t.x === tile.x && t.y === tile.y)) return doDash(sel, tile);
      if (sel.cls === 'mender' && clicked && clicked.side === 'player' && dist(sel, clicked) <= 3) return doHeal(sel, clicked);
      if (clicked && clicked.side === 'enemy' && view.attackTargets?.includes(clicked)) return doAttack(sel, clicked);
    } else {
      if (clicked && clicked.side === 'enemy' && view.attackTargets?.includes(clicked)) return doAttack(sel, clicked);
      if (view.moveTiles?.some(t => t.x === tile.x && t.y === tile.y)) return doMove(sel, tile);
    }
  }
  if (clicked && clicked.side === 'player' && !clicked.acted) { undoState = null; return select(clicked); }
  if (clicked) { view.hoverUnit = clicked; refresh(); return; }
  select(nextUnacted(), true);
}

canvas.addEventListener('click', ev => handleTile(tileFromEvent(ev)));
canvas.addEventListener('mousemove', ev => {
  const tile = tileFromEvent(ev);
  view.hoverTile = tile;
  view.cursor = tile;
  view.hoverUnit = tile ? unitAt(st, tile.x, tile.y) : null;
  // path preview + riptide splash preview
  view.pathPreview = null;
  if (tile && view.selected && reachCache && view.moveTiles?.some(t => t.x === tile.x && t.y === tile.y)) {
    view.pathPreview = pathTo(reachCache, view.selected, tile.x, tile.y);
  }
  if (mode === 'ability' && view.selected?.cls === 'tidecaller' && view.hoverUnit?.side === 'enemy'
      && view.attackTargets?.includes(view.hoverUnit)) {
    const c = view.hoverUnit;
    view.areaTiles = [[0,0],[1,0],[-1,0],[0,1],[0,-1]]
      .map(([dx, dy]) => ({ x: c.x + dx, y: c.y + dy }))
      .filter(t => t.x >= 0 && t.y >= 0 && t.x < COLS && t.y < ROWS);
  } else if (mode !== 'ability' || view.selected?.cls !== 'mender') {
    if (!(mode === 'ability' && view.selected?.cls === 'tidecaller')) view.areaTiles = view.areaTiles;
    if (mode === 'idle') view.areaTiles = null;
  }
  refresh();
});
canvas.addEventListener('mouseleave', () => { view.hoverUnit = null; view.cursor = null; view.pathPreview = null; refresh(); });

document.getElementById('endTurnBtn').onclick = endTurn;
document.getElementById('abilityBtn').onclick = enterAbilityMode;
document.getElementById('waitBtn').onclick = () => {
  if (view.selected && !busy) { log(`${view.selected.name} waits, lantern raised.`); afterAct(view.selected); }
};
document.getElementById('undoBtn').onclick = undoMove;
function undoMove() {
  if (!undoState || busy) return;
  const { unit, x, y } = undoState;
  unit.x = x; unit.y = y; unit.px = x; unit.py = y; unit.moved = false;
  undoState = null;
  planIntents(st);
  select(unit, true);
  log(`${unit.name} steps back.`);
}
const helpEl = document.getElementById('help');
document.getElementById('helpBtn').onclick = () => helpEl.classList.add('show');
document.getElementById('soundBtn').onclick = toggleSound;
function toggleSound() {
  setSound(!soundOn());
  document.getElementById('soundBtn').textContent = soundOn() ? '♪ On' : '♪ Off';
}

window.addEventListener('keydown', ev => {
  const k = ev.key;
  if (k === 'h' || k === 'H') { helpEl.classList.toggle('show'); return; }
  if (k === 'm' || k === 'M') return toggleSound();
  if (helpEl.classList.contains('show')) { if (k === 'Escape') helpEl.classList.remove('show'); return; }
  if (busy || st.over) return;
  const cur = view.cursor || { x: 0, y: 0 };
  if (k.startsWith('Arrow')) {
    ev.preventDefault();
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[k];
    view.cursor = { x: Math.max(0, Math.min(COLS - 1, cur.x + d[0])), y: Math.max(0, Math.min(ROWS - 1, cur.y + d[1])) };
    view.hoverUnit = unitAt(st, view.cursor.x, view.cursor.y);
    refresh();
  } else if (k === 'Enter') handleTile(view.cursor);
  else if (k === 'Tab') {
    ev.preventDefault();
    const ready = living(st, 'player').filter(u => !u.acted);
    if (ready.length) {
      const i = ready.indexOf(view.selected);
      select(ready[(i + 1) % ready.length]);
    }
  } else if (k >= '1' && k <= '5') {
    const u = living(st, 'player')[Number(k) - 1];
    if (u && !u.acted) select(u);
  } else if (k === 'e' || k === 'E') endTurn();
  else if (k === 'u' || k === 'U') undoMove();
  else if (k === ' ') { ev.preventDefault(); document.getElementById('waitBtn').click(); }
  else if (k === 'Escape') { mode = 'idle'; if (view.selected) select(view.selected, true); }
});

// ---------- render loop ----------
function frame(now) {
  for (const u of st.units) {
    if (u.flash > 0) u.flash = Math.max(0, u.flash - 0.045);
    if (u.lunge > 0) u.lunge = Math.max(0, u.lunge - 0.06);
  }
  view.particles = view.particles.filter(p => (p.life -= 0.022) > 0);
  for (const p of view.particles) { p.x += p.vx; p.y += p.vy; p.vy += 0.05; }
  view.floaters = view.floaters.filter(f => (f.life -= 0.016) > 0);
  for (const f of view.floaters) f.y -= 0.55;
  view.shake = Math.max(0, view.shake - 0.05);
  drawBoard(ctx, st, view, now);
  requestAnimationFrame(frame);
}

// ---------- screenshot scenes (?shot=…) ----------
// Each scene is a real mid-battle state built through the same rules.
function place(u, x, y, hp) { u.x = x; u.y = y; u.px = x; u.py = y; if (hp) u.hp = hp; }
function byName(name) { return st.units.find(u => u.name === name); }
function foe(cls, i = 0) { return st.units.filter(u => u.cls === cls)[i]; }

function setupShot(name) {
  if (name === 'battle') {
    startChapter(0, false);
    st.turn = 3;
    place(byName('Bram'), 3, 3, 24);
    place(byName('Sable'), 4, 2, 20); // high rock: +1 range
    place(byName('Nessa'), 2, 6, 17);
    place(byName('Pell'), 1, 5, 21);
    place(byName('Ivo'), 4, 4, 19);
    place(foe('thrall', 0), 7, 3, 12);
    place(foe('thrall', 1), 7, 4, 16);
    place(foe('eelarcher', 0), 8, 2, 15);
    place(foe('brute'), 8, 5, 27);
    place(foe('thrall', 2), 7, 6, 9);
    foe('thrall', 2).status.burn = 1;
    log('Sable’s starfall arrow sets a thrall burning!', 'good');
    log('Bram holds the causeway mouth.', 'gold');
    log('— Turn 3: your move —', 'gold');
    planIntents(st);
    select(byName('Sable'), true);
    view.hoverUnit = foe('thrall', 0);
    view.cursor = { x: 7, y: 3 };
    burst(byName('Sable'), '#ffd873', 10);
    refresh();
  } else if (name === 'beacon') {
    startChapter(1, false);
    st.turn = 4; st.holdCount = 3;
    place(byName('Bram'), 5, 3, 22);           // on the beacon
    place(byName('Sable'), 3, 2, 18);
    place(byName('Nessa'), 6, 4, 19);
    place(byName('Pell'), 4, 4, 15);
    place(byName('Ivo'), 5, 4, 20);
    place(foe('wraith', 0), 7, 3, 16);
    place(foe('thrall', 0), 7, 5, 11);
    place(foe('brute'), 8, 4, 30);
    place(foe('eelarcher'), 8, 6, 15);
    place(foe('wraith', 1), 2, 6, 13);
    foe('wraith', 1).status.slow = 1;
    log('Bram holds the beacon — 3/6.', 'gold');
    log('Nessa’s riptide slows the wraith!', 'good');
    log('— Turn 4: your move —', 'gold');
    planIntents(st);
    select(byName('Nessa'), true);
    view.hoverUnit = foe('thrall', 0);
    view.cursor = { x: 7, y: 5 };
    refresh();
  } else if (name === 'boss') {
    startChapter(2, false);
    st.turn = 5;
    place(byName('Bram'), 3, 4, 18);
    place(byName('Sable'), 3, 6, 14);
    place(byName('Nessa'), 6, 5, 16);
    place(byName('Pell'), 7, 6, 21);
    place(byName('Ivo'), 6, 4, 12);
    place(foe('tyrant'), 4, 2, 34);
    place(foe('wraith', 0), 2, 3, 9);
    place(foe('wraith', 1), 7, 3, 16);
    place(foe('brute'), 6, 3, 22);
    place(foe('eelarcher', 0), 1, 5, 14);
    place(foe('thrall'), 8, 5, 10);
    foe('brute').status.stun = 1;
    st.telegraph = tyrantTelegraph(st);
    log('⚠ The water glows — the Ninth Wave falls next turn. Move!', 'bad');
    log('Bram’s shield bash stuns the Hull Brute!', 'good');
    log('— Turn 5: your move —', 'gold');
    planIntents(st);
    select(byName('Nessa'), true);
    enterAbilityMode();
    view.hoverUnit = foe('brute');
    const c = foe('brute');
    view.areaTiles = [[0,0],[1,0],[-1,0],[0,1],[0,-1]]
      .map(([dx, dy]) => ({ x: c.x + dx, y: c.y + dy }))
      .filter(t => t.x >= 0 && t.y >= 0 && t.x < COLS && t.y < ROWS);
    view.cursor = { x: c.x, y: c.y };
    refresh();
  } else if (name === 'victory') {
    startChapter(2, false);
    st.turn = 7; st.kills = 7; st.damageDealt = 148; st.over = 'victory';
    place(byName('Bram'), 4, 3, 16);
    place(byName('Sable'), 3, 5, 14);
    place(byName('Nessa'), 6, 5, 16);
    place(byName('Pell'), 7, 6, 21);
    place(byName('Ivo'), 5, 3, 12);
    for (const e of living(st, 'enemy')) { e.dead = true; e.hp = 0; }
    log('The Tide Tyrant is felled!', 'gold');
    planIntents(st);
    select(null, true);
    for (const u of living(st, 'player')) burst(u, '#ffd873', 22);
    ui.showBanner(ui.victoryHtml(st, true, 3));
    refresh();
  }
}

// ---------- boot ----------
ui.fillHelp();
document.getElementById('helpClose').onclick = () => helpEl.classList.remove('show');
const startChapterParam = Math.max(0, Math.min(2, Number(params.get('chapter') || 1) - 1));
if (shot) setupShot(shot);
else startChapter(startChapterParam, true);
requestAnimationFrame(frame);
