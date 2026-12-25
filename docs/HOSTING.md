# Where the game lives

Reviewed December 24, 2026, at v3.0.33. Nothing under "Planned" is built or switched on yet.

## Now

| | Address | Who puts it there |
|---|---|---|
| GitHub Pages | https://capflyingfun.github.io/TRADDOMIUM-Dominion-of-the-Ants/ | `.github/workflows` on a push to `main` |
| Cloudflare Pages | https://traddomium-dominion-of-the-ants.pages.dev/ | Cloudflare's own link to this repository, on a push to `main` |
| **To try a version before it goes on `main`** | https://claude-work.traddomium-dominion-of-the-ants.pages.dev/ | Cloudflare, on a push to `claude-work` |
| Rooms (`dominion-relay`) | not up yet | — |

- **Both sites build the same commit.** Cloudflare runs `npm run build` and serves `dist`. Don't add a workflow of our own for it.
- **Work stays on `claude-work`, and Joshua plays it at the development address** before he says "good to push". Cloudflare's builds of any other branch are switched off. So a push to `claude-work` is seen: it has to build, and the version he is asked about has to be the one that is there. The address isn't secret, only not linked from anywhere.
- **ChatGPT looks after the Cloudflare side**: the Pages project, its settings and its previews.
- **Only GitHub runs the tests.** Cloudflare checks the types and builds, so a commit that fails its tests would still go up there. That is why every commit gets a trial build on GitHub before it is offered for `main`.
- **A push is done when both are done.** Cloudflare reports on the commit as "Cloudflare Pages": `gh api repos/CAPFlyingFun/TRADDOMIUM-Dominion-of-the-Ants/commits/<sha>/check-runs`. The five minutes before the next push count from the later of the two.
- **The build uses relative addresses** (`base: './'`), so it works at both places as it is.

### Room to grow on Cloudflare's free plan

| | We use | [Free plan](https://developers.cloudflare.com/pages/platform/limits/) |
|---|---|---|
| Files | 2,531 | 20,000 |
| Biggest file | 2.5 MB | 25 MB |
| Builds | one for each push to `main` or `claude-work` | 500 a month, one at a time |

### The sites don't share saves

A browser keeps storage apart for each address. A world, settings and button layouts made on one site aren't on the other, and adding both to a Home Screen gives two separate apps. The development address is a third place of its own, so a new version is tried there on a new world. Until worlds can be moved, one address should be the one to play on.

## Planned: rooms

`worker/` is finished and passes `npm run relay:try`, but it has never been on Cloudflare. How to put it up is in [worker/README.md](../worker/README.md).

**Looked at and fine:** who may connect is checked by exact address; each phone may only send so many messages, and one that sends rubbish is hung up on; text messages are at most 4,096 characters; the host checks every step against the speed she can really go; a room is written down every minute and forgotten after a week.

**To change when it goes up:**

1. `ALLOWED_ORIGINS` in `worker/wrangler.toml` gets both addresses, separated by a space:
   `https://capflyingfun.github.io https://traddomium-dominion-of-the-ants.pages.dev`
   To try rooms from the development address, `https://claude-work.traddomium-dominion-of-the-ants.pages.dev` goes in as well for as long as that takes.
2. A limit on how many new rooms one connection can open. The address check stops other websites, not programs, and the free day's share of requests is one pot for the whole account: Micro Battle's server and StormTracker drink from it too.
3. `LIVE_RELAY` in `vite.config.ts` gets the server's address, in a version of its own, after two real phones have played through `?relay=`.

**Never touched:** `traddomium-relay`, `stormtracker`, `stormtracker-api`, `stormtracker-proxy`.

### Putting later versions of the server up by themselves

| | GitHub Actions (advised) | Cloudflare's Workers Builds |
|---|---|---|
| Key | Can be locked to `dominion-relay` alone | Takes a user's key; the one it makes by itself can edit every Worker, and storage and routes besides |
| Waits for our tests | Yes | No |
| Secrets to look after | Two, in GitHub | None in GitHub |

The smallest key that works, using the [per-Worker roles](https://developers.cloudflare.com/workers/authorization/workers/) Cloudflare added in September 2026:

- An **account-owned API token** with the Workers role **Editor**, for the single Worker `dominion-relay`. Nothing for Pages, DNS, KV, R2 or D1.
- An Editor can't make a new Worker, only change one. So the first time it goes up by hand, from a computer, with `npx wrangler login`. The token is made after that.
- `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` go in a GitHub **environment** that only `main` may use, not in the repository's general secrets. Then `claude-work` and pull requests can't read them.
- Not the older "Workers Scripts: Edit" permission: it reaches every Worker on the account.

The job would run only on `main`, only when the server or the rules it shares with the game changed, only after the tests, and it would ask `/health` whether the new one answers. The server goes up before the game when `PROTOCOL` changes.

## Planned: playing without a connection

There is a manifest (standalone, landscape, icons) but **no service worker**, so today the game needs a connection to start.

What there is to keep:

| | Size | When it would be kept |
|---|---|---|
| Program, styles, icons, coarse island, water and plant maps | about 6 MB | At the first visit |
| Models | 8 MB | The ones that are met |
| Ground and plant pictures | low 0.6 MB, medium 2.5 MB, high 8.6 MB, ultra 16.6 MB | Only the quality that is chosen |
| Close-up island, 2,365 pieces | 20 MB | Only the pieces she has been near |

How it would work:

- **A list with a fingerprint for every file**, made by the build. A new version fetches only what has a new fingerprint. Program files have theirs in the name already.
- **A new version is looked for at the start, when there is a connection**, fetched in the background and used from the next start. Never in the middle of play.
- **Solo works without a connection** wherever she has been. The host already runs on the phone. Farther off she'd see the coarse island. The weather would go by the last report that was kept.
- **Settings gets a page** that says how much is kept and has a button to clear it. Clearing never touches worlds or settings: those are kept apart from downloads.
- **Being cleared out by iOS is normal, not an error.** Anything missing is fetched again. The game also asks the browser to keep its storage (`navigator.storage.persist()`).
- Worlds would move from `localStorage` to IndexedDB, which holds more, with the old place read once and left alone.

**On an iPhone, Safari may clear a site's storage, worlds included, after seven days of using Safari without opening the site.** A game added to the Home Screen counts its own days instead ([WebKit](https://webkit.org/blog/10218/full-third-party-cookie-blocking-and-more/)). So: play from the Home Screen icon.

## Planned: moving a world

**Save file** and **Load file** for a world with its settings, and separately for button layouts and graphics, the way HUD layouts already go through Files and the clipboard. A file has the game's version and format in it, is checked before anything is replaced, and what it replaces is kept once as a backup. It serves as a backup for the seven-day rule too, so it is worth having before offline play.

## Rules that stay

No keys in the repository, in the game, in logs or in reports. No Global API Key. No paid service without Joshua's yes. Keys are never pasted into a chat.
