# Balance: battles on paper

Tools for finding good numbers before they go into the game. **Nothing in `src/` reads this folder**, a test holds to that, and the game plays the same with it or without it.

```
master/workbook.json     the workbook's inputs, by its own IDs (tools/from-workbook.py makes it from the .xlsx)
master/ids.json          the workbook's IDs and the game's
master/assumptions.json  every guess, in one place
master/proposed.json     what is proposed, all of it in one file with units (studies/proposed.ts writes it). Nothing reads it: what was approved goes into the game's own data
sim/sheet.ts             what one fighter comes to. Each layer (caste, stage, species, levels) counts once, or it throws
sim/battle.ts            one battle, from one seed
sim/many.ts              a thousand of them, and what they come to
studies/*.ts             the questions asked
studies/in-play.ts       the same battles once more, by what stands in the game now. Run it before a modifier or a curve is changed for good
studies/guards-chase.ts  no battle but a chase, walked by the game's own code: who gets to a young one past her guardians. Run it before a number in src/game/data/guards.json is changed
studies/ants-minutes.ts  typical minutes of guardians and nestmates with a stopwatch: who is in her way, who dithers, how long until they stand
studies/wild-clock.ts    what goes on where nobody is: who is eaten, how hungry whoever hunts is at every hour, and whether anybody gets rare. Run it when src/game/data/clock.json, or hunger and food in habits.json, are changed
studies/wild-deal.ts     the wild ones by their levels: what a level comes to, how the levels fall in each sort of region, and what that means for a hunter. Run it when `levels` in src/game/data/creatures.json is changed
studies/first-days.ts    what somebody meets in an easy region at level 1, 10 and 25, played out with real animals from there
studies/hunters.ts       the animals that fight back against ants, with the game's own minds, legs, breath and bites (hunters-arena.ts): who wins, how long it takes, who gets away. Run it when a number in src/game/data/hunters.json is changed, for that one alone with its name behind it
studies/webs.ts          caught in a black widow's web: who gets out of it, how, and with whose help, and who wins against her there. Real webs, the spider's own mind. Run it when `snare` in src/game/data/webs.json or the black widow's numbers in hunters.json are changed
studies/webs-others.ts   the other spiders in their webs, each by her name: `npx vite-node balance/studies/webs-others.ts orb-weaver`. Who gets out, how soon the first bite can come, who drives her off, and what she is worth. Run it when her numbers in hunters.json are changed
studies/tame.ts          winning animals over in peace, played out with the game's own meals, flies and minds: how long it takes by level, what goes wrong, and where the time goes. Run it when src/game/data/tame.json, or `gifts` in habits.json, are changed
studies/load.ts          hauling: ants and the animals that are hers with a light, a half and a full load, and what points in carrying and in the inventory are worth. Run it when `creatures` or `tires` in src/game/data/bag.json, or `packed`, `slowest` and `tires` of `CARRY` in src/game/settings.ts are changed
results/                 the answers, .json and .csv
REPORT.md                what they mean
```

Run one: `npx vite-node balance/studies/combat.ts`. Tests: `npx vitest run tests/balance`. The next workbook: `python3 -I balance/tools/from-workbook.py new.xlsx balance/master/workbook.json v0.3`, then run the studies again.

The three JSON files in `master/` are plain data and `sim/` uses nothing of a browser or of three.js, so both can go along to Godot.

## Two sets of numbers

- **live**: `liveSheet`. Health, bite, speed and breath from the game's own functions, of an ant of no species, as all of them were when the report was written. `played`: of her own species, as she is played since v3.0.77. `modified`: with the workbook's species modifiers instead. `armored`: with armor and weight from the workbook, which the game hasn't got.
- **workbook**: `workbookSheet`. The workbook's own chain, its own scale (an adult Worker has 1000 health instead of 550).

They are two scales. Never compare points of one with points of the other; compare shares, seconds and wins.

## What is in the game, and what is hypothetical

In the game (v3.0.77): ants bite, hold on, run and get out of breath; an earthworm throws them off, digs and gets away; guardians and nestmates help; one health bar; four species whose modifiers count, but for armor and venom; points in all six stats, spent by their player.

In the game since v3.0.81: every wild animal has a level and points dealt by chance. `studies/wild-deal.ts` holds them against the flat 1 % a level proposed before, with the game's own functions. Since v3.0.83 the levels fall by Joshua's bands, by how hard the region is (`levels` in `src/game/data/creatures.json`); the same study says how they fall and what that means for a hunter. Run it again when that table changes.

In the game since v3.0.83: animals that fight back. `studies/hunters.ts` plays them out as they are, with signs, dodging, weak spots and breath; only how good the players are is a guess there. The battles in `sim/` know nothing of all that: an animal and ants bite each other until one side is dead.

Hypothetical, everything else: **any fight between two ants**, or with an animal by the rules of `sim/`; armor, weight, hit zones, injuries; sting, venom, bleeding, fire; torpor and sleep; missing; turning and running away as a rule.
