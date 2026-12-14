# Lanterns of the Ninth Tide

![make.fun competition](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)
![make.fun rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/jesinahila234-tech/best-turn-based-tactics-game-20261213-1600/rank.svg)
![make.fun reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/jesinahila234-tech/best-turn-based-tactics-game-20261213-1600/reward.svg)

A turn-based tactics game built for the [make.fun](https://make.fun) competition
"Make the best turn-based tactics game".

Five lantern-keepers hold a drowned harbour against the Drowned Court across
three handcrafted chapters: rout them on the Sunken Causeway, hold the Beacon
for six turns, then slay the Tide Tyrant — whose telegraphed Ninth Wave you
must step out of, or drown.

## How it plays

- **Grid & terrain** — a 10×8 tidal chart. Pinewood and drowned ruins grant
  +2 defense (ruins also mend), high rock grants +1 range to bows and tide,
  deep water blocks everyone except the Skiff Runner, who skims it.
- **Five keepers, five jobs** — Warden (shield-bash stun), Archer (range 2–3,
  burning Starfall Shot), Tidecaller (splash-and-slow Riptide), Mender
  (heal + cleanse), Skiff Runner (move 6, slipstream dash, 25% crit).
- **Honest forecasts** — hovering a foe shows exact damage, hit/crit chance,
  the counterattack you risk, and whether the blow kills, before you commit.
- **Telegraphed enemy intent** — all through your turn, every foe wears a mark:
  ⚔ will strike (dashed line to its prey), ➤ will hunt, ✦ is stunned. The
  Court's AI focuses the wounded and uses cover; plan around it.
- **Status & counters** — stun, slow and burn; defenders counterattack inside
  their range; undo a move before you act; wait, or end the turn early.
- **Campaign** — three chapters with different objectives (rout / hold /
  boss), party HP carries over with a campfire rest, star ratings, victory
  and defeat screens, seeded dice (`?seed=`), keyboard + mouse, WebAudio
  chimes with a mute toggle, and a full help overlay (`H`).

## Run it

Static files, no build step, no network: serve `game/` with any static HTTP
server (or `node serve.ts`) and open it in desktop Chrome.
Screenshot scenes: `?shot=battle|beacon|boss|victory&seed=7`.

Source is split by job under `game/src/`: `data.js` (terrain, classes,
chapters), `engine.js` (movement, forecasts, combat, enemy AI),
`render.js` (canvas chart painter), `ui.js` (panels, forecast, banners),
`audio.js` (synth), `main.js` (input and turn flow).

MIT licensed — see `LICENSE`.
