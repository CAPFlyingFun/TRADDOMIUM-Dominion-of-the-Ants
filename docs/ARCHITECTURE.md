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
| `src/game/dev/` | the stress test (Settings → You → DEV) | |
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

**Sharpest close to her** (`scene/sharpness.ts`, `SHARPNESS_LEVELS` in `settings.ts`). A picture has one sharpness, so "By distance" draws the frame in layers and lays them over one another from the back (`renderLayers` in `TwoPass.ts`): 3x to 10 cm past her, 2x to 20, 1x beyond, each going over into the next from 3 cm before that place to 3 past it. The places lie straight across the line of sight, at the eye's distance to her plus those numbers. Inside a fade both layers are drawn, and the farther one's finished picture is mixed over the nearer by panes standing in the scene (`Paste.mix`): the depth test alone decides how much of it lands where, so no shader has to know, and nothing solid is ever see-through. What really is see-through would be blended twice in a fade; the sea is drawn apart there for that reason (`slab`), and anything big and see-through that comes near her later needs the same. The sky is 2x on a phone and 3x on a computer. Plain 3x, 2x and 1x are drawn as one picture. `CloseUp.ts` leaves plants with nothing near out of the close layers. Two things to know. The layers' pictures are made so that three.js paints them in the screen's own colours (`isXRRenderTarget`, `RGBA8`); without both, the colours shift or nothing arrives. And the sea is pushed back a little in depth so that sand wins at the waterline; in one picture, which begins 0.4 mm from the eye, that push is metres at 50 m and hides shallow water, while in the layers it is right.

**FPS** (`scene/frameCount.ts`) is frames counted over half a second. It is a count, not a running average, so it moves when the game does. Beside it stands the slowest moment: what the FPS would be if every frame took as long as the longest one of the last three seconds.

The ground near the ant (`ground/`) is its own fine mesh, and the island's big sheet is cut away under it. Both run the same paint code, so there is no edge. Shadows come from two maps: the island's (a tree's shade, about 1 cm a dot) and a palm-sized one round the ant (`ground/NearShadow.ts`) for pebbles, stems and legs. Anything new that stands near her should use `nearSunLoop` and `SKY_SHARE`, or it will look lit by a different sun.

**The sky is drawn, not photographed** (`world/drawnSky.ts`, from Galaxy Defenders: Motherlands). It is handed to the engine's `SkyView` as its `own` dome, which then asks for no photograph and takes the fog's colour from the drawn sky's rim. The real sun moves it; cloud and rain from the weather close it over. The lights, the shadows and the sea still come from `skyLook`, as before. Its mesh is in the far picture alone, or the near one would paint over it.

**The island's pictures** are colour and height laid over the grain that was there before: twelve of them, from `public/tex/env/<quality>/`. Soil, dry leaf, green leaf and bark came first; lava rock, grass blade, tree foliage, palm bark and flower petal are from ChatGPT's second pack (`docs/textures-v2/`); sand, leaf litter and moss are drawn grain by grain (`docs/textures-v3/`, which also packs all twelve; neither folder is shipped). `ground/materials.ts` is their manifest: file names, how wide each is laid in cm, how much of its own colour shows, how tall it is in cm. Its height is a grey picture of the same name in `height/`. `ground/relief.ts` works out once, as they load, how steeply every point leans, and all twelve lie in one stack (`uRelief`), so they cost one reader. In the shaders `laid` and `unrepeated` read a picture and add up its lean, and `raised` tilts the light by it at the end. Never work a lean out from one pixel to the next (`dFdx` of a height that was read): it comes out in blocks of two. Right round her the ground is also looked into (`before` in `paint.ts`): the line to the eye is followed down until it meets the picture's shape, so a pebble stands before the one behind it. Only light and eye feel any of this, never her feet. To put in photographs, save them under the same names at the five sizes (and their heights: `docs/textures-v3/README.md`) and raise `VERSION` there; nothing else needs to know. `ground/Pictures.ts` keeps one size on the graphics chip, swaps it live when the player picks another (Settings → You → Textures, kept in `mine.ts`), and falls back to the look without pictures ("Original", `uPhoto` 0) while there are none. "Depth maps" off (`uDeep` 0) drops the heights from the chip, which halves the pictures' memory, and lays them flat; nothing she grips changes. Quality is pixels and nothing else: widths, mipmaps, bumps, shapes and everything she grips are the same at every choice, and no pure file reads a picture. `unrepeated` hides the tiling; use it for anything laid over more than a few repeats, and `against` where a picture tints a colour that is already there. Curved leaves are laid out flat first (`ground/unrolled.ts`), so veins run on over a bend. A beach is three sands by turns, by place (`paint.ts`, `sort`): our grains alone, the picture as a tint on them, the picture alone. The leafy floor's picture is for close to; from about a metre off it is the soil's, tinted (`LITTER_FADE`), since its leaves would only show as a pattern. With their shapes they take 32 MB of graphics memory at Medium, 128 at High and 320 at Ultra. The sea's ripples and foam (`public/tex/`) follow the same choice through `seaTier`; there is no 2048 of them, and on "Original" they go by the graphics setting on the start screen.

**How much of a picture is drawn goes by how far a place is from her**, not from the camera (`TEXTURE_LEVELS` in `settings.ts`, `levels()` in `Pictures.ts`): 2048 pixels to 5 cm, 1024 to 8, 512 to 10, 256 to 12, 128 to 20, only the grain in the picture's average colour to 50, and plain colours beyond. A picture's smaller copies are on the chip with it, so a lower level loads nothing. Never finer than the size chosen in the settings. Every level comes to the same average colour (`PLAIN` in `paint.ts` was measured), and the last two fade in, or a ring would travel with her. Any shader that uses `PICTURES_GLSL` must be handed `uHer`, `uDepthTo` and `uRelief`, and must call `LEVELS_GLSL` before it reads.

**Depth is for the ground right round her**: to three of her own body lengths (`DEPTH_LENGTHS`; 1.35 cm for a worker) the pictures stand up and lean, at four and a half they are flat, and in between they lie down (`stands` in `levels()`). Multiply anything that belongs to a picture's shape by `stands`, not by `uDeep`, which only says whether the shapes are loaded at all. Where the pictures lie flat the grain under them has its own bumps back, as with depth maps off.

Each ant has a real form and a light one for when she is small on screen (`ants/AntView.ts`). Up close, every foot asks the surface where to stand (`ants/grip.ts`).

Plants grow out of the survey; fallen leaves and twigs are set down on the bumps (`engine/world/objects/seat.ts`). The renderer and the climbing both ask it, so what is drawn is what is climbed. At ant size a gap of a few millimetres is a plant floating overhead: anything new must start a little under the ground.

**Bushes and tree crowns** are made of leaves (`src/engine/flora/leafy.ts`, built with the triangle builder in `soup.ts`). Each plant has two forms from the same description: a whole one near her and a light one farther out (`LIGHT_FROM` in `WorldObjects.ts`; trees change at a quarter of their reach). Climbing uses the triangles of the whole form, so a new shape is climbed as it is drawn. The whole form is marked `userData.close`: the far picture leaves it out, and only trees still cast a shadow in their light form.

**The sea at the beach** (`engine/sea`, `shore` in `waterLook.ts`) is Beyond Extinction's look brought down to an ant: water from the first millimetres of depth, turquoise over the sand, a rim of foam that comes and goes with the swell. Neither sheet has a polygon offset any more: seen from low down, that pushed the first metres of sea behind their own bed. Its waves, sheets and textures are untouched.

**When something hides her** it goes see-through (`ground/SeeThrough.ts`, `SEE_THROUGH` in `settings.ts`), as in TOTL. A ray is walked from her to the camera through everything there is to climb. While it meets something, plants and small things wear a second material that leaves out most of their dots inside a cone from the eye to her; the rest of the time they wear one that can't, because a phone draws that faster. Both are built at the start (`World.buildThinned`), so nothing stops when the first leaf gets in the way. The leaf she stands on stays whole unless the camera is on its other side. Behind her, only the ground stops the camera; out of her own eyes everything does.

**Other ants** (`ants/crowd.ts`, `OTHERS` in `settings.ts`) fade from 60 body lengths and are not drawn past 134, by the lengths of whichever of the two insects is bigger and measured from her, not from the camera. By how big one is on screen she is the whole model, the same one with a quarter of its triangles (`engine/fauna/lighter.ts`), a still shape, or the plainest one. Under 28 frames a second those steps come nearer; the fade never does, or a player with a slow phone would see an enemy later than everybody else. In a room every kind is fetched and made behind the loading screen (`prepareOthers`).

**Typing on a phone.** While a name or a room code is being typed, the menu shows only that box and a Done button above the keyboard (`mindKeyboard` in `ui/Menu.ts`). Each thumb button is a layer of its own (`controls.css`), so an iPhone paints it whole when it appears.

In the air there are three things that must stay apart: flying and falling (`ants/air.ts`), and the hop (`ants/hop.ts`). A hop is a curve against time with its own height, two timings and a farthest distance, all world settings; it never touches gravity. Every kind hops, the flyer too while she is on her feet. The button says Hop: fire ants don't jump, and Jump is kept for an ant that really does. Below where it began it turns into a fall. A fall is weight against drag (`ants/aero.ts`): SI units, a fixed 1/120 s step, outlines measured once from the models, no speed limit written down. Wind, gliding and wing lift are not in it yet; wind needs the host to know it too. The host allows a wingless ant exactly the hop its world has, plus a little (`hopLimits` in `net/Host.ts`).

The stick is Galaxy Defenders: Motherlands' own, with its numbers (`controls/thumbs.ts`, `controls/pacing.ts`), except that she builds up in half the time: the five rings stop her, ease her down a pace, hold, build up slowly and build up quickly, up to the pace chosen in the picker at the bottom of the screen (`controls/PacePicker.ts`) and never past it. The five paces are `ants/paces.ts`; March is the fastest she can keep up, and what Rush costs is worked out from the speed she is asked for in `ants/motion.ts`, so neither a button nor the lock gets round it. Her wings have a speed of their own, and there a push is a plain share of it.

Unlike there, the stick comes to wherever the thumb lands, as near as all of it fits on the screen (`placeStick`). It stands there, padlock with it, until that touch ends or, locked, until she is unlocked (`anchor` in `controls/Controls.ts`). It never follows a thumb: a padlock that moves can't be reached. It never covers the picker either. A tap on the picker opens it and a tap on a pace picks it; a slide that begins there is the stick's.

Every control can be moved and resized (Settings → Edit controls). Whoever makes one hands it to `controls/layout.ts` with `track`, and that puts it in its place; `controls/LayoutEditor.ts` is the screen for it, and `controls/room.ts` keeps them off one another and inside the safe area. A new control on the screen must be tracked too, and must not count on a parent with `transform`, `filter` or `contain`, or its place would be measured from there.

**The action buttons have two layouts**, on the ground and in the air, each with its own places, sizes and shapes (circle, or a hexagon either way up). `Controls.ts` turns the layout over as she takes off and lands. Fly and Up are one button with two names and two places, so holding it still climbs; so are Hop and Down. Everything else has one place for both. What counts for room is the shape, not the box round it, and hexagons click together as a honeycomb (`nested`).

**Turning the phone** is watched by `app/turning.ts`: after a turn, and once a second, it checks that the page has the size it must have held like this, has iOS work it out again if not, and tells everyone with a `resize` when the size or the notch's share changed without a word. Anything that measures the screen should listen for `resize` and nothing else.

**A design** (`controls/design.ts`) is all of that as data. Places are points in from a corner of the safe area, never shares of the screen, so a honeycomb holds on any phone; buttons that stand together share a corner. `READY` are the ones that come with the game. **The first is what everyone starts with** (Joshua's own, from his iPhone): to change the default, put a design there (Edit controls → Designs → Copy gives the text). `controls/Shelf.ts` saves, copies, pastes and opens them. Whatever comes from outside goes through `parseDesign`, which lets nothing through but numbers and known names. A new button is added to `PARTS` and to every design in `READY`.

**The look** is a handful of colours at the top of `controls/controls.css` (`--plate`, `--rim`, `--ember`, `--gold`, `--tint`), worn by the thumbs' layer and the information alike, and the icons in `controls/icons.ts`. Who she is and how she is stands at the top left, compass with place and time at the top, View and Menu at the top right, the stick at the lower left, what she can do now at the lower right, how fast in the middle at the bottom. A new stat is one row in `controls/Vitals.ts`, on the day `AntBody` holds the number: nothing made up is ever shown. A new action is a button in `Controls.ts`, hidden unless this ant can do it now. The portraits in `public/ui` are pictures of the models she is played with.

What a player sets for herself is `mine.ts`, kept on her phone and never sent. The world's settings are kept for solo only (`app/savedWorld.ts`); a room's live on the server and are never mixed with them. Both write down only what differs from the defaults. Which pace she chose is one of them. The movement lock is `controls/travelLock.ts` (on, off, stuck) and `controls/course.ts` (her heading, apart from the camera's). It holds the stick up for her and nothing more: it never steers round anything. That belongs to AI ants, later. The blur is `scene/SpeedBlur.ts`: it goes by her real speed, whatever was chosen, and is drawn over the finished picture only while it shows.

**The stress test** (`dev/`) measures how many insects a phone can hold. `StressBench` holds the thumbs and the camera still and keeps the screen awake; `StressRun` puts insects on the real ground in a circle a meter across, one a second at first and one more a second every ten; `StressCard` shows it and hands over the report. The insects are the engine's own (`CreatureSim` thinks, `FaunaView` draws, neither with a limit), and when to add one is Micro Battle's (`engine/lab/stressTest.ts`). From 10 cm out they are drawn with a quarter to a third of their triangles (`engine/fauna/lighter.ts`, `LIGHT_INSECTS`): the light body is a second list of triangles over the model's own points, worked out as it loads, so it moves the same and can be swapped between two frames. They exist for the run alone: the host never hears of them, and they are gone when the report comes. Runs can be compared when the place, the view, the graphics and the textures are the same; the report says what they were. Only in a world of one's own.

## Online
Every world has a host (`net/Host.ts`), and the host keeps the territories (`world/territories.ts`). Playing solo, the host runs inside the phone and is spoken to through a loopback, so solo and online are the same code. The one difference is that alone (`alone: true`) her word is good: there is nobody to cheat, so she is never moved back. Phones say where they are; the host checks how far that is against the room's own settings and refuses what is impossible. Room settings go to every phone that joins. The host doesn't know the ground, so it trusts a phone about what is underfoot; it checks speed, time in the air and the edges of the island. Time in the air is what she lived of it, not what the clock says, so a phone that stops in the middle of a hop isn't taken for one that hovers.

The server is `worker/`, named `dominion-relay`. How to put it up: [worker/README.md](../worker/README.md). `npm run relay:try` plays two people in one room on this computer.

World ants fill a territory up to its population and give places up to players. Helper ants belong to a player and are never removed to make room. When they get senses, they follow [SENSES.md](SENSES.md): a brain is given what it noticed, never where the players are.

## Settings
`src/game/settings.ts`: defaults → the world's own → the live test panel.
