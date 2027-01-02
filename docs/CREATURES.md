# Whose an animal is, riding it, and going about as it

The plan for v3.0.108 (sharing and claiming together), v3.0.109 (riding and control) and what of both is left for v3.0.110. Joshua, 2026-12-31: "Prepare the architecture for creature-specific movement, mounting, dismounting and eventually directly controlling tamed creatures. My original ant should remain physically present", and "Keep future colony ownership, shared creature permissions, cooperative claiming and temporary access requests in mind so we don't have to rebuild these systems later."

What he has to decide is marked **(D7)** to **(D12)** and stands in one list [at the end](#what-joshua-decides), each with what is taken until he says otherwise.

## What there is already

**Anthill Airways** (v1.4.2, read on 2026-12-31 and not changed; `anthill-airways-dino` is the same commit under its older name). It is a toy-sized world on a flat floor, seen from above. That is a different game from ours, and most of what moves in it was made for that.

| There | What it does | For us |
|---|---|---|
| `tycoon/plane.ts` `Plane.seat`, `unseat`; `seat()` in `tycoon/bugs/parts.ts` | A bug's plan has named seats on its back, by its own length. A rider is hung on one, keeps her size, and is put back into the world where she sat | **The idea is worth taking**: a seat is a part of the body plan. Ours has to be a number the server can read, not a `THREE.Object3D` |
| `Plane.update`, `flyStep` in `actors/brain.ts` | Flight along given points. Nose up 0.25 rad while it climbs, 0.12 down as it lands, 0.3 of a roll in a turn, a small bob while it hovers | No. Ours lean into a climb and a turn already (`engine/fauna/motion.ts`), by what they really do and not by a plan. And this has no thumb, no air and nothing in the way |
| `tycoon/bugs/flyers.ts`, `wings.ts`, `insects.ts` | Moth, butterfly, dragonfly, ladybug, bee, made by code, 480 to 1,900 triangles, each with a wing stroke of its own; a ladybug's wing cases that open on a hinge | **For later species**: the strokes and the hinge. As toys they don't match our look |
| `animateCreature` in `actors/models.ts`; `tripodPhase`, `octoPhase` in `parts.ts` | Legs swing to and fro round their hips, by the way it has made: three and three, or four and four | No. The feet slide and never touch what is under them |
| `findLegs` in `actors/creatures.ts` | Finds the legs in a model's bones by itself | Only if we ever load a model whose bones nobody knows |
| `stepBug`, `hopStep`, `soilStep` in `actors/brain.ts` | Customers who walk, hop, fly or come out of the soil to a place | No |
| `Input` in `core/input.ts`, `Player.look`, `placeEyeCamera` | One floating stick; in first person the left half walks and the right half looks | No. Ours has that and much more |
| Cameras | A fixed angle from above that glides after the player | No |
| `makeRex(length, tame)` | A tamed dinosaur wears a red saddle and hauls by itself | Only that a saddle says at once whose it is |

**Nothing there is ridden or steered by a player.** Passengers sit on a bug that flies by itself. So there is no control to bring over.

**Its models** (`public/models`): widow, jumping spider, huntsman, wolf spider and ant-mimic have bones and no animations, 9,000 to 28,000 triangles and 270 to 620 kB each. Its notes say they come from Thronemound and the TRADDOMIUM releases, and there is no licence file with them. Ours are made by code, stand on the ground with every foot and have places to bite; those would have to be bound to all of that anew. The larva, the earthworm and the Major are the very same files here and there.

**Where ours is better, and what everything below builds on:**

| Ours | Why nothing else is needed |
|---|---|
| `hunters/moves.ts` `Moves`, `hunters/feet.ts` `Feet` | A foot that bears weight is a place in the world and can't slide. It takes any animal, any ground and any speed, whoever says where the body goes |
| `hunters/mind/Tread.ts`, `Leap.ts`, `Climb.ts` | Over pebbles, round what is too high, never into water or a hole; a leap that feels its way first; along a web |
| `ants/walk.ts`, `ants/steer.ts`, `ants/air.ts` | Walking on walls and ceilings under a thumb, and flight with a stall |
| `fight/quarry.ts` `Quarry.seatOf`, `fight/Holds.ts` | **An ant is carried on a moving animal already**, by its jaws' hold (`carry`) or by her feet (`ride`, `stand`), and sits on one part of its body whatever that does |
| `companions/OnFoot.ts`, `Serves` | A mind that does what it is told without being another animal |
| `net/BeastLine.ts`, `wild/Herd.ts` | One phone walks an animal, all others see it, the host checks |

## Whose it is, and who may do what

Joshua's final rules for v3.0.108 (2026-12-31) go before everything else here.

**One owner, always.** A `Recruited` has one `owner`: a player's id (`p-…`), and once there are colonies perhaps a colony's (`k:3`). Nobody owns half an animal. Everything else is a right somebody was given (`own/`). A new one is private.

**The rights are apart from each other:**

| Right | What it lets somebody do | |
|---|---|---|
| `command` | Tell it what to do with the wheel | on the page |
| `feed` | Give it food | on the page |
| `deposit`, `withdraw` | Put things into its inventory · take them out, and take an aphid's honeydew | on the page |
| `train`, `name` | Spend its points · call it something else | on the page |
| `steer` | Go about as it | on the page as Control |
| `ride` | Get on its back | written down, and on the page as soon as there is something to ride |
| `heal` | Heal it | written down, and offered to nobody: the game can't do it yet |
| `free`, `share` | Let it go for good · say who may do any of this, and answer who asks | the owner's, always |

**Whom a right is given to.** Private: nobody, and nothing is written then. `team`: those who helped to tame it. Certain players: `a7`, the id everybody may know. `colony`: her colony. `k:3`: one colony that is allied with hers and that she has named for this very animal. To be an ally alone gives nobody anything, and what is between two colonies is asked somewhere else (`Ties`). There are no colonies yet, so the last two match nobody, and the page only says that they come later. A home nest is no colony (`nestIsColony` in `data/own.json`).

**One question, one place:** `may(who, what, animal, worldMs, ties)` in `own/rights.ts`. The host asks it for orders, inventory, food, points, names, letting go, and later for riding and steering. A phone may ask it to dim a button, but what counts is the host's answer.

**WHOSE it is, and WHOSE PHONE WALKS it, are two things** (`Tamer.walkerOf`). By itself that is its owner's. It is the phone of whoever else has told it to follow, come back, move, attack or carry, for as long as she may command it and is within 13 m of it; then its owner's again. From v3.0.109 on it is the rider's. Who leads it is only in the host's memory: after a restart everything is with its owner.

**What is saved** stands beside what there was, in the animal's own record. Left out, it is as it always was, so animals from before stay whose they are, and private:

```
"owner": "p-…", "team": ["a7", "a12"], "shares": { "may": { "command": ["team"], "feed": ["a7"] }, "lent": [ { "to": "a9", "what": ["command"], "until": 81234567 } ] }
```

A word a newer game has written is kept and means nobody. No `p-…` of anybody else is ever in it, for that id is what lets a phone take a seat back.

### Asked for, and lent
Somebody without the right opens its card and taps "Ask Ana to lend it". That is one question for `command`, `feed`, `deposit` and `withdraw` together (`borrows` in `data/own.json`). Then, in the host's book (`own/Requests.ts`):

1. **Asked.** Ana reads "Ben wants to borrow Hopper", with No and Yes. Nobody else hears of it. It is there for 60 s.
2. **Granted.** Yes turns the card over: she takes out what she doesn't want to lend, and the next tap says for how long: 10 min, 30 min, until they leave, or until she takes it back. A timed one goes by the world's clock and outlives a dropped connection and a restart, and so does the last. "Until they leave" (`null`) ends when his seat is free, 30 s after his connection has gone.
3. **Refused**, or not answered. He is told, and can't ask for the same animal again for 2 minutes. No more than 3 of his questions are open at once, and no more than 5 for one owner.
4. **Taken back** by Ana at any time, given back by him, or over by itself. If it goes along with him, it turns round. If one day he sits on it, it stops, and he gets off (see "Getting off").

When Ana herself leaves, her animals go with her, lent or not, as always.

**What everybody sees:** on its card, whose it is and what she herself may do with it. Who else may do what only the owner sees, on its page.

### Tamed together, and claimed
Alone in a world an animal is hers as soon as it is tamed. In a room (`knock/claim.ts`, `Knocks.tames`, `claims`):

1. **Tamed · Unclaimed.** It belongs to nobody. It is awake, stands where it is, does nobody anything, and nobody can do it anything. The time until it is wild again stands on its card, over it and under the crosshair: `claimTime`, 5 minutes.
2. **She who fed it first is asked first**, with a card of her own, and nobody else can have it for `claimFirst`, 30 seconds. Passes she, or is she gone, silent for 4.5 s, down, farther than 3 m from it or without room for another, the next who helped is asked: those who fed it by when they began, then the others by how much they did.
3. **For everybody near it** as soon as somebody has let her time go by, or nobody is left to ask. Whoever has passed may still change her mind.
4. **Claimed.** The host hears one before the other, and that decides it. Only then is it given its levels on top, its number and its name.
5. **Nobody wants it:** it is as wild as before, the same level and the same points, for nothing about it was changed. Whatever anybody had of its trust is over.

One that was won over in peace (fed or stroked) goes the same way: she whose trust was full is asked first, then the others who had fed it.

Both times are in the world's settings (Taming). They go by the world's clock and stand in the save, and while nobody is in the room they don't run.

**What each has done** (`Part`): the venom that put it to sleep, the food laid before it, keeping it asleep, and what was bitten off a wild animal that had gone for it or for somebody beside it. What her guardians, her nestmates and her animals do counts as hers. Whoever did at least a tenth is one of the taming team, and if more than one took part, a quarter of the XP that bringing it down would give is dealt out among them (`helps` in `data/own.json`). It gives nobody the animal, and no right.

In the save that stands beside what is known of those that sleep: `parts` and `claim` in a `Drowsing`. What a room up to v3.0.107 had written (`by`, `fed`) is read into it.

### On the wire, in v3.0.108
| | Message | |
|---|---|---|
| phone → host | `shares` | this right of this animal is for these |
| | `asks`, `answers`, `recalls` | the four steps above |
| | `knock … does: 'claim'`, `'pass'` | she claims one that is nobody's, or lets it pass |
| host → owner | `hers` | as before, with `shares`, `team` and `led` in it |
| | `asked` | all the questions that wait for her |
| host → the others | `lent` | an animal of somebody else's: what its page needs, what I may do with it, and until when. Never who else may |
| host → all who are near | `drowsy` | as before, and `claim`: until when, and who is asked |

PROTOCOL is 28.

**Left out until there are real colonies:** animals owned by one, who speaks for it, `colony` and `k:3` meaning anybody, animals that stay awake while nobody they belong to is here, and one list of all that a colony has. What has to be there for it is: the owner is one word that can say `k:3`, `Ties` has a place for each question, and nobody but `may` ever compares an owner.

## Riding, and going about as it

**Her ant is a body in the world, always.** It is never taken away, hidden or drawn as something else. It can be seen, bitten, thrown and fed.

**Joshua, 2026-12-31, after v3.0.109:** ground creatures aren't ridden, they are controlled; mounting is kept for flying mounts; a Flyer never rides anybody; and during direct control her own ant becomes a protective companion instead of lying down. So:

| | **Controlling** (`steer`): every beetle and spider | **Riding** (`ride`): nobody yet, for what flies |
|---|---|---|
| Her ant | Goes along by herself and guards it (`control/Guarding.ts`) | Sits on its back and goes with it |
| Before it | Within 5 m of it, on her feet, out in the open, nothing in her jaws, in no web and no jaws, not badly hurt | Beside it (12 cm), and she is no Flyer. No longer than 0.6 of it, where `transportWeights` is on |
| How far | As far as it goes (since v3.0.115). The land is known finely for 4.4 km round whom the player moves, and beyond that the ground under her ant would be another one: at 4 km the player is back in her, and is told from 3.5 km on | As far as it goes |
| Her hunger and breath | Her own, as ever. She eats nothing by herself. A line says when she is hungry, and when that costs her | Go on as ever |
| She is hurt | She sees to herself. Below 30 % “Your ant is badly hurt”, once, and she begins no fight until she has half of it again. Below 15 % the alert, as an emergency. With less than 8 % left, or dead, the player is back in her | Off, if it throws her |
| It has no health left, or is put to sleep | Back in her ant | On her feet beside it |
| In a nest | Not begun there, and it never goes in | Off at the mouth, and it waits **(D12)** |
| In a web | She struggles and bites herself free, and a line says that she is caught | Off |
| Water | It never goes into any, and she follows by the way it went | The same |
| In the air | A Flyer goes along on her feet | |
| The connection drops | Nobody has it any more | Off at once, on the ground beside it |
| It is somebody else's | Needs the right. When that is taken back or over she is in her own ant | She gets off |

**What her ant does by herself** goes by what is most urgent. *Held:* in jaws or a web. *Falls:* she was thrown. *Backs:* somebody is after one of the two, and she is badly hurt or it would be her end: she keeps on the far side of the animal, or, with that more than 1.2 m off, runs from that one by herself. Of one who is too strong for her a line says so, once. *Fights:* whoever goes for one of the two, or whom the animal bites: with her own bite, and with her venom only if somebody has begun to put that one to sleep. *Follows:* half a metre to a metre behind it. She goes no farther than 45 cm from it, or from where she is, after anybody, down no hole, and gives up on whom she can't get at.

**Is a fight worth it?** (`control/threat.ts`) She has to have health for two of that one's worst blows. For fewer when it goes for the animal and not for her (0.6 of that), with each one who bites it as well, and when it has hardly any health left itself. Less than one blow is never enough. With somebody faster than she is right upon her there is no getting away, and then she bites.

**Following** (Joshua, 2026-12-31, for v3.0.115). Half a metre to a metre behind it, along the very way it went, at her own speed, with her own breath, up and down what it goes up and down. A wolf spider and above all a fly leave her far behind, and she comes after it for as long as that takes. Nothing makes her faster and nothing puts her there. Farther behind than five metres she goes from crumb to crumb of a long way (`guard/crumbs.ts`, one every 15 cm, for 600 m). Caught on something that let the animal by she looks for a way of her own for some seconds.

**Is she stuck, or only slow?** (`control/Stuck.ts`) She is watched from 1.5 m on, twice a second, and has caught up at 1.2 m. After thirty seconds without a break it is asked what she has to show for the last thirty: has she got farther along its way than ever before, nearer to it, or over ground where she hasn't been lately, up and down as well? If that comes to less than a fifth of what she could have gone at the speed she has just then, she needs help. Going round and round, to and fro, or pushing against a stone are none of the three. While the animal stays where it is, new ground alone counts for no longer than a minute. How far off she is never says anything.

**“Your ant needs assistance!”** (`controls/HelpCard.ts`) comes once, stays nine seconds and folds up into a small button under the player's plate, where it is for as long as she needs somebody. In a fight only the button comes. *Locate* puts a mark on her: on the maps, first on the compass, and in the world. *Return* is being her again. *Rescue* stands between the two (see Carried in its jaws). It goes when she has been getting on again for four seconds or has caught up, and doesn't come again within a minute.

**Carried in its jaws** (`control/hold.ts`; Joshua, 2026-12-31, for v3.0.116). Carry, drag and ride are three things, and this is the first. The animal the player goes about as takes up the player's own ant, and nobody else's so far.

- **Weight doesn't count for now** (Joshua, 2027-01-01: “temporarily disable enforcement of the new weight restrictions and weight-based speed penalties”). One setting of the world has it, `transportWeights`, off to begin with and on no page of the settings; only `control/hold.ts` asks it (`weightCounts`). Off, nobody is refused for what she or an inventory weighs, nothing is slower or leaps less far for its load, the animal's inventory takes as much as ever, and whoever rides may be of any length and weight. On, all that stands below about the load holds. What has nothing to do with weight holds either way: no jaws, full jaws, held by something else, too far off. All numbers behind it are there to be tried and are no approved balance. An ant that holds on to an animal by herself is a passenger: she takes up no jaws and no bite.
- **Who can** is in `data/hold.json`: every spider by its fangs (chelicerae), the stag beetle by its mandibles. A housefly has nothing to hold with. What each bears is a share of what it weighs itself: jumping 0.8, wolf 0.7, cane 0.5, grass 0.7, orb 0.5, widow 0.6, mimic 0.6, cellar 0.5, beetle 0.8. Joshua has confirmed them for now and looks at all of them again later.
- **The load**, with the switch on, is all of it in mg: she with what is in her inventory and in her jaws, and the animal's own inventory. Whoever holds on to it by her own feet is no part of that sum and never takes up the jaws (see Riding along on it). Against that stands what it can carry: its share, by its size, its points in carrying and the world's `carryTimes`. Over 90 % of it nobody is taken up, and nothing that would bring it over goes into its inventory meanwhile.
- **Its speed**: that share of its top speed is gone, and nothing of its slower paces. It leaps as much less far. A grown Worker leaves an ordinary wolf spider 96 %, an ant-mimic 30 %, a cellar spider 16 %. A grown Soldier or Flyer is too heavy for the last two, and so is a grown Worker for a cellar spider only a little smaller than usual. Combat Weight isn't read for any of it, and with nobody in its jaws everything is as it was.
- **Pick up** comes on the pill and lights up on its Carry button when she is within 7 cm of its jaws, before it and about as high. She comes the last bit by herself, and after two seconds the jaws reach for her, since she may be stuck. On the alert it is *Rescue*: only there when this animal can carry her as she is now, and from too far off it says so and shows where she is.
- **Meanwhile** she does nothing, and can be bitten as ever. What needs the part that holds her waits: for all nine that is the attack on the big button, which is grey until she is down. Leap, Shake off and every pace go on. Which needs what is data as well (`needs`).
- **Put down** she stands on free firm ground before it, or beside it or behind it: never in something, beyond a wall or over an edge. With no such place she stays in its jaws, and that is said. Back to ant puts her down first. So does less than 8 % of her health. When the animal goes down, the line breaks or somebody else's jaws get her, she is on the ground right there.

**Riding along on it** (`control/Passenger.ts`, `hunters/perches.ts`, `hunters/climbs.ts`; Joshua, 2026-12-31 and 2027-01-01, for v3.0.117). The third of the three, and there is no button for it.

- **Who is one.** Her own ant, when the player takes an animal over while she has had her feet on that very animal for 0.6 s (`rides` in `data/ride.json`). On its back, a leg or its head makes no difference, and she takes up no jaws. Beside it she follows, as ever. Nobody climbs on by herself later.
- **Nobody is refused** for what she weighs, how long she is or how many there are. Twenty Workers on one stag beetle have been tried, in a room of twenty players: all stayed on it.
- **What passengers weigh** is no part of what the jaws carry. Joshua’s proposal of 2027-01-01 for it (`riders` in `data/hold.json`, `riddenLight` in `control/hold.ts`): nothing as long as all of them together weigh no more than the animal, and from there on 5 % of its top speed for each 10 mg, at most 95 %. It is built and off, behind `transportWeights` like the rest. What they weigh is added up when somebody gets on or off or weighs something else, and not in every frame (`control/Riders.ts`).
- **Where she is on it** is a part of its body and a place on that part (`Perch`), never a place in the world. So she goes with a leg that swings.
- **Her way** is worked out once, on the animal as it stands still: along the leg to its hip and round to the top of it, then over the skin of the trunk by the shortest way to her seat, round its hips and not through them. How far along she is follows from the world's clock, the speed of an ant and the animal's size. So every phone has her at the same place of the same animal, whoever comes in later too, and the wire says it once. With no way she stays where she is. A leg that swings takes her along, as fast as it swings.
- **Her seat** is where nobody else stands yet, the best one first and then beside it. With the back full it is on the sides and between the others, where there is most room. There she lies low, as an ant at rest does. How she holds on there is told further down. The mandibles of the beetle can't be stood on in this game: who clings there stands on its head.
- **Climbing onto one that comes along** (Joshua, 2027-01-01). One of hers on foot would walk off from under her, for it goes when she goes. So it waits while she comes straight up to it over the last few cm, and holds still as soon as she has her feet on it, or is right at a leg and pushed against it, and for 2 s after she has let go (`boards` in `data/ride.json`, `OnFoot.holdsFor`). Only for her own ant, and not in a fight or while it runs from somebody. What she tells it goes before: told anew to follow it goes on, until she comes to it once more. Only with her standing on it, and told to follow her, it stays where it is, or it would go round and round.
- **Six feet that hold on** (Joshua, 2026-12-31 and 2027-01-01, since v3.0.118; `feet` and `holds` in `data/ride.json`).
  - **Each foot** stands at a place on a part of the animal (`Perch`, `control/Footholds.ts`) and goes where that part goes. It never slides. When the joints or her own crawling have drawn it too far from where it belongs under her, or another part has come over its place, it is lifted and set down anew: three at the most at one time, and the other three hold. Lying at her seat she sets her feet on the trunk rather than on a leg that goes to and fro. Two on one animal don't set their feet in one another's.
  - **Her legs** are bent by what bends them everywhere (`ants/antLegs.ts`, `ants/grip.ts`). Only where the feet go is new.
  - **Her body** (`control/Clings.ts`) is a little low as she crawls, and at her seat only a third as high as usual. Lying there she breathes, looks about with her head and moves her feelers. She sways against speeding up, braking and turning, rocks a little with one that walks, and never farther than her legs reach. When it shakes itself, leaps or charges she presses herself down. All of it comes from how the animal moves and from the world's clock, and nothing goes over the wire. Only which of her feelers is where may differ from phone to phone.
  - **A leg that whips round** takes her feet along, and her body comes after, by up to a third of her length. It is softer that way, and still fast: one leg of a cane spider swings by more than a centimeter in a sixtieth of a second when the animal is turned as sharply as it can be.
  - **Back to ant**: she lets go foot by foot, and stands on it as on anything else.
  - **The mandibles** of a beetle can be stood on and crawled over as its legs can, each in three pieces (`JAW_BARS` in `hunters/places.ts`). Only those of a beetle that is somebody's: a wild one bites with them.
  - **Whoever stands on one by herself**, and isn't taken along by anybody's wish, trembled for the others. Now her phone says where on it she is (`control/Stands.ts`, the ask `stands`): when she gets on or off, when she has gone a millimeter farther, four times a second at the most, and every 5 s standing still. The host looks whether she can be there and passes it on to whoever is near. They draw her there, with her feet as above. Since v3.0.120 on wild ones too.
  - **What it costs**: on a stag beetle 0.01 ms a frame for one Worker, 0.08 ms for six and 0.24 ms for twenty, on the machine it was built on. For ants that are drawn without legs, or that nobody looks at, nothing of it is worked out.
- **A Flyer** goes the other way: down the nearest leg and to the ground, and follows.
- **On the housefly** (Joshua, 2026-12-31 and 2027-01-01, since v3.0.119).
  - **Its parts** (`insects/fly/parts.ts`): head, thorax, abdomen, six legs in three pieces each, and two wings as flat plates, read off the model it has. Where each of them is just now is read from its bones as it is drawn (`insects/fly/drawn.ts`), so what she holds on to is what is seen. With nothing drawn it stands as in its model. Somebody's fly is solid by these parts, in the air as well; a wild one is as it was.
  - **Her seat** is on the thorax between the roots of the wings. From a leg, the abdomen or a wing she crawls there in about a second. Taken, the next one is beside it, on the abdomen or on the head. Nobody's seat is on a wing, and no foot is set on one that beats.
  - **Taking off** waits while somebody is on a wing of it, whoever that is, and while a Flyer is still getting off. That is said once, and it goes by itself as soon as the wing is clear. Somebody else's ant who stays there keeps it down for as long as she likes.
  - **In the air** she stays on, whatever it does by itself: her seat is a place on it, and no speed of it counts for that. It flies and is steered exactly as without her.
  - **Back to ant in the air**: it lands first, by its own flight, on the nearest place that is dry and level (`OnWings.goodPlace`, up to 14 m round), and that is said. So it does with less than 8 % of her health left. With no such place in reach she is told that there is no land near, and the player stays the fly. Nobody is ever put down in the air or on water. Out of breath over water it comes down on it and floats, with her on its back.
  - **She falls** when it is brought down in the air: from where she is and as fast as it went, by the game's own falling, and into the water like any ant. A web that catches her takes her off it.
  - **One that only comes along** holds still while she climbs it and as long as she is on it, as those on foot do (`companions/Boarding.ts`). Is she on it up there, it comes down with her.
  - **Somebody else's ant** who stands on one that takes off goes along by her own feet.
  - **What a load does to it** is built and switched off with the rest of the weights (`transportWeights`; `riders.air` in `data/hold.json`): it carries 0.3 of its mass, over that it doesn't take off, and it loses up to 0.6 of its speed and climb. All of these are proposals. By them a Worker costs it four tenths of its speed, and a Soldier is too much.
  - **The next one that flies** needs a table like `FLY` with the names of its bones, a line in `hunters/bodies.ts` and its seat in `data/ride.json`.
- **Meanwhile** following, being stuck, the alert and Pick up rest. She can be bitten. Thrown, in other jaws or in a web she is off it and follows again from there.
- **Back to ant**: the animal stops, and then the player is in her, on its back, where she is just then, and walks off it. It waits as long as she is on it.
- **In a room** the host keeps it beside `jaws` (`Rein.sits`), in its memory only. Whose line breaks is on the ground beside the animal.

**Back to ant** leaves the animal where it is (Joshua, 2026-12-31: “remains where it physically was, rather than teleporting behind her”; `Companion.isLeft`). Then it does what it was told: one that comes along turns round and comes on its own feet or wings, no faster than those go. Farther than 6 m from her it waits there until she is nearer. From 2.5 m on the map and the compass show where. Until it is with her again neither of the two rules that set one down behind her holds for it, far behind or stuck. They still do when she has been on a journey or wakes up at home, and when the game is opened again. One that was lent and is given back or taken back stays where the borrower had it just the same, and its owner is told where that is.

**What waits there is in the world for everybody** (v3.0.117; Joshua, 2027-01-01: “retain its real world position and state. Other players should see it”; `own/Waiting.ts`). Until v3.0.116 it was gone for the others a tenth of a second after she let go of it. Now it has its place, its height, its heading, its health and its name, whoever is near, and nobody need be. The first player's phone within 6 m walks it, as it would a wild one (`hunters/Kept.ts`): it stands there, looks about, comes back to its place, and bites back whoever goes for it, unless it was told to be passive. It can be looked at, hurt and brought down. A fly, an aphid or a worm just sits there, and one that was in the air has come down. With nobody near it costs nothing. It is so with every animal of hers that she has gone away from, those told to stay too. When she leaves the room or loses her line it is gone with all of hers, as ever, and there again when she is back.

**Put somewhere else** she is only when she is inside the ground or a stone, where nobody can be, for two seconds: then back where she last stood.

`Recruited.steered: 'player'` is there already for "somebody goes about as it". Who, and since when, is only in the host's memory (`Reins`: animal, player, riding or steering): after a restart nobody rides, and no save can be stuck with a rider.

**Getting off.** She steps down on whichever side is free, never into the ground, water or something that stands there (`control/off.ts` asks the surface, first to its left and its right, then all round it; with no such place she is on its back and walks down). In the air the first press lets it land, and a second one within 2 s lets go: then she falls, and a Flyer opens her wings.

**Where she sits** is one part of the trunk (`eggs` in each `pose.ts`) and how far ahead of its middle: `seat` in `data/ride.json`. How high and how steep it is there follows from the part itself (`hunters/saddles.ts`), so she goes with it whatever the animal does. On the head-breast of the wolf, cane, grass and jumping spider; on top of the wing cases of the beetle; and on the abdomen of the orb weaver and the widow, whose head-breast is too short for her: there she stood in the abdomen.

She may be no longer than 0.6 of it **(D8)**: a grown Worker (0.45 cm) fits on all of these but the fly, a grown Soldier (0.6) too, a grown Flyer (0.8) on the beetle, the wolf, cane, orb and grass spider. A fly takes a Worker until she is nearly grown. The ant-mimic (0.6 cm, its back 1.5 mm wide) and the cellar spider (a body on eight threads) are for nobody. What she weighs, and what is in her bag, counts as its load (`bag/laden.ts`), so it is slower for it by the numbers that are there.

**Which kinds can be ridden or steered at all** is the table of v3.0.107, `canBe(species, what)`, and nothing here keeps a second one. Which of them come first is **(D11)**. A right without that is worth nothing, and that without a right neither.

### One seam: whom the stick, the camera and the buttons move
Today that is `World.body` everywhere, in some 200 lines of `scene/World.ts`. It becomes two things. `body` stays HER ANT: life, hunger, jaws, bag, quests, guardians, what she discovers, and the pose this phone sends. New is `steered`, whoever the player goes about as, and by itself that is her ant:

```ts
/** Whom the player moves just now: her own ant, or an animal (`control/contract.ts`). */
export interface Steered {
  readonly name: string;                     // 'a3', or 'o:7'
  readonly length: number;                   // cm: how far off the camera is
  readonly body: AntBody;                    // where it is, for the camera and all that goes by a place
  step(wish: AntIntent, dt: number): void;   // the same wish a thumb makes for an ant
}
```

By `steered` go: the stick and the lock (`course`, `pacing`, `cruise`), the camera, the crosshair, what is heard, and what is laid out round the picture (`detail.update`, `island.update`). While she rides, both are in one place, and only the first three matter. That is why riding comes first, and why taking one over stays near her ant: a phone lays the pebbles out round one place, and wild animals are awake round one place. Sending a fly to scout far away needs a second such place, and is for later.

**What each kind does with the wish**

| | Moves by | Buttons |
|---|---|---|
| Beetle, spiders on foot | `Tread`, `Moves` and `Feet`, as now. A mind that serves is told one thing more, `Serves.reins`: which way, how fast, and which deed. With reins it decides nothing by itself | Its own attacks (`attacks` in `data/hunters.json`) with their own signs, times and breath. No new numbers |
| Jumping spider | The same, and `Leap` to where the crosshair is, if the way is free | Leap |
| Climbing | Not `Tread`, which keeps on top. `ants/walk.ts` rolls a ball over anything, and `Feet` finds places on any side: with a ball of the spider's size that is to be tried first on a trunk | |
| Housefly | Done (v3.0.114): all of `ants/motion.ts` with its row in `data/flight.json`, on its feet as well. Land brings it down on its wings | Feed, Ascend, Descend, Take off, Land |
| A worm, later | `insects/worm/crawl.ts`: the head goes where the thumb points, the rest follows. Under the ground its own tunnel, with the camera on `Rail` | Dig |

### In a room
- **The rider's phone walks it** (`walkerOf`), over `BeastLine` like any other animal, for as long as it lasts. The owner's phone gives it up and takes it back, as wild ones are handed on today. No other message is needed for where it is.
- **The rider isn't sent as somebody who walks.** `rides` says once who is on whom, like `hangs`, and again to whoever comes near. Each phone sets her on the animal as it draws it, so she never trembles beside it. Her own pose is still sent, for those far off and for the host.
- **The host checks**, before and while: the right (`may`), the kind (`canBe`), the length, that she is beside it, that nobody else is on it, that it is awake and well. Her speed is then judged by what the animal can do (`Host.topSpeed`), and she has to be within its length of it. A leap or an attack is judged as today (`onStrikes`), by who walks it.
- **What it bites** stays wild animals only, whoever steers it. No player and nobody's animal can be hurt by one until there are fights between players **(D7)**.

## What each release has in it

**v3.0.108 Shared animals.** Done: taming together and claiming, the taming team, the page to share, asking, lending, taking back; an animal follows whoever told it to, and her phone walks it. *Without:* healing, riding, colonies.
**v3.0.109 Riding and control.** Done, alone and in rooms: `Steered`, `Reins`, `Serves.reins`, the seats; getting on and off; those on foot, ridden and steered, their own bite and the jumping spider's leap; what happens to her ant. *Without:* the fly, climbing, a second place far away.
**v3.0.110 Rooms and speed.** Done: measured with up to 12 players ([ROOM-COSTS.md](ROOM-COSTS.md)), and played through with three (`tests/game/roomTogether.test.ts`): an owner who leaves, whose line breaks, who takes one back in the middle of a leap or a fight or from far away, phones that are locked or closed, the server started again, rooms saved by v3.0.103 and v3.0.105. What was found and mended: whoever rode an animal whose owner left went on for seconds without it, or was stuck in it from afar.
**v3.0.112 Control, by Joshua's direction.** Done: no riding on the ground, her ant guards, the animal's own bars and eyes.
**v3.0.114 The fly, and each one's own buttons.** Done: going about as a housefly, alone and in rooms; what each animal does stands on its buttons. *Without:* anybody who rides one.

**v3.0.115 Her ant as a companion.** Done: everything above about following, being stuck, the alert, what she takes on and how far off she may be. *Without:* being carried out of where she is stuck.
**v3.0.116 Carried by the animal.** Done: Pick up, Put down and Rescue for the player's own ant, the load and what it leaves of its speed, Back to ant without the animal being set down behind her. *Without:* sitting on one, dragging, other people's ants, one that can't stand, anybody who flies and carries. Nor does an animal climb yet with her or without.
**v3.0.117 Her ant as a passenger.** Done: everything above about riding along, alone and in rooms, on all nine kinds on foot. *Without:* the grip of six feet and swaying (v3.0.118), anybody on what flies (v3.0.119), climbing on while the player is the animal already, guardians who climb on by themselves.

**v3.0.118 Six feet that hold on.** Done: everything above about her feet, her crouch, swaying and breathing, for her own ant and everybody else's who rides along or stands on an animal of somebody's, and the mandibles. *Without:* guardians who stand on one by themselves, those who stand on a wild one, and anybody on what flies.

**v3.0.119 Into the air on a housefly.** Done: everything above about the housefly, alone and in rooms. *Without:* any other one that flies, holding on to a wild one, wings that take harm, and what a load costs (built and off).
**After that, each by itself:** climbing; the worm; dragonflies and butterflies; colonies and allies.

**v3.0.120 Holding on by herself, and two combat buttons** (Joshua, 2027-01-01: “Two combat buttons — Bite and Sting — while gripping, climbing and holding on happen naturally”). Done:

- **How she is on an animal**, wild or somebody's, is one of five words (`fight/attach.ts`, the same file on the phone and at the host): `feet` she stands or climbs, `slips` her feet are losing it, `jaws` she dangles with no foot on it, `both` her feet are set and her jaws are shut as well, as while she stings, `off`. It changes only when something happens. Walking on and off it takes no button. `Holds.ts` keeps where she is: standing, or hanging from the very spot her feet slipped from.
- **Skins** (`data/surfaces.json`): each part of each kind has one of eight (smooth shell, soft joint, moist, dry, hairy, thin leg, wing, plain chitin), and each of those two numbers, for feet and for jaws. **None of them is approved.** The shell of a beetle is poor for both, its waist and its legs are good for jaws, a worm is better for jaws than for feet, a spider's hair is best for feet.
- **Slipping.** Her feet have a hold that wears by how wild the animal is and by the skin, her caste, how grown she is, her breath and its size, and comes back in 8 s while it is calm. What an animal throws by shaking itself is one hard jolt against it: on shell, chitin or a leg that is the end of a grown Worker's hold, in a spider's hair she keeps a little and goes by the next one. On a calm animal nothing wears, and on somebody's own nobody slips. Whoever stands on the ground beside it is thrown at once, as before.
- **Her jaws by themselves.** After 0.15 s they have caught hold or not. How likely that is follows from the skin there, how strong they are and how wild it is, never under 5 % and never over 92: a grown Worker on a shaking beetle 25 % on its shell, 83 on a leg and 90 at its waist. The lot is drawn from her name, the animal's and the world's clock, so phone and host draw the same one, and the host has the last word (`Referee.ts`). Caught, she dangles (`fight/dangle.ts`), and everything wears and costs as with Grip: 2 % of her stamina a second. Missed, she is thrown as before.
- **With something in her jaws** there is no such hold. She keeps what she carries, is thrown off with it and is told why: dropping it for her would be a loss she hasn't asked for.
- **Dangling**, the stick toward the animal brings her feet back on in half a second, longer while it throws itself about. She can bite and sting meanwhile. A shake that hits her while she dangles throws her off for certain, as it did with Grip.
- **Hop** off it is the hop there is, and the speed of what she stood on goes on with her. Dangling she only lets go and falls, and a Flyer may open her wings.
- **Passive is not restraint.** Looked up: Grip never slowed, tired or held back an animal. What one does about somebody on it, it shakes itself, and that costs its own breath, it does alike for feet and for jaws. So there was nothing to keep but the word: `restrains` in `attach.ts` says no for all five.
- **Sting**: her jaws close on the skin, her abdomen bends, in and out, her jaws open, all in a second. That is how it looks, and nobody feels the jaws. What a sting does, when and for how much is untouched, for all eight (`holdsOn.test.ts`). If she dangled before she still does.
- **No Grip button** on the screen, in the hotbar, on the Abilities page, among the keys, on a controller or in the lessons. Its place beside Bite stays free, so nothing has moved. What was kept with it (`dominion.layouts`, `dominion.keys`, the bar of up to v3.0.110) is read without it, everything else stays where it was, and it is written down beside the old one, which an older version still finds. The ability itself stays in the table for the host and for nestmates, who hold on as ever.
- **In a room** `stands` says how she is on it, wild ones included, and the lot goes with the ability `grip`. PROTOCOL 35.

*Without:* the mandibles of a wild beetle, which still aren't solid; any sign on the screen of how long her jaws will hold; standing on a wild housefly or an aphid; and on a worm the others see her where her phone says, for a worm has no parts to tell a place by. *Later, each by itself:* how each kind shakes somebody off, a screen that shows only what can be done, and parts of the body that can be held fast.

### How riding is built, and where that is not as it was planned
`control/HerAnt.ts` and `control/Mount.ts` are the two that can be moved. `control/Saddle.ts` is the phone's part: it asks the host, believes only what the host says (`link.beasts.rideOf`), sets her on the seat when the animal has moved, sees when it is over, and says why in one line. `control/Reins.ts` is the host's book of who is on what; `Host.onRides` looks at the right, the kind, the size, how near she is and that nobody else is on it, and `mindReins` looks again at every step. On the wire it is one message (`rides`). A mind that is steered (`Serves.reins`) goes where the stick says by its own feet, speed, breath and load, and decides nothing by itself: it runs from nobody and springs at nobody.

- **Control is on its card**, not on the wheel. While she has it Back to ant is where Grab is. Mount will stand there too, for what can be mounted.
- **Its main button** has the name of what it does (Pounce, Charge, Dart, Lunge, Bite) and goes for the wild worm, spider or beetle right before it, as the animal would by itself: its own sign, blow and breath. It tries for 3 s, and the stick ends that. Afterwards it stands for a moment, as after any blow. No player, nobody's animal, and no fly or aphid.
- **Shake off** is the beetle's: whoever stands right at its sides is thrown. The spiders have none, for only ants can be on their backs, and those are her own. And nobody has Silk: a spider has that for whoever hangs in her web, and one that is somebody's has no web.
- **The fly** has no bite. Feed sends it to something it likes within 60 cm, where it eats until it has had enough or the stick is pushed. How high it is counts in the 6 m from her ant.
- **Hop** is the jumping spider's leap, a bit ahead of it and not where the crosshair is.
- **From behind it or out of its own eyes**, by the View button. Nothing is signaled or eaten meanwhile, and nothing carried but her own ant.
- **The big bars are its own**, with its name, level and picture; her ant's health is small beside them, and blinks when it falls.
- **Orders** aren't heard by one that somebody is on.
- **Somebody else's** is its owner's again when the ride is over, unless it went along with the rider before. Only that changes: taken back, given back or with its time up, it stays where it is (v3.0.117). Then it does what it was told: near enough it comes on its own feet, and else it waits, and its owner is told where. If she has as many with her as the world lets, it stays there as one that was told to.

### What is in the code already
All of v3.0.108. `own/contract.ts` (the record, and reading it safely), `own/rights.ts` (`may`, sharing, lending, taking back), `own/Requests.ts` (asking), `own/wire.ts` (what is said between phone and host), `own/Lender.ts` (the host's part: it answers those messages, and sees to it a few times a second that nobody leads what she may not any more). On a phone `tame/Hers.ts` knows what is hers, what is lent to her and what this phone walks; the pages are `controls/AnimalShares.ts` (Share, the third tab of an animal's page), `controls/AskedCard.ts` (the question) and `controls/ClaimCard.ts` (who claims it), and the card of somebody else's animal is `theirsCard` in `inspect/cards.ts`. Claiming is `knock/claim.ts` (the rules) and `knock/Knocks.ts` (the host's part). Numbers are in `data/own.json`, but for the two in the world's settings. In a world of one's own none of it shows.

**A hand-over has no gap.** The host first tells both phones who walks it, then lets the new one have it where it is. The old one goes on drawing its own until it hears of it from the other, for 1.5 s at the most.

## What Joshua decides
| | Question | Until he says otherwise |
|---|---|---|
| D7 | Can a ridden or steered animal hurt other players or their animals? | No, until fights between players are there |
| D8 | How big may a rider be? | Up to 0.6 of the animal's length |
| D9 | Can my ant be hurt while I steer an animal? | Yes. Decided: she defends herself, and I stay with the animal |
| D10 | How far may I steer one from my ant? | 6 m, and she comes after it |
| D11 | Which can be ridden and steered first? | All on foot that the table of v3.0.107 allows. Ridden: decided, none on the ground. Steered: stag beetle, jumping, wolf, cane and grass spider, widow, orb weaver, ant-mimic and cellar spider, and since v3.0.114 the housefly. The worm later. Aphids never |
| D12 | Do animals come into nests? | No. They wait at the mouth |
