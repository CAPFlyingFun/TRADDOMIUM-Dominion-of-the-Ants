# Dominion of the Ants: game plan

Game plan, draft 2. December 22, 2026. Adds Joshua’s clarifications, a new story, and how the work is split.

**Newer:** the direction is now in [ROADMAP.md](ROADMAP.md), and what is built next, and in what order, in [BUILD-PLAN.md](BUILD-PLAN.md). Where they differ from this page, they win. The story, the map and the first three ants are still described best here.

## What’s decided

- **A separate game in its own repo.** The TRADDOMIUM, Motherlands, Anthill Airways and Thronemound repos are only read from. Nothing is pushed to them.

- **A new story about fire ants**, with no link to Jack and Sarah.

- **One seamless island.** No loading screens and no walls between areas.

- **Speed, population and player limits are settings**, not fixed numbers.

- **World ants and your own helper ants are two different systems.**

- **AI ants gather where there’s a reason to be**, not evenly across the map.

- **Five growth stages.** The story is never required to grow or play online.

- **Path of Titans numbers are only a reference** for how roles feel. Our ants get their own.

- **Basic quests arrive together with survival**, and online is tested at every step.

# One world, solo or online

Solo is a world with one player, hosted by your own phone. Online is the same world hosted on a server and joined with a room code. Both will run the same host code, so a feature built for one works in the other. Your story progress is yours, and the world is shared.

## Two kinds of AI ants

|                       | **World ants**                             | **Your colony helpers**                                    |
|-----------------------|--------------------------------------------|------------------------------------------------------------|
| **What for**          | Keep the world busy when few people are on | Your own family. They help you and can be lost.            |
| **Belong to**         | The rival and neutral colonies             | You, or the colony you share with friends                  |
| **Come from**         | The game                                   | Eggs raised with food you bring home                       |
| **Orders**            | None. They live their own lives.           | Follow, gather, defend, scout                              |
| **When players join** | Fewer of them                              | No change. A helper is never removed to make room.         |
| **When you log off**  | Carry on                                   | Go home, and the nest is closed and safe until you’re back |
| **Saved**             | Only the colony’s size and food            | Each one, by name                                          |

**How they share space.** In a busy territory, world ants = population setting minus players there. If helpers push the total over the limit, world ants thin out first. Ants only come and go out of sight, through a nest or tall cover.

## Where AI ants go

Each territory has activity spots, and the population is shared out between them. First guess at the split:

| **Spot**            | **Share** | **What you’d see**                                                |
|---------------------|-----------|-------------------------------------------------------------------|
| Nests               | 45%       | Guards, diggers, ants coming and going                            |
| Food and water      | 30%       | Ants working a fallen fruit, a dead beetle, aphids, a puddle edge |
| Trails between them | 15%       | Lines of ants carrying food home, which also lead you to things   |
| Scouts              | 10%       | A lone ant in the open, which might mean trouble                  |

Open ground stays quiet on purpose, so finding a trail means something. Quest spots and waystones pull in a few ants while they’re active.

# The map

The whole 56 km island is always there and you can walk from any point to any other. Squares and territories are invisible bookkeeping.

| **Name**  | **Size** | **Job**                                                                                                                                         |
|-----------|----------|-------------------------------------------------------------------------------------------------------------------------------------------------|
| Square    | 875 m    | **Streaming.** The 64 × 64 grid. The one you’re in and its neighbours load quietly before you reach them. Far land uses the simple island view. |
| Territory | 109 m    | **Simulation.** Each square cut 8 × 8. About 18 minutes at a March, 10 cm a second. |

A territory is in one of three states:

- **Awake:** a player is in it. Everything is simulated fully.

- **Drowsy:** next door to a player. Ants move in simple steps, ready to wake before you arrive.

- **Asleep:** nobody near. It’s only numbers, such as colony size and food, and it catches up when someone comes.

Online rooms are not tied to one square. Territories wake around wherever players go. That replaces the “one room, one square” idea from draft 1.

We hand-build one starting territory first. The rest of the island uses the same rules with less custom work, and we improve it outward.

## Waystones

One at your nest, one in each square you’ve discovered, and a few wandering ones that move each game day. You can call a group member to a stone. They don’t work in a fight or while carrying a rival’s loot. Look: a dandelion clump, where you grab a seed and float.

# Settings you can change

All of these live in one file with safe defaults. You can change them when you create a world or room, and a test panel changes them live while we tune. Online, the room’s values are sent to every phone, so nobody can run faster than the room allows.

| **Setting**                    | **Starts at** | **Note**                                          |
|--------------------------------|---------------|---------------------------------------------------|
| Top speed on foot (Rush)       | 16 cm/s       | The worker’s. The soldier goes 0.8× and the flyer on foot 0.7×. The slower paces are Creep 0.5, Forage 2, Scout 5 and March 10. |
| World ants per busy territory  | 60            | Minus the players there                           |
| Most ants in one territory     | 120           | World ants, helpers and players together          |
| Most ants awake in the world   | 400           | Your phone simulated 400 bugs easily in September |
| Players per world              | 16            | Same as your server                               |
| Group size                     | 10            | Smaller while young                               |
| Helpers per player             | 6             | Grows with your nest                              |
| Day and night length           | 3 hours       | Same as your server                               |
| Growth from quests             | 3×            | Same as your server                               |
| Protection after respawning    | 10 minutes    | Ends early if you attack                          |
| Wandering waystones per square | 3             |                                                   |

# The story: Washed Ashore (working title)

Two real facts shape it. Flooded fire ant colonies link their bodies into a living raft, with the queen and young protected inside. And this kind of fire ant doesn’t live in Hawaii, so yours arrive as strangers.

**You hatch at sea, on a raft made of your own family.** A storm tears it in two. You wash up on Kauaʻi with a handful of survivors. The queen is on the other half, and nobody knows where it landed.

| **Stage**  | **Chapter**        | **What happens**                                                                                                                                                              |
|------------|--------------------|-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| Hatchling  | 1\. The Raft       | The raft breaks. You wash ashore and learn to move, eat, drink and hide. That night the wind carries a trace of the queen’s scent.                                            |
| Juvenile   | 2\. New Ground     | You dig a shelter and raise your first helpers. Island ants find you and make it clear the valley is taken.                                                                   |
| Adolescent | 3\. The Scent Road | You follow the scent across grassland and water. A giant spider has made its home at the end of it. Past her is the other half of the raft, and the queen, alive but weak.    |
| Sub-adult  | 4\. Two Queens     | You get her home, slowly. The rivals attack in waves. You learn that they came here on a raft too, long ago.                                                                  |
| Adult      | 5\. Dominion       | **Your choice.** Conquer the rival nest, or share the valley and face a huge predator together. Real fire ant colonies can have more than one queen, so both endings hold up. |

## Characters (names are placeholders)

- **You:** named by the player. Worker, soldier or flyer.

- **Cinder:** the queen. Calm, and tougher than she looks.

- **Brick:** an old soldier who washed up with you. Grumpy, loyal, teaches you to fight.

- **Pip:** a tiny worker who is always hungry and always finds food first. The funny one.

- **Sable:** the rival leader. Not evil. She’s protecting her home from strangers, which is you.

## Why it suits this game

- **Friends make sense.** Players who join you are survivors of the same raft.

- **The rivals need no new models.** They’re tropical fire ants, a cousin that really does live in Hawaii. We recolor and resize the models you have.

- **Only the raft opening is private**, short and skippable. After that you’re in the shared world.

- **Floods can return** later as a world event.

# Basic quests

Quests are small jobs built from what’s really near you, so one never points at food that isn’t there. You can hold up to three. They reward growth and food, and group members nearby share credit.

| **Type** | **Example**                            | **Arrives in** |
|----------|----------------------------------------|----------------|
| Find     | Drink from three different puddles     | Step 2         |
| Deliver  | Carry four seeds home                  | Step 2         |
| Scout    | Reach the top of the fallen log        | Step 2         |
| Hunt     | Chase the beetle off the aphids        | Step 3         |
| Defend   | Hold the nest entrance for two minutes | Step 4         |
| Escort   | Get a loaded helper home alive         | Step 4         |

# The first three ants

Everything is measured against the worker, using our own numbers. Path of Titans only told us what a fast role and a heavy role should feel like. These are first guesses to tune on your phone.

|               | **Worker**                   | **Soldier**                  | **Flyer**                  |
|---------------|------------------------------|------------------------------|----------------------------|
| Model         | Fire ant worker              | Fire ant major               | Winged queen               |
| Real size     | About 3 mm                   | Up to 6 mm                   | About 8 mm                 |
| Health        | 1×                           | 2×                           | 1×                         |
| Bite          | 1×                           | 1.6×                         | 0.7×                       |
| Speed on foot | 1× (16 cm/s)                 | 0.8×                         | 0.7×                       |
| Stamina       | 1×                           | 0.7×                         | 1×, shared with flying     |
| Carrying      | 1×                           | 1.5×                         | 0.3×                       |
| Good at       | Gathering, healing, building | Blocking, stunning, guarding | Scouting, diving, escaping |

One thing to know: a real winged fire ant is a young queen, and she’s bigger than a soldier. So the flyer will look large but be a poor fighter on the ground.

# Your document compared with what’s built

“v1” is the current TRADDOMIUM build, “v0” is the older version kept on its own branch, and “Lab” is the Creature Lab test room.

| **Section**           | **Already there**                                                                                                         | **Still to build**                                             | **Step** |
|-----------------------|---------------------------------------------------------------------------------------------------------------------------|----------------------------------------------------------------|----------|
| 1.1 Movement          | Lab: drive a worker or queen, including up walls and across ceilings. v0: flight, pace, stamina and wading on the island. | All of it on the v1 island, plus burrowing and mud/sand speeds | 1        |
| 1.2 Camera            | Third-person follow camera (Lab)                                                                                          | First person, lock-on                                          | 1, 3     |
| 1.3 Inventory         | Nothing                                                                                                                   | Slots, weight, quick bar                                       | 2        |
| 1.4 Loot, crafting    | Nothing                                                                                                                   | All of it                                                      | 7        |
| 1.5 HUD               | v0: vitals, minimap, compass, map. v1: spawn map.                                                                         | Hunger, quests, combat and group panels, touch layout          | 1 to 6   |
| 1.6 AI                | Working brains for worm, aphid, fly, worker and queen (Lab)                                                               | Predators, rival ants, colony jobs, orders                     | 3, 4     |
| 1.7 Combat            | Nothing in v1. v0 has bite and sting numbers on paper.                                                                    | Bite, heavy, block, dodge, combos, venom, acid                 | 3        |
| 1.8 Weapons           | Nothing                                                                                                                   | Natural weapons first, sticks and thorns later                 | 3, 7     |
| 1.9 Interaction       | Nothing                                                                                                                   | Pick up, carry, drop, drink, eat                               | 2        |
| 1.10 Pickups          | Nectar, seeds, sap and honeydew are placed on the island, but nothing can be collected                                    | Collecting, storing, sharing                                   | 2, 4     |
| 1.11 Building         | Real diggable soil that saves. Only worms dig today.                                                                      | Nest rooms, walls, traps, repairs                              | 4, 7     |
| 1.12 Growth           | The five-stage stat format, with no ants filled in                                                                        | Ant stats, growing, visible size                               | 2        |
| 1.13 Map              | The strongest part: full island, sea, rivers, live weather, plants, day and night                                         | 64 × 64 squares, territories, ant-size ground detail           | 1        |
| 1.14 Story            | Nothing for this game (Jack and Sarah stay in Micro Battle)                                                               | Basic quests, then the new five-chapter story                  | 2, 5, 7  |
| 1.15 Group perks      | Nothing                                                                                                                   | Groups first, perks later                                      | 6, later |
| 1.16 Multiplayer      | Room codes and a server. Players see each other move, and nothing more.                                                   | Shared settings, AI ants, fights, growth and saves online      | 1 to 6   |
| 1.17 Roles            | Nothing                                                                                                                   | Worker, soldier and flyer, then scout and specialist           | 1, 3     |
| 1.18 VR, 1.19 Zombies | Nothing                                                                                                                   | All of it                                                      | Later    |

# Build order

Every step ends with something you can play, plus an online check. A computer test with two pretend players and a bad connection also runs on every update.

| **Step** | **Name**                   | **What goes in**                                                                                  | **Online check**                                       |
|----------|----------------------------|---------------------------------------------------------------------------------------------------|--------------------------------------------------------|
| 1        | **One ant, one territory** | Three ants on real ground: walk, climb, fly, stamina, both cameras, touch controls, settings file | Two phones see each other move, using the room’s speed |
| 2        | **Survive and grow**       | Food, water, carrying, five stages, death, saving, first quests                                   | Both phones agree on who ate what                      |
| 3        | **Fight**                  | Bite, heavy, block, dodge, lock-on, rival ants, first spiders                                     | A fight between two phones feels fair                  |
| 4        | **Living colony**          | Nest, helpers with orders, world ants at activity spots                                           | AI ants make room as the second phone joins            |
| 5        | **Story, part one**        | Waystones, chapters 1 and 2                                                                       | Two players on different chapters in one world         |
| 6        | **Full rooms**             | Groups, chat, respawn protection, up to 16 players                                                | Play with real friends                                 |
| 7        | **Story, part two**        | Chapters 3 to 5, spider boss, building, crafting                                                  | Group boss fight                                       |

**Later:** raids, territory control, alliances, seasons, more species, playable insects, the zombie event, VR.

**Hiding and senses** (concealment, what AI can see, smell and feel, fading trails, Antenna Sense) is written up in [SENSES.md](SENSES.md). Planned for steps 3, 4 and 6. Of all that only Antenna Sense is in the game.

# Who builds what

I build the foundation alone first: the new project, the copied island, the settings file, the shared host, and the rules for how parts talk to each other. Agents starting before that would each invent their own version. Then five agents work side by side, each in its own folder:

| **Agent**     | **Owns**                            | **Step 1 job**                                       |
|---------------|-------------------------------------|------------------------------------------------------|
| World         | Squares, territories                | Seamless loading, awake/drowsy/asleep                |
| Ants          | Bodies and movement                 | Walking, climbing, flying, stamina, moving legs      |
| Controls      | Touch, cameras, on-screen info      | Move stick, look, buttons, first and third person    |
| Online        | Host, rooms, network tests          | Shared settings, two-player test                     |
| Ground detail | What the ground looks like up close | Pebbles, crumbs, leaf litter and grass at ant height |

From step 2 on, the same spots become Survival and quests, Combat, Colony and AI, and Story. I check every piece, put it together, and test it before you see it.

- Work happens on a claude-work branch. It reaches main only when you say “good to push”.

- Versions start at v3.0.0 and go up by one patch with each update.

# Smaller choices already made

- Phone controls are designed first. Keyboard and controller copy them, with one job per button.

- Dying costs 10% of your growth, but never drops you below your current stage.

- “Second person” in the document describes first person, so that’s what it’s called.

- Groups are 2 to 3 while young and up to 10 as an adult.

- Next species after fire ants: bullet ant, weaver, leafcutter, trap-jaw. Each needs a model.

# Risks

- **Bare ground up close.** The island’s height survey has one point about every 14 m, so everything smaller has to be added. That’s why it has its own agent.

- **Phone data.** Each phone is only sent the ants near it, nearest most often. We measure it on your hotspot.

- **Players spread out.** Sixteen players in sixteen territories would want 960 world ants. The world limit of 400 shares them out, so busy areas get thinner.

- **Server.** It needs its own server name, so the old game’s rooms aren’t touched. Cloudflare’s free plan covers testing, at roughly 28 player-hours a day.

## Sources

Raft, queen and species facts, ant sizes and phone tests: the research notes and performance records in the TRADDOMIUM repo. Server limits: developers.cloudflare.com, Durable Objects pricing. Server settings: your Game.ini.
