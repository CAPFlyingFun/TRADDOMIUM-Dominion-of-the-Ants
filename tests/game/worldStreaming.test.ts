/**
 * NOBODY EVER SEES A SQUARE ARRIVE. Played in simulated time on the real files:
 * 300 ms a request, eight at once, from the moment the world opens.
 */
import { describe, expect, it } from 'vitest';
import { MAX_IN_FLIGHT, RETRY_AFTER_MS, TerrainStreamer } from '../../src/engine/terrain/TerrainStreamer';
import { translate, world, type WorldPoint } from '../../src/engine/world/coords';
import { hdTileKey, hdTileOrigin, HD_TILE_BYTES, HD_TILE_SPAN, type HdTileId } from '../../src/engine/world/dem';
import { hasHdSquare } from '../../src/engine/world/hdSquares';
import { Heightfield } from '../../src/engine/world/heightfield';
import { makeSeaGround } from '../../src/game/world/seaGround';
import { START } from '../../src/game/world/start';
import { coarseGrid, INLAND, squareBytes, squareGrid, squaresNear } from '../engine/survey';

const REQUEST_MS = 300;
const flush = async (): Promise<void> => { for (let i = 0; i < 8; i += 1) await Promise.resolve(); };

/** A streamer on a clock of our own. */
function play(options: { fails?: (id: HdTileId, ask: number) => boolean } = {}) {
  const field = new Heightfield(coarseGrid());
  const asked: { id: HdTileId; at: number }[] = [];
  let clock = 0;
  let air: { due: number; land: () => void }[] = [];
  let most = 0;
  const streamer = new TerrainStreamer({
    field, now: () => clock, onError: () => {},
    fetchTile: (id) => new Promise((ok, no) => {
      asked.push({ id, at: clock });
      const ask = asked.filter((a) => hdTileKey(a.id) === hdTileKey(id)).length;
      air.push({ due: clock + REQUEST_MS, land: () => (options.fails?.(id, ask) ? no(new Error('no signal')) : ok(squareBytes(id))) });
      most = Math.max(most, air.length);
    }),
  });
  return {
    field, streamer, asked, inTheAir: () => most,
    async tick(ms: number, at: WorldPoint): Promise<void> {
      clock += ms;
      const due = air.filter((a) => a.due <= clock);
      air = air.filter((a) => a.due > clock);
      for (const a of due) a.land();
      if (due.length > 0) await flush();
      streamer.update(at);
    },
    /** What `Island.settle` does. */
    async settle(at: WorldPoint): Promise<void> {
      streamer.update(at);
      while (!streamer.readyAround(at, HD_TILE_SPAN)) await this.tick(40, at);
    },
  };
}

/** How far to the nearest square that has a file and isn't in, world units. */
function toNearestMissing(field: Heightfield, at: WorldPoint): number {
  let best = Infinity;
  for (const id of squaresNear(at, 6 * HD_TILE_SPAN)) {
    if (field.hasTile(id)) continue;
    const c = hdTileOrigin(id);
    best = Math.min(best, Math.hypot(Math.max(c.wx - at.wx, 0, at.wx - c.wx - HD_TILE_SPAN), Math.max(c.wz - at.wz, 0, at.wz - c.wz - HD_TILE_SPAN)));
  }
  return best;
}

/** The ground at her feet and for a hundred metres around. */
const footing = (field: Heightfield, at: WorldPoint): number[] =>
  Array.from({ length: 24 }, (_, i) => field.heightAt(translate(at, Math.cos(i * 2.4) * i * 435, Math.sin(i * 2.4) * i * 435)));

describe('the ground ahead of an ant', () => {
  for (const [speed, name, seconds] of [
    [18, 'walking at 18 cm/s', 3 * 3600], [70, 'flying at 70 cm/s', 3 * 3600], [300, 'at the fastest a flyer can be set to, 300 cm/s', 2 * 3600],
  ] as const) {
    it(`never moves while she is ${name}, and is there three squares before she is`, async () => {
      const world_ = play();
      let at = INLAND;
      await world_.settle(at);
      let closest = Infinity;
      let changes = 0;
      const step = async (ms: number): Promise<void> => {
        at = translate(at, (-speed * ms * 0.8) / 1000, (speed * ms * 0.6) / 1000);
        const rev = world_.field.revision();
        const before = footing(world_.field, at);
        await world_.tick(ms, at);
        if (world_.field.revision() === rev) return;
        changes += 1;
        expect(footing(world_.field, at)).toEqual(before);
      };
      // Frame by frame while the rest of the squares pour in, then by the second.
      for (let ms = 0; ms < 6_000; ms += 1000 / 60) await step(1000 / 60);
      expect(world_.streamer.status()).toMatchObject({ resident: 121, inFlight: 0 });
      for (let s = 0; s < seconds; s += 1) {
        await step(1000);
        closest = Math.min(closest, toNearestMissing(world_.field, at));
      }
      expect(changes).toBeGreaterThan(15);
      expect(closest).toBeGreaterThan(3 * HD_TILE_SPAN);
    }, 60_000);
  }

  it('keeps ahead even at twenty times the fastest speed', async () => {
    const w = play();
    let at = INLAND;
    await w.settle(at);
    let closest = Infinity;
    for (let i = 0; i < 60 * 120; i += 1) {
      at = translate(at, -6_000 / 60, 0);
      await w.tick(1000 / 60, at);
      if (i > 360) closest = Math.min(closest, toNearestMissing(w.field, at));
    }
    expect(closest).toBeGreaterThan(3 * HD_TILE_SPAN);
  }, 60_000);

  it('is asked for nearest first, eight at a time, and costs a megabyte at the start and 11 files a square after', async () => {
    const w = play();
    await w.settle(INLAND);
    const first = w.asked.slice(0, 9).map((a) => hdTileKey(a.id));
    const around = squaresNear(INLAND, HD_TILE_SPAN).map(hdTileKey);
    expect(new Set(first)).toEqual(new Set(around));
    let at = INLAND;
    for (let i = 0; i < 400; i += 1) await w.tick(1000 / 60, at);
    expect(w.asked).toHaveLength(121);
    expect(w.inTheAir()).toBe(MAX_IN_FLIGHT);
    expect(w.asked.length * HD_TILE_BYTES).toBe(1_022_450);
    // One kilometre east crosses one border, or two.
    for (let m = 0; m < 8_750; m += 1) {
      at = translate(INLAND, m * 10, 0);
      await w.tick(100, at);
    }
    expect(w.asked).toHaveLength(121 + 11);
  }, 60_000);

  it('asks for nothing while she stands still or walks about in one square', async () => {
    const w = play();
    await w.settle(START);
    for (let i = 0; i < 400; i += 1) await w.tick(1000 / 60, START);
    const asked = w.asked.length;
    const wanted = squaresNear(translate(hdTileOrigin(w.asked[0].id), HD_TILE_SPAN / 2, HD_TILE_SPAN / 2), 5 * HD_TILE_SPAN);
    expect(asked).toBe(wanted.filter((id) => hasHdSquare(id.col, id.row)).length);
    for (let i = 0; i < 600; i += 1) await w.tick(1000, translate(START, Math.sin(i) * 9_000, Math.cos(i) * 9_000));
    expect(w.asked).toHaveLength(asked);
  });
});

describe('when the signal drops', () => {
  it('leaves a failed square alone for a while, then asks again and gets it', async () => {
    const w = play({ fails: (_id, ask) => ask === 1 });
    for (let i = 0; i < 600; i += 1) await w.tick(1000 / 60, INLAND);
    expect(w.streamer.status()).toMatchObject({ resident: 0, failed: 121 });
    expect(w.asked).toHaveLength(121);
    for (let ms = 10_000; ms < RETRY_AFTER_MS - 1000; ms += 100) await w.tick(100, INLAND);
    expect(w.asked).toHaveLength(121);
    for (let ms = 0; ms < 20_000; ms += 100) await w.tick(100, INLAND);
    expect(w.streamer.status()).toMatchObject({ resident: 121, failed: 0 });
    expect(w.asked).toHaveLength(242);
  });

  it('lets go of a square that lands after she has gone somewhere else', async () => {
    const w = play();
    await w.tick(16, INLAND);
    const away = world(-900_000, 200_000);
    await w.tick(16, away);
    for (let i = 0; i < 600; i += 1) await w.tick(1000 / 60, away);
    expect(w.field.residentTiles()).toHaveLength(121);
    expect(w.field.sample(INLAND).detail).toBe('coarse');
  });
});

describe('what the sea is told', () => {
  it('hears of far squares once, when they are all in, and of a near one straight away', () => {
    const field = new Heightfield(coarseGrid());
    const way = { busy: true };
    const sea = makeSeaGround(field, way);
    const [here, ...rest] = squaresNear(INLAND, 5 * HD_TILE_SPAN).sort((a, b) => {
      const d = (id: HdTileId): number => Math.hypot(hdTileOrigin(id).wx + HD_TILE_SPAN / 2 - INLAND.wx, hdTileOrigin(id).wz + HD_TILE_SPAN / 2 - INLAND.wz);
      return d(a) - d(b);
    });
    const heard = new Set<number>([sea.field.revision()]);
    const arrive = (id: HdTileId): void => {
      field.addTile(id, squareGrid(id));
      sea.update(INLAND);
      heard.add(sea.field.revision());
    };
    arrive(here);
    expect(heard.size).toBe(2);
    for (const id of rest.slice(8)) arrive(id);
    expect(heard.size).toBe(2);
    way.busy = false;
    sea.update(INLAND);
    expect(sea.field.revision()).toBe(field.revision());
    for (let i = 0; i < 50; i += 1) {
      const p = translate(INLAND, i * 7_000 - 175_000, i * -5_000 + 125_000);
      expect(sea.field.heightAt(p)).toBe(field.heightAt(p));
    }
  });
});
