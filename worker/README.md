# The online server

This is what two phones meet in. It is one small program on Cloudflare, called **dominion-relay**. Each room code gets a room of its own, and the room runs the same host code the game runs inside your phone when you play solo (`src/game/net/Host.ts`).

Micro Battle has its own server, `traddomium-relay`. This one never touches it.

## Putting it on Cloudflare

You need the computer for this, once. It takes about five minutes.

1. Open a terminal in the game's folder and get everything ready:
   ```
   npm install
   ```
2. Sign in to Cloudflare. A browser page opens; press Allow.
   ```
   npx wrangler login
   ```
3. Put the server up:
   ```
   npm run relay:deploy
   ```
   At the end it prints the server's address, something like `https://dominion-relay.YOUR-NAME.workers.dev`. Copy it.
4. Check it's alive: open that address with `/health` on the end in any browser. You should see `"service":"dominion-relay","ok":true`.
5. Try it on two phones before changing the game. Open the game on both with this on the end of its address, using your own server's name:
   ```
   ?relay=wss://dominion-relay.YOUR-NAME.workers.dev
   ```
   Type the same room code on both and press Join room.
6. When you're happy, put the address in `vite.config.ts`, on the line that says `const LIVE_RELAY = '';`, between the quotes. The next version of the game then has rooms for everyone.

**Later changes** to the server go up with step 3 again. People who are playing drop for a few seconds and get back in by themselves. If a change makes old phones and the new server misunderstand each other, `PROTOCOL` in `src/game/net/protocol.ts` goes up by one, and old phones are told to refresh.

**No passwords or keys go in these files.** The repository is public. Signing in (step 2) keeps its key on your computer, outside this folder.

## The test server

The DEV page has a server of its own, **dominion-relay-dev**: `[env.dev]` in `wrangler.toml`. GitHub puts it up, with a Cloudflare token that is kept among the repository's secrets (`CLOUDFLARE_API_TOKEN`) and that nobody can read back. Only by hand, and only from `claude-work`:

```
gh workflow run "Build & Deploy" --ref claude-work -f relay=deploy
```

With `relay=look` it changes nothing and only tells what is there. Its secrets are kept by Cloudflare: `DISCORD_BOT_TOKEN` (Dominion Bot), `DISCORD_WORLD_WEBHOOK` and `DISCORD_ANNOUNCEMENTS_WEBHOOK`. Its address with `/discord` on the end says whether the bot is ready for the world chat, in yes and no.

## What the free plan gives you

Every server on your Cloudflare account shares these, Micro Battle's included. They start again each day at midnight UTC, which is the evening in the US. Cloudflare can change them; the current ones are on [their pricing page](https://developers.cloudflare.com/durable-objects/platform/pricing/).

| Free each day | What that is for this game |
|---|---|
| 100,000 requests. Twenty messages from a phone count as one. | About 36 hours of walking, all phones added up, and 22 to 28 with animals about, in a fight or riding: 2 friends for 11 hours or more, or 12 people for about 2. Standing still uses almost nothing. [More](../docs/ROOM-COSTS.md) |
| 13,000 GB-seconds of running time | About 28 hours of rooms being open, all rooms added up. How many people are in a room doesn't matter. |

Messages from the server to phones are free. An empty room costs nothing. If a day's share runs out, rooms stop working until the next day and nothing is charged. Solo play never uses any of it.

## Good to know

- **Whoever opens a room first makes it.** Its settings are theirs, and only their phone can change them.
- **A room code is a meeting place, not a lock.** Anyone who knows it can walk in.
- **A room is remembered** for 180 days after the last person leaves: who made it, its settings, and where people were.
- **Only the game's own page may connect,** plus pages on your own computer for testing. If the game ever moves to another address, add it to `ALLOWED_ORIGINS` in `wrangler.toml`.

## Trying it without Cloudflare

```
npm run relay:try
```
builds the game, runs the server on this computer, puts two players in a room in two hidden browsers, and checks that they see each other move, that cheating is refused, and that they find their way back after the server restarts. Pictures go in `.scratch/two-players`. No account needed.

`node scripts/room-server.mjs --goes` puts 2, 6 and 12 players without a picture on the server here and says how much of its time they take, and when the others hear that a phone was closed or locked.

`npm run relay:dev` just runs the server here, for playing by hand: `npm run dev`, then add `?relay=ws://127.0.0.1:8787` to the game's address.

| Command | |
|---|---|
| `npm run relay:typecheck` | check the server's code |
| `npm run relay:check` | build it the way Cloudflare will, without sending it |
| `npm run relay:logs` | watch the live server's messages |

## What's in here

- `src/index.ts` checks who is asking and for which room, and passes them on.
- `src/Room.ts` is one room: the sockets, a clock, and the host. Written down when people join, when settings change, once a minute, and when the last one leaves.
- `src/origins.ts` is the list of who may connect.
- `src/discord.ts` asks Discord what Dominion Bot can do.
- `src/bridge.ts` carries the world chat between a room and Discord.
