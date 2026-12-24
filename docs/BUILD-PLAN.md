# Build plan: the survival RPG foundation

Draft 1, December 24, 2026. This answers Joshua’s “Next Major Development Phase” and the General Gameplay & Development Plan ([ROADMAP.md](ROADMAP.md)). **Planning only: nothing below is in the game yet.** The live version is v3.0.31.

## In short

- **Milestone 1 is done.** Grab, carry and release has been live since v3.0.30, for all three ants, with several ants on one thing.
- **The first playable version comes in five updates.** Each one can be tested on the phone before the next goes live.
- **The shared rules come first, built by one agent.** After that, survival, quests and insects are built at the same time by three agents.
- **A lot of it exists already.** The insect minds, the food in the plants and the fresh water are in this repo and tested. They just aren’t connected to the game.
- **The frame rate needs room first.** Living insects would be added to a picture that is already too slow at the starting spot.

## Decisions for Joshua

Each has a pick, so “go with your picks” is a complete answer.

1. **When she dies, before there are allies.** Pick: she wakes at her shelter and loses 10% of the XP toward her next level, never a level. Starting over when no ally is left can be decided in milestone 6.
2. **Hatchling or adult at the start?** Pick: adult, as now, until the growth update. A hatchling that can’t grow yet would be no fun.

## What we can reuse

| Part | What is there | Where |
|---|---|---|
| Carrying | Finished, and two players agree on who has what | This game |
| Insect minds | Earthworm, aphid, fly, worker and queen: wander, feed, rest, flee, get away from floods | This game, from Micro Battle. Only the stress test uses them today. |
| Where insects live | How many of each on each kind of land, the same on every phone | This game, not connected |
| Food and water | Nectar in flowers, seeds on grass, sap on trees, aphid plants, edges of fresh water | This game, not connected |
| Saving | The host can save and restore a whole room | This game. Playing alone doesn’t use it yet. |
| Health, energy, water | The sums for using them up and getting them back | Thronemound |
| Bite and sting | Grip first, then sting, with venom that runs out | Thronemound |
| Scent trails | Food, home and alarm trails that run out | Thronemound |
| Quests | A fixed line of starter quests, then random ones for ever, saved | Anthill Airways |
| Spiders | Models of a wolf spider and a jumping spider | Anthill Airways |

Those repos are only read from. Nothing in them changes.

## Frame rate first

At 30 FPS a frame may take 33 ms. This is the v3.0.31 recording (Flyer, three helpers, 2x sharpness):

| Where | A frame took | FPS |
|---|---|---|
| Standing at the starting spot | about 74 ms | 13 |
| Flying low | about 51 ms | 20 |
| Flying high | about 39 ms | 26 |
| Sitting still on a rock at the end | about 18 ms | 55 |

**Motion blur is the main suspect.** On the rock, the frames went from about 30 ms to 15 ms at the moment the blur finished fading out, with the same picture and the same three helpers. Across the five recordings the blur ended 13 times during play: 9 times the frames got quicker by 8 to 35 ms, twice they stayed the same, and twice they got slower. She had usually just landed too, so this is not proven yet. One minute of play with Motion blur off would settle it.

The start spot is slow even without blur, and that is where the first quests will be. So before insects arrive:

1. Make motion blur cheaper.
2. Find out what costs the most at the starting spot, and bring it down without lowering the textures or the depth maps.
3. Give insects a fixed share of each frame. First guess: the 12 nearest think and walk fully, up to 40 are drawn, and the rest are only numbers. The stress test on the phone sets the real limits.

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
| **v3.0.32 Foundation** | The world remembers: you come back where you left, and what you moved is still there. Cheaper motion blur. The shared rules underneath. | One agent |
| **v3.0.33 Survive** | Health, food and water. Eat nectar, seeds and sap, drink fresh water, rest. What happens when she runs out. | Agent 2 |
| **v3.0.34 Shelter and quests** | A small shelter near the start with a food drop-off, the first four quests, XP and levels | Agents 4 and 2 |
| **v3.0.35 Living insects** | Aphids, earthworms, flies and a few world ants living near the start. Small insects can be carried. | Agents 3 and 1 |
| **v3.0.36 First playable** | Quest tracker, stats page, reconnecting, and the whole list below tested with two players | Agent 5 |

Survival, quests and insects are built at the same time, once v3.0.32 is approved. They arrive one after another so that each can be tested by itself. If one is late, the others don’t wait. Version numbers move if a fix comes in between.

## Who builds what

| Agent | Owns | Needs first |
|---|---|---|
| 1. Physical interactions | Carrying. New: pieces of food, dead insects, small living insects, putting things in the drop-off | Foundation |
| 2. Survival, growth, stats | The life record, eating, drinking, rest, XP and levels, later stages and points | Foundation |
| 3. Living ecosystem | Insects in the world: where they live, what they do, what they notice | Foundation, and room in the frame |
| 4. Quests, resources, story | Food and water places, the shelter, quests, later Washed Ashore | Foundation |
| 5. Integration | Everything shared: the host, messages, saving, screen, settings, tests | All of them |

Each agent works in its own folder. Only agent 5 changes shared files, joins the pieces and tests them. Each system is its own commit on `claude-work`.

## Your ten points

| First playable milestone | When |
|---|---|
| 1. Spawn as a fire ant | Done |
| 2. Explore the island | Done |
| 3. Find and collect food | v3.0.33 |
| 4. Carry and release objects | Done. Food joins in v3.0.33. |
| 5. Eat, drink, manage survival | v3.0.33 |
| 6. Complete a basic quest | v3.0.34 |
| 7. Earn experience and progress | v3.0.34 |
| 8. Meet AI insects | v3.0.35 |
| 9. Save and continue later | v3.0.32 for the world, then each system as it arrives |
| 10. Works the same in multiplayer | Tested with every update |

**The first four quests:** drink fresh water, eat something, carry three pieces of food to the shelter, and climb to the top of a landmark. All of it should be within about 3 meters of the start, which is 30 seconds at March. If there is no fresh water that close, dew drops on leaves fill in, as they do for real ants. The sea doesn’t count.

## How each update is tested

- Two pretend players in one room, with a bad connection: nobody can eat the same thing twice, and both see the same.
- Save, close, reopen. Drop the connection, come back. Nothing is lost or doubled.
- All three ants.
- A one-minute recording on the iPhone 15 Plus against the one before. **If an update makes the start spot slower, that is fixed before the next one.**

## After the first playable version

| Order | What | Note |
|---|---|---|
| Next | Five growth stages you can see, and points to spend on stats | Levels 1 to 150. Private worlds may set a higher limit. |
| Then | A small Godot test in a repo of its own | After the vacation, on the PC. It reads the same data files. |
| Milestone 5 | Combat, hiding and senses, the first spider | The spiders and Thronemound’s bite and sting are ready to bring over. |
| Milestone 6 | Allies: trust, taming, orders, switching ants, rescue | Uses the same life record |
| Milestone 7 | Colonies: nest, storage, brood, helpers | The ground can be dug already. Only worms do it today. |
| Milestone 8 | Washed Ashore | Optional, never required to grow or play online |
| Milestone 9 | Online for everyone | Needs `dominion-relay` on Cloudflare |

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
| When she dies | Lose 10% of growth, wake at a random place | Game Plan 2: never drops a stage. General Plan: switch to an ally, or start over if none is left. | See the first decision near the top |

## First numbers

Guesses to tune with sliders in DEV, not decisions.

| What | Starts at |
|---|---|
| A full stomach lasts | 30 minutes |
| Water lasts | 20 minutes |
| With either one empty, full health lasts | 5 minutes |
| First level up | After the first quest |
| Highest level | 150 |
| XP from others in your group nearby | Everyone on the same quest gets the full reward |

## Appendix: the shared rules in TypeScript

A sketch. The real files come with v3.0.32.

```ts
/** A thing, an insect, an ally, a place or a player. The same on every phone. */
type Name = string;

/** One record for a player, a wild insect and an ally. */
interface Life {
  readonly name: Name;
  readonly species: SpeciesId;
  owner: PlayerId | null;
  colony: Name | null;
  growth: number;              // 0 hatchling .. 1 adult
  level: number;
  xp: number;                  // toward the next level
  points: Partial<Record<StatId, number>>;
  health: number;              // these four: 0 .. 1 of the most she can have
  stamina: number;
  food: number;
  water: number;
}

/** What a phone may ask. The host checks reach, amounts and whose it is. */
type Ask =
  | { ask: 'eat' | 'drink'; from: Name }
  | { ask: 'deliver'; thing: Name; to: Name }
  | { ask: 'take'; quest: QuestId }
  | { ask: 'spend'; stat: StatId };

/** What the host says came of it. Quests, XP and the screen listen to these. */
type Happened =
  | { what: 'ate' | 'drank'; who: Name; from: Name; amount: number }
  | { what: 'delivered'; who: Name; thing: Name; to: Name }
  | { what: 'reached'; who: Name; place: Name }
  | { what: 'finished'; who: Name; quest: QuestId; xp: number }
  | { what: 'levelled'; who: Name; level: number }
  | { what: 'died'; who: Name };

/** The most she can have or do: from her species, stage, level and points. */
declare function statsOf(species: Species, life: Life, world: WorldSettings): Stats;
```
