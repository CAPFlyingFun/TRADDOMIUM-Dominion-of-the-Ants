# Build plan: the survival RPG foundation

Draft 3, December 24, 2026. This answers Joshua’s “Next Major Development Phase” and the General Gameplay & Development Plan ([ROADMAP.md](ROADMAP.md)), with his answers to draft 1: a real anthill with a queen comes first, you start as a hatchling in it, and you wake up there when you die.

## In short

- **Milestone 1 is done.** Grab, carry and release has been live since v3.0.30, for all three ants, with several ants on one thing.
- **The first playable version comes in seven updates.** Each one can be tested on the phone before the next goes live.
- **The foundation comes first (v3.0.32), and then the anthill (v3.0.33),** because that is where everyone is born and wakes up. After that, survival, quests and insects are built at the same time by three agents.
- **A lot of it exists already.** The insect minds, the food in the plants and the fresh water are in this repo and tested. They just aren’t connected to the game.
- **The frame rate needs room first.** Living insects would be added to a picture that is already too slow at the starting spot.

## What Joshua decided

1. **When you die** you wake up at your home nest. It costs 10% of the XP you have gathered toward your next level, and never a level or a growth stage.
2. **You start as a hatchling,** inside a real underground anthill with a queen.
3. **Only a Flyer can start a new nest, and only as an adult.** She becomes a queen. Workers and Soldiers crawl and can’t found nests.
4. **Nests come in about three basic layouts** to begin with, built by the game.
5. **Flyers among the AI ants should fly** and keep up with you.

## The approved direction

Joshua and ChatGPT went through the [balance report](../balance/REPORT.md) and its ten decisions on December 28, 2026, and settled this. Each step is a DEV version of its own (or a few), and is tried by Joshua before `main` hears of it.

| Step | What | What was settled |
|---|---|---|
| 1 | The pheromone command wheel | v3.0.76 |
| 2 | Species modifiers and spendable stat points | The four proposed fire ant sets. One place where a stat is worked out. Every ant keeps growth, XP, home, look and earned points, and gets one free reset. The curve stays: each point is worth less than the one before |
| 3 | Repeatable quests and XP | Local and regional quests that come again. Paid by how hard they are, as a share of the next level: small 1–3 %, standard 5–10 %, hard exploring 10–15 %, group hunts 15–20 %, story 20–30 %. Lifetime achievements that count by themselves. Growth and level stay two things. Alone or together both pay, once each, and nothing is easy to farm |
| 4 | Guardians and AI | Two Workers and a Major until Sub-Adult. They stand and move in the way for real. Bites are not simply moved over to them. Nobody can start a fight and hide behind them |
| 5 | Wild levels and dealt stats | Level 1 to 150, the high ones rare. One point for each level over 1, dealt by chance among the stats its species has, with growth rates of each species. It takes the place of the flat 1 % a level and never comes on top of it. No speed. Nobody is rerolled for walking away; only a real respawn is somebody new. World settings for lowest and highest level, how many, how soon again, and how levels are spread |
| 6 | The first animals that fight back | A weak spot for each species and small multipliers by where a bite lands. No lasting injuries. Slowed, wing hurt, venom, bleeding, out of breath and webbed are signs that pass. Place, reach, timing, dodging and breath come before chance |
| 7 | Looking at a creature, and the feelers’ sense | How much she learns goes by how near she is, never by chance. The sense: 25.4 cm round her, up to 20 seconds, fading after 10, then 30 to wait. Green, yellow and red with shapes besides. It never shows exactly where somebody hidden is |
| 8 | Winning over in peace, and owning one | Each species may have its own way. The three sizes are only what counts when it says nothing |
| 9 | Knockouts and torpor | The report’s numbers to begin with. Each species has its own threshold, resistance and recovery. Killing and knocking out are two intentions; helpers knock out along and stop when it is asleep. The rule that protects sleeping players is on trial until it was tried with several |
| 10 | More taming, and companions | Up to level 275: 150 wild, half as much again at the best, 50 earned |
| 11 | Fair fights between players | Earned bonuses count half, never levels, stages or castes themselves. How many fighting companions is a setting of each world. No travelling or leaving out of a fight |
| 12 | Riding | Rider and mount keep numbers of their own, and the rider stays to be seen |

**On trial since v3.0.78:** the Soldier keeps lifting 60 mg, and the Worker is the better one at everyday work: gathering, harvesting, carrying and handing in ([what was tried](../balance/REPORT.md#afterwards-workers-at-everyday-work)).

**Not yet:** no riding, breeding or full companion pages before their step.

### The wildlife

Joshua and ChatGPT finished the workbook “Global Creature Stats v0.3” on December 28, 2026: 64 creatures, how many of each on which land and in which of the 30 regions, what ground they like, how they behave and how they are to be made. It is a reference that will grow. It changes none of the numbers that were approved before.

- **Levels** (v3.0.83): 60 % of all wild animals have a level from 1 to 50, 20 % from 51 to 90, 8 % from 91 to 110, 7 % from 111 to 130 and 5 % from 131 to 150, alike within each, in a region of middling difficulty. One point for each level over 1, and nothing on top of it. Anywhere on the island: how far a nest is doesn’t matter any more. Whatever she can aim at shows its level.
- **Nobody is protected for being new.** Joshua took that back the same evening: animals live and hunt right up to a nest, and a hatchling outside is prey like anybody. What keeps it fair is that dangerous and aggressive are two things: most animals won’t go for a player, but there is always a chance. Nothing comes into a nest or into the tutorial anthill.
- **Regions differ**: half as many of those that hunt in the easy ones and twice as many in the hard ones, and the harder a region, the better the chance of a high level. 1 to 50 are 75, 60 and 45 % in an easy, a middling and a hard one, 51 to 90 15, 20 and 22, 91 to 110 5, 8 and 12, 111 to 130 3, 7 and 11, 131 to 150 2, 5 and 10. The middling one is the approved spread; the other two are a first go.
- **The workbook’s own numbers first** (v0.4, approved the same evening with three sizes corrected: cane spider 17 / 25 / 34 mm, black widow 8 / 10.5 / 13, carpenter bee 21 / 23 / 25). Joshua wants to see the island with them, and how his iPhone takes it, before anything is made fewer or dangerous kinds are limited. A world sets three things, each by itself: how much wildlife, how much of it hunts, and how aggressive it is.
- **Three things are kept apart**: *danger* (0 to 3) is what an animal is capable of hunting or fighting; *aggression* is how likely it is to begin; *hunting behavior* is how it searches, comes near and catches. A black widow stays by her web; a cane spider goes out when it is hungry. Each species has its own hunger and prey it likes, how far it notices, its territory, how far it follows, how it defends itself and when it gets away, and one of five ways of hunting: web, ambush, stalking, pursuit, together.
- **Whether one begins is decided once for a whole encounter,** and never again every second: otherwise nearly everybody would attack in the end. Only after they have lost each other for two minutes is the next time another encounter. The chance is 30 % for a jumping spider and 5 % for a stag beetle when it is neither hungry nor full; from v3.0.85 on it goes up and down with what is so at that moment: how hungry it is and how much it likes this prey, how big and how strong the other one is against it, who is with either of them (guardians count), whether somebody has come into its territory, how much health and breath it has left, and whether the chase is worth it.
- **Every species has a prey table of its own** (v3.0.85). No insect is as good as any other: what each likes, takes when it is hungry, and never touches.
- **They hunt each other**, whether a player is near or not. The island doesn’t turn round the player.
- **Who lives where** (v3.0.84): by land, region and ground, with borders that blend into each other. What they do near her, and what a place nobody is at is like when somebody comes, is v3.0.85.
- **New animals come a few at a time**, each tried in the battle simulator first: made by code like the spider, with Joshua’s own Meshy spiders from Anthill Airways as the look to match. The ants stay as they are until something better is there. Spiders that catch in webs need webs first, and wild colonies nests of their own.
- **Fantasy stays**, and is told apart from what the animal is in nature.

**Who hunts fire ants.** What Joshua and ChatGPT found out about it on December 28, for the prey tables and for later animals:

| Animal | What it does | When |
|---|---|---|
| Black widow | One of the best at it: in a study in Texas three of four animals in her webs were fire ants. She stays by her web | Among the first new animals, once there are webs |
| Orb weavers | Catch ants in their webs, and queens on their wedding flight | With the webs |
| Dragonflies | Hunt winged ants in the air | Later: the first danger for a Flyer up there |
| Rival ants | Go for an ant by herself, and for a young queen who has just begun a nest | With wild colonies |
| Antlions | Dig a funnel in sandy ground and wait at the bottom of it. The ground can already be changed while the game runs, so this would be a danger of the place more than a fight: the sand slides, and whoever gets out in time wasn’t caught | Later |
| Lynx spiders | Hunt on plants, without a web | Later |
| Phorid flies | Tiny flies that lay their eggs in fire ants, who keep their heads down when one is about | Later |

**Webs** (Joshua and ChatGPT, December 28; right after the creature card, together with the black widow, then the orb weaver). They come before the spiders who live in them, and are part of the place more than a fight:

- *Made by code*, out of where it is and a seed, so that every phone has the same web and no two are alike. A web hangs on stems, twigs, stones and roots that are really there. Four patterns: a wheel with spokes and a spiral (orb weavers), a tangle in all directions near the ground (black widow), loose threads in sheltered corners (cellar spider), and later a sheet that leads into a funnel. At its real size a garden spider’s wheel is about half a metre across, a hundred ants wide.
- *One shape for a whole web*, and no thread is reckoned by itself. Threads thinner than a dot of the screen get fainter instead of flickering. They catch the sun, have drops on them in the morning and after rain, and fade out with distance. Torn ones hang down.
- *Getting caught*: the more threads touch her, the slower she is. Struggling takes stamina and shakes the web, and by the shaking the spider knows. She gets out by pulling, by biting threads through, or with help; the bigger and stronger, the easier, and big insects tear right through.
- *The black widow’s way*: threads straight down to the ground with glue only at their lowest end. An ant who walks into one tears it off the ground, and it pulls her up.
- *Numbers for each kind of web*: how sticky, how strong a thread, how far it gives, how far off she feels it shake, how soon she mends it. How much of it is left needs no number: that is which threads are torn.
- *For everybody*, not for players alone: flies and winged ants hang in them, a spider can be watched eating, a friend can be got out, and food stolen while she is away. Antenna Sense feels a web shake. Silk to collect comes with crafting.

## The anthill

**Crawling in for real is the plan.** Walking already works on walls, ceilings and undersides, so a tunnel is nothing new for an ant. The nest is one solid shape with rooms and tunnels cut out of it, and the same shape is what you see, what you walk on and what stops the camera.

| Part | How |
|---|---|
| Outside | A mound of soil you can climb, with a way in. Pebbles and plants make room for it. |
| Inside | Tunnels about 4 cm wide, so the camera fits behind you, a food store, a nursery with larvae, and the queen’s chamber |
| Three layouts | One shaft with rooms off it, a tree of tunnels, and a ring. For now Settings → World picks one, to try all three. Later each nest’s place decides, so every phone has the same. |
| Speed | Once the way out is around a corner, the island, the sea and the plants aren’t drawn |
| Leaving | Near the exit the game says how many players are close outside, as in Path of Titans |
| Models | Thronemound has a queen without wings and a larva |

**If crawling in gives trouble on the phone,** the same rooms go behind a door as in Path of Titans: press to enter, and near the end of the tunnel it asks whether to leave or stay. Nothing of the inside would have to be built again.

## What we can reuse

| Part | What is there | Where |
|---|---|---|
| Carrying | Finished, and two players agree on who has what | This game |
| Insect minds | Earthworm, aphid, fly, worker and queen: wander, feed, rest, flee, get away from floods | This game, from Micro Battle, where they grew out of Thronemound's. Aphids, worms and flies live round her with them since v3.0.41. |
| Fighting insects | What Thronemound's insect mind has besides: neutral and aggressive ones, chasing, hunting smaller ones when hungry, giving up far from home. A beetle and a ladybug with numbers and no models yet | Thronemound (`creatureBrain.ts`, `creatureKinds.ts`) |
| Where insects live | How many of each on each kind of land, the same on every phone | This game, used since v3.0.41 |
| Food and water | Nectar in flowers, seeds on grass, sap on trees, aphid plants, edges of fresh water | This game, not connected |
| Saving | The host can save and restore a whole room | This game. Playing alone uses it since v3.0.32. |
| Health, energy, water | The sums for using them up and getting them back | Thronemound |
| Bite and sting | Grip first, then sting, with venom that runs out | Thronemound |
| Scent trails | Food, home and alarm trails that run out | Thronemound |
| Quests | A fixed line of starter quests, then random ones for ever, saved | Anthill Airways |
| Queen and brood | A queen without wings and a larva | Thronemound |
| Spiders | Models of a wolf spider and a jumping spider | Anthill Airways |

Those repos are only read from. Nothing in them changes.

## Frame rate first

At 30 FPS a frame may take 33 ms. These are the two v3.0.31 recordings (Flyer, three helpers, 2x sharpness):

| Where | Blur and depth on | Blur and depth off |
|---|---|---|
| Standing at the starting spot | 76 ms | 70 ms |
| Flying at 5 to 30 cm | 51 ms | 34 ms |
| Flying at 30 cm to 2 m | 41 ms | 30 ms |
| Flying higher | 38 ms | 32 ms |

**It is not the motion blur.** That was the guess in draft 1, and the second recording shows that it is wrong: the starting spot is as slow without it. The flights weren’t the same, so the other rows can’t be compared closely. Two things do show:

- **Close to the ground is slow.** Under 5 cm a frame took 58 ms, and above 30 cm about 31, though the triangles only drop by a fifth.
- **The phone changes speed by itself.** In mid-air it went from 34 to 17 ms from one moment to the next, with nothing changed. In the recordings of December 24 it keeps its full speed for some 8 to 17 seconds of drawing without a rest, then goes at less than half of it, from one frame to the next, and never did so while it held 60 in the nest. That looks like a limit on power. What exactly sets it off isn’t known. A second of drawing next to nothing brings the full speed back.
- **The colors of the close ground are what’s slow.** Standing still, with the phone slow, a picture took 77 ms and 30 with that ground in one plain color. Pebbles took about 1, plants and the rest of the island 7 to 8 each. “What’s slow in the ground?” (Settings → DEV) finds out which piece of it. On December 24 it said, of 80 ms: grain 21, pictures and bumps 17, cutting out the nest and the rim 10, small triangles 12, light on the bumps 8, blending the sorts 7, shadows 5. How far the distances reach made no difference. With the nest cut out only where it is and bigger triangles, walking went from about 77 ms to 59 at the phone’s slow speed. Joshua tried the two DEV switches and it was worse, so both stay as they were.

So v3.0.32 has a test in DEV, “What’s slow?”, that leaves out one part of the picture at a time and times each on the phone. It found that the close ground takes most of the picture: about 47 of 74 ms while the phone runs slow. That is made cheaper next (v3.0.34), without lowering textures or depth maps. Then insects get a fixed share of each frame. First guess: the 12 nearest think and walk fully, up to 40 are drawn, and the rest are only numbers. The stress test sets the real limits.

## The shared rules

These are built first, because five agents without them would build five versions of the same thing.

1. **One name for everything.** Every pebble already has a name that is the same on every phone. Insects, food, places and allies get names the same way, so only changes ever need to be sent or saved.
2. **One life record.** A player, a wild insect and an ally all have the same record: species, stage, level, XP, points, health, stamina, food, water and owner. That is what makes taming and switching ants possible later without a rebuild.
3. **Phones ask, the host decides, everyone hears what happened.** “I want to eat this” goes to the host. “She ate it” comes back. Quests, XP and the screen all listen to those messages, and never reach into each other.
4. **Numbers live in plain data files.** Species, foods, quests and levels are JSON, so they can be tuned without code and read by a Godot version later.
5. **Saves carry a version number,** so an update never breaks an older save.

**Who decides what:**

| What | Who decides |
|---|---|
| Where an ant is | Her own phone, checked by the host (as today) |
| Who holds what | The host (as today) |
| Health, food, water, XP, levels, quests, what has been eaten | The host |
| What a wild insect does next | The phone nearest to it, checked by the host |
| How finely anything is drawn | Each phone for itself. It never changes the game. |

Why the nearest phone thinks for the insects: the host doesn’t know the shape of the ground, and thinking for hundreds of insects would use up Cloudflare’s free plan. Playing alone, the nearest phone is always yours.

## Build order

| Update | What you get | Built by |
|---|---|---|
| **v3.0.32 Foundation** | The world remembers: you come back where you left, and what you moved is still there. “What’s slow?” in DEV. The shared rules underneath. | One agent |
| **v3.0.33 Anthill** | A real nest near the start with a queen and brood. Crawl in and out. You begin there and come back there. | Agents 4 and 3 |
| **v3.0.34 Faster ground** | The ground close to you, and the nest’s walls, cost less and look the same. Graphics gets Advanced Detail: how far textures and material effects reach, each with its own multiplier, 100% to begin with, which is as before. The original stays in DEV to compare. The sea stays hidden while you’re in the nest. What the phone has to get ready for the outside is done on the loading screen, not as you land. Deep in the nest the ground outside rests. The ground is cut out only where the nest is, and its triangles are bigger where you can’t see it. On foot the ground around you is painted once and then only looked at; DEV has the way it was before to compare. DEV gets two switches to compare, Graphics power and Edge smoothing. The recording also says which way you’re going and where the joystick is. | One agent |
| **v3.0.35 Tilt and landing** | Tilt the phone to fly: left and right turn, away dives, toward you climbs. Off until you turn it on. The painted ground is there sooner after a landing. | One agent |
| **v3.0.36 Automatic settings** | Pick the frame rate you want and lock what you care about. The game tries the rest on your phone and shows what it found, and you keep it or put it back. | One agent |
| **v3.0.37 Tilt, tuned** | Left and right and up and down each with a sensitivity of its own, quicker climbs and dives, and in tilt flight the joystick is a throttle. | One agent |
| **v3.0.38 Hatchling** | You hatch small, all of you, at 55% of your size, and get bigger as you grow through five stages, with the sizes of the plan for v0.5. Health, food and water, and a second stomach to carry some along in. Honeydew in the nest, nectar, sap and dew outside. Dying and waking up at home. XP and levels. DEV has Hatch anew and faster growing to try it. | Agent 2 |
| **v3.0.39 The queen in sight** | A new life begins right before the queen, and she stays in the picture when you turn small beside her | Agent 1 |
| **v3.0.40 Her numbers** | Health, food, water and stamina in points, by kind and stage, as in Path of Titans. Rest and Sleep: stamina comes back 3 and 5 times as fast. Young ones turn tighter and are sooner fresh again. | Agent 2 |
| **v3.0.41 Living insects** | A few aphids, earthworms and flies round you wherever you are, thinking for themselves. Flies take off when you rush at them, worms come up now and then by day and all of them at night, and you can climb over a worm or an aphid. In a world of your own to begin with. | Agent 3 |
| **v3.0.42 A real worm** | The earthworm is drawn by the game: smooth, wet, with rings, and it crawls by squeezing along. Ants and flies stand on the ground right after landing or waking up, not in it. | Agent 3 |
| **v3.0.43 Over and around** | The worm crawls over leaves, twigs and small pebbles and around what is higher, and nothing pokes through it any more. | Agent 3 |
| **v3.0.44 Five fixes** | What Joshua met in v3.0.43: a worm that hung in the air, a queen that wasn't there, five seconds of standing still after a change of settings, walking on the underside of water, and looking through the ground at the nest's mouth. | Agent 3 |
| **v3.0.45 Quests** | The first four quests with the Queen's words, a tracker and a journal, a food store in the nest to fill, and counters for a lifetime: drinks, meals, distance on foot and in the air, time played | Five side by side, see below |
| **v3.0.46 Regions and nests** | Whoever begins a new life chooses one of the 30 regions and one of its nests. Up to five nests in each, every one with its own queen, store and landmark. Everybody who plays already stays where she lives. | |
| **v3.0.47 Travel** | From a pheromone beacon or from home to any beacon she knows, and how many players are in each region | |
| **v3.0.48 Showing the way** | The nearest water, food or seed gets a mark in the world and on the compass, with how far it is, in a colour for each | |
| **v3.0.49 Trails and tutorial** | Trails of scent to what a quest asks for, along the tunnels too, a pointer at the top of what is climbed and a ring at its foot, pictures on the compass, and the first lessons: look, walk, food and water, the second stomach, carry, climb, rest, sleep, fly | Joshua, December 26. More lessons come with what they teach |
| **v3.0.50 First fight, calmer beginning** | She bites, and the earthworm can be fought: it whips about, flops and gets away underground, and leaves a tunnel she can follow. She can call nestmates to help. The tutorial is part of the first quests, one quest and one trail at a time | In a world of one's own first |
| **v3.0.51 Menu, maps and screen** | The new main menu with character slots (ChatGPT's Menu Shell v1), the minimap and maps of v0 with discovery, a compact compass, three performance displays, automatic graphics in and out of the nest | Joshua, December 26. Several agents side by side |
| **v3.0.52 The living colony** | Eight workers and four soldiers who live in the nest, go about their own business and come when she calls; a worm that digs no wider than it is, that can be eaten up, cut up and carried home, and that she can grip | Joshua, December 26. |
| **v3.0.53 The tutorial anthill** | Everybody hatches in a closed nest of its own and learns everything there, one thing at a time, then goes out into the world as a Juvenile, at the nest she picked. What was taught outside becomes the first quests of the world. Old ants skip it | Joshua, December 26 (`school/`) |
| **v3.0.54 Breath, guardians and jaws** | Stamina goes by the share of her top speed she really goes at, and cruise control saves it. Two workers and a soldier go with her from Juvenile to Sub-Adult. Gripping and biting are two buttons, on a registry of abilities | Joshua, December 26 |
| **v3.0.55 Guardians keep up** | They climb over leaves, sticks and stones beside her instead of falling behind | |
| **v3.0.56 Sounds of the island** | Ambient sounds by terrain, by night and underground, from his other games. They play with the phone on silent and find their way when earphones come and go | Joshua, December 26 |
| **v3.0.57 Abilities in slots, and a new HUD** | His hotbar: five slots on a phone and ten on a computer, pages for combat, survival and colony, fewer buttons under the right thumb, keys that can be chosen | Joshua and ChatGPT, December 26 |
| **v3.0.58 One button, calm ants, straight ways** | One big button for whatever is before her, with her target marked; nestmates and guardians at the five paces; trails and their ways straight and round obstacles the shortest way; Balanced Mobile as a candidate preset | Joshua, December 27 |
| **v3.0.59 Settings before you start** | The main menu's Settings are the game's own, page for page, with Edit controls and the numbers of each of her worlds | Joshua, December 27 |
| **v3.0.60 Start upright, real height, updates** | A loading screen from the first moment that takes a phone held either way and asks for it to be turned when all is ready (as Galaxy Defenders), the screen's real height on iPhones (as TOTL), and a message with a button when a newer version comes out | Joshua, December 27 |
| **v3.0.61 True loading numbers** | On the loading screens: the version, how far it is, about how long is left, how much has come in and how fast (as PocketForge and TOTL) | Joshua, December 27 |
| **v3.0.62 Bare ground, and eating what was handed in** | Ways of nestmates and her own trails keep to the ground and go round what lies there, big things above all; no circling on the edge of food; in the store she can eat at the seeds and at pieces that were handed in, and fill her reserve stomach there | Joshua, December 27 |
| **v3.0.63 One loading screen** | Going into the island shows the title's picture, the name, the bar and the numbers with the phone on its side too, where it was a bar on black | Joshua, December 27 |
| **v3.0.64 Feet on the ground** | No ant hangs in the air at the nest's opening and no aphid beside its stem; stems of flowers and bushes are solid and closed at the top; the helper ants keep loosely behind the player | Joshua, December 27 |
| **v3.0.65 See her grow** | A growth bar in five parts, a card at each new stage with what it brings, small and pale at first and then bigger and darker, health that jumps with each stage, and a HUD design with the bars at the bottom, after Path of Titans | Joshua, December 27 |
| **v3.0.66 Bars at the bottom** | The new design is the Standard, for the right and the left hand; the old one can be picked, and every layout that was changed or saved looks as before | Joshua, December 27 |
| **v3.0.67 Edit controls, and the stick** | What the editor shows is what the game shows, pieces may lie on one another, a grid to snap to, Joshua's own layout as the Standard, and a joystick that is fixed or floating | Joshua, December 27 |
| **v3.0.68 A map without squares** | On iPhones the squares of the map showed each other’s ground; now each shows its own. Twice as sharp, trees and crowns instead of blocks, the same colours from one zoom to the next, a smooth coast, squares that come in gently, nothing else drawn behind the big map, and her arrow in the middle of the tree or stone she is on | Joshua, December 27 |
| **v3.0.69 The live ant on the maps** | She herself from above, moving as she does, with a cone for where the camera looks; or an arrow for either. North up or track up for each map. A tracked place is on the compass too, as the same pin with the same picture | Joshua, December 28 |
| **v3.0.70 Slower legs on the maps** | The ant on the maps is 30 % smaller, and her legs and wings go slower there, by how far out the map is: a quarter on the small one | Joshua, December 28 |
| **v3.0.71 Ant arrows** | On the maps she is an arrow again, in her own colours and marks: one for each kind of ant, with wings for the Flyer that open in the air, pale while she is young. The cone for the camera stays | Joshua, December 28 |
| **v3.0.72 Four species** | The four colours become four real fire ants. Making an ant is group, species and caste, each by itself. One list of species with a modifier for every number, all of them 1 until the stat sheet has been gone through together. Old ants keep everything | Joshua, December 28 |
| **v3.0.73 The colony gathers** | Nestmates see what lies near the nest and mark it for each other: a dead worm, seeds, honeydew, water. They come back until nothing is left, whether anybody looks or not. The workers who go with a young ant gather too while she needs no help, and come at once when she calls. A pool of water in every food store | Joshua, December 28 |
| **v3.0.74 Tidying the store** | Food that was handed in can be picked up again and laid down somewhere better. It stays the nest’s and counts once | Joshua, December 28 |
| **v3.0.75 The balance study** | Nothing in the game changes. All four stat sheets side by side, a battle simulator that works them out a thousand times each, and one report to decide by | Joshua, December 28 |
| **v3.0.76 The command wheel** | A crosshair that shows what she looks at, and a ring of round buttons: who is meant, and what they are to do. Follow, stay, move there, attack, gather, regroup, resume, and four modes that last. Help stays the colony’s emergency call | Joshua, December 28 |
| **v3.0.77 Species and points** | Step 2 of the approved direction: the four fire ants differ, and the points she has earned can be spent. One free reset for everybody | Joshua and ChatGPT, December 28 |
| **v3.0.78 Workers at everyday work** | A load slows a Worker half as much, and she gets a quarter more out of what she cuts and gathers. The Soldier keeps her 60 mg. An experiment | Joshua and ChatGPT, December 28 |
| **v3.0.79 Quests that come again** | Step 3: a board for her nest and one for the region she is in, with new quests every half hour, paid by how hard they are as a share of the next level, and lifetime achievements in groups | Joshua and ChatGPT, December 28 |
| **v3.0.80 What she looks at** | A crosshair of her own: five styles, colour, size, opacity, thickness and outline, with a preview. The one thing near her that she could use has a soft ring and its name and weight, brighter when she can reach it. The crosshair takes the colour of what it is on. One targeting for her bite, her jaws, her signals and what is to come. Release is on the small button while she hangs on | Joshua, December 28 |
| **v3.0.81 Wild levels** | Step 5: every wild animal is somebody, with a level from 1 to 150 and points of its own that stay. Near a nest they are low, and the higher the farther away. Somebody new comes 15 minutes after one was brought down, and only then. The world’s settings say how high, how many and how soon. Worms for now, since nothing else can be fought yet | Joshua and ChatGPT, December 28 |
| **v3.0.82 Guardians in the way** | Step 4: guardians are calmer. They keep up with her at a rush, step aside for her in a tunnel and don’t stand in each other, Regroup gets done for the Major as well, and whoever stands between the camera and her is seen through. They stand between her and whoever is after her, and he can’t walk through them; whoever begins a fight with a player has nobody’s help in it. Nothing in the game attacks anybody yet, so that is seen with v3.0.83 | Joshua and ChatGPT, December 28 |
| **v3.0.83 The first animals that fight back** | Step 6: the jumping spider and the stag beetle. They give a sign before they strike, can be dodged, and each has one weak spot. Venom, a hurt wing, being thrown. A warning for what comes from outside the picture. The wild levels as in the workbook, anywhere on the island, and for aphids and flies too. How much wildlife, how much of it hunts and how aggressive it is are three settings | Joshua and ChatGPT, December 28 |
| **v3.0.84 Who lives where** | How many of each animal live on which land and in which region is the workbook’s own now, for all five there are: borders of regions go over into each other, whoever is choosy lives on ground it likes, and the nearest 60 round her are awake. Settings → DEV says who lives where she stands, and a test on the phone says how many animals it holds against what the workbook asks for | Joshua and ChatGPT, December 28 |
| **v3.0.85 A life of their own** | Wild animals live whether anybody looks or not. Spiders and beetles get hungry by the world’s clock. A hungry spider goes looking for food and takes what is worth most to her, flies before anything and ants seldom: she stalks it, leaps, carries it aside and eats it. A beetle goes to sap and rotting leaves by night. How each kind lives is a row of its own: hunger, prey, territory, how it defends itself, how it hunts. A player is one ant among many. Flies and aphids notice who hunts them, animals wound each other, and a nest’s soldiers go for whoever has struck one of hers. Where nobody is, a clockwork says who was eaten, who is hungry and what each of them is at, the same on every phone, so whoever comes finds them in the middle of it. Settings → DEV → Life: “Show what animals are at” puts a line over each animal near her. Two more ways of hunting, running prey down and lying in wait, are ready for the wolf and the cane spider | Joshua and ChatGPT, December 28 |
| **v3.0.86 Looking closely** | Step 7. A tap on the words under the crosshair opens a card of whom she looks at: from afar what it is, its level and about how big; with her feelers on it all there is to know. The Antenna Sense is an ability: her head goes down, and for twenty seconds she feels and smells who and what is near, also under the ground and behind things, food, water and the way home | Joshua and ChatGPT, December 28 |
| **v3.0.87 Three more that fight back** | The wolf spider runs you down at night, the cane spider sits still and is on you in a dart, and the ant-mimic looks like one of yours and only defends herself. As strong as the workbook has them: a fight for one who dodges well, for two or three, and for three or more, tried in the battle simulator first. Flies near her look for real food: flowers, sap, dead leaves, and first of all whatever lies there dead. Worms come to dead leaves by night | Joshua and ChatGPT, December 28 |
| **v3.0.88 Webs, and the black widow** | Webs hang on what is really there, each made out of its place and a seed, so nobody sees another one than anybody else. The black widow lives in a tangle among the rocks and has threads down to the ground with glue at their end: whoever walks into one is pulled up. She feels it when somebody struggles, comes, throws silk and bites. Holding the button pulls one free, biting is quieter, and whoever goes with her helps. Flies and other ants are caught as well, and what the spider has put by can be stolen. The Antenna Sense feels a web in the dark. Only her web stands out there so far; the wheel comes with the orb weaver | Joshua and ChatGPT, December 28 |
| **v3.0.89 Private rooms on the DEV page** | The DEV page knows the test server (`dominion-relay-dev`), so a private room can be opened and joined there without a special link. GitHub puts that server up from `claude-work`, sends hidden players into a room and writes down how it went, and asks Discord what Dominion Bot can do. The live page has no server yet: rooms stay closed there. | Joshua and the hidden players see each other walk in one room. |
| **v3.0.90 Won over in peace** | Step 8: whoever comes up slowly to an aphid, a housefly, a stag beetle or a jumping spider can stroke it with her feelers, or feed it what it likes: a drop out of her crop, meat, a rotten leaf. One button that changes: the big one says Feed or Stroke, and her bite goes to the small one beside it. It trusts her more with every good meal, which stands under the crosshair and on its card. Only mistakes cost, and whom nobody sees to forgets. When it trusts her it is hers, for good: it gets a name, and up to half its level on top by how well it went. It comes along or stays, and listens to the command wheel. A beetle and a spider fight for her, a fly warns her early, and an aphid is carried and gives honeydew. None is ever lost: without any health it lies there, and is back in its nest after five minutes. Two come along at once and one of them fights, and both are settings of the world. A page with all that are hers comes later. Sounds for what ants do and for the nest, made with ElevenLabs (Joshua, December 29) | Joshua and ChatGPT, December 28 |
| **v3.0.90 Talking to each other** | A chat for everybody in a room. A round button at the top left counts what she hasn’t read. It opens a see-through panel at the left with who said what and when, and she can walk on with it open. On a phone the line she writes stands right over the keyboard, on a computer Enter opens it and sends. Whoever comes later reads the last fifty lines, and the room says who joined, left or died. @ and a name, or @all, is for somebody and stands out. A page of its own in the settings: the button, time stamps (on), small messages at the top (off, only when she is mentioned, or every one), and who comes and goes. In Edit controls the button is a piece like the others, and nothing else has moved for it. The test server passes it on to Discord's world chat and reads what is written there back into the game | Joshua, December 29 |
| **v3.0.90 What Joshua noticed when starting out** | A new player begins at Scout, and the tutorial anthill teaches the five speeds and resting. Without the tutorial the first drink and meal are in her own nest. Her plate says how much she can carry, and the crosshair how many ants something heavy needs. One mark follows whatever it was set on. Other players have names over them. A lesson comes forward when she comes near what it is about | Joshua, December 29 |
| **v3.0.90 More spiders in their webs** | The orb weaver sits head down at the hub of her wheel, between stems, by day and by night. What flies into it she feels: she rocks, runs down a spoke, wraps it, gets up on her hind legs and bites, and carries it to the hub. Whoever keeps out of her wheel has nothing to fear. Frightened she shakes the whole wheel until she is a blur, and lets herself down on a thread when that is no good. The cellar spider hangs in loose threads under overhangs and between rocks, by night. Nothing of her web is sticky, but whoever goes on among its threads gets a leg into a loop. Then she whirls, throws silk from a way off with her long hind legs, and comes for a small bite only when somebody is wound up. Whoever comes too near makes her whirl until she is a blur. For both: card, name under the crosshair, slider and “Bring one near” as for the black widow, and what they have put by can be stolen. Dew hangs in the webs about twice as often. The grass spider at her funnel comes in a later version: her proposed numbers stand in docs/WEBS.md | Joshua, December 29: all of it in one version |
| **v3.0.90 What one hears** | 45 sounds made with ElevenLabs on GitHub (`scripts/make-sounds.mjs`, the list in `scripts/sounds.json`, the raw takes in `sounds/raw`), cut and levelled by `scripts/sfx.py` into 119 small files. Steps by the ground under her, jaws, drinking, carrying, things landing by their weight, wings, the animals. In a nest: a quiet room tone with an echo, the outside muffled, crumbs and scuffles, and drips only while it rains and near a mouth. Settings → Sound has its own levels and a test. | Joshua, December 29 |
| **v3.0.91 The sounds behind the loading bar** | The files of every sound are fetched while the loading bar is up (`src/game/sound/fetched.ts`), a few at a time, along with the island, and the bar's last stretch, "Listening for your colony", waits for them, twelve seconds at the most. Until now they came after her first touch, and a new player's first step or bite could be silent. Whoever has Effects at nothing fetches none. The beds of a place (sea, forest, night) still come when she is there | Joshua, December 29 |
| **v3.0.92 A film finish, sun shafts and haze** | Two switches at the end of Settings → Graphics, both off until Joshua has tried them on his phone. Film finish, with a strength: deeper darks, richer colours, a soft glow on what is really bright, a little darker toward the corners. Sun shafts: with the sun in the picture its light falls between leaves and blades, and what is far fades into the sky's colour. Both show in "What's slow?" | Joshua, December 29, from a guide he sent |
| **v3.0.93 A sea that mirrors, and what is wet and shiny** | The sea mirrors the sky that stands over it, bent by its ripples, and if asked the hills and the shore as well (Settings → Water, Reflections: Off, Sky, Sky and land). The colours, the waves and every distance are as Joshua set them. Wet and shiny (Settings → Graphics): the ground is darker and smoother along the sea and in the rain, and shells, dew and wet stones show the sun and a little of the sky | Joshua, December 29: "our ocean doesn't look as good as this water with reflections" |
| **v3.0.94 Everything a beginner needs** | Ten more lessons, each something she does: asking for help with what is too heavy, two orders on the wheel, a mark on the map and tracking somebody, Antenna Sense, spending a point, what dying costs, getting away from a hunter, winning an animal over, travelling, and looking at a web before she is in it. They come when she meets the thing. Whoever is past the tutorial gets them where they are due | Joshua, December 29: "All of them for a beginner" |
| **v3.0.94 The grass spider** | She waits in the mouth of a funnel at the side of a sheet of silk that bears whoever walks on it and isn't sticky. She feels each step, drums as a warning, rushes out, bites and drags what she caught to her funnel. Off her sheet she does little harm | Joshua, December 29 |
| **v3.0.95 The tutorial played from end to end** | A beginner's play-through with real touches, from the first second to leaving the anthill, found what was hard and it is mended: the seeds can be picked up by a hatchling (Grab lights at once, and a tap takes the seed even if she has run over it), First Bites says what to do until all five are done, a hop right over the raised soil counts, and the Queen makes way for the wheel | Joshua, December 29: "play test as a new beginner" |
| **v3.0.96 The game never stands still for good** | An ant told to stay or go somewhere at the mouth of a nest, or on a stone, could be there and not near it at once, and the phone never got to the next moment. And a name over another player could be put to the same place again for good. Both are mended | Joshua, December 29 |
| **v3.0.97 Night Vision** | View opens a small menu: Her eyes, and Night Vision. Black, with thin neon outlines after Joshua's Neon Borders lens, strong near her and faint far off. Each kind of thing has its own strength (insects 100 %, ground 25 %, webs 12 %), with sliders on the DEV page. A web hardly shows until Antenna Sense lights it up. Color, intensity, thickness and coming on by itself at night are on the Graphics page | Joshua, December 29 |
| **v3.0.98 Who left, and what's slow** | Discord and the chat say so when the last player in a room has gone, also when the app was just closed: the room stays awake until her place is free. "What's slow?" gets its parts ready one to a picture and starts the first time | Joshua, December 30 |
| **v3.0.99 Track anything** | A pin beside the words under the crosshair tracks whoever or whatever that is: ants, players, animals, pebbles, twigs, food. Each has a picture of its own on the compass, the maps and in the world. Whoever is looked at or tracked has a shining line round it, as in ARK, and a ring on the ground. Night Vision: it spreads from her when it comes on, hunters that have noticed her are orange, the horizon is calmer, water glints | Joshua, December 30 |
| **v3.0.100 Knockout taming** | Sting puts torpor on an animal and hardly hurts it. Asleep it can be fed: with meat from her jaws, from her reserve stomach, or by Workers told to gather for it. Seven spiders are won over like that. Taming, effectiveness, torpor and health are four things of their own; the levels it gets go by effectiveness, at most half its wild level. Knock Out on the command wheel: helpers stop the moment it sleeps and stand guard. Three displays: in a fight, with Antenna Sense, and asleep. Five settings on the DEV page. Kept in the save | Joshua, December 30 |
| **v3.0.101 Inventories** | Collect beside Carry: pebbles, twigs, seeds and pieces of meat go into an inventory. Its size is a stat of its own, twice what she lifts to begin with (Worker 40 / 80 mg, Soldier 60 / 120), and points in either do nothing for the other. Both weights together slow and tire her. What is bulky is only carried, but food is never bulky. An inventory page with whoever is beside her on the right: an animal of hers, one that sleeps, a nestmate, or the store of the nest. Animals of hers have inventories, eat out of them, and their levels are points that their player spends; they learn when she does. A bell when food or water is low and the nearest is far. Settings: levels an animal can gain, and its share of XP | Joshua, December 30 |
| **v3.0.102 Companions grow your way** | An animal that was won over asks: Customize or Auto-allocate, by what its species is good at (`tame/spread.ts`; balanced, combat, tank, scout and transport are ready behind it). One from before v3.0.101 gives back what chance dealt it, once and for free. Two lessons in the tutorial anthill: collecting seeds and storing them, and what she collects there goes out into the world with her. Creatures have Carrying beside Inventory, both out of the spreadsheet and played out first (`balance/studies/load.ts`); their load slows and tires them. Settings → World has a part of its own for taming, companions and loads | Joshua, December 30 |
| **v3.0.103 Wild animals in rooms** | The same wild animals for everybody in a room. One phone near an animal thinks for it, all others see it, and the host alone decides who is hurt, what dies, who earns what, how deep it sleeps and whose it becomes. Several can sting and feed one sleeper: it belongs to whoever put it to sleep, or, if she has left, to who has fed it most. Companions, their inventories and points are seen, saved and there again. Webs, spiders’ prey and worms are shared as well (`wild/Herd.ts`, `net/BeastLine.ts`; `scripts/two-hunters.mjs` plays it with two browsers) | Joshua, December 30 |
| **v3.0.104 The same for everybody in a room** | Flies and aphids are the same ones in the same place for all. Thrown silk, silk round somebody, prey in an animal’s jaws and the thread a spider hangs on are seen by all. Several can be in one web: each sees the others held, pulls and bites add up, one can free another, and its spider stays on one phone. Whoever comes in later or again finds it all as it is. Found on the way and mended: hanging in a web online one was moved back again and again; with two in a web its spider never came; torn threads of one were whole again when another tore some; and a Soldier who tripped over a widow’s thread lost her breath for good (`insects/SharedSmall.ts`, `webs/SharedWebs.ts`, `net/webWords.ts`) | Joshua, December 30 |
| **v3.0.105 How to Tame** | After Joshua’s hour of play. A spider that is knocked out in her web stays in it, limp, until she wakes up, on every kind of web, and none that lives beside a trunk or a stone is ever in it with her body (`hunters/mind/Beside.ts`). One that falls comes down on the ground: beside a trunk she used to lie down in the air and sink from there. Legs of ants, flies and big animals move from twice as far off, and a slow phone no longer brings that nearer. A lesson out in the world, How to Tame: see what it eats, bring that, sting it, feed it, keep it asleep, with a trail to a spider she can manage and back to the one that sleeps (`knock/Pupils.ts`) | Joshua, December 31 |
| **v3.0.106 Main menu and map selection** | Joshua’s flow with his three new backgrounds: Play → map (Kauaʻi) → Solo, Private or Public Multiplayer → world, room code or server → her creatures with the chosen one alive on the bark → Continue, or a new one with her nest on the same page. No Continue on the title. Public stays “Coming soon”, with the list of servers (players, ping, PvE/PvP, settings) made and tested behind it. Nothing connects before she enters an online world. Saves, rooms and characters are read as before. |
| **v3.0.107 Every creature can be tamed** | The earthworm too: knocked out by stings, fed dead leaves, bark or twigs from the jaws or the inventory, or by Workers who gather them. It wakes up hers, with a name, levels, points and an inventory like every other, crawls after her on the ground or digs when she’s far ahead, and in a room everybody sees the same one. Dead leaves fold up, so they are never too bulky for an inventory. What each kind can do is in one small table, four things that don’t hang on each other: tamed, commanded, mounted, controlled (`tame/can.ts`, `data/tame.json`). Nothing uses the last two yet. All twelve kinds are won from the first contact on in a test, small and huge ones. No digging for the nest and no carrying her through the ground yet | Joshua, December 31 |
| **v3.0.108 Shared animals** | By Joshua’s and ChatGPT’s rules ([CREATURES.md](CREATURES.md)). In a room a tamed creature is first Tamed · Unclaimed for 5 minutes: whoever fed it first is asked first, for 30 seconds, then the next who helped, then it is for everybody near it, and if nobody wants it, it is wild again as it was. Both times are in the world settings. Alone nothing changes: it is hers at once. What each player and her helpers did is counted, pays XP and makes them its taming team, and gives nobody a right. A claimed one is private; on its page (Share) its owner lets the taming team or single players command, feed, put in, take out, spend points or rename. Others can ask to borrow it: Yes or No, what, and for 10 or 30 minutes, until they leave or until it is taken back. It goes along with whoever told it to, on her phone. PROTOCOL 28 | Joshua, December 31 |
| **v3.0.109 Riding and control** | A tamed beetle or spider has Mount and Control on its card. Riding: she sits on its back, body and legs, and the stick moves the animal, by its own feet, speed and breath, and slower for her weight. Control: her ant lies down where she is and the player goes about as the animal, up to 5 m off; whatever hurts her brings the player back at once. Bite is the animal’s own bite, at wild worms, spiders and beetles only; Hop is the jumping spider’s leap. Dismount and Back to ant always work and put her on a free place, and she is off by herself when she is thrown, when it can’t go on, when the right is taken back and when the connection drops. In a room everybody sees her on it, one at a time, and the owner can share or lend riding and control. Whoever is longer than 0.6 of an animal is too big for it. No worm, no fly, no climbing yet. PROTOCOL 29 | Joshua, December 31 |
| **v3.0.110 Together, measured** | What a room costs with 2, 6 and 12 players, beside v3.0.104 and v3.0.105 ([ROOM-COSTS.md](ROOM-COSTS.md)): sharing, claiming and riding cost next to nothing. A phone that rests among wild animals sends half as many messages, and tame animals are told of only when something has changed. Three players at once with all of v3.0.107 to v3.0.109. Mended: when an owner leaves, whoever is on that animal is off it at once and is told why; a rider whose phone is locked no longer hangs in the air for the others; “taken back” is no longer written over by a second line; the room and Discord hear of whoever didn’t come back after the server was started again; a phone with an older game reads what to do in one line. A phone that is closed has left after 30 s, one that is locked or out of reach after 50 s, once each. PROTOCOL stays 29 | Joshua, December 31 |
| **v3.0.111 Five thumb buttons and one hotbar** | Joshua's two concepts of 2026-12-31. Bite, Sting, Grip, Carry and Hop are big round buttons that never change their place; what is before her stands on a pill. Holding Carry chooses between Carry and Collect. One hotbar of ten slots without pages, for abilities, pages of the menu and things from the inventory, arranged by dragging or tapping. Layout and slots are kept for each creature. What somebody had arranged comes along. *Without:* a second sting (Joshua chooses them first), vitals of a controlled animal, items used by a tap other than taking them out |
| **v3.0.112 Creature control** | By Joshua’s direction for the HUD, part 5. Creatures of the ground are controlled and not ridden any more: Mount is gone from every card, and is kept for flying mounts, which no Flyer will ever use. While the player goes about as a beetle or a spider her own ant goes along by herself and guards it: she keeps right beside it, bites whoever goes for one of the two with her own jaws, keeps away from what would kill her in two blows, and is as mortal as ever. A bite doesn’t bring the player back any more; below 8 % of her health, dead, or left 6 m behind does. The big bars, the name and the picture are the creature’s, and her own health is a small red circle beside them that blinks. Out of its own eyes works like out of hers, and the picture glides from the one to the other. In a room the others read over her ant whom she guards. PROTOCOL stays 29 | Joshua, December 31 |
| **v3.0.113 Eight stings** | Joshua's four species-specific venom profiles of 2026-12-31, approved with his four changes. Each fire ant has her signature sting (the id `sting`, so old hotbars mean what they meant) and a second of her own: Tranquilizing, Fatigue, Marking, Festering. One table for the numbers (`data/stings.json`), torpor and health still two sums. A wound goes on taking from one that is awake and closes the moment it sleeps; a Fatigue Sting takes breath where there is breath and slows everything for six seconds; a Marking Sting leaves scent the stung animal carries about for two minutes, to be smelled with Antenna Sense and never seen through a leaf. Her venom and both her stings stand on her Stats page and where an ant is made, out of the same table. The card says what is still at work in an animal. Played out in `balance/studies/stings.ts` ([STINGS.md](docs/STINGS.md)). PROTOCOL 30 | Joshua, December 31 |
| **v3.0.114 The flying HUD, and each creature's own buttons** | Joshua's direction for the HUD, parts 3 to 5, and his words on flying creatures of 2026-12-31. One flight for everybody who flies, tuned by a row of numbers each: the Flyer ant flies to the last digit as before, and a housefly is half as fast as a real one, three times as quick off the mark as she is, and turns round in a quarter of a second. The player can go about as a tame housefly: take off, hover, climb, sink, land on the ground, a stem, a wall or a ceiling, walk on from there, and feed, from behind it or out of its own eyes, alone and in rooms. Its buttons stand as in the picture of the dragonfly, in the same places for all who will fly. Each animal on foot has the name and the picture of its own attack, and the beetle Shake off. Two buttons of the plan aren't there, for they would do nothing: Silk, which a spider without a web has no use for, and Shake off for spiders. Mended: a controlled cellar spider lost sight of whoever it was about to bite. Nobody rides yet. PROTOCOL stays 30 | Joshua, December 31 |
| **v3.0.115 Her ant as a real companion** | Joshua's words on companion AI of 2026-12-31, all but the carrying. The cutoff at 6 m is gone: her ant may be any way behind, and the world is there round both, on the phone and for the host, which keeps a place of its own for the animal so that it is no scout. She follows half a metre to a metre behind at her own speed and breath, and comes after whatever outruns her. Whether she is stuck is asked of what she has got done in half a minute, never of how far off she is. Then an alert, once, quiet in a fight and kept at hand, with Locate and Return. She weighs each fight: fewer blows when somebody helps, none below 30 % of her health, an emergency below 15 %, the player back in her below 8 %. Alone she runs from what is too strong for her. No stings, blows or speeds are changed. Left out: carrying and rescue. PROTOCOL stays 30 | Joshua, December 31 |
| **v3.0.116 Carried by the animal** | Joshua's words on carrying and rescue of 2026-12-31, his first two stages. The animal the player goes about as takes the player's own ant up in its jaws: every spider by its fangs, the stag beetle by its mandibles. What it bears is a share of what it weighs, and what she and the inventories weigh is that share of its top speed gone, never over 90 %: built, and switched off by his word of 2027-01-01 (`transportWeights`), for the numbers aren't settled. With her in its jaws it can't bite, and all else goes on. She is put down only on free firm ground. Rescue on the alert. And Back to ant leaves the animal where it is, and it comes by itself. Left out: riding, dragging, other people's ants, climbing. Combat Weight, stings, blows and what ants carry are as they were. PROTOCOL 31 | Joshua, December 31 |
| **v3.0.117 Her ant as a passenger** | Joshua's words on riding of 2026-12-31 and 2027-01-01. No button: when the player takes over an animal her ant has stood on for 0.6 s, on its back, its head or a leg, she goes along on it. She crawls to her seat by herself, over its skin and with its legs as they move, and lies low there, on all nine kinds on foot. Nobody is refused for weight, length or number, and the next one lies beside the first. A Flyer gets down and follows. Thrown, grabbed or caught in a web she is off it and follows from there. Back to ant lets the animal stop, and then the player is in her on its back and walks off it. In a room everybody sees her at the same place of it, also who comes in later. An animal she has gone away from stays in the world for everybody, where it is and as it is, and taking a lent one back moves nothing. What passengers weigh has a rule of its own, off like all the rest of it (`transportWeights`). Knocking out takes about five times as many stings on average, by the level as in ARK, and several who sting together are faster for it (`docs/STINGS.md`). Left out: the grip of six feet, swaying, riding on what flies, dragging. PROTOCOL 32 | Joshua, December 31 and January 1 |
| **v3.0.118 Six feet that hold on** | Joshua's words of 2026-12-31 and 2027-01-01. Each of her six feet stands at a place on a part of the animal and goes with it, lifted in threes and never sliding. She crouches, sways, breathes, looks about, and presses herself down when it leaps or shakes itself. Everybody sees the same, for it follows from the animal and the clock. Whoever has climbed onto one by herself no longer trembles for the others. The mandibles of a beetle of one's own can be stood on. Left out: guardians on one, wild ones, what flies. PROTOCOL 33 | Joshua, December 31 and January 1 |
| **v3.0.119 Into the air on a housefly** | Joshua's words of 2026-12-31 and 2027-01-01. The housefly has parts to hold on to where it is drawn, wings among them. Her ant crawls to a seat between its wings and stays there through everything it does in the air. It doesn't take off with somebody on a wing, and lands by itself before the player is back in her, never on water. One that only comes along holds still for her. Left out: others that fly, harm to wings; what a load costs is built and switched off. PROTOCOL 34 | Joshua, December 31 and January 1 |
| **v3.0.120 Two combat buttons** | Joshua's words of 2027-01-01. She climbs onto any animal and holds on by her own feet, with no button. When it shakes itself they may slip, and her jaws try to catch hold by themselves, which may fail. Dangling, the stick toward it brings her back up, and a hop lets go. A sting has its own hold with the jaws, which bites nobody. Grip is gone from the screen, the keys and the lessons, and everybody's own layout is as it was. Left out: how each kind shakes somebody off, the Smart HUD, holding parts of an animal fast. The numbers for the skins aren't approved. And the housefly is round again in the air: her back had hung on her wings (`scripts/fly-skin.py`). PROTOCOL 35 | Joshua, January 1 |
| **Later** | New animals, three or four at a time, and in between them steps 9 to 12. And from before: Flyers that fly with you, small insects to carry, insects the same for everyone in a room, resting burrows, reconnecting, the whole list below with two players | |

Growing, quests and insects are built at the same time, once the anthill is approved. They arrive one after another so that each can be tested by itself. If one is late, the others don’t wait. Version numbers move if a fix comes in between.

## Who builds what

| Agent | Owns | Needs first |
|---|---|---|
| 1. Physical interactions | Carrying. New: pieces of food, dead insects, small living insects, putting things in the drop-off | Foundation |
| 2. Survival, growth, stats | The life record, stages, eating, drinking, rest, XP and levels, later points | Anthill |
| 3. Living ecosystem | Insects and AI ants: where they live, what they do, what they notice, flying | Anthill, and room in the frame |
| 4. Quests, resources, story | The anthill, food and water places, quests, later Washed Ashore | Foundation |
| 5. Integration | Everything shared: the host, messages, saving, screen, settings, tests | All of them |

Each agent works in its own folder. Only agent 5 changes shared files, joins the pieces and tests them. Each system is its own commit on `claude-work`.

**For v3.0.45 to v3.0.47** (Joshua's Game Design Document 2.1, December 26) the split was another. The shared parts came first: names for regions, nests and beacons that never change, a profile kept by the host, and tests that an older save goes on unchanged. Then five agents worked at once, each in a copy of its own: regions and sites, nests, quests and milestones, travel and the shared world, screens. The lead joined them.

## What was decided for quests, regions and travel

Joshua approved the start on December 26 with these; what is marked *open* waits for his word.

| Question | Answer |
|---|---|
| One island or one per region? | One. A region is a name on the map. It stops nobody and hides nobody. |
| Which nests can be chosen? | All that were found good, in all 30 regions. A few regions are recommended to somebody new. Friends may choose the same nest. |
| Who already plays? | Keeps home, place, growth, levels and all she moved. The first home at Keālia is `n:0` for good. |
| What counts as a drink? | One sitting that fills at least 5% of what she can hold. A million of those would take years, so the amount she drank is counted too, and has milestones of its own. |
| What do quests pay? | XP: 65, 45, 100 and 75. *Open:* whether they should help her grow as well. The data has a place for it, set to 0. |
| What do milestones pay? | Nothing for now, they are there to look back on. *Open.* |
| How are quests worth it later on? | *Open:* quests that come again should pay a share of the next level, or they mean nothing by level 20. |
| Where can she travel? | To the main beacon of her own region, of every region she has been in, and of the six nearest to each of those, so that all 30 can be reached; to others once she has found them; and home. Not with something in her jaws, not on the move, and not again within 20 seconds. |
| How many players are near? | Never said, for it would give hidden ants away. How many are in a region and in the world is. |
| Fight numbers | Not touched. *Open:* ten times the old ones, and how often one can bite. |

## Autopilot: bring it over, don't build it again

Joshua and another agent worked on this for a long time, and it is right (December 26). It is in TRADDOMIUM v0, in Micro Battle's repository at the branch `legacy-v0`: tap the map, and she takes off, flies there round what is in the way, rests when she has to, and lands, with her own clock running up to ten times as fast. Copy these files and their tests whole, then connect them to this game's flying and tune:

| What | Files in `legacy-v0` |
|---|---|
| Flying by itself | `src/ant/autopilot.ts`, `autopilotConfig.ts`, `routePlanner.ts`, `lookout.ts`, `hazards.ts`, `waveClearance.ts`, `wander.ts` |
| What for | `src/ant/autonomy/mission.ts`, `missionBrain.ts`, `autonomyConfig.ts` |
| Ten times as fast | `src/ant/travelScale.ts` |
| Map, compass, button | `src/ui/MapScreen.ts`, `mapView.ts`, `islandMap.ts`, `Compass.ts`, `compassMath.ts`, `AutopilotChip.ts` |
| Nearest water | `src/world/nearestWater.ts` |
| Tests | `autopilot`, `routePlanner`, `missionBrain`, `lookout`, `waveClearance`, `travelScale`, `travelPath`, `mapMission`, `mapScreen`, `mapView` in `tests/` |

Only online it needs a thought first: a clock of her own that runs faster is not something the other players share.

## Your ten points

| First playable milestone | When |
|---|---|
| 1. Spawn as a fire ant | Done |
| 2. Explore the island | Done |
| 3. Find and collect food | v3.0.38 |
| 4. Carry and release objects | Done. Food joins in v3.0.38. |
| 5. Eat, drink, manage survival | v3.0.38, and v3.0.40 for her numbers |
| 6. Complete a basic quest | v3.0.45 |
| 7. Earn experience and progress | v3.0.38 |
| 8. Meet AI insects | v3.0.41, and v3.0.52 for ants |
| 9. Save and continue later | v3.0.32 for the world, then each system as it arrives |
| 10. Works the same in multiplayer | Tested with every update |

**The first four quests:** drink fresh water, eat something, carry three pieces of food home, and climb to the top of a landmark. All of it should be within about 3 meters of the nest, which is 30 seconds at March. If there is no fresh water that close, dew drops on leaves fill in, as they do for real ants. The sea doesn’t count.

## How each update is tested

- Two pretend players in one room, with a bad connection: nobody can eat the same thing twice, and both see the same.
- Save, close, reopen. Drop the connection, come back. Nothing is lost or doubled.
- All three ants.
- A one-minute recording on the iPhone 15 Plus against the one before. **If an update makes the start spot slower, that is fixed before the next one.**

## After the first playable version

| Order | What | Note |
|---|---|---|
| v3.0.77 | Points to spend on stats | Levels 1 to 150. Private worlds may set a higher limit. |
| Then | A small Godot test in a repo of its own | After the vacation, on the PC. It reads the same data files. |
| Milestone 5 | Combat, hiding and senses, the first spider | The spiders and Thronemound’s bite and sting are ready to bring over. |
| Milestone 6 | Allies: trust, taming, orders, switching ants, rescue | Uses the same life record |
| Milestone 7 | Colonies: an adult Flyer starts her own nest, storage, brood, helpers, digging | The ground can be dug already. Only worms do it today. |
| Milestone 8 | Washed Ashore | Optional, never required to grow or play online |
| Milestone 9 | Online for everyone | Needs `dominion-relay` on Cloudflare ([HOSTING.md](HOSTING.md)) |

## Where the documents disagree

The design document is the oldest and the General Plan the newest. The newest wins unless you say otherwise.

| Question | Design document | Newer plans | This plan |
|---|---|---|---|
| Growth stages | Three | Five | Five |
| Story before online? | Must be finished first | Optional | Optional |
| Map | About 1 × 1 mile | The whole island | The whole island |
| Weapons | Clubs, thrown rocks, crafting | Natural attacks only | Natural attacks only |
| What she can carry | 10 inventory slots | One thing in her jaws | One thing in her jaws |
| Fighting or living world first? | Not said | Game Plan 2: fighting. General Plan: living world. | Living world |
| When she dies | Lose 10% of growth, wake at a random place | Game Plan 2: never drops a stage. General Plan: switch to an ally, or start over if none is left. | Wake at home, lose 10% of the XP toward the next level |

## First numbers

Guesses to tune with sliders in DEV, not decisions.

| What | Starts at |
|---|---|
| A full stomach, food or water, lasts a grown ant | 60 minutes for a Worker, 40 for a Soldier and a Flyer; a hatchling 25 |
| With either one empty, full health lasts | a little over 8 minutes |
| First level up | After the first quest |
| Highest level | 150 |
| XP from others in your group nearby | Everyone on the same quest gets the full reward |

### For fights, not in the game yet

From the same animals as the numbers she has now (`src/game/data/stats.json`), hatchling to adult. In Path of Titans what a bite does is its damage × the attacker's weight ÷ the victim's weight ÷ armor, so small ones need a group. Sitting she takes 2 times as much, asleep 4 times. None of it is shown before it does something.

| | Worker | Soldier | Flyer |
|---|---|---|---|
| Fighting weight | 300, 750, 1200, 1600, 2200 | 500, 1000, 2000, 3250, 4500 | 250, 425, 650, 855, 1900 |
| Armor | 1 | 1.25 | not looked up yet |

Thronemound has Joshua's own numbers for how each hurts, against a beetle of 100 health: a queen's bite 1 a second, a worker's 4, a major's 9, and venom on top, 3 a second for 10 seconds from a worker and 6 for 8 from a major. The proportions are what to keep.

## Appendix: the shared rules in TypeScript

In short. The real files are `src/game/life/` and `src/game/data/`.

```ts
/** One record for a player, a wild insect and an ally (life.ts). */
interface Life {
  readonly name: string;       // the same on every phone
  readonly caste: AntKindId;   // Worker, Soldier, Flyer
  readonly speciesId: SpeciesId; // which ant (ants/species.ts)
  owner: string | null;        // whose she is; null is wild
  home: string | null;         // the nest she comes back to
  growth: number;              // 0 just hatched .. 1 adult
  level: number;
  xp: number;                  // toward the next level
  readonly points: Partial<Record<StatId, number>>;
  health: number;              // these four: 0 .. 1 of the most she can have
  stamina: number;
  food: number;
  water: number;
}

/** What a phone may ask. The host checks it (happenings.ts). */
type Ask =
  | { ask: 'eat' | 'drink'; from: string }
  | { ask: 'deliver'; thing: string; to: string }
  | { ask: 'travel'; to: string }
  | { ask: 'spend'; on: Partial<Record<StatId, number>> }
  | { ask: 'respec' };

/** What the host says came of it. Quests, XP and the screen listen. */
type Happened =
  | { what: 'hatched' | 'died' | 'woke'; who: string; at: string }
  | { what: 'ate' | 'drank'; who: string; from: string; amount: number }
  | { what: 'delivered'; who: string; thing: string; to: string }
  | { what: 'reached'; who: string; place: string }
  | { what: 'finished'; who: string; quest: string; xp: number }
  | { what: 'travelled'; who: string; from: string; to: string }
  | { what: 'grew'; who: string; stage: string }
  | { what: 'levelled'; who: string; level: number };
```
