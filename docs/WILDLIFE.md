# Wildlife

Joshua and ChatGPT keep a workbook, “Global Creature Stats”: 64 kinds of animals, how many of each live on which land and in which of the 30 regions, what ground they like, how dangerous one is, how many are met together and how long one is. The game goes by those numbers. How they become animals on the island is in [ARCHITECTURE.md](ARCHITECTURE.md) under “Who lives where”. This page is for whoever brings in the next workbook, changes a number of ours or switches on another animal.

## Two files

| | What is in it | Who writes it |
|---|---|---|
| `src/game/data/wildlife.json` | what the workbook says | `scripts/wildlife.py`, and nobody by hand |
| `src/game/data/wildlife-ours.json` | what is ours | we do. An import never touches it |

`src/game/wildlife/kinds.ts` puts the two together and says what each number of ours is for. Everybody else asks there.

## The next workbook

```
python3 -I scripts/wildlife.py path/to/workbook.xlsx
git diff src/game/data/wildlife.json docs/WILDLIFE.md
```

- The same workbook always makes the same file, so the diff is what the new version changes. The table at the end of this page is made anew with it.
- It takes over nothing it doesn’t understand. A word, a region, a ground or a kind of land that nobody knows, a number that is missing: it says which one, and writes nothing. New words for what somebody lives on or when it is about go into `EATS` and `ABOUT` at the top of the script.
- It finds its columns by their names. Columns and rows may be moved or added.
- **The workbook itself never goes into this repository,** which is public, and neither do its numbers for fights. The script opens five of its sheets: Species Registry, Habitat Populations, Regional Modifiers, Ground Preferences and Wildlife Behavior.
- When a test says that the workbook has a length of ours by now, take that line out of `wildlife-ours.json`.

## What is ours

- **Whether a kind is switched on**, which of the game’s animals it is, and which of the world’s settings says how many of it there are.
- **How many times as many there are** (`times`). That is 1, the workbook’s own number, for everybody but the three the game has had since v3.0.41: 8 for aphids, 40 for earthworms, 50 for houseflies. Quests send her out for them, and with the workbook’s own numbers she would walk for hours. In return no more than 14, 3 and 5 of them are awake round her at once (`most`), whatever else is.
- **A kind the workbook hasn’t got** (`more`): the grass spider, `spider.grass`, whom Joshua approved on December 29. Her row is written as the workbook writes one (to a hectare in each sort of land, danger, group, lengths), and it stands after the workbook’s 64 in every list, so none of theirs changes its place. `scripts/wildlife.py --table` writes it into the table below as “ours: the workbook hasn’t got it”. When the workbook has her, her row goes from here and her line under `kinds` stays.
- **Three lengths** that Joshua approved and the workbook doesn’t have yet: cane spider, black widow and carpenter bee.
- **Half and twice** (`danger`): of those that hunt, tier 2 and 3, half as many live in an easy region and twice as many in a hard one. That is how a region is, and is the only thing of ours that changes a number of the workbook’s for all of them.
- **How wide a border is, how many are awake at once, for how many of those that fight back there is room in one frame, how near to the middle of a nest nobody lives**, and a list of kinds for one place, for the day there are too many (`cast`; it is off).

What is not in here: how likely one is to begin a fight, how it hunts, what it likes best to eat. That is behavior, with files of its own, and goes by the same ids.

## To switch on another animal

1. It needs a body and a mind, and a row in `data/creatures.json` (ARCHITECTURE, “To put another in”).
2. A setting of its own, “How many …”, in `settings.ts`, and its name in `HowMany` (`kinds.ts`).
3. A line under `kinds` in `wildlife-ours.json`: `"on": true`, which animal of the game’s it is (`game`), its setting, and how steep it may be where it lives (`steepest`, degrees).
4. A row in `data/habits.json`: how soon it is hungry again and what it eats how gladly. By that it lives where nobody is as well, and whoever eats it finds it there (ARCHITECTURE, “What they do where nobody is”). Then `npx vite-node balance/studies/wild-clock.ts`, to see whether it finds enough and whether anybody gets rare by it. For one that the engine moves, `finds` in `data/insects.json` says how far off it finds each of that near a player.
5. Whoever makes it asks for its homes (`homesIn`) and for how many of it may be awake (`Budget.room`), as `hunters/mind` does.
6. Have a look: `npx vite-node scripts/wildlife-maps.ts <folder> <id>` paints a map of the island, and Settings → DEV → “Who lives here” says how many there are round her, and “Show what animals are at” what each of them is doing. Then `python3 -I scripts/wildlife.py --table` for the table below.

**Before the first wild ants come:** the workbook’s length of an ant goes from the smallest worker to a winged queen, in one row. Nobody may draw one length out of it, or there would be workers as long as queens. Each caste needs a range of its own first. Ants also live in nests, and those have to be there before them.

**Another name for the same animal** is no kind of its own. `engine.aphid` is the melon aphid the game has always had. It isn’t switched on together with the workbook’s own aphids, or there would be twice as many; a test holds to it.

**How many are met together is a part of how many there are, and never more of them.** Where eight aphids sit in one spot there are eight times fewer such spots. Those the engine places, aphids, worms and flies, gather as they always have: their seats are names in people’s saves, and nobody may move.

## The ground they like

The workbook names grounds by the game’s own pictures. Only four of those can be asked for anywhere on the island: soil, sand, lava rock and leaf litter (`wildlife/grounds.ts` asks `ground/shape.ts`, which the painter and her feet go by as well). Moss, bark, leaves, blades of grass and petals grow or lie on the ground, and where they are is only known round her, once the plants there have been grown.

- Whoever likes one of the four and wakes up on another looks round for up to 4 m. If there is nothing better it stays.
- Whoever likes only what can’t be asked for lives anywhere on its land. The jumping spider likes leaf litter, bark and green leaves: she is kept to the litter where there is some.
- Whoever lives on plants will need them as hosts, as aphids do: `plantsOf` knows the plants of a square, once they are grown.

## For animals farther off, and for rooms

What the next steps can ask of this one, and what they can’t:

- **Who lives in a square** without making anybody: `Wildlife.square(cell)`, how many of each kind on a hectare. Enough for who eats whom in a place nobody is at.
- **Everybody in a square, by name and place**: `homesIn` for all kinds that aren’t the engine’s. The same in any order and on any phone. All 62 of them are 100 to 330 homes in a square and take 1 or 2 ms, so do a square at a time and keep it. `beside` says who lives together.
- **When somebody is about** the workbook says: by day, by night, at dusk or whenever it is damp (`about` in the data). By that and by how light it is (`isAbout` in `wildlife/habits.ts`) they rest or go about where nobody is.
- **The budget counts those who think in full round her.** Animals farther off, in simple steps, need a budget of their own.
- **On the server** all of it runs, for it is pure, and goes by the same seed and the world’s own settings. But the server doesn’t know the ground, so it can’t say which seats are empty because they would be in a pond, on a cliff or on a mound. A phone has to tell it, or it has to believe the phone nearest to there.
- **In a room each phone has a budget of its own.** Who is awake near two players is awake for both, and only one phone may think for it.

## All of them

Three numbers are the least, the usual and the most. Danger is what one is capable of: 0 harmless, 1 defends itself, 2 hunts small insects, 3 hunts grown ants. It says nothing about whether it does. All that is the workbook’s; what stands under “Ours” takes the place of it. The five in the game are as long as `data/creatures.json` and the engine’s own table say. For them the workbook’s length only says how close to each other a pair of beetles sits.

<!-- all of them, by scripts/wildlife.py -->
| Kind | Id | Danger | Met together | Length, mm | Ours |
|---|---|---|---|---|---|
| Red Imported Fire Ant | `ant.fire.red` | 2 | 2 / 4 / 8 | 1.6 / 3 / 9.5 |  |
| Southern Fire Ant | `ant.fire.southern` | 2 | 2 / 4 / 8 | 1.6 / 4.5 / 9.5 |  |
| Tropical Fire Ant | `ant.fire.tropical` | 2 | 2 / 4 / 8 | 1.6 / 4.5 / 9.5 |  |
| Black Imported Fire Ant | `ant.fire.black` | 2 | 2 / 4 / 8 | 1.6 / 4.5 / 9.5 |  |
| Little Fire Ant | `ant.electric.little` | 2 | 2 / 4 / 8 | 1 / 1.5 / 4.5 |  |
| Bullet Ant | `ant.bullet` | 2 | 1 / 2 / 4 | 18 / 25 / 30 |  |
| Bulldog Ant | `ant.bulldog` | 3 | 1 / 2 / 4 | 8 / 18 / 35 |  |
| Black Carpenter Ant | `ant.carpenter.black` | 1 | 2 / 3 / 6 | 6 / 10 / 18 |  |
| Florida Carpenter Ant | `ant.carpenter.red` | 1 | 2 / 3 / 6 | 5.5 / 9 / 16 |  |
| Army Ant | `ant.army` | 3 | 4 / 8 / 16 | 3 / 8 / 20 |  |
| Driver Ant | `ant.driver` | 3 | 4 / 8 / 16 | 3 / 10 / 25 |  |
| Trap-jaw Ant | `ant.trapjaw` | 3 | 1 / 2 / 4 | 6 / 10 / 15 |  |
| Leafcutter Ant | `ant.leafcutter` | 1 | 3 / 6 / 12 | 2 / 7 / 22 |  |
| Weaver Ant | `ant.weaver` | 2 | 2 / 5 / 10 | 5 / 8 / 12 |  |
| Argentine Ant | `ant.argentine` | 2 | 3 / 6 / 12 | 2 / 2.8 / 5 |  |
| Ghost Ant | `ant.ghost` | 1 | 2 / 4 / 8 | 1.3 / 1.6 / 3 |  |
| Acrobat Ant | `ant.acrobat` | 2 | 2 / 4 / 8 | 2 / 4 / 7 |  |
| Honeypot Ant | `ant.honeypot` | 1 | 2 / 4 / 8 | 3 / 6 / 12 |  |
| Jack Jumper Ant | `ant.jumper` | 3 | 1 / 2 / 4 | 10 / 13 / 16 |  |
| Seven-spotted Ladybird | `ladybug.seven` | 2 | 1 / 2 / 4 | 5 / 7 / 9 |  |
| Asian Lady Beetle | `ladybug.asian` | 2 | 1 / 2 / 4 | 5 / 7 / 8.5 |  |
| Stag Beetle | `beetle.stag` | 1 | 1 / 1 / 2 | 14 / 15 / 21 | in the game |
| Rhinoceros Beetle | `beetle.rhino` | 1 | 1 / 1 / 3 | 20 / 40 / 65 |  |
| Bombardier Beetle | `beetle.bombardier` | 2 | 1 / 1 / 3 | 5 / 12 / 20 |  |
| Tiger Beetle | `beetle.tiger` | 3 | 1 / 1 / 2 | 8 / 15 / 25 |  |
| Dung Beetle | `beetle.dung` | 1 | 1 / 2 / 4 | 5 / 15 / 35 |  |
| Bold Jumping Spider | `spider.jumping` | 3 | 1 | 6 / 10 / 15 | in the game |
| Wolf Spider | `spider.wolf` | 3 | 1 | 5 / 15 / 35 | in the game |
| Orb Weaver | `spider.orb` | 2 | 1 | 5 / 15 / 25 | in the game |
| Tarantula | `spider.tarantula` | 3 | 1 | 25 / 50 / 90 |  |
| House Fly | `fly.house` | 0 | 1 / 3 / 6 | 4 / 6.5 / 8 | in the game, 50 times as many, 5 awake at the most |
| Fruit Fly | `fly.fruit` | 0 | 2 / 5 / 12 | 2 / 3 / 4 |  |
| Horse Fly | `fly.horse` | 1 | 1 / 1 / 3 | 6 / 15 / 30 |  |
| Western Honey Bee | `bee.honey` | 1 | 1 / 3 / 6 | 10 / 13 / 20 |  |
| Bumblebee | `bee.bumble` | 1 | 1 / 2 / 4 | 8 / 16 / 25 |  |
| Paper Wasp | `wasp.paper` | 2 | 1 / 2 / 5 | 12 / 18 / 25 |  |
| Hornet | `wasp.hornet` | 3 | 1 / 2 / 4 | 18 / 25 / 40 |  |
| Monarch Butterfly | `butterfly.monarch` | 0 | 1 / 2 / 4 | 20 / 28 / 35 |  |
| Hawk Moth | `butterfly.moth` | 0 | 1 / 2 / 4 | 15 / 35 / 60 |  |
| Short-horned Grasshopper | `hopper.grass` | 1 | 1 / 2 / 5 | 10 / 25 / 55 |  |
| Field Cricket | `hopper.cricket` | 1 | 1 / 2 / 4 | 10 / 20 / 30 |  |
| Praying Mantis | `mantis.praying` | 3 | 1 | 30 / 60 / 100 |  |
| Orchid Mantis | `mantis.orchid` | 3 | 1 | 25 / 45 / 70 |  |
| Pea Aphid | `aphid.pea` | 0 | 3 / 8 / 16 | 2 / 3.5 / 5 |  |
| Green Peach Aphid | `aphid.green` | 0 | 3 / 8 / 16 | 1.2 / 2 / 3 |  |
| Common Earthworm | `worm.earth` | 1 | 1 / 1 / 2 | 120 / 150 / 250 | in the game, 40 times as many, 3 awake at the most |
| Red Wiggler | `worm.red` | 1 | 1 / 2 / 4 | 30 / 70 / 120 |  |
| Giant Centipede | `centipede.giant` | 3 | 1 | 60 / 120 / 200 |  |
| House Centipede | `centipede.house` | 3 | 1 | 15 / 30 / 40 |  |
| Giant Millipede | `millipede.giant` | 1 | 1 / 1 / 3 | 100 / 200 / 300 |  |
| Emperor Scorpion | `scorpion.emperor` | 3 | 1 | 80 / 150 / 200 |  |
| Bark Scorpion | `scorpion.bark` | 3 | 1 / 1 / 2 | 35 / 55 / 80 |  |
| Skimmer Dragonfly | `dragonfly.skimmer` | 2 | 1 / 2 / 4 | 30 / 40 / 50 |  |
| American Cockroach | `roach.american` | 0 | 2 / 4 / 8 | 25 / 35 / 45 |  |
| Formosan Subterranean Termite | `termite.formosan` | 1 | 4 / 8 / 16 | 3 / 5 / 15 |  |
| Garden Snail | `snail.garden` | 0 | 1 / 2 / 3 | 25 / 45 / 70 |  |
| Garden Slug | `snail.slug` | 0 | 1 / 2 / 3 | 20 / 50 / 100 |  |
| Ant-mimicking Jumping Spider | `spider.antmimic` | 2 | 1 | 3 / 6 / 10 | in the game |
| Black Widow Spider | `spider.widow` | 3 | 1 | 4 / 9 / 15 | in the game, 8 / 10.5 / 13 mm |
| Cane Spider | `spider.huntsman` | 3 | 1 | 12 / 20 / 30 | in the game, 17 / 25 / 34 mm |
| Cellar Spider | `spider.cellar` | 2 | 1 / 1 / 3 | 2 / 6 / 10 | in the game |
| Yellow Crazy Ant | `ant.crazy.yellow` | 2 | 3 / 6 / 12 | 3 / 4.5 / 6 |  |
| Big-headed Ant | `ant.bigheaded` | 2 | 3 / 6 / 12 | 1.8 / 3 / 5 |  |
| Carpenter Bee | `bee.carpenter` | 1 | 1 / 1 / 3 | 15 / 21 / 27 | 21 / 23 / 25 mm |
| Engine aphid (melon aphid alias) | `engine.aphid` | 0 | 3 / 8 / 16 | 0.9 / 1.4 / 1.8 | in the game, 8 times as many, 14 awake at the most |
| Grass Spider | `spider.grass` | 3 | 1 | 10 / 14 / 19 | ours: the workbook hasn’t got it, in the game |
<!-- and no farther -->
