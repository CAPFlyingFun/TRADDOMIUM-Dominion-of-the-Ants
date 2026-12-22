# Working on Dominion of the Ants

Read [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) before changing anything.

## Rules from Joshua
- **`main` is live.** Work on another branch. Push to `main` only after he says "good to push", and wait until the last deploy finished plus 5 minutes.
- Say the version number with every push. Each update is the next patch up (3.0.0 → 3.0.1).
- Do what he asked and nothing extra. He tests on his iPhone, sideways; that decides whether something works.
- The older games (TRADDOMIUM Micro Battle, Galaxy Defenders, Anthill Airways, Thronemound, Ant Scout, Beyond Extinction) are read-only sources. Copy from them; never change them.
- This repository is public. No server passwords, no keys, nothing from his Path of Titans config.

## Rules of the code
- 1 unit = 1 cm. Real sizes. The island is 56 km across.
- `src/engine` is copied from Micro Battle and tested by `tests/engine`. `src/game` is this game. Engine never imports game.
- Positions that matter are a `WorldPoint` plus a height. The renderer's local frame moves; never keep a local position between frames.
- Numbers worth tuning live in `src/game/settings.ts`. No copies elsewhere.
- Anything two phones must agree on is worked out from position and seed, or sent by the host. Never `Math.random()`.
- Files marked "Pure" run on the server too: no three.js, no DOM.
- `npm run typecheck && npm test && npm run build` before every commit.
- To see it: `npm run build && node scripts/look.mjs .scratch/look`, then open the pictures.
