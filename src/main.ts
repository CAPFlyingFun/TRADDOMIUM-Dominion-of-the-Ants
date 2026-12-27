/** Boot only: start the game, show it once all of it is there, and keep an installed copy on the newest version. */
import './style.css';
import { boot, pictured } from './game/app/boot';
import { Game } from './game/app/Game';
import { watchTurning } from './game/app/turning';
import { watchForUpdates, type LiveStamp } from './game/app/updateCheck';
import { Updates } from './game/app/updates';
import { MineBox } from './game/mine';
import { sound } from './game/sound/Sound';
import { Cover } from './game/ui/Cover';

const host = document.getElementById('app');
const ui = document.getElementById('ui');
if (host === null || ui === null) throw new Error('index.html must have #app and #ui');

const cover = new Cover(), updates = new Updates(), game = new Game(host, ui, cover, updates);
if (new URLSearchParams(location.search).has('debug')) (window as unknown as { dominion: Game }).dominion = game;

watchTurning();
sound.want(new MineBox().now.ambience > 0);
sound.attend();

/** Loads the page anew, with the cover over it until it is gone. */
const goTo = (href: string, { version }: LiveStamp): void => {
  cover.raise(`Updating to v${version}`);
  location.replace(href);
};
const watch = !import.meta.env.PROD ? null : watchForUpdates({
  running: __BUILD_COMMIT__,
  href: () => location.href,
  fetchJson: async (url) => {
    const res = await fetch(url, { cache: 'no-store' });
    if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
    return res.json() as Promise<unknown>;
  },
  navigate: goTo,
  rewrite: (href) => history.replaceState(history.state, '', href),
  // Taken out again after a while with nothing begun is as good as started.
  mayReload: (why) => why === 'start' || (why === 'back' && game.idle),
  onHeld: (live) => updates.found(live),
  now: () => Date.now(),
  onVisible: (cb) => {
    const on = (): void => {
      if (document.visibilityState === 'visible') cb();
    };
    document.addEventListener('visibilitychange', on);
    return () => document.removeEventListener('visibilitychange', on);
  },
  every: (ms, cb) => {
    const id = setInterval(cb, ms);
    return () => clearInterval(id);
  },
  log: (line) => console.info(`[update] ${line}`),
});
if (watch !== null) {
  updates.serve({
    ask: () => watch.check('asked'),
    install: () => {
      // That saves it.
      if (game.playing) game.leave();
      watch.install();
    },
  });
}
void boot(cover, watch, pictured(`${import.meta.env.BASE_URL}menu/title.webp`));
