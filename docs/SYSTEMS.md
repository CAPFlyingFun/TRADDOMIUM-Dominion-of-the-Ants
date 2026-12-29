# Shared rules for building systems side by side

Read this and [ARCHITECTURE.md](ARCHITECTURE.md) before building a new system. It settles what several systems have to agree on, so that they can be built at the same time and joined without a rewrite. What Joshua and ChatGPT approved, and in which order it comes, is in [BUILD-PLAN.md](BUILD-PLAN.md) under “The approved direction”.

## Who may know whom

| Layer | What it is | Where |
|---|---|---|
| Data | Every number and every word that belongs to a species, a quest, a food. Plain JSON | `src/game/data/*.json` |
| Rules | Pure functions: numbers in, numbers out. No three.js, no DOM, no clock, no `Math.random()` | `src/game/<system>/…`, marked “Pure” |
| Host | Says what is so. Runs in a phone when somebody plays alone, and on the server | `src/game/net/Host.ts` and the keepers it holds |
| Link | What a phone hears and asks | `src/game/net/link.ts`, `HostedLink.ts` |
| World | Bodies, ground, animals as this phone sees them | `src/game/scene/World.ts` and the parts it holds |
| Screen | Buttons, pages, words | `src/game/controls`, `src/game/ui` |

Each layer knows the ones above it in this list and none below. Two systems of one layer meet through a small file of types (`contract.ts`) and never reach into each other.

**For Godot.** The data and the pure rules are what will be taken along. So no number stands in code that belongs to a species, and every formula can be written down in one line in this file or in the head of its own.

## Numbers of living things

One formula, and each factor in it once:

```
what she has = caste at her stage × species × points
```

| Factor | Where it is from | Never |
|---|---|---|
| Caste at her stage | `data/stats.json`, `data/ants.json`, `data/growth.json` | multiplied by stage or caste again |
| Species | `data/species.json`, `modifiers`, through `timesOf` | anywhere but in `life/stats.ts` and the few one-line rules that name it |
| Points | `life/points.ts`, `grownBy` | added to a level bonus. A level gives points and nothing else |

- Animals use the same words: base of the species × individual size where a rule says so × `grownBy(points, line)`.
- **Growth, body size, combat weight and level are four things.** None is worked out from another.
- Points are kept by where they came from (`PointPools`: `wild`, `bonus`, `earned`) and never merged in a save.
- Movement speed takes no points, for anybody, unless a world setting says so. That setting is off.
- Against another player only half of what her points add counts. That is a rule of the fight, not of the stat, and it is worked out there.

| Who | Highest level | How points get in | Curve |
|---|---|---|---|
| A player’s ant | 150 | one a level, spent by her player | `less`: 1 + (most − 1) × (1 − e^(−each × n ÷ (most − 1))) |
| A wild animal | 150 | 149 at the most, dealt by chance among the stats its species has | `line`: 1 + each × n |
| One that was won over | 275 | wild + bonus (half as many, at the best) + earned (50) | `line` |

## One of its kind

- **A name says which seat, a generation says who sits in it.** `i:aphid:12.-7.3` is a place in the world where an aphid lives. The one that lives there now has a `generation`: 0 is the first there ever was, and every real respawn is one more. Level, points, size and stage follow from world seed + name + generation, so they are the same on every phone and never rerolled because somebody walked away.
- **How the levels fall is one table for every kind** (`levels` in `data/creatures.json`; v3.0.83): how many of a hundred are in each band, by how hard the region is. A new kind has no say in it, and neither have a nest or a quest: nobody is weaker because somebody new is near.
- **Saved is only what has changed:** hurt, dead until, won over. Whoever nobody touched is worked out again.
- In code: `Being` and `Seat` in `wild/contract.ts`. A species is a row in `data/creatures.json`, what one of it has `statsOf`, and what is to be remembered of one of them has `name~generation` for its name (`oneOf` in `life/names.ts`), never the seat alone.
- **The host says what a fight does.** A phone may draw a level it worked out itself. It never decides one.

## Who lives where

- **One place is asked**: `wildlife/`. How many of a kind live in a square (`Wildlife.expected`), where each of them sits (`homesIn`), and how many of it may be awake (`Budget.room`). A new kind brings no number of its own for any of that, and a new system keeps no second list.
- **A kind goes by the workbook’s id** (`spider.jumping`) in every table that is about all of them: how many there are, what they eat, how they behave. Which of the game’s animals that is (`jumping-spider`) stands once, in `data/wildlife-ours.json`.
- **A seat is never moved and never given to another animal**, because saves know it. More of them are seats behind the last one, fewer leave out the last ones.
- **Where nobody is they live by a clockwork** (`Clockwork`, `wildlife/clock.ts`), which is asked and never runs. Whoever wakes one up asks `isThere` first, begins with what `told` says, and from then on goes by its mind and the book (`Wilds`) alone. What a new kind eats and how soon it is hungry again is a row in `data/habits.json`, and the clockwork needs no more of it.
- **What one is capable of, whether it begins, and how it goes about it are three things**: `danger` in the workbook, `aggression`, and its mind. And a world sets how many there are, how many of them hunt, and how aggressive they are, each by itself.
- **How a kind lives stands once**, in its row of `data/habits.json`: hunger, prey table, territory, how it defends itself. Whoever wants to know it asks `wildlife/habits.ts`. How hungry one of them is right now is one number as well, the same for the clockwork, for its mind and for whoever watches it: of those that fight back `Mind.tells` has it, of aphids, worms and flies `Insects.mealOf`. The engine’s own `hunger` is only a yes or no.
- **A fight is one thing and a meal another.** Aggression is how likely one begins with somebody who can defend herself. Whom it eats that can’t, it takes by hunger and by its prey table, whatever the world’s setting says.

## XP

- **One door.** XP is given by the host in one place (`Keeper`, `Merits`, `QuestKeeper` pay through the same `learn`), and whoever pays says what for.
- **Paid once.** Whatever pays has a name that is remembered for as long as it could be claimed again: a quest’s id with its day or its round, an animal’s name with its generation, a first time.
- A share of the next level is worked out when it is paid, never when the quest is taken on.

## Pointing at things

- What the crosshair is on and what is near her is worked out once, by `scene/Pointer.ts`, and read from `cockpit.sees` (`aim/contract.ts`). Whoever needs to know what she means reads that and casts no line of his own.
- Something new that can be pointed at is one more list of `Target`s in the Pointer, with a `stance`, and the crosshair’s colour, the light, the words and the wheel all follow from that.
- A wild animal is called by `calledOf` (`wild/numbers.ts`), its kind and its level, whether it can be fought or not. That it can’t is said by `foe`, in words.
- What is lit in her reach is what the button takes. Whoever makes a new button marks what it is for through `aim/Highlight.ts`.
- Whoever is alive and in that list can be looked at closely (`inspect/`) and is in her sense (`senses/`) as well. What an animal does under the ground is told by whoever has it, as `Buried`, and only for being felt.
- What one notices of another goes by `noticed` in `senses/notice.ts`, today for her own feelers and later for the animals that notice her. A player who is hidden isn't noticed.

## Orders and threats

- Whoever walks an ant asks `orders/Obeying.ts` what she was told, and does what is most urgent first. A new behaviour goes into that order of urgency and doesn’t get one of its own.
- A thing that can hurt somebody is a `Threat` (`fight/threat.ts`; v3.0.82): who, where, how it gets on (`going`) and where its legs would take it (`wants`), how long it is and how far it reaches, whom it is after, how much one bite of it does, and how late this phone sees it. Guardians, nestmates and later companions all read the same.
- An animal that attacks is one from when it has picked somebody, not only when it has bitten. Whoever moves it hands it over (`GuardsOptions.threats`) and asks `heldOff` (`fight/inTheWay.ts`) after each of its steps, as `World` does for her: then it can't walk through whoever keeps it off. An earthworm is none: she is after it, and not it after her.
- Whom somebody may bite, and who stands in whose way, is the host’s to say, from who has hurt whom (`Host.struck`, `guard/rules.ts`). No order and no phone can make it otherwise: `isGame` lets nobody be sent after a player.
- Whatever strikes somebody shows it first, for 0.6 s at the least, and a sign that isn't in the picture, or is there in the dark, is none: then the screen says where it comes from (`cockpit.perils`; v3.0.83). How long each sign lasts is in the animal's own data.
- What a blow leaves for a while is an `Ail` (`life/ails.ts`), a row under the attack it comes from. The host keeps it for what it costs, her phone for how it slows her and how it looks, and both have it from the same `struck`. The same again begins anew and never adds up.
- What a bite comes to goes by the place it is in, for every animal by `feltAt` (`fight/prey.ts`), on her phone and at the host alike.
- What points count between two players is asked in `fight/fair.ts` and nowhere else: half of what they add, to the bite and to the health, on both sides. Her level is never looked at. Against animals they count in full.
- Attack and knock out are two intentions of the same order. Whoever helps follows the intention of whoever leads.

## Spider webs

- **A web goes by the seat of its spider, and a thread by its number.** What is torn is a list of those numbers, in the save, on the wire and in the picture. So nobody changes how a web is planned (`webs/plan.ts` and what it calls) for a seed and a place that somebody may have a save of, without letting go of what is written down of torn ones.
- **Whoever moves a body tells `Snares`** (`webs/Snares.ts`) once a frame where the middle of it is and gets it back where a web lets it be. Whether somebody is held is asked there (`heldBy`), and nobody keeps a mark of his own for it. Whoever takes somebody into his jaws needn’t say so: whoever isn’t told of in a frame is out of the web.
- **How strong and how heavy somebody is to a web** is `Body`, from `antBody` or `animalBody`. No caste, no stage and no kind of animal has a rule of its own.
- **A web tells its spider by jolts and by nothing else** (`Shake`): one for each thing that happens, never one for a frame. Whatever new thing one can do in a web says how hard it shakes, in `jolts` of `data/webs.json`.
- Who helps somebody out of a web is a `Hunt`, as in a fight. Another thing that can hold somebody (a trap in the sand, mud, a pitcher plant) should be one as well: then guardians, calls and orders need nothing new.
- **Whoever hunts with a web goes by one mind** (`hunters/mind/WebMind.ts`), and what differs from one to the next is numbers and `ways` in her row in `data/hunters.json`: which act is the sign before silk, which before the bite, how she goes. She knows of nobody but by her threads, of a player no more than of a fly.
- What is held goes nowhere by itself: `InWeb.pace` for her, `Walker.free` for hers, `InsectsFrame.held` for the small animals.

## Saves

- Add fields, never change what one means. A reader takes anything at all and gives back something whole: what is missing is as in somebody new, what is broken is left out.
- What a newer version wrote and this one doesn’t know is kept as it is where that is cheap (`life/recruited.ts`).
- Every system that saves something has a test that reads a save from before it, and one that reads rubbish.

## The wire

- A new message is one more `kind` with a reader that returns null for anything that makes no sense. Lengths and counts have a limit in the reader.
- `PROTOCOL` goes up once with each version that changes a message. Whoever puts the version together does that.
- What a phone asks for is checked by the host with the same pure rule the button was dimmed by.

## Costs

| | For a phone |
|---|---|
| All of the game’s thinking in a frame | 4 ms at the most. One system: about 0.5 |
| Wild animals awake round her | 60 at the most, the nearest, all kinds together (`wildlife/budget.ts`) |
| What they do where nobody is | 1 ms for a square that is new, no more than one of those a frame, nothing for one that is known (`wildlife/clock.ts`) |
| What flies and worms find to eat | under 0.05 ms a frame with 60 awake, and plants looked over one sort in one square a frame, under 1 ms (`insects/Meals.ts`, `wildlife/larder.ts`) |
| Of those that fight back, in one frame | 24 with their legs going and 48 drawn at the most, the biggest on the screen first (`frame` in `data/wildlife-ours.json`) |
| Somebody nobody sees | is where it is and thinks in turns. No legs, no questions to the ground, nothing made to draw it with |
| The first question about a place | takes milliseconds, for only then what lies there is made. Ask `GroundDetail.isLaidOut` first, and have it made a piece in a frame |
| Thinking of many | in turns, so many a frame, and slower or not at all the farther off they are |
| In a frame | no new arrays or objects for each ant or animal if it can be helped |
| All webs that are awake, with everybody who is near them | 0.1 ms, without drawing them. Sixteen ants round three webs took 0.05 on the test machine |
| Looking for a web’s place and building it (`webs/Spinners.ts`) | 1.2 ms in a frame, and only while there is one to be made |
| Drawing the webs near her | next to nothing while nothing moves in them, up to 1.4 ms while somebody hangs in one. 5,000 to 25,000 triangles each |
| A page or a button | nothing is written to the page unless it has changed |

## Screens

Landscape, 932 × 430 points on Joshua’s iPhone 15 Plus and down to 667 × 375. Brown and amber, as in `controls/controls.css`. Nothing to tap is smaller than about 40 points. Words are short and plain, and a dimmed button says why when it is tapped.

## Testing

- Pure rules by themselves, the host with `tests/game/netRig.ts`, ants on real ground with `guardRig.ts` and `colonyRig.ts`.
- Whatever changes who wins a fight is run through the simulator in `balance/` before it goes in, with the same seeds as the report.
- Old saves are opened. Two players are tried. The real game is looked at (`scripts/look.mjs`).
