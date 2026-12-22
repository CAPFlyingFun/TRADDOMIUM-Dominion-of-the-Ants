/** Boot only: start the game, and keep an installed copy on the newest version. */
import './style.css';
import { Game } from './game/app/Game';
import { watchForUpdates } from './game/app/updateCheck';

const host = document.getElementById('app');
const ui = document.getElementById('ui');
if (host === null || ui === null) throw new Error('index.html must have #app and #ui');

const game = new Game(host, ui);
if (new URLSearchParams(location.search).has('debug')) (window as unknown as { dominion: Game }).dominion = game;

// iOS can keep the old width after the phone is turned. Asking twice fixes it.
const viewport = document.querySelector('meta[name="viewport"]');
const content = viewport?.getAttribute('content') ?? '';
const kick = (): void => {
  if (viewport === null || content === '') return;
  viewport.setAttribute('content', 'width=device-width');
  requestAnimationFrame(() => viewport.setAttribute('content', content));
};
window.addEventListener('orientationchange', () => {
  kick();
  window.setTimeout(kick, 350);
});

if (import.meta.env.PROD) {
  watchForUpdates({
    running: __BUILD_COMMIT__,
    href: () => location.href,
    fetchJson: async (url) => {
      const res = await fetch(url, { cache: 'no-store' });
      if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
      return res.json() as Promise<unknown>;
    },
    navigate: (href) => location.replace(href),
    rewrite: (href) => history.replaceState(history.state, '', href),
    mayReload: () => !game.playing,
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
}
