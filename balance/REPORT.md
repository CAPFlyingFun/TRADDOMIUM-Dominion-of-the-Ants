# Dominion of the Ants: balance report

December 28, 2026 · for Joshua and ChatGPT to review together

*Written for v3.0.75 and left as it was. Approved since, and in the game from v3.0.77 on: the four species' modifiers and points that can be spent. [studies/in-play.ts](studies/in-play.ts) fights the same battles with what stands in the game.*

**Nothing in the game has changed.** All four species still have every modifier at 1. No save, stat or species setting was touched. These are results on paper, and nothing goes into the game until Joshua approves it.

## The short version

1. **Keep the game's own numbers as the base.** The new workbook is a good plan for ideas (roles, abilities, armor, knockouts, ways of taming). Its numbers should not be poured in as they are, because several of them would be counted twice.
2. **The workbook's species are far from even.** In fights within the same caste, Southern wins 2 % and Tropical 91 %. This report has a new set where all four win 48 to 53 %, each with something she is best at and something she pays for.
3. **Duels are razor-thin.** With today's numbers, 5 % more bite wins 3 fights out of 4. If every bite lands, as it does in the game now, it wins 98 %. That has to be solved before players fight each other.
4. **The knockout numbers don't work yet.** A normal sting can never knock anybody out: the victim is dead long before. The knockout bite takes 113 seconds. New numbers bring it to 26 seconds, with 93 % of the victim's health left.
5. **Levels take far too long for what there is to do.** Everything that pays XP once adds up to level 5. After that only earthworms pay, about 5,100 of them to reach level 50.
6. **Guardians don't protect a young ant from players who run past them.** Making them truly stand in the way does, without giving anybody a free army.
7. **Points can't be spent yet.** You earn one per level and the game keeps them, but it has no way to use them.

## What was compared

| Source | What it is | What stays useful |
|---|---|---|
| The game, v3.0.72 | What you play now | The base: health, bite, speed, lifting, stomach, stages, the point curve |
| 2022 Micro Battle workbook | Separate stats for legs, head, shell, jaws and specials | The idea of six upgrade lines, damage over time, one special per species |
| "AI Ant Stats" | The sheet named Legacy Ant Stats in the new workbook, taken from your screenshot | Special attacks by species. Its Fire Ant times 10 is the base ant of the new workbook |
| Global Creature Stats v0.2 | ChatGPT's proposal | Roles, armor as a share of a hit, abilities, animals, torpor and taming as a system |

I could not find "AI Ant Stats" as a file of its own in Drive or Dropbox, so only the numbers in the workbook were used.

### Current against proposed, grown ants

Worker / Soldier / Flyer. The two columns are different scales, so compare the castes with each other and not the points across.

| | Game now | Workbook v0.2 | Proposed |
|---|---|---|---|
| Health | 550 / 725 / 500 | 1000 / 1350 / 900 | Game |
| Bite | 12 / 19.2 / 8.4 | 100 / 130 / 85 | Game |
| Seconds between bites | 0.6 | 1.5 | Game |
| Top speed, cm/s | 16 / 12.8 / 11.2 | 16 / 14.4 / 16 | Game |
| Lifts, mg | 40 / 60 / 12 | 24 / 23 / 15 (load units) | Game, but see "Castes" below |
| Stomach | 500 / 600 / 250 | 100 each | Game |
| Stamina back, % a second | 0.7 / 0.8 / 0.9 | 3.5 / 3.5 / 3.7 | Game |
| Armor, share of a hit | none | 20 / 24 / 18 % | Workbook, later, when animals bite back |
| Hatchling's bite | 45 % of an adult's | 15 % | Game |
| Hatchling's health, Worker | 27 % | 20 % | Game |

### Where the sources disagree

| Topic | Recommendation |
|---|---|
| Top level: 100 (2022) or 150 | 150 |
| How strong a level makes you: ×3000 (2022), straight line (v0.2), less and less (game) | The game's curve: at most double health and 1.5 times bite |
| First flight: Adolescent (v0.2) or Sub-adult (game) | Sub-adult |
| Earthworm's health against a Worker's: 2.6 (v0.2) or 0.27 (game) | 0.27, as long as one ant should be able to bring one down |
| "Venom" means her own strength in the game and what she feels in v0.2 | Two names: `venom` and `venomTaken` |
| Stamina an attack costs: a share of all she has (v0.2) or points (game) | Points. With a share, more stamina never buys one more bite |
| Weight | v0.2's rule, under a name of its own. Growth goes into attack or into weight, never both |

### The 2022 lines, without the giant numbers

| 2022 | Becomes | At most |
|---|---|---|
| Legs | Stamina | ×1.5 |
| Head | Carrying | ×2 |
| Exoskeleton | Health | ×2 |
| Mandibles | Bite | ×1.5 |
| Crop | Food and water | ×1.5 |
| Special and damage over time | Sting and venom, later | ×1.5 |

To retire: the ×3000 maximums, health by body weight, the old XP table, 1 % more XP a level, and two different ants under one name (Bullet, Driver and Horned Ant each stand there twice).

### What would be counted twice

If the workbook were poured into the game as it stands:

| | Right | Counted twice |
|---|---|---|
| Health of a hatchling Black Soldier | 172 | 47 |
| Her bite, against a grown Worker's | 0.72 | 0.14 |
| What she lifts, mg | 18 | 4 |
| Health with 149 points in it | ×2 | ×4 |

The game's tables already hold caste and stage. So from the workbook only the row of species modifiers may be used, never its caste, growth or adult tables on top.

## Four species

### Who wins now, and with the new set

Win % within the same caste, all castes together.

| | Red | Southern | Tropical | Black | Most one-sided pair |
|---|---|---|---|---|---|
| Neutral, as in the game today | 50 | 50 | 50 | 50 | 50 |
| Workbook's modifiers | 42 | 2 | 91 | 66 | 100 |
| **Proposed** | **49** | **53** | **48** | **51** | **62** |
| Workbook's numbers with its own modifiers | 42 | 5 | 76 | 76 | 98 |
| Workbook's numbers with the proposed ones | 49 | 47 | 51 | 53 | 56 |

### The proposed set

| Species | Role | Better at | Pays with |
|---|---|---|---|
| Red Imported | Balanced | bite 1.05 | health 0.95 |
| Southern | Fast forager | speed 1.1, bite 1.025 | health 0.95, armor 0.9 |
| Tropical | Carrier | carry 1.2, health 1.025 | speed 0.95 |
| Black Imported | Tank | health 1.1, armor 1.05, stamina 1.05 | speed 0.9, bite 0.95 |

- **Southern** gets away from any of the others when she leaves at 30 % health (99.8 % or more).
- **Tropical** brings home about 14 % more in the same time when loads are heavy (worked out from 1.2 × 0.95, not played).
- **Black** outlasts everybody and catches nobody.
- **Red** has no weakness that anybody can plan for, and nothing she is best at but her bite.

### Matchups with the proposed set

The row wins this many of 100. Game's numbers.

| Workers | v Red | v Southern | v Tropical | v Black |
|---|---|---|---|---|
| Red | – | 47 | 49 | 40 |
| Southern | 54 | – | 53 | 40 |
| Tropical | 51 | 47 | – | 38 |
| Black | 61 | 60 | 62 | – |

| Soldiers | v Red | v Southern | v Tropical | v Black |
|---|---|---|---|---|
| Red | – | 47 | 46 | 51 |
| Southern | 53 | – | 52 | 51 |
| Tropical | 54 | 48 | – | 57 |
| Black | 50 | 49 | 43 | – |

| Flyers | v Red | v Southern | v Tropical | v Black |
|---|---|---|---|---|
| Red | – | 47 | 59 | 54 |
| Southern | 53 | – | 58 | 61 |
| Tropical | 42 | 42 | – | 50 |
| Black | 46 | 39 | 50 | – |

All twelve against all twelve, before and after, are in `results/combat-tuning-matrix.csv`.

**Where it does not hold yet:** Black Workers (61 % on average) and Southern Flyers (57 %) are a little strong. Black Juveniles are weak (36 %). Once armor is in the game the set has to be tuned again.

### Chance in a fight

| Kind of chance | 5 % more bite wins | Most one-sided pair of the proposed set |
|---|---|---|
| Every bite lands, as in the game today | 98 % | 100 |
| Each bite up to 20 % more or less | 94 % | 97 |
| 15 % of bites miss (the guess in this study) | 76 % | 64 |
| One bite in eight counts double | 76 % | 82 |
| 15 % miss and one in eight counts double | 67 % | 58 |

Real players dodge, circle and run, which nobody can work out on paper. So this can wait until ants can fight ants. Then the last row is my suggestion: a bite can glance off, and now and then one lands perfectly.

## Castes

| Row wins | v Worker | v Soldier | v Flyer |
|---|---|---|---|
| Worker | 50 | 0 | 100 |
| Soldier | 100 | 50 | 100 |
| Flyer | 0 | 0 | 50 |

- **That is fine, if numbers and jobs make up for it.** Two Workers always beat one Soldier. Three Flyers do.
- **Trimming the Soldier doesn't help.** With 30 % less bite and 10 % less health she still beats a Worker every time.
- **The Soldier also carries more than the Worker** (60 against 40 mg), which takes away the Worker's job. I would look at that first: for example the Worker 40 mg and the Soldier 30.
- **The Flyer's strength is leaving.** She got away from grown Workers and Soldiers every time, as long as she had breath to take off.

## Stages and levels in a fight

- A grown ant beats any younger one of her caste 99 to 100 %. Numbers beat age: two Sub-adults, three Juveniles or four to five Hatchlings are a match for one adult.
- A level 150 Hatchling never beats a level 1 adult. That is right.
- **Best way to spend points:** three in health, two in bite, one in stamina. No single stat is best, which is good.
- In the workbook nearly everything in health is best, and stamina does nothing in a fight.

## Body parts

One health bar stays in every version.

| Workers | Seconds | Comebacks | Winner left crippled |
|---|---|---|---|
| No parts | 55 | 22 % | – |
| Hits count more or less by part | 52 | 23 % | – |
| Parts stay injured | 109 | 12 % | 62 % |
| Both | 124 | 8 % | 49 % |

- **Recommendation: small multipliers only, no lasting injuries.** Injuries make fights twice as long and leave winners limping, and with one health bar nobody can see why she is weaker.
- **Aiming at the head is too good** (it wins 81 %). Give each animal a weak spot of its own, so that where to bite is something to learn: a beetle's joints, a spider's abdomen, a scorpion's underside.

## Groups against bigger animals

On paper with the workbook's numbers. The game has none of these fights but the earthworm. The smallest group that wins 9 times out of 10:

| Animal | Workers | Soldiers | Workers, if bites don't tire it |
|---|---|---|---|
| Aphid, earthworm | 1 | 1 | not tried |
| Bombardier beetle | 2 | 1 | 2 |
| Tiger beetle, jumping spider | 2 | 2 | 2 |
| Stag or rhinoceros beetle | 3 | 2 | 5 |
| Wolf spider | 3 | 2 | 5 |
| Bark scorpion | 3 | 2 | 3 |
| Praying mantis | 3 | 2 | 5 |
| Emperor scorpion | 3 | 3 | 8 |
| Tarantula | 5 | 3 | 5 |
| Giant centipede | 5 | 4 | 8 |

**Groups win too cheaply.** In the workbook every ant bite takes 5 % of the animal's stamina, so three ants leave an emperor scorpion without breath, and it stops fighting. Put a limit on that first. Then give big animals one attack that hits several ants.

The earthworm of today: a Soldier needs about 6 seconds of biting, a Worker 10, a Flyer 15.

## Knockouts

### The abilities one by one

One grown Red Worker against another who stands still.

| Ability | What happens | Seconds | Health left |
|---|---|---|---|
| Normal bite | dies | – | – |
| Knockout bite, workbook | knocked out | 113 | 72 % |
| **Knockout bite, proposed** | **knocked out** | **26** | **93 %** |
| Venom sting, workbook | dies. Torpor never gets over 1 % | – | – |
| **Calm sting, proposed** | **knocked out** | **30** | **97 %** |
| Fire Ball | dies in 77 % of tries within 4 minutes | – | – |
| Electric shock | nothing within 4 minutes | – | – |
| Wolf spider's bite, on its own kind | knocked out | 26 | 50 % |
| Emperor scorpion's sting, on its own kind | knocked out | 52 | 65 % |

**Why the sting never works:** one ant gives 6.2 torpor a second and 7 fade. With several ants the workbook's limit holds torpor back, but not their bites. From one ant to eight the victim is always dead first.

### How it builds up

Seconds until a grown level 1 ant is knocked out.

| Attackers | Workbook | Proposed |
|---|---|---|
| 1 | 116 | 26 |
| 2 | 56 | 15 |
| 3 | 43 | 12 |
| 5 | 32 | 9 |
| 8 | 22 | 6 |

### Knocked out, or killed by accident

What decides it is whether somebody bites along. One ant uses the knockout bite and two others bite normally:

| Animal | Dies by accident |
|---|---|
| Millipede | 0 % |
| Scorpion | 4 % |
| Centipede | 10 % |
| Earthworm | 13 % |
| Ants, beetles, spiders, aphids and nearly all others | 98 to 100 % |

**So helpers must follow the leader:** while she knocks out, nobody bites. That matters more than any number.

### What should count

| | Counts? | Why |
|---|---|---|
| Level of the victim | Yes, +1 % a level | 26 seconds at level 1, 52 at 100, 66 at 150 |
| Stage of the victim | Yes | A Hatchling falls after 7 seconds |
| **Stage of the attacker** | **Yes, new** | In the workbook a Hatchling knocks out an adult in 30 seconds without hurting her |
| Species | Yes, through her health | The workbook leaves the threshold the same for frail and tough species |
| Armor and weight | No | The threshold says it already |
| No breath left | Later | It works, but one more thing to explain |

### The proposed numbers

| | Workbook | Proposed |
|---|---|---|
| Knockout bite | 15 at once, 45 over 5 s | 50 at once, 100 over 5 s |
| Calm sting | – | 180 over 6 s, a tenth of a bite, no venom |
| Fades while awake | 0.7 % a second (ant) | the same, but not while more is coming on |
| Fades while asleep | 0.2 to 0.6 % a second | 0.2 % for all: asleep for 500 seconds |
| Drowsy, from 30 % | not said | wild animals attack 1.5 times as slowly, players don't |

## Taming

**The workbook is too quick:** 12 seconds to 5 minutes for everything, and a high level animal loses three to four times as many bonus levels as a low one. Level 275 can't be reached at all (269 at the most). Food of four times the quality makes it trivial.

### Three ways

| | Knockout | Passive | Trust with the colony |
|---|---|---|---|
| For | Wolf spider, tarantula, centipede, scorpion | Aphid, ladybug, fly, bee, beetle, grasshopper, snail | Ants, termites |
| How | A colony hunt, then feeding it asleep | Feeding it, with patience | Scent, gifts and nestmates |
| Alone | No, 3 to 8 ants | Yes | Yes |
| Risk | High | Low | Low |
| Time at level 1 / 150 | 8 / 22 minutes | 4 to 10 / 10 to 25 minutes | 4 / 10 minutes |

Mantis, dragonfly, tiger beetle and horse fly are won by a challenge: beating them without killing them (4 to 8 minutes at level 1, 9 to 20 at level 150).

### The proposed rules

- **Three sizes instead of 19 rows.** Small needs 8 good meals at level 1 and 17 at level 150. Middle needs 9 and 21. Large needs 10 and 25.
- **Only mistakes cost.** The bonus goes by the share of meals that went well, and for a knockout by the health that was left. A high level no longer loses more than a low one.
- **Levels:** wild up to 150, plus up to half of that for a perfect tame, plus 50 it earns with you. That makes 275, and only a perfect tame gets there. A usual one of level 150 ends at 213 to 223, before what it earns.
- **Keeping it asleep:** about one knockout bite for each meal at level 150, none at level 1.
- **Better food counts double at the most.**

This is like ARK in one thing: a sleeping animal is fed and comes out with bonus levels. What is our own: only mistakes cost, and peaceful ways are the rule.

### Who can knock them out

Level 50 Workers with the proposed bite, knocked out in % of tries.

| Animal | Level | 1 ant | 3 ants | 5 ants | 8 ants |
|---|---|---|---|---|---|
| Wolf spider | 1 / 50 / 150 | 0 / 0 / 0 | 100 / 94 / 0 | 100 / 100 / 91 | 100 / 100 / 100 |
| Giant centipede | 1 / 50 / 150 | 0 / 0 / 0 | 25 / 0 / 0 | 100 / 44 / 0 | 100 / 100 / 38 |
| Emperor scorpion | 1 / 50 / 150 | 0 / 0 / 0 | 94 / 0 / 0 | 100 / 100 / 1 | 100 / 100 / 100 |

## Levels and XP

| Level | XP in all, game | 2022 table | Health, all points in it | Bite, all points in it | Earthworms to get there |
|---|---|---|---|---|---|
| 10 | 8,428 | 13,600 | ×1.30 | ×1.21 | 87 |
| 25 | 78,225 | 36,100 | ×1.62 | ×1.38 | 960 |
| 50 | 408,529 | 73,600 | ×1.86 | ×1.47 | 5,088 |
| 100 | 2.1 million | 148,600 | ×1.98 | ×1.50 | 26,328 |
| 150 | 5.5 million | – | ×2.00 | ×1.50 | 68,570 |

- **What pays once:** tutorial 360, quests 205, growing up 680, first tastes 245. Together 1,490 XP, which is level 5.
- **With other players in the world there is no XP that comes again at all.** A kill pays only in a world of your own.
- **Recommendation: leave the curve and add quests that come again and pay about a tenth of the next level.** At six of those an hour that is about 75 hours to level 50 and 240 to level 150. The hours are a guess, the rule isn't: a fixed share works at every level.

## Guardians

A Juvenile Worker who is attacked by players who run past her guardians, and who stands and fights:

| Attackers | Alone | Guardians as they are | Guardians who bite at full strength |
|---|---|---|---|
| 1 Worker | 0 % survive | 0 % | 100 % |
| 1 Soldier | 0 % | 0 % | 6 to 12 % |
| 2 of any | 0 % | 0 % | 0 to 36 % |
| 3 of any | 0 % | 0 % | 0 % |

- **What works: while a guardian is up beside her, bites meant for the young one land on the guardian.** Then two Workers and a Soldier hold for 23 seconds against three level 150 Soldiers, without biting at all. Any young ant needs at most 11 seconds to a nest a meter away.
- **Keep two Workers and a Soldier.** One Worker less gets tight.
- **Two holes in the rules of today,** both found by running the real code. If she bites first and the other answers more than a minute later, her guardians may go for them. And once she was struck, she can keep biting for minutes while her guardians stay allowed to fight. Fix: their right ends about 10 seconds after the attacker stops.

## Fair fights between players

| Rule | Recommendation | Why |
|---|---|---|
| Levels between players | **Count half** | Two beginners always stop a level 150. Today she would beat two Workers in 95 % |
| A weaker third attacker | **No** | Saves one to five seconds, changes no winner, and protects a griefer just as much |
| Knocked out | **10 seconds at most, then safe for 20, and awake again after losing a tenth of her health** | Without a rule, five players can keep somebody asleep for 93 % of the time. With it 25 % |
| Her creatures | The same rule | In the workbook only players are protected. A tamed level 100 could be put to sleep for five minutes |
| Creatures that fight | One for each player | One of level 275 beats one Soldier, sometimes two, never three |
| Wild animals | +1 % health and bite a level, no dice | ×2.5 at level 150. Five Soldiers always manage, three beginners in 46 to 96 % |

What saves somebody from a crowd is being able to leave. That does more than any limit on damage.

## Old saves

| If this changes | What happens to a save |
|---|---|
| Species modifiers | Nothing is lost. Health, food and water are kept as shares of the bar |
| Points become spendable | Everybody finds the points they have earned so far |
| The top level goes down | She keeps her level and points |
| A stat is taken away | Its points are free again |
| Fewer points a level | **Never do this.** Points would be cut, bite first |
| Numbers of a stat change | Give everybody one free reset |
| Species | Stay for life, as decided |

Still to add before recruited creatures: their level and points have to be checked when a save is opened.

## What the game doesn't have yet

| For | Missing |
|---|---|
| Points | A page to spend them, and bite, stamina and carrying that listen to them. Today only health, food and water would |
| Young ants | Two bites for one ant: 30 % of an adult's in one place of the code and 45 % in another. 45 % is what is played |
| Species | Helpers and nestmates have none, and the check on grips doesn't know a species' stamina |
| Healing | Young Soldiers and Flyers heal up to 3.6 times as fast as a young Worker. Wanted? |
| Animals that fight | Every one but the earthworm. Wild levels and stages, attacks, armor, weak spots |
| Knockouts | Buildup, asleep and safe times, a bar, a choice to knock out or kill, helpers who follow it |
| Taming | Trust, meals, who feeds, bonus levels, saving a half-finished tame |
| Players | Damage between players, half levels, leaving a fight |
| XP | Quests that come again, XP by the animal's level, XP with others |

## The plan, in steps

Each step is its own DEV version, and each can stop there.

1. **Species and points.** The four sets of modifiers. A page to spend points, with one free reset. Bite, stamina and carrying listen to them. One bite for young ants.
2. **Something to do.** Quests that come again and pay a tenth of the next level, with others too.
3. **Guardians who stand in the way,** and the two holes closed.
4. **The first animals that bite back:** a jumping spider and a beetle. Weak spots, armor, wild levels by 1 %, breath that ants can't drain.
5. **Aphids to win over:** trust, meals and one creature that is yours. The smallest piece of taming, with no fight in it.
6. **Knockouts on animals:** the bite, the bar, helpers who follow.
7. **Big animals as a colony hunt,** knocked out and fed.
8. **Players against players:** half levels, the sleep rule, chance in a fight. Last, and only after a test online.

## What I need from you

Each can be a yes, a no or a change.

1. The game's numbers stay the base, and the workbook gives ideas and species modifiers only.
2. The four proposed species sets go in for a try on DEV.
3. Step 1 of the plan is next.
4. The Soldier carries less than the Worker.
5. Quests that come again pay a tenth of the next level.
6. No lasting injuries. Each animal gets a weak spot.
7. The new knockout numbers, and helpers who stop biting.
8. Three ways of taming, where only mistakes cost, up to level 275.
9. Guardians take the bites meant for the young one.
10. Between players levels count half, and sleep has a limit.

## Afterwards: Workers at everyday work

*December 28, after your answer. You asked to leave the Soldier her 60 mg and to try a better Worker instead.*

A shift between a dead worm and the store, walked with the game's own speeds, loads and stamina. Food in the store a minute, a grown ant at March, the worm 2 m off:

| Tried | Worker | Soldier | Worker against Soldier |
|---|---|---|---|
| As it was | 56.5 | 67 | 0.84 |
| Worker's jaws twice as quick | 56.6 | 67 | 0.84 |
| Worker cuts pieces a quarter bigger | 63.8 | 67 | 0.95 |
| A load weighs half on a Worker's legs | 65.8 | 67 | 0.98 |
| A quarter more food in what a Worker cuts | 70.6 | 67 | 1.05 |
| **A. Both of these: half the load, a quarter more food** | **82.3** | **67** | **1.23** |
| B. As A, and a Soldier's pieces no bigger than a Worker's | 82.3 | 49.7 | 1.66 |
| C. 0.4 of the load, half as much again | 101.3 | 67 | 1.51 |

- **The Soldier was the better gatherer,** by a fifth to a quarter, because her pieces are half as big again.
- **Quicker jaws do nothing** but right beside the store. The way takes the time.
- **A is in the game on DEV, as an experiment.** Nobody loses anything. With a piece in her jaws a Worker goes 8.1 cm/s instead of 6.3, a Soldier 5. For the same food a Worker spends a quarter less stamina.
- Next to the store (40 cm) the Worker is ahead by 8 %, from 2 m on by 23 %, and it is much the same at every age.
- **The Soldier keeps what is hers:** 50 and 60 mg, which no Worker can lift alone.
- B is there if the Worker still doesn't feel like the better one. It takes something away from the Soldier, so it isn't in.

## Afterwards: guardians in the way

*December 28, for v3.0.82. You settled: two Workers and a Major until Sub-Adult; better places and really standing in the way, and no bites moved over to them; nobody uses them for a fight she began; points count half between players.*

**None of the fighting can be seen in the game yet.** No animal attacks anybody, and players can't bite each other. What was measured is the game's own walking: a Juvenile Worker on the real island with her three, and grown ants of level 1 who go for her. Counted is how often one gets near enough to bite, one bite every 0.6 seconds and a moment's thought. *Lives* means: in so many chases of a hundred she would have come out alive.

She runs for a nest a meter away, about eight seconds:

| After her | Guardians as they were, or none | Now, players who run round them | Now, players who run straight at her | Now, an animal |
|---|---|---|---|---|
| 1 Worker | 8.7 bites | 2 | 0.6 | 0.5 |
| 3 Workers | 27.5, lives 13 % | 13.2, lives 92 % | 2.1, lives 100 % | 3, lives 100 % |
| 1 Soldier | 0.3 | 0 | 0 | 0.1 |
| 3 Soldiers | 1.2 | 1 | 0.4 | 0.6 |

She stands still, ten seconds:

| After her | Guardians as they were, or none | Now, players who run round them | Now, players who run straight at her | Now, an animal |
|---|---|---|---|---|
| 1 Worker | 12.3 bites | 0 | 0 | 0 |
| 3 Workers | 36.3, lives 0 % | 12.2, lives 92 % | 21.1, lives 46 % | 1.9, lives 96 % |
| 1 Soldier | 12, lives 13 % | 0.5, lives 100 % | 0.5, lives 100 % | 0.5, lives 100 % |
| 3 Soldiers | 35.9, lives 0 % | 14, lives 29 % | 23.1, lives 8 % | 0.3, lives 100 % |

- **Before, guardians did nothing at all.** An attacker walked right through them. The numbers with them and without them were the same.
- **Now he can't, and only he can't.** They are solid for whoever has attacked her and for nobody else. For everybody who has done nothing they are as they always were, so nobody's guardians can shut a door.
- **One attacker hardly gets to her any more,** a player or an animal. Three animals neither.
- **Three grown players at once are too many for one who stands still.** Each phone sees the others a fifth of a second late, and in that time an ant runs three centimeters. She has to run. That is what the three are for: to buy the way to a nest.
- **No bite lands on a guardian instead.** One bite in nine goes past right through where a guardian stands. A rule that gave her those as well would change next to nothing, so there is none.
- They bite nobody in this. That they may bite whoever has bitten her comes on top, once players can.

**They kept up with her only while she walked.** A Major runs 12.8 cm/s, a Juvenile Worker 13 at the least. After twenty seconds at full rush he was 11 cm behind. A Southern Worker who is nearly Sub-adult had left him 84 cm behind by then, and her two Workers 21. Now whoever goes along with her, or stands in somebody's way, can run a tenth faster than she can, and all three stay about 4 cm behind her. In a fight they are as fast as ever. It counts: on the run each attacker got 4.6 bites in. The wall alone leaves 1.9 of them, and with guardians who keep up it is 0.9.

**Whoever begins a fight has nobody's help in it.** Two holes were in the rules, both from this report, and a third was found on the way:

| She | Her guardians before | Now |
|---|---|---|
| bites first, and he answers after more than a minute | were allowed to go for him | do nothing, for as long as the fight lasts |
| was struck once and goes on biting for minutes | were allowed to go for him all that time | may go for him for ten seconds after each of his blows |
| goes on with it after he has stopped, and he answers | were allowed to go for him | do nothing, and don't stand in his way either |

A fight is over after ten minutes without a blow. Leaving the world and coming back changes nothing about who began it.

**Half of what points add, between players.** Written down as one small rule and fought out in the simulator, 1,000 battles each:

| All points spent on fighting | Today | By the rule |
|---|---|---|
| Worker of level 150 against two beginners | wins 95 % | 0 % |
| Soldier of level 150 against two beginners | wins 45 % | 0 % |
| Either against one beginner | wins 100 % | wins 100 % |
| Level 10 against level 1, points spread evenly | wins 95 % | wins 83 % |

It halves what points add to bite and health, on both sides. Caste, stage and the number of her level don't come into it, and stamina counts in full: that changes the odds very little, and nobody runs half as far because of who is behind her. Nothing asks the rule yet. It is ready for the day players can fight.

**They are calmer.** This is what Joshua can see today. The same typical minutes, played with v3.0.79 and now:

| | Before | Now |
|---|---|---|
| She looks about, short ways here and there: one is right in her way | 3.8 % of the time | 1.1 % |
| One of them changes her mind | 5.2 times a minute | 0.7 times |
| One goes to and fro and gets nowhere | 10.3 % of the time | 7 % |
| She turns round in a tunnel: one is right in her way | 7.9 % of the time | 1.1 % |
| Two of them stand in each other there | 20.8 % of the time | 0.5 % |
| She stands by a worm: until all three stand too | 3 seconds | 1.4 seconds |
| She walks over open ground: one is too far behind | 2.2 % of the time | 0.4 % |
| Nestmates told to come along: until they stand by her | 4.9 seconds | 2.8 seconds |

**What it costs a phone:** 0.1 to 0.2 thousandths of a second a picture for all three on the machine this was measured on, no more than walking along does. It wasn't measured on an iPhone.

**What is left to know:**
- An attacker who hops or flies gets over them.
- Online, her guardians can run ahead of her on her own screen while he still seems to be behind her. They stand where they are in his way on *his* screen, for that is where he bites.
- Whoever comes from behind her comes from where the camera is, and so one of hers has to stand right before it, about a fifth of the time. She is seen through then, like a leaf there.
- In these chases the guardians don't bite, nobody hops, the ground is open and nothing lies on it, and the attackers are of level 1.

## Afterwards: the approved spread

*December 28, for v3.0.83. You settled how the levels of wild animals are spread, and that harder regions have more of the high ones.*

So many of a hundred animals have such a level. The middling column is the one you approved, the other two are a first go:

| Level | Easy region | Middling | Hard |
|---|---|---|---|
| 1 to 50 | 75 | 60 | 45 |
| 51 to 90 | 15 | 20 | 22 |
| 91 to 110 | 5 | 8 | 12 |
| 111 to 130 | 3 | 7 | 11 |
| 131 to 150 | 2 | 5 | 10 |
| **Average level** | **41** | **53** | **66** |
| **Half are no higher than** | **34** | **42** | **60** |

- **It holds in the game.** Counted among 87,000 real places round the nests for each of the five kinds, no number is off by more than 0.6.
- **It is one small table** (`levels` in `src/game/data/creatures.json`), and only that has to be changed.
- **Before,** nobody within 20 m of a nest was over level 10, and the average was 3. Far from any nest it was 36.
- **In a world that exists** every animal stays who it is and gets another level, once. A level is still one point each and nothing on top of it.

**What a worm takes.** One Worker, a worm of average length. Bites, and the seconds of biting when she stands still. Being thrown off and following it underground come on top:

| Worm | Level | Juvenile | Adolescent | Grown | XP |
|---|---|---|---|---|---|
| The weakest | 1 | 22 bites, 13 s | 18 bites, 11 s | 13 bites, 8 s | 80 |
| Easy region, in the middle | 34 | 29 bites, 17 s | 23 bites, 14 s | 17 bites, 10 s | 106 |
| Easy region, average | 41 | 30 bites, 18 s | 25 bites, 15 s | 18 bites, 11 s | 112 |
| Middling, in the middle | 42 | 30 bites, 18 s | 25 bites, 15 s | 18 bites, 11 s | 113 |
| Middling, average | 53 | 33 bites, 20 s | 27 bites, 16 s | 19 bites, 11 s | 122 |
| Hard region, in the middle | 60 | 34 bites, 20 s | 28 bites, 17 s | 20 bites, 12 s | 127 |
| Hard region, average | 66 | 36 bites, 22 s | 29 bites, 17 s | 21 bites, 13 s | 132 |
| The strongest | 150 | 53 bites, 32 s | 43 bites, 26 s | 32 bites, 19 s | 199 |

**The first worms are harder than they were.** Of a hundred by a nest she brings down so many in one breath:

| | Before | Easy region | Middling | Hard |
|---|---|---|---|---|
| Hatchling | 93 | 67 | 57 | 46 |
| Juvenile | 100 | 88 | 82 | 75 |
| Adolescent | 100 | 96 | 93 | 89 |
| Grown | 100 | 99.6 | 99 | 98 |

For the others she has to get her breath back, or call for help.

**The first days in an easy region.** Of a hundred animals as they really are there, so many she brings down and lives. The first number is a player who does the right thing at five signs of ten, the second a good one, eight of ten:

| Worker | Animal | Alone | With her three guardians | With a fourth | Lives when she runs |
|---|---|---|---|---|---|
| Level 1, a Juvenile | Worm | 100 | 100 | 100 | it hurts nobody |
| | Spider | 0 / 2 | 29 / 57 | 41 / 65 | 47 / 85 |
| | Beetle | 0 / 0 | 3 / 25 | 5 / 39 | 83 / 91 |
| Level 10, grown | Spider | 3 / 33 | 78 / 96 | 86 / 94 | 74 / 98 |
| | Beetle | 0 / 35 | 5 / 52 | 9 / 57 | 93 / 99 |
| Level 25, grown | Spider | 6 / 38 | 81 / 93 | 86 / 96 | 78 / 98 |
| | Beetle | 3 / 43 | 9 / 55 | 12 / 59 | 94 / 99 |

- **A Juvenile who is new can only run from a spider,** or call for help, and a middling player gets away half the time. But she meets few: seven spiders of ten let her pass, so on foot through grass one goes for her about every three and a half hours in an easy region, and every 50 minutes in a hard one. A beetle begins only with somebody who stays before its jaws, and only with one of twenty.
- **Being grown counts for more than level 25,** and how well she plays for more than either.
- The guardians leave when she is Sub-adult. For the grown ones this is what it would be like with them.

**Hunting worms pays more than before.** The way to the next worm is as long as ever, and the worm is worth more. Somebody who does nothing else gets 1.35 times as much XP an hour in an easy region as by a nest before, 1.45 times in a middling and 1.55 in a hard one. For somebody who mostly does quests hardly anything changes: level 10 comes after 8 hours instead of 9, level 25 after 39 instead of 41, level 50 after 93 instead of 96.

**What is yours to say:**
1. Is a third to a half more XP an hour for worm hunters all right? What a level is worth hasn't changed, one percent.
2. A strong animal pays no more for being dangerous. A bite is worth the same at any level, but a good grown Worker alone wins against 68 of 100 spiders of level 1, 28 of level 25, 4 of level 50 and none from level 75 on. Your workbook wants more XP for more difficulty and wants it tried out first, so nothing was changed.
3. A quest that asks for a worm leads to the nearest one, however strong it is. The mark says its level now.

*Studies: `wild-deal.ts` (levels, worms, XP), `first-days.ts` (level 1, 10 and 25), `progress-rounds.ts` (hours), `hunters.ts` (spider by level).*

## Afterwards: what creatures carry

*December 30. "Use our creature spreadsheet, species modifiers and existing progression formulas."*

**Where the numbers come from.** The spreadsheet has a Carry for each group and a modifier for each species. A Worker has 24 there and lifts 40 mg in the game, so one of the spreadsheet's is 1.67 mg. Inventory is twice Carry for all of them; none needed an exception. A bigger or smaller one goes by the square of its size, as ants do.

| Species | From the spreadsheet | Carry, mg | Inventory, mg |
|---|---|---|---|
| Wolf, jumping and orb spider | Spider 26 × 1 | 43 | 86 |
| Stag beetle | Beetle 30 × 1.5 | 75 | 150 |
| Housefly | Fly 4 × 1 | 6.7 | 13.4 |
| Grass spider | not in it: a spider's weight, so 26 | 43 | 86 |
| Cane spider | not in it: by weight 57, set to 43 after the simulation | 43 | 86 |
| Black widow | not in it: 26 × 0.86 by weight | 37 | 74 |
| Ant mimic | not in it: 26 × 0.67 by weight | 29 | 58 |
| Cellar spider | not in it: 26 × 0.59 by weight | 25 | 50 |
| Aphid | 1, but it doesn't walk | none | none |

"By weight" is the spreadsheet's combat weight to the power of 2/3, which is how its own tarantula comes out (twice the weight, 1.6 times the Carry).

**An hour of hauling, 10 m each way.** Out with nothing, home with a load. Ants at March with jaws and inventory loaded alike; creatures beside a player who marches. An ant's speeds are over the whole hour, in which she gets out of breath at March with or without a load.

| | Full load, mg | cm/s home: nothing / half / full | Breath home: half / full | mg a minute, full |
|---|---|---|---|---|
| Worker | 120 | 8.4 / 6.4 / 5.0 | 18 / 28 | 22.5 |
| Soldier | 180 | 6.7 / 3.7 / 2.2 | 31 / 75 | 17.7 |
| Flyer on foot | 36 | 6.0 / 3.7 / 2.0 | 39 / 81 | 3.2 |
| Wolf spider | 86 | 10 / 10 / 10 | 29 / 59 | 25.2 |
| Cane spider | 86 | 10 / 10 / 10 | 13 / 37 | 25.2 |
| Jumping spider | 86 | 10 / 10 / 9.1 | 61 / 95 | 24.0 |
| Stag beetle | 150 | 8.0 / 6.2 / 4.8 | 105 / 140 | 26.7 |
| Black widow | 74 | 6.5 / 4.8 / 3.8 | 125 / 166 | 10.4 |
| Cellar spider | 50 | 5.0 / 3.5 / 2.7 | 154 / 206 | 5.3 |
| Housefly | 13.4 | 45 / 38 / 31 | 10 / 28 | 13.6 |

- **A full load is a real cost and cripples no creature.** It takes 30 % of a creature's top speed. A fast one still keeps up with a march and pays in breath, which it then lacks for a fight. A slow one gets out of breath on 10 m and has to take it easy; even so it keeps more than half its pace.
- **A Soldier or a Flyer on foot with both jaws and inventory full crawls,** at a third of her pace. That is how ants were in v3.0.101 already, and it wasn't changed here.
- **Workers keep their place.** On paper a wolf spider moves about as much as a Worker and a stag beetle a fifth more. But no creature gathers or hauls by itself, so what it brings comes on top of its player's: with a stag beetle beside her a Worker brings home 48 mg a minute, a Soldier 32, a Flyer on foot 17. The Worker is the best partner for nine of the ten. The cellar spider is so slow that everybody waits for her: a Soldier beside her brings home 22.6, a Worker 17.9, which is less than the 22.5 the Worker manages without her.
- **The cane spider was set down from 57 to 43 mg.** With 57 she brought home 33 mg a minute, half as much again as a Worker.
- **Big ones carry a lot.** A wolf spider 1.35 times the usual length takes 157 mg, and brings home twice what a Worker does.

**What 30 points are worth,** always with as much as it has room for:

| | Wolf: load, breath home, mg a minute | Stag beetle: load, cm/s, mg a minute |
|---|---|---|
| No points | 86 mg, 59, 25.2 | 150 mg, 4.8, 26.7 |
| 30 in Carrying | 86 mg, 37, 25.2 | 150 mg, 6.0, 30.2 |
| 30 in Inventory | 137 mg, 100, 37.4 | 239 mg, 3.4, 33.7 |
| Transport: 15 and 15 | 117 mg, 59, 34.3 | 204 mg, 4.8, 36.4 |

- **Both have a use.** Inventory makes room, Carrying makes the same load lighter. Transport takes a third more home for the same breath and at the same speed, and with a slow one it beats either alone.

*Study: `load.ts`. Guessed: 2.5 s to load and to unload, and that nobody turns or waits. One that is far behind and out of sight still hurries after its player, only slower with a load.*

## How sure this is

- **From the game's own code:** health, bite, speed, stamina, points, saves, XP, guardians' rules.
- **Hypothetical:** every fight between ants and with any animal but the earthworm, armor, parts, stings, torpor and taming.
- **Guessed, and it matters:** 15 % of bites miss. Fighters stand and bite: nobody circles or dodges. How long and how far reaching each animal is. How often a meal goes well. How many worms or quests an hour somebody does.
- **How it was checked:** 1,000 battles for nearly every matchup, always from the same seeds. The simulator reproduces the workbook's own test sheets. The level, guardian and taming studies and most of the fight studies were run twice with the same result to the last digit. A second, much simpler simulator written from scratch came within 3 points of the main duels (`results/check-same.csv`).

## Tools and files

Everything is in the `balance` folder on `claude-work`. The game doesn't read any of it, and a test makes sure of that.

| File | What for |
|---|---|
| `master/proposed.json` | **All proposed numbers in one file,** with units. Plain data, ready for Godot too |
| `master/workbook.json` | The workbook v0.2, by its own IDs |
| `master/ids.json` | The workbook's IDs and the game's, side by side |
| `master/assumptions.json` | Every guess, in one place |
| `sim/` | The simulator: battles by a seed, nothing of a browser in it |
| `studies/` | The questions asked. Each can be run again after a new workbook |
| `results/` | All answers, as JSON and as tables for a spreadsheet |

The sheets "Magna Reference" and "ASA Reference" were left out on purpose. The first has numbers from your server, and this repository is public.
