# Hiding and senses

**Planned, but for Antenna Sense, which is in the game** ([Her feelers](ARCHITECTURE.md#her-feelers)). Joshua's list, December 22, 2026, with suggestions on how to build it. What he asked for is under "Asked for". Everything under "Suggested" is open to change, and no numbers have been chosen.

## The rule above all the others

**An AI never knows exactly where a hidden player is unless one of its senses found her.**

It may have found her by sight, scent or vibration, or another ant that did may have told it. Being near her, being angry with her, or the game itself knowing where she is, doesn't count.

## Hiding

**Asked for:** natural concealment behind and underneath leaves, rocks, plants and terrain.

**Suggested:**

- Hiding is where you are, not a button. A leaf overhead or a pebble in the way hides you because it really is in the way.
- Being partly hidden counts partly. Several points on the ant are checked (head, middle, tail), so one leg showing isn't the whole ant showing.
- Keeping still helps against eyes. Running is easier to see, and it shakes the ground.
- Size matters: a worker hides under what a soldier can't, and the larger later growth stages are harder to hide.
- The design document gives scouts better hiding in tall grass. That becomes a bonus on top of this, not a separate system.

## The three ways to be found

**Asked for:** visual detection that differs by species, using raycasts and what is in the way; chemical and pheromone trails that weaken over time; vibration for the insects and spiders it suits.

| | **Sight** | **Scent** | **Vibration** |
|---|---|---|---|
| **What finds you** | A clear line from its eyes to you | Crossing or following the trail you left | Your steps, hops, landings and fights, through whatever you both stand on |
| **What stops it** | Anything solid between you: leaf, rock, stem, ground | Time, water, distance | Distance, keeping still, not being on the same thing |
| **What it learns** | Where you are now | Where you were, and which way you went | A rough direction and distance, never an exact spot |
| **Works in the dark** | Poorly, for most | Yes | Yes |

**Suggested:** each species has its own three numbers for how good it is at each sense, plus how wide it sees. First idea of who is good at what:

| **Species** | **Sight** | **Scent** | **Vibration** |
|---|---|---|---|
| Rival worker or soldier ant | Weak | Very good | Fair |
| Winged ant | Fair | Good | Weak in the air |
| Jumping or hunting spider | Very good | Weak | Good |
| Web spider | Weak | Weak | Very good, on her own web most of all |
| Beetle, aphid and other grazers | Weak | Fair | Fair |

These follow how the real animals mostly live. Check each species properly before giving it numbers.

## Trails

**Asked for:** trails that weaken over time.

**Suggested:**

- A trail is a row of drops, each with a place, a strength, a kind and whose it is. Strength falls with time until the drop is gone.
- Kinds: the faint scent every walking ant leaves, food trails, alarm, and territory marks.
- The same drops do three jobs: rivals track you by them, world ants walk along them in lines, and you read them with Antenna Sense.
- Rain and puddles wash them away sooner. Flying leaves no trail, so a flyer breaks hers by taking off.

## What an AI is thinking

**Asked for:** awareness states, including suspicion, pursuit, searching the last known location, and losing the target.

| **State** | **How it gets there** | **What it does** | **What ends it** |
|---|---|---|---|
| **Calm** | Nothing noticed | Its ordinary life | A sense picks something up |
| **Suspicious** | A glimpse, a fresh trail, a tremor | Stops, turns that way, goes to look. It knows roughly where, not who or exactly where. | Finds you, or finds nothing |
| **Pursuing** | A sense has a firm hold on you | Follows and attacks | Every sense loses you |
| **Searching** | It just lost you | Goes to where it **last noticed** you, then looks around there and along any trail | Finds you again, or time runs out |
| **Lost you** | The search found nothing | Gives up and walks home, a little more alert for a while | Becomes calm |

**Suggested:**

- Suspicion fills up and drains rather than switching on, so a quick dash across a gap may go unnoticed.
- An ant that is pursuing can raise the alarm with an alarm scent. The ones that come know the place the scent was left, not where you are now.
- Show it in the animal: antennae up, body turning, legs set. The player should be able to tell without a meter over its head.

## Antenna Sense

**In the game,** as its first part: 25.4 cm round her, up to 20 seconds, fading after 10, then 30 seconds to wait. [Her feelers](ARCHITECTURE.md#her-feelers) says what it shows and by which rules. It reads the trails there are: food trails nestmates have trodden, calls for help, a worm's hole, her own way home. Still to come with the rest of this page: the faint scent every walking ant leaves, trails of rivals, and animals that notice her by the same rules (`noticed` in `senses/notice.ts`).

**Asked for:** these systems join up with the future Antenna Sense ability.

**Suggested:** Antenna Sense is the player using the same senses the AI has, from the same information.

- It shows trails near you, how old they are and which way they lead, and tremors as a direction.
- It follows the same rule. It can show that someone passed here, or that something is moving over there. It never draws an outline of a hidden player through a leaf.
- Using it takes a moment and keeps your head busy, so there is a choice between reading the ground and watching the open.

The design document's Scout Vision (a flying ant shows hidden enemies to the group for 30 seconds) and Enemy Marking should be tested against the same rule: the scout has to have really found them.

## Names and markers

**Asked for:** enemy names and indicators must not reveal concealed players.

**Suggested:**

- An enemy's name, health bar, marker, lock-on and map dot show only while **your own ant** could notice her. They fade out when she is hidden, and don't slide along with her behind the leaf.
- Your own group always sees its own names.
- Sounds and hit effects need the same care: a footstep may give a direction, a name may not.
- There are no names over ants in the game yet, so this can be right from the first one.

## How it fits what is built

For whoever builds it:

- **AI brains are given findings, never players.** A finding is which sense, roughly where, how sure, and when. The list of players must not be something a brain can reach. Then the rule above can't be broken by accident, and a test can prove it.
- **The host decides, not the phones.** World ants will be moved by the host, so it does the noticing for them, and every phone sees the same result. Chance has to come from position and seed, or be sent by the host.
- **The host has to know the ground first.** Today it doesn't ("Online" in [ARCHITECTURE.md](ARCHITECTURE.md)). The ground's shape and the solid things on it are worked out in "Pure" files from position and seed, so the server can work them out too. A raycast can step along with `SurfaceWorld.nearest`, which already answers "how far is the nearest surface".
- **The host tells every phone about every ant within 300 m, hidden or not** (`show` in `net/Host.ts`). Leaving a name off the screen hides her from an honest player, but not from a changed copy of the game. To hide enemies properly, the host has to hold back what your ant couldn't notice, with a little warning time so she doesn't pop into view. Decide this before fights between players matter.
- **It has to be cheap.** Check distance first, then direction, then the raycast. Give each AI ant a few checks a second, taking turns, and only in territories that are awake. Measure it against the free server's limit before choosing how many ants can look at once.
- **Numbers go in `src/game/settings.ts`** as world settings, so everyone in a room has the same.

## When

**Suggested,** in the steps of [PLAN.md](PLAN.md):

| **Step** | **What** |
|---|---|
| 3. Fight | Hiding, sight, vibration and the awareness states, with the first rival ants and spiders. Names and markers that respect hiding. |
| 4. Living colony | Trails that fade, with world ants using them. Antenna Sense, once there are trails to read. |
| 6. Full rooms | The host holds back hidden enemies from other players' phones. |

## Not decided yet

- Does hiding work fully against other players, or mainly against AI? A real person can still spot you with her own eyes.
- Can you hide in the middle of a fight, or only once you've broken away?
- Does your own colony's scent on you count for anything when you walk past a rival nest?
- Can a player cover, cross or fake a trail?
