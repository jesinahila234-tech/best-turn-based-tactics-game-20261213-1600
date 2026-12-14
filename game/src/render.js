// Canvas painter: a lantern-lit tidal chart. Terrain, highlights, unit tokens,
// enemy intent marks, telegraphed waves, particles and floating numbers.
import { COLS, ROWS } from './data.js';
import { tileAt, living } from './engine.js';

export const TILE = 80;
const key = (x, y) => y * COLS + x;

// Deterministic per-tile jitter so the chart looks hand-inked, not tiled.
function jitter(x, y, n) {
  let h = (x * 374761393 + y * 668265263 + n * 2246822519) >>> 0;
  h = (h ^ (h >> 13)) * 1274126177 >>> 0;
  return ((h ^ (h >> 16)) >>> 0) / 4294967295;
}

function drawTerrain(ctx, st, time) {
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    const t = tileAt(st, x, y), px = x * TILE, py = y * TILE;
    const j = jitter(x, y, 1);
    let base;
    if (t === '~') base = `rgb(${10 + j * 8},${52 + j * 14},${78 + j * 16})`;
    else if (t === 'F') base = `rgb(${24 + j * 10},${62 + j * 14},${52 + j * 10})`;
    else if (t === 'H') base = `rgb(${86 + j * 16},${84 + j * 12},${78 + j * 10})`;
    else if (t === 'R') base = `rgb(${58 + j * 12},${72 + j * 10},${84 + j * 12})`;
    else if (t === 'B') base = `rgb(${96 + j * 14},${78 + j * 10},${48 + j * 8})`;
    else if (t === ',') base = `rgb(${52 + j * 14},${88 + j * 16},${66 + j * 12})`;
    else base = `rgb(${112 + j * 20},${98 + j * 16},${70 + j * 12})`;
    ctx.fillStyle = base;
    ctx.fillRect(px, py, TILE, TILE);
    // soft top light
    const g = ctx.createLinearGradient(px, py, px, py + TILE);
    g.addColorStop(0, 'rgba(255,240,200,0.10)');
    g.addColorStop(1, 'rgba(0,0,0,0.16)');
    ctx.fillStyle = g;
    ctx.fillRect(px, py, TILE, TILE);

    ctx.save();
    ctx.translate(px, py);
    if (t === '~') {
      ctx.strokeStyle = 'rgba(140,220,230,0.5)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 3; i++) {
        const wy = 18 + i * 22 + Math.sin(time / 700 + x + i * 2) * 2;
        ctx.beginPath();
        for (let s = 0; s <= 4; s++) {
          const wx = 8 + s * 16, yy = wy + Math.sin(s * 1.7 + time / 500 + y) * 3;
          s === 0 ? ctx.moveTo(wx, yy) : ctx.lineTo(wx, yy);
        }
        ctx.stroke();
      }
    } else if (t === 'F') {
      for (let i = 0; i < 4; i++) {
        const tx = 14 + jitter(x, y, 10 + i) * 52, ty = 16 + jitter(x, y, 20 + i) * 44, s = 0.8 + jitter(x, y, 30 + i) * 0.5;
        ctx.fillStyle = 'rgba(16,46,38,0.95)';
        ctx.beginPath();
        ctx.moveTo(tx, ty - 16 * s); ctx.lineTo(tx - 9 * s, ty + 4 * s); ctx.lineTo(tx + 9 * s, ty + 4 * s);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = 'rgba(30,84,64,0.95)';
        ctx.beginPath();
        ctx.moveTo(tx, ty - 22 * s); ctx.lineTo(tx - 7 * s, ty - 4 * s); ctx.lineTo(tx + 7 * s, ty - 4 * s);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#4a3421';
        ctx.fillRect(tx - 1.5, ty + 4 * s, 3, 6);
      }
    } else if (t === 'H') {
      ctx.fillStyle = 'rgba(52,52,54,0.85)';
      ctx.beginPath();
      ctx.moveTo(8, 66); ctx.lineTo(30, 22); ctx.lineTo(44, 40); ctx.lineTo(56, 18); ctx.lineTo(74, 66);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(210,214,220,0.9)';
      ctx.beginPath(); ctx.moveTo(56, 18); ctx.lineTo(48, 32); ctx.lineTo(64, 32); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(30, 22); ctx.lineTo(24, 33); ctx.lineTo(37, 33); ctx.closePath(); ctx.fill();
    } else if (t === 'R') {
      ctx.fillStyle = 'rgba(178,190,198,0.9)';
      for (const [cx, h] of [[18, 34], [38, 46], [58, 28]]) {
        ctx.fillRect(cx, 66 - h, 9, h);
        ctx.fillRect(cx - 2, 62 - h, 13, 5);
      }
      ctx.fillRect(10, 64, 62, 6);
      ctx.strokeStyle = 'rgba(70,90,104,0.8)'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(20, 40); ctx.lineTo(26, 56); ctx.moveTo(58, 46); ctx.lineTo(64, 60); ctx.stroke();
    } else if (t === 'B') {
      const glow = ctx.createRadialGradient(40, 34, 4, 40, 34, 58);
      glow.addColorStop(0, 'rgba(255,200,90,0.75)');
      glow.addColorStop(1, 'rgba(255,170,60,0)');
      ctx.fillStyle = glow; ctx.fillRect(-18, -24, 116, 116);
      ctx.fillStyle = '#e8e2d2';
      ctx.beginPath(); ctx.moveTo(30, 70); ctx.lineTo(35, 30); ctx.lineTo(45, 30); ctx.lineTo(50, 70); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#c94f43';
      ctx.beginPath(); ctx.moveTo(33.4, 46); ctx.lineTo(46.6, 46); ctx.lineTo(48, 58); ctx.lineTo(32, 58); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#2e3a44'; ctx.fillRect(33, 20, 14, 11);
      ctx.fillStyle = '#ffd873'; ctx.beginPath(); ctx.arc(40, 25.5, 4.6, 0, 7); ctx.fill();
      ctx.fillStyle = '#2e3a44';
      ctx.beginPath(); ctx.moveTo(40, 10); ctx.lineTo(48, 20); ctx.lineTo(32, 20); ctx.closePath(); ctx.fill();
    } else {
      // sand / grass flecks
      ctx.fillStyle = t === ',' ? 'rgba(140,200,130,0.55)' : 'rgba(230,210,160,0.5)';
      for (let i = 0; i < 7; i++) {
        const fx = 8 + jitter(x, y, 40 + i) * 64, fy = 10 + jitter(x, y, 50 + i) * 60;
        ctx.fillRect(fx, fy, 3, 2);
      }
    }
    ctx.restore();
    ctx.strokeStyle = 'rgba(8,24,33,0.55)';
    ctx.lineWidth = 1;
    ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
  }
}

function drawHighlights(ctx, st, view, time) {
  const pulse = 0.5 + 0.5 * Math.sin(time / 280);
  // telegraphed wave
  for (const t of st.telegraph) {
    ctx.fillStyle = `rgba(80,180,255,${0.30 + pulse * 0.22})`;
    ctx.fillRect(t.x * TILE + 2, t.y * TILE + 2, TILE - 4, TILE - 4);
    ctx.strokeStyle = 'rgba(160,225,255,0.95)'; ctx.lineWidth = 2.5;
    ctx.strokeRect(t.x * TILE + 3, t.y * TILE + 3, TILE - 6, TILE - 6);
    ctx.fillStyle = '#dff4ff'; ctx.font = 'bold 22px Georgia'; ctx.textAlign = 'center';
    ctx.fillText('≈', t.x * TILE + 40, t.y * TILE + 28);
  }
  // movement range
  if (view.moveTiles) {
    for (const t of view.moveTiles) {
      ctx.fillStyle = `rgba(64,170,255,${0.34 + pulse * 0.10})`;
      ctx.fillRect(t.x * TILE + 2, t.y * TILE + 2, TILE - 4, TILE - 4);
      ctx.strokeStyle = 'rgba(150,215,255,0.85)'; ctx.lineWidth = 1.6;
      ctx.strokeRect(t.x * TILE + 2.5, t.y * TILE + 2.5, TILE - 5, TILE - 5);
    }
  }
  // ability / heal area preview
  if (view.areaTiles) {
    for (const t of view.areaTiles) {
      ctx.fillStyle = `rgba(255,150,60,${0.38 + pulse * 0.14})`;
      ctx.fillRect(t.x * TILE + 2, t.y * TILE + 2, TILE - 4, TILE - 4);
      ctx.strokeStyle = '#ffb648'; ctx.lineWidth = 2.2;
      ctx.strokeRect(t.x * TILE + 3, t.y * TILE + 3, TILE - 6, TILE - 6);
    }
  }
  // attackable enemies: red ring + crossed swords
  if (view.attackTargets) {
    for (const u of view.attackTargets) {
      ctx.strokeStyle = `rgba(255,70,60,${0.75 + pulse * 0.25})`;
      ctx.lineWidth = 3.4;
      ctx.strokeRect(u.x * TILE + 3, u.y * TILE + 3, TILE - 6, TILE - 6);
      ctx.fillStyle = 'rgba(255,70,60,0.16)';
      ctx.fillRect(u.x * TILE + 3, u.y * TILE + 3, TILE - 6, TILE - 6);
    }
  }
  // path preview dots
  if (view.pathPreview && view.pathPreview.length) {
    ctx.fillStyle = 'rgba(255,240,200,0.95)';
    for (const p of view.pathPreview) {
      ctx.beginPath(); ctx.arc(p.x * TILE + 40, p.y * TILE + 40, 5, 0, 7); ctx.fill();
    }
  }
  // hover / keyboard cursor
  const cur = view.cursor;
  if (cur) {
    ctx.strokeStyle = '#ffe9b0'; ctx.lineWidth = 3;
    const x = cur.x * TILE, y = cur.y * TILE, L = 18;
    ctx.beginPath();
    for (const [cx, cy, dx, dy] of [[x, y, 1, 1], [x + TILE, y, -1, 1], [x, y + TILE, 1, -1], [x + TILE, y + TILE, -1, -1]]) {
      ctx.moveTo(cx + dx * 3, cy + dy * (3 + L)); ctx.lineTo(cx + dx * 3, cy + dy * 3); ctx.lineTo(cx + dx * (3 + L), cy + dy * 3);
    }
    ctx.stroke();
  }
}

function drawIntent(ctx, st, u, time) {
  if (u.side !== 'enemy' || st.phase !== 'player' || !u.intent) return;
  const cx = u.px * TILE + 66, cy = u.py * TILE + 14;
  const bob = Math.sin(time / 300 + u.id) * 2;
  ctx.save();
  ctx.translate(cx, cy + bob);
  ctx.fillStyle = u.intent.kind === 'attack' ? '#c9332b' : u.intent.kind === 'stunned' ? '#5a6a75' : '#7a4fd0';
  ctx.beginPath(); ctx.arc(0, 0, 11, 0, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.fillStyle = '#fff'; ctx.font = 'bold 13px Georgia'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(u.intent.kind === 'attack' ? '⚔' : u.intent.kind === 'stunned' ? '✦' : '➤', 0, 1);
  ctx.restore();
  if (u.intent.kind === 'attack' && u.intent.target && !u.intent.target.dead) {
    ctx.save();
    ctx.strokeStyle = 'rgba(255,90,80,0.5)'; ctx.lineWidth = 2; ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(u.px * TILE + 40, u.py * TILE + 40);
    ctx.lineTo(u.intent.target.px * TILE + 40, u.intent.target.py * TILE + 40);
    ctx.stroke();
    ctx.restore();
  }
}

function drawUnit(ctx, st, u, view, time) {
  const cx = u.px * TILE + 40, cy = u.py * TILE + 42;
  const player = u.side === 'player';
  const spent = player && u.acted && st.phase === 'player';
  // shadow
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.ellipse(cx, cy + 24, 24, 8, 0, 0, 7); ctx.fill();
  // lantern glow for keepers
  if (player && !spent) {
    const g = ctx.createRadialGradient(cx, cy - 4, 4, cx, cy - 4, 52);
    g.addColorStop(0, 'rgba(255,190,80,0.40)');
    g.addColorStop(1, 'rgba(255,170,60,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(cx, cy - 4, 52, 0, 7); ctx.fill();
  }
  const bob = Math.sin(time / 620 + u.id * 1.7) * 1.6;
  const r = u.cls === 'tyrant' ? 30 : u.cls === 'brute' ? 27 : 24;
  const body = ctx.createRadialGradient(cx - 8, cy - 14 + bob, 5, cx, cy + bob, r + 6);
  if (player) { body.addColorStop(0, '#fff3d4'); body.addColorStop(0.55, '#ffb648'); body.addColorStop(1, '#d97a26'); }
  else { body.addColorStop(0, '#d9ccff'); body.addColorStop(0.55, '#7a5fd0'); body.addColorStop(1, '#38265f'); }
  ctx.fillStyle = body;
  ctx.beginPath(); ctx.arc(cx, cy + bob, r, 0, 7); ctx.fill();
  ctx.lineWidth = view.selected === u ? 4 : 2.4;
  ctx.strokeStyle = view.selected === u ? '#ffffff' : player ? '#ffe1a8' : '#b79cff';
  ctx.stroke();
  if (u.flash > 0) {
    ctx.fillStyle = `rgba(255,60,50,${u.flash * 0.55})`;
    ctx.beginPath(); ctx.arc(cx, cy + bob, r, 0, 7); ctx.fill();
  }
  // class glyph
  ctx.fillStyle = player ? '#3a2002' : '#f2ecff';
  ctx.font = `bold ${u.cls === 'tyrant' ? 30 : 25}px Georgia`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(u.glyph, cx, cy + bob + 1);
  // little lantern / horn marker
  if (player) {
    ctx.fillStyle = '#fff0c0';
    ctx.beginPath(); ctx.arc(cx + r - 3, cy - r + 4 + bob, 5, 0, 7); ctx.fill();
    ctx.strokeStyle = '#a86a1e'; ctx.lineWidth = 1.6; ctx.stroke();
  } else {
    ctx.strokeStyle = '#e6dcff'; ctx.lineWidth = 3; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - r + 4, cy - r + 8 + bob); ctx.quadraticCurveTo(cx - r - 4, cy - r - 6 + bob, cx - r + 10, cy - r - 4 + bob);
    ctx.moveTo(cx + r - 4, cy - r + 8 + bob); ctx.quadraticCurveTo(cx + r + 4, cy - r - 6 + bob, cx + r - 10, cy - r - 4 + bob);
    ctx.stroke();
  }
  if (spent) {
    ctx.fillStyle = 'rgba(10,22,30,0.45)';
    ctx.beginPath(); ctx.arc(cx, cy + bob, r, 0, 7); ctx.fill();
  }
  // status pips
  const pips = [];
  if (u.status.stun > 0) pips.push(['✦', '#ffe873']);
  if (u.status.slow > 0) pips.push(['≈', '#7ad4ff']);
  if (u.status.burn > 0) pips.push(['♨', '#ff9d5c']);
  pips.forEach(([s, c], i) => {
    ctx.fillStyle = c; ctx.font = 'bold 15px Georgia'; ctx.textAlign = 'center';
    ctx.fillText(s, cx - 14 + i * 15, cy - r - 6 + bob);
  });
  // HP bar + number
  const w = 52, frac = Math.max(0, u.hp / u.maxHp);
  ctx.fillStyle = 'rgba(6,16,22,0.85)';
  ctx.fillRect(cx - w / 2 - 1, cy + 27, w + 2, 9);
  ctx.fillStyle = frac > 0.45 ? '#7ee08a' : frac > 0.22 ? '#ffb648' : '#ff6b6b';
  ctx.fillRect(cx - w / 2, cy + 28, w * frac, 7);
  ctx.fillStyle = '#fff'; ctx.font = 'bold 11px Georgia'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(`${u.hp}`, cx, cy + 32);
  // name tag for the selected / hovered unit
  if (view.selected === u || view.hoverUnit === u) {
    ctx.font = 'bold 14px Georgia';
    const label = u.side === 'player' ? `${u.name} · ${u.title}` : u.title;
    const tw = ctx.measureText(label).width + 16;
    const blockedAbove = living(st).some(o => o !== u && o.x === u.x && o.y === u.y - 1);
    const tagY = blockedAbove ? cy + 40 : cy - r - 34 + bob;
    ctx.fillStyle = 'rgba(8,22,31,0.88)';
    ctx.beginPath(); ctx.roundRect(cx - tw / 2, tagY, tw, 22, 7); ctx.fill();
    ctx.strokeStyle = player ? '#ffb648' : '#9b7bff'; ctx.lineWidth = 1.4; ctx.stroke();
    ctx.fillStyle = '#f3e9d2'; ctx.textBaseline = 'middle';
    ctx.fillText(label, cx, tagY + 12);
  }
}

export function drawBoard(ctx, st, view, time) {
  ctx.clearRect(0, 0, COLS * TILE, ROWS * TILE);
  ctx.save();
  if (view.shake > 0) {
    ctx.translate((Math.random() - 0.5) * view.shake * 10, (Math.random() - 0.5) * view.shake * 10);
  }
  drawTerrain(ctx, st, time);
  drawHighlights(ctx, st, view, time);
  const units = living(st).slice().sort((a, b) => a.py - b.py);
  for (const u of units) drawIntent(ctx, st, u, time);
  for (const u of units) drawUnit(ctx, st, u, view, time);
  // particles
  for (const p of view.particles) {
    ctx.globalAlpha = Math.max(0, p.life);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
  // floating combat numbers
  for (const f of view.floaters) {
    ctx.globalAlpha = Math.max(0, Math.min(1, f.life));
    ctx.font = `bold ${f.big ? 30 : 22}px Georgia`;
    ctx.textAlign = 'center';
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(5,14,20,0.85)';
    ctx.strokeText(f.text, f.x, f.y);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1;
  ctx.restore();
  // vignette
  const v = ctx.createRadialGradient(400, 320, 300, 400, 320, 640);
  v.addColorStop(0, 'rgba(0,0,0,0)');
  v.addColorStop(1, 'rgba(2,10,16,0.42)');
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, COLS * TILE, ROWS * TILE);
}
export { key as tileKey };
