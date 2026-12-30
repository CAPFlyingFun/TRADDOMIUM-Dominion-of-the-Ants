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

## Whoever walks without a thumb

- **Feet on something at every step.** Nobody is moved through the air or the soil, seen or unseen: not along a line between two places, not across the mouth of a nest. `heightAt` is the ground as if nobody had dug, so over a mouth it is a height at which there is nothing; ask `Nest.whole` or `SurfaceWorld.nearest`.
- **In a nest the way is the net of footings** (`footwaysOf(nest, heightAt)` in `nest/footways.ts`: `between` two places in it, `out` to a gate at a mouth; `reaches` says whether a place is on it). It is made once for a nest, from its hollow alone, so every phone has the same. A new animal that goes into nests uses it and brings no way-finding of its own; `colony/route.ts` puts it together with the way over the ground.
- **Those who meet go round each other** along what they stand on (`bendsRound` and `partsFrom` in `colony/passing.ts`, which know nothing of ants: a body, its length, and who is near).
- **Seen by anybody, she takes every step** (`Colony.isWatched` for the other players of a room): what the phone that walks her says is what all the others draw.
- **Drawn from what was sent, she is put on what this phone has there** (`Link.standsOn`, `Feet` in `net/Others.ts`). Whoever adds a list of animals that are sent as poses gives it the same.
- **Nothing is put down over an opening.** Whatever lets something go asks `comesDownAt` (`nest/besideMouth.ts`; `MovedThings` does for all that is carried), and whatever lays things out by nature asks `GroundDetail.inTheWay` with how far the thing reaches.
- The goal, kept by `tests/game/onTheWalls.test.ts`: her feet never farther from the soil than a fifth of her length, and not for more than two frames.

## XP

- **One door.** XP is given by the host in one place (`Keeper`, `Merits`, `QuestKeeper` pay through the same `learn`), and whoever pays says what for.
- **Paid once.** Whatever pays has a name that is remembered for as long as it could be claimed again: a quest’s id with its day or its round, an animal’s name with its generation, a first time.
- A share of the next level is worked out when it is paid, never when the quest is taken on.

## Lessons and first quests

- **One at a time on her screen**: one quest, one hint, one trail. Which one is said in one place for each side: the host in the tutorial anthill (`QuestKeeper`), her phone where all are open (`controls/pins.ts`, `guide/Near.ts`).
- **A lesson is about something** (`ABOUT` in `quest/QuestKeeper.ts`, `Seeks` in `quest/view.ts`), and whoever comes near that has it now. How near is one number for each kind in `near` of `data/quests.json`, and nowhere else. The one she was at waits; nothing of it is lost.
- **What was done counts, asked or not.** A new lesson says what deed finishes it (`Goal`) and hears it from the first moment; it is never taught again to whoever has done it.
- **A new lesson never sends anybody back.** It is `late` if it stands before others: whoever is past its place in the tutorial anthill is never asked for it in there, whoever is through stays through. An old save is read as it was (`skips` is worked out once when it is first greeted). If it has a `meets` as well, whoever is out in the world without it has it there (below).
- **What is only met out in the world is taught the first time she meets it** (`meets` in `data/quests.json`, `Meets` in `quest/quests.ts`; Joshua, 2026-12-29: “All of them for a beginner”): something too heavy for her alone, those who listen to her, a hunter that has noticed her, an animal that can be won over, a web, a place to travel from, a point to spend, half her health gone. Such a lesson is a quest of the world like any other to the host: hers from the start, so what she does counts whenever she does it, and paid once. Only her phone knows whether she is with the thing (`lessons/Firsts.ts`, fed by `World.around`), and says so through the coming-forward there was already (`guide/Near.ts`, `QuestRow.first`): while she is with it the lesson stands on her screen and the Queen says its `why` once; when it is gone it steps back; one she lets be for `near.patience` seconds rests until the game is begun anew. A hunter goes before everything, and in a fight no line tells her to do anything else (`foe` in `lessons/list.ts`); what else is met in passing (a web or an animal under her crosshair, something heavy in her reach) goes before a quest that has come forward; what is there all day (her guardians, a point) waits its turn. It never stands there unmet (`controls/pins.ts`), and it is no part of the introduction that has to be behind her before the work that comes again opens (`stillToLearn`).
- **A new thing to teach is a row and a line.** The row in `data/quests.json` says what small deed finishes it (`goal: { do: 'learn', of: [...] }`, each once). What the host sees for itself it counts where it happens (`QuestKeeper.did`: an order somebody heard, a point spent, a meal that went well, a journey); what only her phone knows it says with `ask: 'did'`, and only from the list `TOLD`. The line in `lessons/list.ts` says what to press now, and may point at a control (`Shown`, `Hud.pieceOf`).
- **Where each of them is taught, and why.** In the tutorial anthill, because the thing is there from the first second or surely before she needs it: her feelers (Feel Your Way, after the first drink, with food, water, nestmates and their trails all round her), her first points (Stronger Every Level, late in there, when she has two levels for certain; until its turn no point can be spent in there, `hasCome`), and what dying costs and where she wakes (If the Worst Happens, at the nursery, before she can come to any harm). Out in the world, because it can't be done in there: orders are refused in the tutorial anthill and nobody goes with her yet (Speak Up, Many Jaws), nobody can be looked at closely or tracked in there and its map is one nest (Know Your Way, after the climb), nobody travels from it (Roads of Scent, after she has explored), and there are no animals and no webs (Know When to Run, Gentle Ways, Silk Ahead). Those three are `wild`: only in a world of her own, never in a room.
- **What the Queen says is two short sentences** (105 letters at the most for what she meets, held by a test): it lies over the middle of the picture, and what she speaks of may be right behind it. The line that says what to do stands beside it at once.
- **A hatchling is a quarter of a centimetre long and goes 7 cm in a second.** Whatever a lesson has her do to something small has to come off at a march, with a thumb that comes a quarter of a second late: so seeds that are asked for are looked for oftener, and a press on the lit button takes the one it was lit for (`passed` in `carry/Loads.ts`); a hop that carries her right over the raised soil counts.
- **Nobody is asked for what she knows.** `unless` names a count: whoever has died before isn't told where she wakes, whoever has travelled isn't shown how. And where she would wake counts only once she has been told (its turn in the tutorial anthill, or badly hurt outside), for a walk through the nursery is nothing learned.
- New players begin at Scout, in her own nest with a drink and a meal inside (`place: home`) where the tutorial anthill isn't asked for.

## Pointing at things

- What the crosshair is on and what is near her is worked out once, by `scene/Pointer.ts`, and read from `cockpit.sees` (`aim/contract.ts`). Whoever needs to know what she means reads that and casts no line of his own.
- Something new that can be pointed at is one more list of `Target`s in the Pointer, with a `stance`, and the crosshair’s colour, the light, the words and the wheel all follow from that.
- A wild animal is called by `calledOf` (`wild/numbers.ts`), its kind and its level, whether it can be fought or not. That it can’t is said by `foe`, in words.
- What is lit in her reach is what the button takes. Whoever makes a new button marks what it is for through `aim/Highlight.ts`.
- Whoever is alive and in that list can be looked at closely (`inspect/`) and is in her sense (`senses/`) as well. What an animal does under the ground is told by whoever has it, as `Buried`, and only for being felt.
- What one notices of another goes by `noticed` in `senses/notice.ts`, today for her own feelers and later for the animals that notice her. A player who is hidden isn't noticed.
- What something weighs and how many ants it takes is said in one place (`antsFor` in `carry/weight.ts`, `aim/words.ts`); how much she lifts is `mostFor`, and her plate and the crosshair read that and keep no number of their own.
- **A name or a mark never gives a player away.** Names over other players (`scene/Names.ts`) and a mark set on one (`scene/Whereabouts.ts`) hold only while nothing is between the eye and her; then the mark says `last seen here`. Whoever adds something that can be marked says in `Whereabouts` how far this phone may know where it is.
- **A mark is a waypoint and nothing else** (`map/waypoints.ts`). It says what it stands `on`, and is moved in x, y and z by `Waypoints.follow` once a frame. Compass, maps, tracker and the mark in the world read it, and nobody keeps a place of his own for something marked.

## Orders and threats

- Whoever walks an ant asks `orders/Obeying.ts` what she was told, and does what is most urgent first. A new behaviour goes into that order of urgency and doesn’t get one of its own.
- **An animal that is somebody’s goes by the mind of its kind** and is only told what for (`Serves` in `hunters/mind/contract.ts`; v3.0.90). So a new kind that can be won over needs a mind, or a way to get about in `companions/`, and nothing else: orders, hunger, being left behind and lying there without health are the same for all of them.
- **What is hers goes by a name of its own** (`o:3`), and whoever deals with animals by name asks `isOwnName` where it matters: nobody bites one, no web holds one, and its health is the host’s own record and not `wild/`.
- A thing that can hurt somebody is a `Threat` (`fight/threat.ts`; v3.0.82): who, where, how it gets on (`going`) and where its legs would take it (`wants`), how long it is and how far it reaches, whom it is after, how much one bite of it does, and how late this phone sees it. Guardians, nestmates and later companions all read the same.
- An animal that attacks is one from when it has picked somebody, not only when it has bitten. Whoever moves it hands it over (`GuardsOptions.threats`) and asks `heldOff` (`fight/inTheWay.ts`) after each of its steps, as `World` does for her: then it can't walk through whoever keeps it off. An earthworm is none: she is after it, and not it after her.
- Whom somebody may bite, and who stands in whose way, is the host’s to say, from who has hurt whom (`Host.struck`, `guard/rules.ts`). No order and no phone can make it otherwise: `isGame` lets nobody be sent after a player.
- Whatever strikes somebody shows it first, for 0.6 s at the least, and a sign that isn't in the picture, or is there in the dark, is none: then the screen says where it comes from (`cockpit.perils`; v3.0.83). How long each sign lasts is in the animal's own data.
- What a blow leaves for a while is an `Ail` (`life/ails.ts`), a row under the attack it comes from. The host keeps it for what it costs, her phone for how it slows her and how it looks, and both have it from the same `struck`. The same again begins anew and never adds up.
- What a bite comes to goes by the place it is in, for every animal by `feltAt` (`fight/prey.ts`), on her phone and at the host alike.
- What points count between two players is asked in `fight/fair.ts` and nowhere else: half of what they add, to the bite and to the health, on both sides. Her level is never looked at. Against animals they count in full.
- Attack and knock out are two intentions of the same order. Whoever helps follows the intention of whoever leads.

## Things that lie about

- **What is let go of falls by `carry/fall.ts` and by nothing else.** Whoever lets something fall gives `link.drop` where it is, how it is turned and how it goes, and the rest is the same for all: her jaws, a team, a nestmate, one day a blow or a storm. What a new sort of thing is like to let fall is a row in `data/fall.json`.
- **The fall is worked out by every phone, and where it ends is said by one**: hers who let go of it, or that of whoever walks the ant who did. So it may use nothing but the numbers everybody has: no `Math.random()`, no clock, no picture rate, no sine.
- **Nobody helps to carry by a rule of his own.** Whoever walks an ant ticks a `Helping` (`carry/help.ts`). A new animal that can carry needs a `Gauge` (where its mouth is) and what it can lift, and it counts as a pair of jaws like any other.
- What a thing weighs and what it is only a phone knows. The host takes it from the order, and from there on it counts with what each of them can lift (`carry/weight.ts`).

## Winning animals over

- **What one likes is its own prey table** (`eats` in `data/habits.json`; v3.0.90), and nobody keeps a second list. How it is won over and how long that takes goes by its size, or by what its row in `data/tame.json` says for itself. A new kind that can be won over in peace is a row there, and nothing more, as long as whoever walks it answers as an `Eaters` (`tame/eaters.ts`): is it calm, has her side startled it, and where is its mouth.
- **Trust goes by the animal and not by its seat** (name and generation), and by the player who never changes (`p-…`). What is forgotten follows from the clock (`trustBy`), so nobody runs anything for it.
- **Her phone says how a meal went, the host what it comes to** (`ask: 'feeds'`). The button, the crosshair, the card and the host all ask the same rules in `tame/trust.ts`.
- **Only mistakes cost.** Whatever new thing can frighten or bite an animal has to say whose doing that was (`World.goesWith`, `Passer.isHers`): hers and that of whoever goes with her counts against her, that of anybody else doesn’t.

## Spider webs

- **A web goes by the seat of its spider, and a thread by its number.** What is torn is a list of those numbers, in the save, on the wire and in the picture. So nobody changes how a web is planned (`webs/plan.ts` and what it calls) for a seed and a place that somebody may have a save of, without letting go of what is written down of torn ones.
- **Whoever moves a body tells `Snares`** (`webs/Snares.ts`) once a frame where the middle of it is and gets it back where a web lets it be. Whether somebody is held is asked there (`heldBy`), and nobody keeps a mark of his own for it. Whoever takes somebody into his jaws needn’t say so: whoever isn’t told of in a frame is out of the web.
- **How strong and how heavy somebody is to a web** is `Body`, from `antBody` or `animalBody`. No caste, no stage and no kind of animal has a rule of its own.
- **A web tells its spider by jolts and by nothing else** (`Shake`): one for each thing that happens, never one for a frame. Whatever new thing one can do in a web says how hard it shakes, in `jolts` of `data/webs.json`.
- Who helps somebody out of a web is a `Hunt`, as in a fight. Another thing that can hold somebody (a trap in the sand, mud, a pitcher plant) should be one as well: then guardians, calls and orders need nothing new.
- **Whoever hunts with a web goes by one mind** (`hunters/mind/WebMind.ts`), and what differs from one to the next is numbers and `ways` in her row in `data/hunters.json`: which act is the sign before silk, which before the bite, how she goes. She knows of nobody but by her threads, of a player no more than of a fly. The grass spider, who walks on top of her sheet and lives in a tube, has a mind of her own (`FunnelMind.ts`), and goes by the same threads and the same `Lodge`.
- **A web that can be walked on says so itself** (`sheet` in `data/webs.json`, `webs/sheet.ts`): its cloth is handed to the ground as plates (`SolidIndex.sheets`), and from then on it is ground for everybody. Nobody asks a web's pattern to know whether somebody can stand on it; `sheetOf(web)` is null for one that bears nobody. Who is on it, how slow she is there and how hard her steps shake it is `Snare.walks`, `paceOn` and `stepOn`, for ants and animals alike.
- **Whether a web holds somebody is the web's to say, sticky or not**: a loose one tangles by `tangles` in `data/webs.json`, and `Snare.meets` says so like any other holding. Nobody asks a thread for its glue to know whether somebody is held.
- **What a spider does to her own web she tells it** (`Lodge` in `hunters/mind/contract.ts`): `quakes` when she shakes it, `shifts` when she carries a bundle off. And nobody bites or holds one who is a blur (`Moves.isBlurred`): whoever lets a body be touched asks that first, as `Hunters.touch` does.
- What is held goes nowhere by itself: `InWeb.pace` for her, `Walker.free` for hers, `InsectsFrame.held` for the small animals.

## Sound
Joshua, 2026-12-29: “more custom sounds, and SFX for the ants and underground in the nest… similar to a cave sound without water dropping unless raining”, made “using ElevenLabs”.

**Nothing in the game says “play this”.** The game goes its way; `sound/happens.ts` (pure) looks at it and says what is to be heard: a patter while she walks, by her pace and by what is under her feet; her jaws shutting on nothing, on something soft, on a shell; what the host says happened to her; what the ants and animals near her do. So it is the same alone and in a room, and no message is sent for any of it. A new sound is a row in `data/sfx.json`, its takes in `public/audio/sfx`, and a line in `happens.ts` that says when.

| Part | What it does | Where |
|---|---|---|
| The table | Each sound: its name, its takes, how loud its loudest 30 ms are (`loud`, dB under full), how far it carries (`reach`, cm), how much it differs each time | `data/sfx.json`, `sound/sfx.ts` |
| What is heard | Her feet, hop, wings, swimming (`Moves`), her jaws, feelers and call (`jawsOf`), what happened (`ofHappened`), a thing that lands (`landsAs`), everybody else (`Crowd`) | `sound/happens.ts`, pure |
| Her ear | Softer with distance, left or right by the camera, the nearest first, which voice gives way | `sound/ear.ts`, pure |
| The nest | The outside dull through the mouth and gone sooner round a turn, the room’s tone, its echo, a crumb, a scuffle, a drop in rain | `sound/nestSound.ts`, pure |
| The player | Twelve voices, made once. Files are fetched after the first touch; one that isn’t there is silence | `sound/Fx.ts` |
| Her ears in the world | Hands all that the frame, and listens to the host | `sound/Hearing.ts`, from `World.hear` and `World.listen` |

**One call for anybody** (`sound/calls.ts`, pure): `sounds('lesson')` for a sound of her own, and `landed({ what, grams, speed, at, height })` for something that has come to lie: under 3 cm/s it only touches, faster it thuds, louder the faster and lower the heavier. Whoever makes things fall calls it at the moment one comes to rest, and needs to know nothing else.

**The sounds are ElevenLabs’** (text to sound effects). `scripts/sounds.json` says each in words, GitHub makes the takes with Joshua’s key into `sounds/raw` (`scripts/make-sounds.mjs`), and `python3 scripts/sfx.py` cuts them into what the game plays: begun where the sound begins, cleaned of what a phone can’t play, as loud as their row says, the step patters cut into single patters, the loops joined end to beginning. `python3 scripts/sound-check.py <folder>` measures the result and draws every spectrum on one sheet. **Nobody at the desk can listen**: what the numbers can’t tell, Joshua hears in Settings → Sound → Sound test, which has a button for every sound. Only the nest’s echo is worked out by the game (`sound/echo.ts`).

**In a nest no water drips**, for there is none. `island.weather.rainMmHr` is the island’s rain (from the weather service, or made up without one); only while that is over nothing, and only within 25 cm of a mouth, a drop lands now and then (`drips` in `nestAt`). A nest with water of its own would come in at the same place.

Her own choices are Effects, Footsteps and Others nearby (`mine.ts`). With Effects and Ambient sounds both at nothing the game claims no sound at all, and her music goes on.

## Wet and shiny

- **Only for the eye.** How wet a spot is (`ground/wet.ts`, pure) changes nothing anybody stands on, slips on or drinks, so no two phones have to agree on it and the host never hears of it. Whatever comes to depend on wet ground one day (a scent washed away, slower going in mud) asks the host for the rain and not this.
- **One sum for a spot**: `wetAt({ height, over, rain })` says how wet and how dull. `height` is cm over the sea, `over` cm above where the water ends just now (`engine/sea/front.ts`), `rain` what `Wetness` has come to. The shaders have the same sum in GLSL, written out of the same numbers (`dampGlsl`, `filmGlsl`).
- **What a thing does with water is said where it is drawn**, in one `Shines`: how much of a shine water gives it (`takes`), how dull it stays, how much darker it gets, and what it throws back dry (`own`). Dry soil, bark and dead leaves: nothing.
- **Colours belong to whoever made them.** The shine is added light, after the material's own. It never multiplies a colour but to darken what rain has wet.
- **The mirrored sky is one small picture for everybody** (`shineUniforms.uShineSky`), and whoever shines asks it with `skyIn(way, rough)`. Nobody draws the world a second time for a reflection.
- **One switch, live** (`setShine` once a frame from `World.wets`): off is one number, and every shader skips its lines.

## Talking to each other

- **What is said in a room is a line** (`chat/contract.ts`; v3.0.90): a number that goes up, the time of day, who, in the colour the others see, the words, and where it is from: a player, Discord, or the room itself. Whatever else everybody should be told one day is a line of the room’s own (`Host.roomSays`) and no message of its own.
- **The host has the only book of it** (`chat/ChatBook.ts`). It makes the words safe, lets one player say five things in ten seconds, and keeps the last fifty lines for a day, in the room’s save. A phone shows what it was told and nothing else, her own lines too, so everybody has the same in the same order.
- **What comes from outside goes in by `Host.hear`, and what is said here goes out by `HostOptions.onSaid`.** What came in by `hear` never goes out again, or it would go round for ever. Neither knows what is at the other end. The server joins both to Discord (`worker/src/bridge.ts`): what players say goes out through a webhook under their names, who comes and goes in small print (`HostOptions.onRoomSaid`), and what people write in that channel is fetched every three seconds with the bot's token while somebody is in the room. Nobody in Discord can be called from the game.
- **Words are only words.** Whoever shows a name or a line writes it with `textContent`, never as HTML.
- Whom an @ means follows from the words and from who is there (`chat/mentions.ts`), on each phone by itself. What she hasn’t read goes by her character (`Shelf`), and how she likes the chat by her phone (`mine.ts`).
- **A place to write in has letters of 16 px or more**, or an iPhone zooms in on it, and stands over the phone’s keyboard (`overKeys` in `controls/chatRoom.ts`). While somebody writes no key means anything else.
- In a world of one’s own there is none of this, neither in the save nor on the screen.

## Saves

- Add fields, never change what one means. A reader takes anything at all and gives back something whole: what is missing is as in somebody new, what is broken is left out.
- What a newer version wrote and this one doesn’t know is kept as it is where that is cheap (`life/recruited.ts`).
- An older game can’t do that for what is newer than it. What nobody could ever get back is therefore written a second time under a name no older game touches, and put back when the world was written without it since: so far the animals somebody has won over (`dominion.hers`, `app/savedGame.ts`).
- Every system that saves something has a test that reads a save from before it, and one that reads rubbish.

## The wire

- A new message is one more `kind` with a reader that returns null for anything that makes no sense. Lengths and counts have a limit in the reader.
- `PROTOCOL` goes up once with each version that changes a message. Whoever puts the version together does that.
- What a phone asks for is checked by the host with the same pure rule the button was dimmed by.

## Costs

| | For a phone |
|---|---|
| All of the game’s thinking in a frame | 4 ms at the most. One system: about 0.5 |
| Wild animals awake round her | 64 at the most, the nearest, all kinds together (`wildlife/budget.ts`) |
| What they do where nobody is | 1 ms for a square that is new, no more than one of those a frame, nothing for one that is known (`wildlife/clock.ts`) |
| What flies and worms find to eat | under 0.05 ms a frame with 60 awake (64 may be awake since the grass spider came), and plants looked over one sort in one square a frame, under 1 ms (`insects/Meals.ts`, `wildlife/larder.ts`) |
| Two of hers that go along with her, and whom she could feed just now | under 0.1 ms a frame on the test machine (`companions/`, `scene/Feeding.ts`) |
| Of those that fight back, in one frame | 24 with their legs going and 48 drawn at the most, the biggest on the screen first (`frame` in `data/wildlife-ours.json`) |
| The sounds of what happens | under 0.1 ms a frame; others near her are looked at ten times a second, the 14 nearest; 12 voices at once (`sound/Hearing.ts`) |
| Somebody nobody sees | is where it is and thinks in turns. No legs, no questions to the ground, nothing made to draw it with |
| The first question about a place | takes milliseconds, for only then what lies there is made. Ask `GroundDetail.isLaidOut` first, and have it made a piece in a frame |
| Thinking of many | in turns, so many a frame, and slower or not at all the farther off they are |
| A nestmate on her way through a nest | 20 to 32 µs a step on the test machine. Her way: 2 to 5 ms, searched in pieces of 0.1 ms. The net of a nest: 55 to 75 ms, once, in some 500 steps while it is dug (`nest/footways.ts`) |
| Putting a drawn ant on the soil (`net/Others.ts`) | 3 to 5 µs each a frame, only near her |
| Making plants ready ahead of her (`PlantSolids.unfolds`) | one plant a frame within 50 cm: 0.02 to 1.1 ms, a tree up to 2.9 |
| In a frame | no new arrays or objects for each ant or animal if it can be helped |
| All webs that are awake, with everybody who is near them | 0.1 ms, without drawing them. Sixteen ants round three webs took 0.05 on the test machine; a tangle, a wheel and a loose web with their three spiders and fifteen ants 0.03 to 0.06 |
| Looking for a web’s place and building it (`webs/Spinners.ts`) | 1.2 ms in a frame, and only while there is one to be made |
| The sheet of a funnel web as ground (`webs/sheet.ts`) | under 0.01 ms a frame for all that are near; 1.6 ms once to make one, 600 to 800 plates, when its web first comes near |
| Drawing the webs near her | next to nothing while nothing moves in them, up to 1.4 ms while somebody hangs in one. 5,000 to 25,000 triangles each |
| What the sea mirrors (Settings → Water → Reflections; `engine/sea/waterLook.ts`, `Island.drawMirrors`) | **Sky**: a picture of 256 dots painted every sixth frame, and one more picture read for a dot of water: 1 to 3 % of a frame on the test machine, which draws without a graphics chip. **Sky and land**: the island and its plants drawn once more, 480 dots wide, in every second frame: 49,000 to 61,000 triangles and 13 to 37 draws more in those frames, a fifth to two fifths on top of the picture's own, and 3 to 10 % of a frame there. No shader is built for it but the sea's two. Nothing of either while no sea is in sight. A phone's chip is not that machine: Joshua's phone decides |
| A page or a button | nothing is written to the page unless it has changed |

## Tracking, and the shining line

- **One kind of mark for everything** (`map/waypoints.ts`). The pin under the crosshair (`Crosshair.ts`), Track on the card and a waypoint on the map all make one. It follows whatever it is on (`scene/Whereabouts.ts`), and never tells more than this phone may know.
- **The picture** goes by the name of the thing (`map/pictured.ts`). A new species needs a line there and a drawing in `controls/painted.ts`; a test says so if one is missing.
- **In the world** it has a fine ring, a faint beam and a badge (`guide/MarkView.ts`, look `pin`).
- **The shining line** (`scene/Outline.ts`) goes round whom the crosshair is on and round everybody alive who is tracked. They are drawn once more as nothing but a shape, into a small picture at half the sharpness, and its edge is the line. With nobody to go round nothing is drawn. It lies as far off as its body, so what hides that one hides the line. Things that lie about have a rim instead (`ground/MovedView.ts`).

## Night Vision

`scene/nightLook.ts` is what an edge is and how strong (pure), `scene/NightVision.ts` draws it, `NIGHT` in `settings.ts` has the numbers. The world is drawn once into a picture that keeps how far off each dot is. One pass over that makes black with outlines. There is no geometry for it, so it costs the same however much there is to see, and shadows, the sea's mirror, the film finish, shafts and blur are left out meanwhile.

- **An edge goes by distance, not by light**, so it works at midnight and in a nest, and painted grains are no edges. Past the near picture (12 m) it goes by light and dark, as in Joshua's lens.
- **Every kind of thing has its own strength** (`NIGHT.kinds`; sliders on the DEV page). The kind goes by the name of the material, the mesh or a group it is in (`kindOf`). Something new that isn't alive needs a name there, or it counts as an insect. The number travels in the stencil, which needs no new shader.
- **What is to keep its own colour** is marked with `keepsColour` (`scene/ownColour.ts`): rings, trails, quest marks, Antenna Sense. It is drawn afterwards and is still hidden by what stands before it.
- **A hunter that has noticed her** is orange: `userData.hunts` on what it is drawn with, written by the world.
- **A web is a trap**: next to no outline, and none from 1.2 m on. Antenna Sense shows it in its own light.

## After the picture

Whatever is done to a picture once it is drawn (`scene/Shafts.ts`, `scene/Film.ts`, `scene/SpeedBlur.ts`) keeps to five rules.

- **One copy.** It asks `PictureCopy.take()` for the picture and never copies for itself. A frame in which nobody asks copies nothing.
- **Off costs nothing**: no copy, no drawing, no memory kept on the chip. Nor does something that is on and has nothing to show, as the shafts with the sun behind her.
- **Small pictures for soft things.** A glow and the shafts are worked out a quarter as wide and as high and only looked up in the whole picture. Every picture drawn on is wiped first, though all of it is drawn: a phone fetches what was there otherwise.
- **Light is added in one place**, `finished()` in `scene/filmLook.ts`, which the whole picture and the blur's dots both go through. Something new that adds light adds it there, before the curve, so it can never take anything over white.
- **The screen's own things are never in it.** They are HTML over the picture.

The film finish's colours are one formula with its numbers in `FILM` (`settings.ts`): light is what the screen shows times itself; `low = light·(light + 0.78·toe)/(light + toe)·gain` with a toe of 0.045, and over the knee `knee + (1 − knee)·(1 − e^(−(low − knee)/(1 − knee)))`, which never gets to 1. Then every colour is up to 22% farther from its own grey (less in the dark), the dark is cooled and what is bright and not blue is warmed. The glow takes `((light − 0.8)/0.2)²` of a spot's light and nothing under 0.8. Her strength moves toe, gain and knee, so the curve stays a curve at 25% and at 150%.

Shafts: a dot lets light through by `smoothstep(0.2, 0.48, light)`, times `cos(angle to the sun)^31` (half at 12°), and only over the horizon. A dot shows their light by `1 − smoothstep(0.06, 0.26, light)` (what is dark) times `smoothstep(−0.12, 0.02, rise)` (what she doesn't look down on). How much of them there is: `through the weather · risen(−2°..3°) · thinned(30°..65°, to 0.45) · in the picture(to 0.7 half-heights outside)` (`shaftShare`).

Fog is asked for in one place too: `hazed(depth, height over the eye)` in the fog text that `world/haze.ts` hands three. `hazeShare` is the same in plain arithmetic.

What they take, drawn in software at 932 × 430 points on a machine that others were using too, so each is a span over three runs (a phone's chip is another thing, and only "What's slow?" on it says what they take there). At 1x a picture takes 390 to 450 ms, the film finish 16 to 29, the shafts by themselves 16 to 28, both 18 to 20. At 2x a picture takes 860 to 1,450 ms, the film finish 55 to 97, the shafts by themselves 59 to 78, both 64 to 86. That is 4 to 9% of a picture for either, and little more for both, since the copy (under 2 ms) and the whole picture drawn anew are shared. With the sun behind her the shafts take 0.4 ms. Haze takes nothing that can be measured. Marching through the shadow maps instead would first need everything drawn once more to know how far off each dot is: 220 to 350 ms of a picture's 880 to 1,330, a quarter, before the first step of the march.

## Screens

Landscape, 932 × 430 points on Joshua’s iPhone 15 Plus and down to 667 × 375. Brown and amber, as in `controls/controls.css`. Nothing to tap is smaller than about 40 points. Words are short and plain, and a dimmed button says why when it is tapped.

## Testing

- Pure rules by themselves, the host with `tests/game/netRig.ts`, ants on real ground with `guardRig.ts` and `colonyRig.ts`. A nest with its ground: `nestPlace.ts`.
- Whatever changes who wins a fight is run through the simulator in `balance/` before it goes in, with the same seeds as the report.
- Old saves are opened. Two players are tried. The real game is looked at (`scripts/look.mjs`).
