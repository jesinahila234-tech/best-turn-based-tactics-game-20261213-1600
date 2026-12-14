// Side panels: turn-order chips, the selected unit card, the combat forecast,
// the chronicle log, banners and the help overlay.
import { CLASSES, TERRAIN, CHAPTERS } from './data.js';
import { living, tileAt, terrainDef, movePoints, rangeOf } from './engine.js';

const $ = id => document.getElementById(id);
export const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function renderHeader(st, seed) {
  $('chapterLabel').textContent = st.chapter.title;
  let obj = st.chapter.objective;
  if (st.chapter.win === 'hold') obj += ` — held ${st.holdCount}/${st.chapter.holdTurns}`;
  if (st.chapter.win === 'boss') {
    const boss = living(st, 'enemy').find(u => u.cls === 'tyrant');
    if (boss) obj += ` — Tyrant HP ${boss.hp}/${boss.maxHp}`;
  }
  $('objective').textContent = obj;
  $('turnLabel').textContent = st.over
    ? (st.over === 'victory' ? '✦ Victory' : '✦ Defeat')
    : `Turn ${st.turn} · ${st.phase === 'player' ? 'Your move' : 'The Court moves…'}`;
  $('seedLabel').textContent = `seed ${seed}`;
  $('endTurnBtn').disabled = st.phase !== 'player' || !!st.over;
}

export function renderOrderBar(st, selected) {
  const all = living(st).slice().sort((a, b) =>
    (a.side === b.side ? b.spd - a.spd : a.side === 'player' ? -1 : 1));
  const short = { thrall: 'Thrall', eelarcher: 'Eel Archer', brute: 'Brute', wraith: 'Wraith', tyrant: 'Tyrant' };
  let html = '<span class="lbl">TURN ORDER</span>';
  for (const u of all) {
    const done = u.side === 'player' && u.acted;
    html += `<span class="chip ${u.side === 'enemy' ? 'enemy' : ''} ${done ? 'done' : ''} ${selected === u ? 'active' : ''}" title="${esc(u.name)} — ${esc(u.title)}">
      <span class="dot">${u.glyph}</span>${esc(short[u.cls] || u.name)}<span class="hp">${u.hp}♥</span></span>`;
  }
  $('orderBar').innerHTML = html;
}

export function renderUnitCard(st, u) {
  const el = $('unitCard');
  if (!u) {
    el.innerHTML = `<h2>THE KEEPERS</h2><p style="margin:4px 0;color:var(--dim);line-height:1.5">
      Click a lantern-keeper to move them. Blue tiles are their stride,
      red-ringed foes are in range. Enemy intent marks show who the Court
      means to strike — plan around them.</p>`;
    return;
  }
  const c = CLASSES[u.cls];
  const terr = TERRAIN[tileAt(st, u.x, u.y)];
  const [lo, hi] = rangeOf(st, u);
  const status = [
    u.status.stun > 0 ? '✦ stunned' : '',
    u.status.slow > 0 ? '≈ slowed' : '',
    u.status.burn > 0 ? '♨ burning' : '',
  ].filter(Boolean).join(' · ');
  el.innerHTML = `
    <div class="unitHead">
      <div class="portrait ${u.side === 'enemy' ? 'enemy' : ''}">${u.glyph}</div>
      <div><div class="unitName">${esc(u.name)}</div>
      <div class="unitClass">${esc(u.title)} · on ${terr.name}${terr.note ? ` (${terr.note})` : ''}</div></div>
      <div style="margin-left:auto;font-size:19px"><b>${u.hp}</b><span style="color:var(--dim)">/${u.maxHp} ♥</span></div>
    </div>
    <div class="hpbar"><div class="hpfill ${u.hp / u.maxHp < 0.35 ? 'low' : ''}" style="width:${Math.max(0, u.hp / u.maxHp * 100)}%"></div></div>
    <div class="stats">
      <span>⚔ Atk <b>${u.atk}</b></span><span>🛡 Def <b>${u.def + terrainDef(st, u)}</b></span>
      <span>👣 Move <b>${movePoints(u)}</b></span><span>◎ Range <b>${lo}–${hi}</b></span>
      ${status ? `<span style="color:var(--coral)">${status}</span>` : ''}
    </div>
    <div class="ability">${u.side === 'player'
      ? `<b>✦ ${esc(c.ability)}</b>${u.cooldown > 0 ? ` <span style="color:var(--coral)">(ready in ${u.cooldown})</span>` : ' <span style="color:var(--good)">(ready)</span>'} — ${esc(c.abilityText)}`
      : `<i>${esc(c.blurb)}</i>${c.abilityText ? ` <b>✦ ${esc(c.ability)}</b> — ${esc(c.abilityText)}` : ''}`}</div>`;
}

export function renderForecast(st, attacker, defender, f, note) {
  const el = $('forecast');
  if (!attacker || !defender || !f) {
    el.innerHTML = `<h2>FORECAST</h2><p style="margin:4px 0;color:var(--dim);line-height:1.5">
      ${note || 'Hover a red-ringed foe to see exact damage, hit chance and the counterattack before you commit.'}</p>`;
    return;
  }
  el.innerHTML = `
    <h2>FORECAST — ${f.kills ? 'A KILLING BLOW' : 'BEFORE YOU COMMIT'}</h2>
    <div class="vs">
      <div class="side"><div class="nm">${esc(attacker.name)}</div>
        <div class="dmg">${f.dmg}</div><div style="color:var(--dim);font-size:13px">${f.hit}% hit · ${f.crit}% crit</div></div>
      <div style="font-size:22px;color:var(--amber)">⚔</div>
      <div class="side"><div class="nm">${esc(defender.name)}</div>
        <div class="dmg counter">${f.canCounter ? f.counterDmg : '—'}</div>
        <div style="color:var(--dim);font-size:13px">${f.canCounter ? `${f.counterHit}% counter` : 'no counter'}</div></div>
    </div>
    <div class="note">${esc(defender.name)} ${defender.hp}♥ → <b style="color:${f.kills ? 'var(--good)' : 'var(--ink)'}">${Math.max(0, defender.hp - f.dmg)}♥</b>
      ${f.canCounter ? ` · ${esc(attacker.name)} risks ${f.counterDmg} back` : ' · safe from reply'} — click to strike.</div>`;
}

export function renderLog(st) {
  $('log').innerHTML = st.log.slice(-9).map(l =>
    `<div class="${l.cls || ''}">${esc(l.text)}</div>`).join('');
}

export function showBanner(html) {
  $('bannerCard').innerHTML = html;
  $('banner').classList.add('show');
}
export function hideBanner() { $('banner').classList.remove('show'); }
export function bannerButton() { return $('bannerBtn'); }

export function chapterIntroHtml(idx) {
  const ch = CHAPTERS[idx];
  return `<p style="color:var(--teal);letter-spacing:3px;font-size:14px;margin:0">${esc(ch.title.split('·')[0].trim().toUpperCase())}</p>
    <p class="big" style="font-size:42px">${esc(ch.title.split('·')[1].trim())}</p>
    <p>${esc(ch.intro)}</p>
    <p style="color:var(--amber)">${esc(ch.objective)}</p>
    <button id="bannerBtn" class="primary">Light the lanterns ▸</button>`;
}

export function victoryHtml(st, isFinal, stars) {
  return `<p class="big">${isFinal ? 'THE NINTH TIDE EBBS' : 'CHAPTER WON'}</p>
    <div class="stars">${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}</div>
    <p>${isFinal
      ? 'The Tyrant’s ledger sinks, and every drowned name in it is finally crossed out. The fleet sails home by your light.'
      : 'The lanterns hold. Somewhere out in the fog, the fleet finds its way home.'}</p>
    <p style="color:var(--dim)">Turns ${st.turn} · Foes felled ${st.kills} · Damage dealt ${st.damageDealt} ·
      Keepers standing ${living(st, 'player').length}/5</p>
    <button id="bannerBtn" class="primary">${isFinal ? 'Sail again ↺' : 'Next chapter ▸'}</button>`;
}

export function defeatHtml(st) {
  return `<p class="big" style="color:var(--coral)">THE LIGHT GOES OUT</p>
    <p>The Court keeps its harbour tonight. But lanterns can be relit — the chart remembers where you fell.</p>
    <p style="color:var(--dim)">Survived ${st.turn} turns · Foes felled ${st.kills}</p>
    <button id="bannerBtn" class="primary">Relight &amp; retry ↺</button>`;
}

export function fillHelp() {
  $('helpCard').innerHTML = `
    <h2>Lanterns of the Ninth Tide</h2>
    <p>You command five lantern-keepers against the Drowned Court across three chapters.
    Each turn, every keeper may <b>move once and act once</b> (attack, ability, or wait), in any order you like.
    Then the Court moves — but its <b>intent marks</b> are shown all through your turn:
    <span style="color:var(--coral)">⚔ will strike</span> (dashed line to its prey),
    <span style="color:var(--violet)">➤ will hunt</span>, ✦ is stunned.</p>
    <h3>THE KEEPERS</h3>
    <ul>
      <li><b>W Bram, Warden</b> — tank. <i>Shield Bash</i> stuns.</li>
      <li><b>A Sable, Archer</b> — range 2–3. <i>Starfall Shot</i> burns.</li>
      <li><b>T Nessa, Tidecaller</b> — range 1–2. <i>Riptide</i> splashes &amp; slows a cluster.</li>
      <li><b>M Pell, Mender</b> — <i>Kindle</i> heals 12 and cleanses, range 3.</li>
      <li><b>S Ivo, Skiff Runner</b> — move 6, skims water, 25% crit. <i>Slipstream</i> dashes 4 more.</li>
    </ul>
    <h3>TERRAIN</h3>
    <ul>
      <li><b>Pinewood &amp; drowned ruins</b> +2 defense (ruins also mend 2 HP); <b>high rock</b> +1 defense and +1 range for bows/tide.</li>
      <li><b>Deep water</b> is impassable — except to Ivo. Forest and rock cost 2 move to enter.</li>
      <li>Defenders <b>counterattack</b> if you strike from inside their range. The forecast panel always shows the honest numbers first.</li>
    </ul>
    <h3>CONTROLS</h3>
    <ul>
      <li>Mouse: click keeper → blue tile to move → red-ringed foe to attack. Clicking a foe first shows its card.</li>
      <li>Keyboard: <b>Tab</b>/<b>1–5</b> select keeper, <b>arrows</b> move cursor, <b>Enter</b> confirm, <b>E</b> end turn,
      <b>U</b> undo move, <b>Space</b> wait, <b>Esc</b> cancel, <b>M</b> mute, <b>H</b> this help.</li>
      <li>Same <b>?seed=</b> in the address = same dice. Chapter II: hold the beacon tile 6 turns or rout them.
      Chapter III: when the water glows, the Ninth Wave is coming — step off the marked tiles.</li>
    </ul>
    <p style="text-align:center"><button id="helpClose" class="primary">Back to the chart</button></p>`;
}
