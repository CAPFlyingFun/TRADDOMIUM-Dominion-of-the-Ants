# What a room costs

Measured on December 31, 2026, for v3.0.110. The real host, the phones' real links and the animals' real minds, over wires that count every byte (`tests/game/roomCosts.test.ts`), 30 seconds each, all players within about a meter of each other, which is as dear as it gets. To do it again: `ROOM_COSTS=all npx vitest run tests/game/roomCosts.test.ts`.

## Each phone, every second

Bytes, and in brackets how many messages. The versions up to v3.0.109 are measured with the very same scenes. Where two columns are alike nothing has become dearer.

| Players | What goes on | Phone sends: v3.0.104 | v3.0.109 | **v3.0.110** | Phone gets: v3.0.104 | v3.0.109 | **v3.0.110** |
|---|---|---|---|---|---|---|---|
| 2 | all stand still | 3 (0.5) | 3 (0.5) | **3 (0.5)** | 14 (0.5) | 14 (0.5) | **14 (0.5)** |
| 2 | all walk | 385 (15) | 385 (15) | **385 (15)** | 580 (15) | 589 (15) | **589 (15)** |
| 2 | and 12 wild animals about | 727 (19) | 727 (19) | **755 (19)** | 922 (19) | 931 (19) | **959 (19)** |
| 2 | and all fight those | 1,701 (25) | 1,701 (25) | **1,722 (25)** | 1,895 (26) | 1,904 (26) | **1,873 (26)** |
| 2 | and each has a tame one along | 1,001 (22) | 1,001 (22) | **1,021 (21)** | 1,112 (21) | 1,121 (21) | **1,090 (21)** |
| 2 | and one is ridden, one unclaimed | | 1,174 (23) | **1,200 (23)** | | 1,218 (22) | **1,192 (22)** |
| 6 | all walk | 385 (15) | 385 (15) | **385 (15)** | 1,933 (15) | 1,941 (15) | **1,941 (15)** |
| 6 | and 12 wild animals about | 517 (17) | 517 (17) | **526 (17)** | 2,559 (26) | 2,568 (26) | **2,615 (25)** |
| 6 | and all fight those | 1,449 (25) | 1,449 (25) | **1,455 (24)** | 5,840 (60) | 5,849 (60) | **5,870 (60)** |
| 6 | and each has a tame one along | 794 (20) | 794 (20) | **802 (20)** | 3,352 (37) | 3,361 (37) | **3,349 (36)** |
| 6 | and some ride, control, borrow, one unclaimed | | 879 (20) | **891 (20)** | | 3,811 (53) | **3,811 (53)** |
| 12 | all walk | 385 (15) | 385 (15) | **385 (15)** | 3,961 (15) | 3,970 (15) | **3,970 (15)** |
| 12 | and 12 wild animals about | 463 (17) | 463 (17) | **469 (17)** | 4,755 (30) | 4,763 (30) | **4,829 (30)** |
| 12 | and all fight those | 1,330 (24) | 1,330 (24) | **1,339 (24)** | 10,848 (95) | 10,857 (95) | **10,936 (98)** |
| 12 | and each has a tame one along | 742 (20) | 742 (20) | **746 (20)** | 6,448 (58) | 6,457 (58) | **6,449 (57)** |
| 12 | and some ride, control, borrow, one unclaimed | | 749 (19) | **754 (19)** | | 6,578 (75) | **6,581 (75)** |

v3.0.105 is the same as v3.0.109, give or take a byte, in every scene both can play. Who walks the most animals sends up to twice the mean. The busiest phone of all sent 2.9 KB a second.

**What v3.0.110 changed**

| | v3.0.109 | v3.0.110 |
|---|---|---|
| One player who rests among 12 wild animals, messages a second | 4.7 | 2.5 |
| How it is with tame animals (`hers`), to their owners: 12 players with one each, bytes a second in all | 620 | 0, until a bar has moved by 1 % |
| The same for one player who owns 20 that stand about, bytes a second | about 900 | 0 |

The few bytes more in some rows are animals that stand still: they are told of exactly once a second now, all together, and it used to be every 1.05 seconds, each by itself.

## What the new things cost

All phones together, bytes a second, 12 players, 3 riding, one of them on a borrowed one, 2 controlling, 1 animal unclaimed:

| Message | When | v3.0.109 | v3.0.110 |
|---|---|---|---|
| `rides` | only when somebody gets on or off, to everybody in the room | 0 | 0 |
| `lent` | when it changes, to whoever may do something with it and is within 10 m | 56 | 0 |
| `hers` | when it changes, to its owner | 624 | 0 |
| `drowsy` with the claim | when it changes, to those within 300 m | 75 | 75 |
| `beasts` | where animals are, up to 10 times a second, within 10 m | 38,508 | 39,221 |
| `view` | where players are, 15 times a second within 20 m | 38,364 | 38,364 |

So sharing, claiming and riding cost next to nothing. What costs is animals and ants that move and are seen.

## The server's time

| Players | The rules alone (`Host`), ms of each second | The real server on this machine, sockets and all (`scripts/room-server.mjs`, two running animals to each player) |
|---|---|---|
| 2 | 1 to 6 | 28 |
| 6 | 1 to 9 | 62 |
| 12 | 2 to 19 | 126 to 142 |

Most of the real server's time is spent on sending: 1,600 messages a second with 12 players. The computer had other work to do meanwhile, so the numbers go up and down by a third from one time to the next. Cloudflare's own machines will differ.

## The saved room

| | KB | Writing it down, ms |
|---|---|---|
| 2 new players, 6, 12 | 6, 15, 27 | under 0.5 |
| 12 players with one tame animal each | 34 | 0.4 |
| 12 players with 20 tame animals each | 132 | 0.5 |
| 12 players with 100 each, as many as anybody may own | 603 | 2.3 |
| 1,000 players known, 12 of them here with 20 each | 888 | 1.2 |

No piece of it may be larger than 2 MB. It is written every minute, and in a fight every 5 seconds at the most, only the pieces that have changed.

## The free day

100,000 requests, and 20 messages from phones count as one. One phone lasts, all phones added up:

| | Messages a second | Hours |
|---|---|---|
| walking | 15.5 | 36 |
| with wild and tame animals about | 20 | 28 |
| riding, or in a fight | 25 | 22 |
| resting among wild animals | 2.5 (4.7 before) | 220 |

Besides, all rooms together may be open for about 28 hours a day.

## Seen, and left as it is

- **One message for each phone that walks animals.** With 12 players each phone gets up to 98 messages a second. They could go out as one with every step of the server, 20 a second, if each animal in it had its own time. There is no room for that in the forty bytes, so it takes a new PROTOCOL. Worth doing with the next one that is needed anyway.
- **Who rides says where she is 15 times a second as well**, though it follows from the animal. A quarter of that would do, and would save 11 of her 25 messages. But the host goes by that place when somebody strikes her, and would have to take it from the animal instead.
- **A whole profile every 10 seconds** while she does anything that is counted: 160 bytes a second. Sending is free, and the numbers on her pages stay right.
