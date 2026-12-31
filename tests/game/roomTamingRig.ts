/** For the tests of taming in a room (`knock/`): some players round an animal that sleeps by their stings, and food for it. `makeBodies` first. */
import { expect } from 'vitest';
import { world } from '../../src/engine/world/coords';
import type { Drowsing } from '../../src/game/knock/state';
import type { Recruited } from '../../src/game/life/recruited';
import { DROP } from '../../src/game/tame/contract';
import { START } from '../../src/game/world/start';
import { beside, seatAt, Wilderness, type Field } from './roomBeastsRig';

export const FIELD = world(START.wx + 700, START.wz + 700);
export const FIELD_SPOT = { x: FIELD.wx, y: 200, z: FIELD.wz };

/** So quick is it all here: a sting is worth a hundred, and it is hungry again at once. */
export const QUICK = { knockPower: 5, tameSpeed: 10 };

export interface Sleeper { readonly w: Wilderness; readonly all: readonly Field[]; readonly name: string }
/** Some players in a ring round one, and it sleeps by their stings: the last is by the one of this number. */
export async function asleep(players = 2, last = 0, species: Parameters<typeof seatAt>[0] = 'wolf-spider'): Promise<Sleeper> {
  const w = new Wilderness(), seat = seatAt(species, beside(FIELD, 6)), all = Array.from({ length: players }, (_, i) => w.field(`p-player${i}`, { settings: QUICK }));
  w.lives.push(seat);
  await w.goes(600);
  all.forEach((f, i) => w.puts(f, beside(FIELD, i, 0)));
  await w.goes(1500);
  const { name } = seat, sleeps = (): boolean => all[0].phone.link.drowsy.depth(name, all[0].phone.link.worldMs(), all[0].phone.link.settings.now) === 2;
  for (let n = 0; n < 200 && !sleeps(); n += 1) {
    w.heals();
    // First everybody else, and then she whose it is to be: hers is the last of it.
    for (const f of [...all.filter((_, i) => i !== last), all[last]]) {
      const m = f.of(name);
      if (m === null) continue;
      w.puts(f, beside(m.at, 0.4, 0.3 * all.indexOf(f)));
      f.bites(name, 5, 'sting');
      await w.goes(60);
    }
    await w.goes(1200);
  }
  expect(sleeps()).toBe(true);
  await w.goes(900);
  for (const f of all) w.puts(f, beside(f.of(name)!.at, 1, 0.5 * all.indexOf(f)));
  await w.goes(200);
  return { w, all, name };
}
/** All that the host has written down of it. */
export const writtenOf = (w: Wilderness, name: string): Drowsing | null => (w.host as unknown as { knocks: { drowsy: { written(n: string): Drowsing | null } } }).knocks.drowsy.written(name);
export const ownIn = (w: Wilderness): readonly Recruited[] => (w.host.save(w.t)?.recruited ?? []);
/** She has as much in her second stomach as goes in. */
export const fills = (w: Wilderness, f: Field, amount = 400): void => {
  const { crop } = w.member(f).life as unknown as { crop: { kind: string; amount: number }[] };
  crop.length = 0;
  crop.push({ kind: 'honeydew', amount });
};
export const feeds = (f: Field, name: string): void => f.phone.link.ask({ ask: 'knock', who: name, generation: 0, does: 'food', gives: DROP });
export const cropOf = (w: Wilderness, f: Field): number => (w.member(f).life as unknown as { crop: { amount: number }[] }).crop.reduce((n, { amount }) => n + amount, 0);

export const slowly = (w: Wilderness): void => {
  const host = w.host as unknown as { settings: Record<string, number> };
  host.settings = { ...host.settings, tameSpeed: 0.01 };
};


/** These feed it, one after another and the first of them first, until it is tamed. */
export async function tames(w: Wilderness, some: readonly Field[], name: string): Promise<void> {
  slowly(w);
  for (const f of some) {
    fills(w, f);
    feeds(f, name);
    await w.goes(100);
  }
  const host = w.host as unknown as { settings: Record<string, number> };
  host.settings = { ...host.settings, tameSpeed: QUICK.tameSpeed };
  for (let n = 0; n < 400 && writtenOf(w, name)?.claim === undefined; n += 1) {
    const f = some[n % some.length];
    fills(w, f);
    feeds(f, name);
    await w.goes(300);
    w.heals();
  }
  expect(writtenOf(w, name)?.claim).toBeDefined();
  await w.goes(200);
}
export const claims = (f: Field, name: string, does: 'claim' | 'pass' = 'claim'): void => f.phone.link.ask({ ask: 'knock', who: name, generation: 0, does });
/** What her phone knows of that. */
export const claimSeen = (f: Field, name: string) => f.phone.link.drowsy.claimOf(name);
/** The world is so much older all at once, and people have been here all the while. */
export async function passes(w: Wilderness, seconds: number): Promise<void> {
  const host = w.host as unknown as { bornAt: number };
  for (let left = seconds * 1000; left > 0; left -= 4000) {
    host.bornAt -= Math.min(4000, left);
    await w.goes(50);
  }
  await w.goes(400);
}
