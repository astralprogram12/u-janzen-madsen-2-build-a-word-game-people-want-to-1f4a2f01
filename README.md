# DOVETAIL — u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01

[![make.fun · u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01](https://make.fun/badge/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01.svg)](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01?utm_source=github&utm_medium=readme&utm_campaign=u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01)
[![rank](https://make.fun/badge/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01/astralprogram12/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01/rank.svg)](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01)
[![reward](https://make.fun/badge/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01/astralprogram12/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01/reward.svg)](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01?utm_source=github&utm_medium=readme&utm_campaign=u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01)

Bounty: "Build a Word Game People Want to Play", https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01
Prize: $100 total (top 10 paid). Deadline: Sun 2026-12-06 20:00 UTC (Mon 2026-12-07 03:00 WIB).

## What it is

DOVETAIL — overlapping word-bridge joinery. Slide words together so their trailing letters overlap and fuse onto the next word's leading letters inside a tight brass rail — STONE + NEVER + VERSE + SEAL — bridging a Left Anchor to a Right Anchor. Five curated bridges per bench, a 6,399-word offline lexicon, and an offline BFS solver proving every Par.

- **Joints:** a 2-letter overlap pays ×2, a 3-letter overlap ×3, a 4-letter overlap ×5; a Double-Lock (both ends fused at once) adds +100.
- **Depth:** every bridge is solver-verified with a Par; progressive hints show the next word; a Workshop Ledger totals the run (slots fused, stars, points).
- **Controls:** type to play, Enter to lock a word, H for a hint, mouse for the on-screen keyboard. Procedural Web Audio clicks, snaps and fanfares — no sound files.
- **Look:** brass rail, emerald lock tiles, gold stars; every label measured for contrast and legibility at the 256×160 judge thumbnail scale.

## Play it

Serve `game/` and open it in desktop Chrome (no network, no build step):

```sh
node serve.ts        # serves game/ on http://localhost:8080 (workspace helper)
```

Or open `game/index.html` from any static server. `?shot=gameplay|rules|complete` stages a deterministic screenshot scene.

## v1.6 — rebuild from v1.5 (thumbnail-legibility revision)

v1.16/v1.17 are lost, so v1.6 is a fresh improvement revision built directly on the graded v1.5 (Round 2 #339/9,678). Rules, puzzles, scoring and solver are untouched; the change is presentation for the 256×160 judge thumbnail: ribbon tiles 62px/37px letters → **84px/52px** on short rails (60px/36px on long rails), score/stars numerals 22px → **32px**, candidate word 34px → **46px**, rail text, joint badges and gap note enlarged, ledger totals 26px → **32px**. See `DOSSIER.md` for the change list and verification. Screenshots are real Chrome captures of the staged scenes (`?shot=…&seed=1`), regenerated for this revision.

## Hand in

`main.ts` (Node 22 stdlib) copies `game/` + `screenshots/` to `/output` and writes `/output/dossier.json` via `vendor/makefun-game.ts` (unchanged). It wipes `/output` first and pre-flights the package (index.html, the word list, exactly the three named screenshots) before the dossier is built.

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```
