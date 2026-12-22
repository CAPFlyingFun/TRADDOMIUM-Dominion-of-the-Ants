# How it fits together

```
menu ─► Game ─► World ─┬─ Island          ground survey, sea, sky, weather, plants
                       ├─ GroundDetail    everything smaller than the survey
                       ├─ CombinedSurface "how far is the nearest surface, which way is out?"
                       ├─ Controls ─► AntCamera ─► stepAnt ─► AntBody
                       ├─ AntView (mine, and one per other ant)
                       ├─ Hud
                       └─ WorldLink ─► the host (inside this phone, or on the server)
```

`src/game/scene/World.ts` is the only file that knows all of them. One frame, in order: read the thumbs, turn the camera, move the ant, tell the host, place the camera, stream and light the island, draw everyone.

## Who owns what

| Folder | Job | Contract others rely on |
|---|---|---|
| `src/game/world/` | the island, the grid, which territories are awake | `Island`, `grid.ts`, `territories.ts` |
| `src/game/ants/` | what ants are, how they move, how they look | `AntBody`, `AntIntent`, `AntPose`, `stepAnt`, `AntView` |
| `src/game/controls/` | thumbs, cameras, on-screen information, test panel | `ControlFrame`, `AntCamera`, `Hud` |
| `src/game/net/`, `worker/` | host, messages, rooms, solo loopback, the server | `WorldLink` |
| `src/game/ground/` | bumps, pebbles, twigs, leaves, stems, trunks as things to stand on | `SurfaceWorld`, `SolidSource`, `GroundDetail` |
| `src/game/scene/`, `app/`, `ui/` | joining it together, menu, loading | |

Change a contract only when both sides change in the same commit.

## Places
- The island is a square 5,600,000 cm across. North is −wz.
- **Grid square:** 875 m, 64 × 64 of them, `A1` to `BL64`. The unit that streams.
- **Territory:** about 109 m, 8 × 8 in each square, written `BJ22-b5`. The unit that is awake, drowsy or asleep.
- The game starts at Keālia, territory `BJ22-b5` (`world/start.ts`).
- `WorldPoint {wx, wz}` is true position. `toLocal` gives where to draw it. The drawing origin moves as you travel, so convert every frame.
- Heading: ahead is (sin h, cos h) in (wx, wz). Looking along +wz, right is −wx.

## Standing on things
`SurfaceWorld.nearest(at, height)` returns the signed distance to the nearest surface and the direction out of it. Floors, walls, ceilings, stems and pebbles are all the same question, so there is one way of walking.

Solids are capsules, ellipsoids and rounded slabs in world centimetres. `solidsNear` may return too many; it must never miss one.

## Drawing
Two pictures per frame from the same eye (`scene/TwoPass.ts`): 60 m to 60 km, then 0.4 mm to 60 m on top. The sky, sea and fog are given the far camera. Only what is marked with `reachesFar` is in the far picture, so pebbles, grass and ants are drawn once.

The ground near the ant (`ground/`) is its own fine mesh, and the island's big sheet is cut away under it. Both run the same paint code, so there is no edge. Shadows come from two maps: the island's (a tree's shade, about 1 cm a dot) and a palm-sized one round the ant (`ground/NearShadow.ts`) for pebbles, stems and legs. Anything new that stands near her should use `nearSunLoop` and `SKY_SHARE`, or it will look lit by a different sun.

Each ant has a real form and a light one for when she is small on screen (`ants/AntView.ts`). Up close, every foot asks the surface where to stand (`ants/grip.ts`).

Plants grow out of the survey; fallen leaves and twigs are set down on the bumps (`engine/world/objects/seat.ts`). The renderer and the climbing both ask it, so what is drawn is what is climbed. At ant size a gap of a few millimetres is a plant floating overhead: anything new must start a little under the ground.

In the air there are three things that must stay apart: flying and falling (`ants/air.ts`), and the hop (`ants/hop.ts`). A hop is a curve against time with its own height, two timings and a farthest distance, all world settings; it never touches gravity. Below where it began it turns into a fall. A fall is weight against drag (`ants/aero.ts`): SI units, a fixed 1/120 s step, outlines measured once from the models, no speed limit written down. Wind, gliding and wing lift are not in it yet; wind needs the host to know it too. The host allows a wingless ant exactly the hop its world has, plus a little (`hopLimits` in `net/Host.ts`).

The stick stands where the thumb landed, and its padlock above it, until that touch ends or, locked, until she is unlocked (`anchor` in `controls/Controls.ts`). Neither ever follows a thumb: a padlock that moves can't be reached.

What a player sets for herself is `mine.ts`, kept on her phone and never sent. The world's settings are kept for solo only (`app/savedWorld.ts`); a room's live on the server and are never mixed with them. Both write down only what differs from the defaults. `controls/gearbox.ts` turns it into a share of her top speeds (`gear` in `AntIntent`, never above 1) for Adaptive, Slow and Normal. The movement lock is `controls/travelLock.ts` (on, off, stuck) and `controls/course.ts` (her heading, apart from the camera's). It holds the stick up for her and nothing more: it never steers round anything. That belongs to AI ants, later. The blur is `scene/SpeedBlur.ts`: it goes by her real speed in every mode, and is drawn over the finished picture only while it shows.

## Online
Every world has a host (`net/Host.ts`), and the host keeps the territories (`world/territories.ts`). Playing solo, the host runs inside the phone and is spoken to through a loopback, so solo and online are the same code. Phones say where they are; the host checks how far that is against the room's own settings and refuses what is impossible. Room settings go to every phone that joins. The host doesn't know the ground, so it trusts a phone about what is underfoot; it checks speed, time in the air and the edges of the island.

The server is `worker/`, named `dominion-relay`. How to put it up: [worker/README.md](../worker/README.md). `npm run relay:try` plays two people in one room on this computer.

World ants fill a territory up to its population and give places up to players. Helper ants belong to a player and are never removed to make room. When they get senses, they follow [SENSES.md](SENSES.md): a brain is given what it noticed, never where the players are.

## Settings
`src/game/settings.ts`: defaults → the world's own → the live test panel.
