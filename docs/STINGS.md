# The eight stings

Each fire ant has two: her **signature**, which keeps the id `sting` so that a hotbar from an older game means what it meant, and a **second** one that is hers alone. The numbers are in [`src/game/data/stings.json`](../src/game/data/stings.json) and nowhere else; how a sting is pressed, how long she waits and what it takes of her breath are in `data/abilities.json` and nowhere else.

Approved by Joshua on 31 December 2026, with four changes to the proposal: the Black Imported ant's second sting is called **Festering**, it has no regeneration penalty, a wound **closes the moment the animal is unconscious**, and the Fatigue Sting takes breath **only where there is breath**.

| Species | Signature | Torpor | Wait | Prick | Second sting | Torpor | Wait | What it leaves |
|---|---|---|---|---|---|---|---|---|
| Red Imported (*invicta*) | Venom Sting | 165 | 4 s | 1.2 | Tranquilizing Sting | 190 | 4.5 s | — |
| Southern (*xyloni*) | Venom Sting | 180 | 4 s | 1.2 | Fatigue Sting | 110 | 6 s | a quarter of its breath, 1.5× slower for 6 s |
| Tropical (*geminata*) | Tranquilizing Sting | 205 | 4 s | 0.6 | Marking Sting | 60 | 8 s | scent for 120 s |
| Black Imported (*richteri*) | Venom Sting | 170 | 4 s | 2.4 | Festering Sting | 90 | 7 s | 1.6 points a second for 10 s |

The Red Imported ant's Venom Sting also leaves 0.8 points a second for 4 s. Torpor is for a grown Worker's jaws; everything scales with her jaws, so a hatchling's sting is a hatchling's.

## Knockouts, through the game's own code

`npx vite-node balance/studies/stings.ts` plays every sting through the host's own book of torpor (`src/game/knock/`), the game's own jaws and the animals' own torpor, health and mending. Animals of level 1, of the size in the species table; her points spread evenly over all seven stats. "Was" is the one sting every ant had up to v3.0.112 (180 torpor over 6 s, one every 4 s). Full tables: `balance/results/stings-*.csv`.

Stings until it sleeps, a grown Worker of level 1:

| Animal | Was | Red Imported | Southern | Tropical | Black Imported |
|---|---|---|---|---|---|
| Ant mimic | 3 | 3 | 3 | 3 | 4 |
| Wolf spider | 5 | 5 | 5 | **4** | 5 |
| Cane spider | 5 | 5 | 5 | **4** | 5 |
| Orb weaver | 4 | 4 | 4 | **3** | 4 |
| Earthworm | 5 | 5 | 5 | 5 | 6 |
| Stag beetle | 13 | 13 | 13 | **11** | 14 |

By caste, at level 20 (a wolf spider / a stag beetle): Worker was 4/12 → Red 5/12, Southern 4/12, Tropical 4/11, Black 5/13. Soldier was 3/8 → 3/8, 3/8, 3/7, 3/9. Flyer was 6/16 → 6/17, 6/16, 5/15, 7/18.

What each is worth all told, over four levels (1, 20, 60, 150), three castes and six animals:

| Species | One sting against the old one | Seconds to sleep against the old one | Health it has left |
|---|---|---|---|
| Red Imported | −3.7 % | −3.8 % | 96 % |
| Southern | +2.5 % | ±0 % | 100 % |
| Tropical | +13.9 % | **+10.9 %** (her specialty) | 100 % |
| Black Imported | −10.3 % | −8.4 % | 100 % |

**What differs from the proposal, and why.** The proposal's table was torpor only; here her jaws count too, and her bite modifier rides along with her venom. So the Red Imported ant (+5 % bite) comes out at −3.7 % instead of −8 %, and the Black Imported one (−5 % bite) at −10.3 % instead of −5.6 %. Everything else is as proposed. Her second stings: Tranquilizing 199.5 real torpor, Fatigue 112.7, Marking 60, Festering 85.5 with a wound of 1.52 points a second.

**What I would tune, if anything** (nothing is tuned here; Joshua asked to compare them in play first): the Black Imported ant is the one number outside the ±10 % the proposal promised, because her weak jaws and her weak venom add up. Her sting's 170 would have to go to about 180 to put her back inside it. Against that stands her specialty: her prick hurts twice what anybody else's does (1.14 points against 0.6 for a Tropical Worker) and her Festering Sting takes 15 points more over 10 seconds.

## A real fight

`balance/studies/hunters-arena.ts` knows no sting: its ants bite. So the fight table says what a fight costs as it is today, with the seconds of stinging beside it — stinging a wolf spider to sleep takes 16 to 20 seconds in which it is biting back.

| Animal | Ants | They win | In | Tropical stings to sleep | Red Imported |
|---|---|---|---|---|---|
| Wolf spider | one Worker who dodges well | 0 % | — | 16 s | 20 s |
| Wolf spider | three middling Workers | 100 % | 23 s | 16 s | 20 s |
| Ant mimic | one Worker who dodges well | 65 % | 40 s | 12 s | 12 s |
| Ant mimic | three middling Workers | 100 % | 18 s | 12 s | 12 s |

So a lone Worker can put an ant mimic to sleep inside the time she can survive it, and a wolf spider only with help — which is what the Knock out order on the wheel is for.

## What a sting leaves, and the rules it follows

- **Torpor and health stay two sums.** A wound takes health, never torpor; a sting's torpor never takes health.
- **A wound closes the moment the animal is unconscious.** Its health is what it was then, so nothing eats the taming's effectiveness after it falls asleep (`quality.hurt`). A new sting opens it again.
- **Who gets it.** Damage over time counts as a bite of hers whose sting it was: her XP, her meat, and the animal trusts her the less. Her part in the taming is the torpor she gave, which is written when she stings (`knock/claim.ts`).
- **Breath** is taken once for each Fatigue Sting, by the phone that walks the animal, and only where the animal has breath in the game: the nine that fight back have it, a worm, a fly and an aphid have none. The slowing is for all of them: a hunter's mind and a worm's answer both take 1.5× as long, as a drowsy one's does.
- **The mark** is scent, not an outline. The stung animal lays a trail wherever it goes; whoever has her feelers down near it smells the trail, fresh and strong at first and faint by the end of its 120 seconds. Nothing is seen through a leaf, and the trail says where it went, never where it is.
- **It is all saved** beside the torpor (`ails` in `knock/state.ts`), so a world that is closed and opened again finds the wound, the breath and the mark where they were.
- **Between players nothing is new.** Stings do to a player today what they did before: nothing.
