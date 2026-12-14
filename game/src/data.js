// Static design data: terrain, unit classes and the three handcrafted chapters.
// Map legend: . shore-sand  , grass  F pinewood  H high rock  ~ deep water
//             R drowned ruin  B beacon (objective tile)
export const COLS = 10, ROWS = 8;

export const TERRAIN = {
  '.': { name: 'Shore sand', move: 1, def: 0 },
  ',': { name: 'Salt grass', move: 1, def: 0 },
  'F': { name: 'Pinewood', move: 2, def: 2, note: '+2 defense' },
  'H': { name: 'High rock', move: 2, def: 1, note: '+1 defense, +1 range for bows & tide' },
  '~': { name: 'Deep water', move: 99, def: 0, note: 'impassable (the Runner may skim it)' },
  'R': { name: 'Drowned ruin', move: 1, def: 2, note: '+2 defense, mends 2 HP at turn start' },
  'B': { name: 'The Beacon', move: 1, def: 1, note: 'hold this light' },
};

export const CLASSES = {
  warden:    { glyph: 'W', title: 'Lantern Warden', hp: 32, atk: 10,  def: 4, move: 4, minR: 1, maxR: 1, spd: 5,
               ability: 'Shield Bash', abilityText: 'Strike for 6 and stun the foe — it loses its next turn. (3-turn cooldown)',
               blurb: 'A tower of a keeper; the line holds where Bram stands.' },
  archer:    { glyph: 'A', title: 'Lantern Archer', hp: 21, atk: 10,  def: 1, move: 4, minR: 2, maxR: 3, spd: 8,
               ability: 'Starfall Shot', abilityText: 'A burning arrow: +5 damage and the target is lit, taking 3 at turn start. (3-turn cooldown)',
               blurb: 'She shoots the dark itself, and the dark flinches.' },
  tidecaller:{ glyph: 'T', title: 'Tidecaller', hp: 20, atk: 9,  def: 1, move: 4, minR: 1, maxR: 2, spd: 6,
               ability: 'Riptide', abilityText: 'A wave hits the target and every foe beside it for 6, slowing them (−2 move). (3-turn cooldown)',
               blurb: 'Old Nessa argues with the sea. The sea usually loses.' },
  mender:    { glyph: 'M', title: 'Mender', hp: 21, atk: 6,  def: 2, move: 5, minR: 1, maxR: 2, spd: 7,
               ability: 'Kindle', abilityText: 'Heal an ally in range 3 for 12 and cleanse stun, slow and burn. (2-turn cooldown)',
               blurb: 'Pell carries spare wicks, spare bandages, spare courage.' },
  runner:    { glyph: 'S', title: 'Skiff Runner', hp: 23, atk: 9,  def: 2, move: 6, minR: 1, maxR: 1, spd: 10,
               ability: 'Slipstream', abilityText: 'Dash up to 4 extra tiles (even over water), then still attack. (2-turn cooldown)',
               blurb: 'Ivo rows where charts say no water should be.' },
  thrall:    { glyph: '†', title: 'Drowned Thrall', hp: 16, atk: 7,  def: 1, move: 4, minR: 1, maxR: 1, spd: 4,
               ability: '—', abilityText: '', blurb: 'It remembers drowning. It wants company.' },
  eelarcher: { glyph: '‡', title: 'Eel Archer', hp: 14, atk: 7,  def: 0, move: 4, minR: 2, maxR: 3, spd: 7,
               ability: '—', abilityText: '', blurb: 'Its arrows are barbed with its own teeth.' },
  brute:     { glyph: '♜', title: 'Hull Brute', hp: 32, atk: 10, def: 3, move: 3, minR: 1, maxR: 1, spd: 3,
               ability: '—', abilityText: '', blurb: 'A shipwreck that learned to walk.' },
  wraith:    { glyph: '☾', title: 'Fog Wraith', hp: 15, atk: 9, def: 0, move: 6, minR: 1, maxR: 1, spd: 9,
               ability: '—', abilityText: '', blurb: 'It is only visible where the lanterns are not.' },
  tyrant:    { glyph: '♛', title: 'The Tide Tyrant', hp: 52, atk: 11, def: 3, move: 3, minR: 1, maxR: 2, spd: 6,
               ability: 'Ninth Wave', abilityText: 'Every other turn it telegraphs a wave: marked tiles take 10 damage.',
               blurb: 'Once the harbourmaster. Now the harbour.' },
};

export const PARTY = [
  { cls: 'warden', name: 'Bram' },
  { cls: 'archer', name: 'Sable' },
  { cls: 'tidecaller', name: 'Nessa' },
  { cls: 'mender', name: 'Pell' },
  { cls: 'runner', name: 'Ivo' },
];

export const CHAPTERS = [
  {
    title: 'Chapter I · The Sunken Causeway',
    objective: '⚔ Rout the Drowned Court',
    intro: 'The causeway drowned at the ninth tide, and something climbed out of it wearing the harbourmaster’s keys. Light the way, keepers.',
    map: [
      'FF..,~~..F',
      'F.,HH~~,.,',
      '..,HH~~F..',
      ',..,,~~,R.',
      'R.,,F~~..,',
      '..F,,~~HH,',
      '.,..,~~HHF',
      'F..,,~~..F',
    ],
    partyAt: [[0,2],[1,4],[0,5],[1,6],[2,3]],
    foes: [
      { cls:'thrall', at:[6,1] }, { cls:'thrall', at:[7,3] }, { cls:'eelarcher', at:[8,2] },
      { cls:'thrall', at:[6,5] }, { cls:'brute', at:[8,5] }, { cls:'eelarcher', at:[9,6] },
    ],
    win: 'rout',
  },
  {
    title: 'Chapter II · Hold the Beacon',
    objective: '🕯 Hold the Beacon 6 turns (or rout them)',
    intro: 'If the beacon dies, the fleet dies with it. Stand in its light for six turns — the Court will come out of the fog to snuff it.',
    map: [
      'F..,~~..,F',
      '.,F,~~,H,.',
      '..,,~~HH,.',
      ',R.,,B.,R,',
      '..F,,..,F,',
      '.,,HH~~,,.',
      'F.,HH~~,F.',
      '..,..,~~..',
    ],
    partyAt: [[3,2],[2,4],[3,5],[4,6],[5,5]],
    foes: [
      { cls:'thrall', at:[8,1] }, { cls:'wraith', at:[9,3] }, { cls:'eelarcher', at:[8,5] },
      { cls:'thrall', at:[0,0] }, { cls:'brute', at:[9,6] }, { cls:'wraith', at:[0,7] },
      { cls:'thrall', at:[7,7] },
    ],
    win: 'hold', holdTurns: 6,
  },
  {
    title: 'Chapter III · The Ninth Tide',
    objective: '♛ Slay the Tide Tyrant',
    intro: 'He keeps the harbour’s drowned ledger and every name in it. Cross out his. Watch the water — when it glows, move.',
    map: [
      '~~..FF..~~',
      '~.,F,,F,.~',
      '..,HHHH,..',
      'R.,,~~,,.R',
      ',.F,~~,F.,',
      '..,,~~,,..',
      '.F.,,,,.F.',
      'F..,RR,..F',
    ],
    partyAt: [[2,6],[4,7],[5,7],[7,6],[3,5]],
    foes: [
      { cls:'tyrant', at:[4,1] }, { cls:'wraith', at:[2,2] }, { cls:'wraith', at:[7,2] },
      { cls:'eelarcher', at:[1,4] }, { cls:'eelarcher', at:[8,4] }, { cls:'brute', at:[4,4] },
      { cls:'thrall', at:[6,5] },
    ],
    win: 'boss',
  },
];
