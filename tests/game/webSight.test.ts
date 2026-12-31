// @vitest-environment jsdom
/** What one sees of a web near her, and what is said of it (Joshua, 2026-12-28): the crosshair on a thread, its card, dew, and the picture that follows whatever happens in it. */
import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { world } from '../../src/engine/world/coords';
import { newBody } from '../../src/game/ants/body';
import { clearCockpit, cockpit } from '../../src/game/controls/cockpit';
import type { Offer } from '../../src/game/forage/offers';
import type { SurfaceWorld } from '../../src/game/ground/surface';
import { cardOf } from '../../src/game/inspect/cards';
import type { WebFacts } from '../../src/game/inspect/contract';
import { isSomebody } from '../../src/game/inspect/Looking';
import { ORDERS } from '../../src/game/orders/contract';
import { forOrders, Pointer, type PointerFrame, type PointerOptions } from '../../src/game/scene/Pointer';
import { DEFAULT_SETTINGS } from '../../src/game/settings';
import { v3, type Vec3 } from '../../src/game/vec';
import { knotAt, PATTERNS, PLANS, sortOf, threadsIn, type Web } from '../../src/game/webs/contract';
import { dewOf, Wet } from '../../src/game/webs/dew';
import { Net } from '../../src/game/webs/net';
import { Snare, SNARE } from '../../src/game/webs/snare';
import { Snares, type Hung } from '../../src/game/webs/Snares';
import { WebBook } from '../../src/game/webs/state';
import { SPARES, type WebFrame } from '../../src/game/webs/WebView';
import { WebsView, type Line } from '../../src/game/webs/WebsView';
import { Drowsy } from '../../src/game/knock/Drowsy';
import { Wilds } from '../../src/game/wild/Wilds';
import { webOf, WORKER } from './webRig';
import { onThread, touch } from './websTouch';

const SEAT = 'i:black-widow:0.0.0';
/** One thread, from there to there. */
function threadFrom(a: Vec3, b: Vec3): Web {
  const at = v3((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
  const net = new Net({ pattern: 'tangle', at, faces: v3(0, 1, 0), across: Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z), holds: [a, b].map((p) => ({ at: p, out: v3(0, 1, 0), strong: 1 })) });
  net.thread(net.hold(0), net.hold(1), 'frame');
  net.settle();
  return net.done(1, 0);
}

describe('the crosshair on a web', () => {
  const body = newBody('worker', world(0, 0), 0);
  let offers: Offer[], webs: Hung[], torn: ReadonlySet<number>, pointer: Pointer;
  const link = {
    me: 'a1', others: () => [], guardsAbout: () => [], matesAbout: () => [], settings: { now: DEFAULT_SETTINGS }, status: { state: 'solo' }, things: new Map(), worldMs: () => 0, order: vi.fn(), stock: { has: () => true }, wild: new Wilds(), hers: { now: [], of: () => null, lent: [], known: () => null, lentOf: () => null, may: () => false }, drowsy: new Drowsy(new Wilds()),
  };
  const surface: SurfaceWorld = { groundAt: () => 0, waterAt: () => null, nearest: (_, height, out) => Object.assign(out, { distance: height }) };
  /** From behind her and over her: the crosshair is right on that point. */
  const frame = (to: Vec3): PointerFrame => {
    const camera = new THREE.PerspectiveCamera(60, 932 / 430, 0.02, 1000);
    camera.position.set(0, 2, -2.4);
    camera.lookAt(to.x, to.y, to.z);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);
    const middle = new THREE.Vector3(0, 0, 0.5).unproject(camera).sub(camera.position).normalize(), cross = new THREE.Vector3(0, 1 - 2 * ORDERS.cross.behind, 0.5).unproject(camera).sub(camera.position).normalize();
    camera.rotateX(-middle.angleTo(cross));
    camera.updateMatrixWorld(true);
    return { her: body, dt: 0.4, camera, firstPerson: false, sees: true, signals: true, under: false, far: 7 };
  };
  const looksAt = (to: Vec3): typeof cockpit.sees => (pointer.update(frame(to)), cockpit.sees);
  beforeEach(() => {
    clearCockpit();
    offers = [];
    torn = new Set();
    body.height = 0.1;
    webs = [{ name: SEAT, web: threadFrom(v3(-6, 1.5, 9), v3(6, 1.5, 9)) }];
    const nothing = { lying: new Map(), has: () => false, square: () => { throw new Error('nothing is laid out here'); } };
    pointer = new Pointer({
      link, scene: new THREE.Scene(), colony: { allies: () => [], ants: () => [], site: { at: world(0, 0) } }, guards: { allies: () => [], ants: () => [] }, detail: { lying: nothing }, forage: { offers: () => offers },
      loads: { lifts: () => true, wantsSeed: false, canAsk: false, helpers: [], liftingOf: () => null }, surface, insects: null, beasts: null, fight: () => null, dead: () => [], webs: () => webs, isTorn: () => (thread: number) => torn.has(thread),
    } as unknown as PointerOptions);
  });
  afterEach(() => pointer.dispose());

  it('says whose it is as soon as a thread is under it, and nothing beside it', () => {
    const { on, far } = looksAt(v3(1, 1.5, 9));
    expect([on?.sort, on?.name, on?.title, on?.stance]).toEqual(['web', SEAT, 'Black widow’s web', 'foe']);
    expect(on!.at.z).toBeCloseTo(9, 1);
    expect(far).toBeCloseTo(Math.hypot(1, 1.4, 9), 0);
    expect(looksAt(v3(1, 2.4, 9)).on?.sort).not.toBe('web');
    expect(looksAt(v3(1, 0.6, 9)).on?.sort).toBe('spot');
  });

  it('is through where it is torn, too far off to be made out, or nobody’s', () => {
    const there = v3(1, 1.5, 9);
    torn = new Set([0]);
    expect(looksAt(there).on?.sort).not.toBe('web');
    torn = new Set();
    expect(looksAt(there).on?.sort).toBe('web');
    const z = ORDERS.aim.web + 6;
    webs = [{ name: SEAT, web: threadFrom(v3(-6, 1.5, z), v3(6, 1.5, z)) }];
    expect(looksAt(v3(1, 1.5, z)).on?.sort).not.toBe('web');
    webs = [];
    expect(looksAt(there).on?.sort).not.toBe('web');
  });

  it('is on what she could use before it is on a web, and on the ground only where no thread is before it', () => {
    offers = [{ name: 's:dew:1', food: 'dew', at: v3(0, 0.15, 3), out: v3(0, 1, 0), round: 0.2, flat: false, falls: 0, drop: true, inside: false }];
    webs = [{ name: SEAT, web: threadFrom(v3(-6, 0.6, 1.6), v3(6, 0.6, 1.6)) }];
    expect(looksAt(v3(0, 0.15, 3)).on?.name).toBe('s:dew:1');
    offers = [];
    // The same line, with nothing at the end of it but the ground.
    expect(looksAt(v3(0, 0.6, 1.6)).on?.sort).toBe('web');
  });

  it('is a spot on the ground for her signals, and a web for a closer look', () => {
    const { on } = looksAt(v3(1, 1.5, 9));
    expect(isSomebody(on)).toBe(true);
    expect(forOrders(on)).toMatchObject({ sort: 'spot', name: '', at: on!.at });
    expect(cockpit.signals.live).toMatchObject({ sort: 'spot', at: on!.at });
    // As near as its nearest thread, for her feelers and for as long as the card is open.
    expect(pointer.gapTo(on!)).toBeCloseTo(Math.hypot(1.4, 9), 1);
    body.at = world(0, 8.8);
    expect(pointer.gapTo(on!)).toBeCloseTo(Math.hypot(1.4, 0.2), 1);
    webs = [];
    expect(pointer.gapTo(on!)).toBeNull();
    body.at = world(0, 0);
  });
});

describe('its card', () => {
  const facts = (more: Partial<WebFacts> = {}): WebFacts => ({ sort: 'web', species: 'black-widow', pattern: 'tangle', across: 16.4, threads: 868, torn: 0, isLivedIn: true, caught: 0, keeps: 0, ...more }), words = (f: WebFacts, known = true): string[] => cardOf(f, known).rows.map((r) => r.words);

  it('is from afar whose web it is and about how wide', () => {
    const card = cardOf(facts(), false);
    expect([card.name, card.beside, card.latin, card.level, card.health, card.says]).toEqual(['Black widow’s web', 'Tangle web', false, '', null, '']);
    expect(card.rows).toEqual([{ icon: 'size', words: 'About 15 cm across' }]);
  });

  it('says once she has felt it how it is, who is in it, and how it works', () => {
    expect(words(facts())).toEqual(['16 cm across, 868 threads', 'All of it is whole', 'Its spider feels whatever shakes it']);
    expect(words(facts({ torn: 1, caught: 1, keeps: 1 }))).toEqual(['16 cm across, 868 threads', '1 of them is torn', 'Its spider feels whatever shakes it', 'Somebody is caught in it', 'Something hangs in it, wrapped for later']);
    expect(words(facts({ threads: 1868, torn: 12, isLivedIn: false, caught: 3, keeps: 2 }))).toEqual(['16 cm across, 1,868 threads', '12 of them are torn', 'Nobody lives in it any more', '3 are caught in it', '2 hang in it, wrapped for later']);
    for (const pattern of PATTERNS) {
      const { says, beside } = cardOf(facts({ pattern }), true);
      expect([beside, says]).toEqual([PLANS[pattern].called, PLANS[pattern].says]);
      expect(says.length, pattern).toBeGreaterThan(40);
      expect(says.length, pattern).toBeLessThanOrEqual(90);
      expect(`${says} ${words(facts({ pattern, torn: 3 })).join(' ')}`).not.toMatch(/[–—]| - /);
    }
  });
});

describe('how wet webs are', () => {
  const still = { cloud: 0.1, windX: 40, windZ: 0, rainMmHr: 0 };

  it('dew comes before the morning, on still and clear nights, and is gone when the sun is up', () => {
    expect([13, 20, 23.9, 0, 1.9, 9.8].map((h) => dewOf(h, still))).toEqual([0, 0, 0, 0, 0, 0]);
    expect(dewOf(6, still)).toBeGreaterThan(0.7);
    expect(dewOf(3.5, still)).toBeLessThan(dewOf(5, still));
    expect(dewOf(9, still)).toBeLessThan(dewOf(7.6, still));
    // An ordinary trade wind leaves some of it, and only a strong one none.
    expect(dewOf(6, { ...still, windX: 556 })).toBeGreaterThan(0.4);
    expect(dewOf(6, { ...still, windX: 1300 })).toBe(0);
    expect(dewOf(6, { ...still, cloud: 1 })).toBeLessThan(0.3);
  });

  it('rain hangs its drops in them within minutes, and they dry slowly', () => {
    const wet = new Wet(), rain = { ...still, cloud: 1, rainMmHr: 4 }, dry = { ...rain, rainMmHr: 0 };
    expect(wet.update(14, dry)).toBe(0);
    expect(wet.update(14.02, rain)).toBeLessThan(0.4);
    for (let h = 14.02; h < 14.2; h += 0.01) wet.update(h, rain);
    expect(wet.now).toBeCloseTo(0.9, 5);
    wet.update(14.4, dry);
    expect(wet.now).toBeGreaterThan(0.6);
    for (let h = 14.4; h < 15.6; h += 0.1) wet.update(h, dry);
    expect(wet.now).toBe(0);
    // Somebody has set the clock, or nobody has looked for half a day.
    expect(wet.update(6, still)).toBe(dewOf(6, still));
    // Over midnight time goes on as ever.
    wet.update(23.95, rain);
    wet.update(23.99, rain);
    expect(wet.update(0.01, rain)).toBeGreaterThan(0.6);
  });
});

describe('the picture of the webs near her', () => {
  const web = webOf('tangle', 1), { at } = web;
  let snare: Snare, near: Hung[], lines: Line[], view: WebsView;
  const frame = (away = 30, more: Partial<WebFrame> = {}): Parameters<WebsView['update']>[0] => ({ eye: v3(at.x, at.y, at.z - away), dot: 0.0013, sharp: 2, wind: v3(), air: new THREE.Color(), dew: 0, dt: 1 / 60, ...more });
  const meshes = (): THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>[] => view.group.children.filter(({ name }) => name.startsWith('web ')) as THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>[];
  /** What is written down for a thread, by its number: how it is bent, and how. Threads lie in the mesh by their rank, so it is looked up by its two knots. */
  const bent = (thread: number, spare = false): readonly number[] => {
    const { geometry } = meshes()[0], ends = geometry.getAttribute('aEnds') as THREE.InterleavedBufferAttribute, how = geometry.getAttribute('aBent');
    for (let i = spare ? thread : SPARES; i < ends.count; i += 1) if (spare || (ends.getX(i) === web.from[thread] && ends.getY(i) === web.to[thread])) return [how.getX(i), how.getY(i), how.getZ(i), how.getW(i)];
    throw new Error(`no thread ${thread}`);
  };
  const feet = Array.from({ length: threadsIn(web) }, (_, i) => i).filter((i) => sortOf(web, i) === 'foot');
  beforeEach(() => {
    snare = new Snare(SEAT, web, [feet[3]]);
    near = [{ name: SEAT, web }];
    lines = [];
    view = new WebsView({ near: () => near, of: (name) => (name === SEAT ? snare : null), lines: () => lines });
  });
  afterEach(() => view.dispose());

  it('has one mesh for each that is near enough to be seen, one more in a frame at the most, and lets go of them again', () => {
    const other = webOf('tangle', 2);
    near = [{ name: SEAT, web }, { name: 'i:black-widow:0.0.1', web: other }];
    view.update(frame(20 * web.across));
    expect(view.many).toBe(0);
    view.update(frame());
    expect(view.many).toBe(1);
    view.update(frame());
    expect([view.many, meshes().length]).toEqual([2, 2]);
    expect(view.triangles).toBeGreaterThan(1000);
    // Not at the same line at which it came, or it would come and go.
    view.update(frame(16.5 * web.across));
    expect(view.many).toBe(2);
    view.update(frame(19 * web.across));
    expect(view.many).toBe(0);
    view.update(frame());
    near = [];
    view.update(frame());
    expect([view.many, meshes().length, view.triangles]).toEqual([0, 0, 0]);
  });

  it('draws fewer and fewer threads the farther off it is, and leaves out none that is to be seen', () => {
    const wheel = webOf('wheel', 1), many = threadsIn(wheel), { rank, apart, at: mid } = wheel, ball = (): THREE.Sphere => meshes()[0].geometry.boundingSphere!;
    near = [{ name: SEAT, web: wheel }];
    let last = Infinity;
    for (const far of [30, 150, 300, 450, 600]) for (const ahead of [v3(0, 0, 1), undefined]) {
      view.update({ ...frame(), eye: v3(mid.x, mid.y, mid.z - far), dot: 0.00134, sharp: 2, ahead });
      const drawn = meshes()[0].geometry.instanceCount - SPARES;
      // As the shader has it: how many times every second one goes where a dot is as small as anywhere in the web, for the ends that are farthest apart.
      const least = 2.3 * 1.1 * 0.00134 * Math.max(0, ball().center.z + far - ball().radius), stays = (i: number): boolean => rank[i] - Math.min(6, Math.max(0, Math.log2(least / Math.max(apart[i * 2], apart[i * 2 + 1])))) + 1 > 1e-6, seen = Array.from({ length: many }, (_, i) => i).filter(stays).length;
      if (ahead === undefined) expect(drawn).toBeGreaterThanOrEqual(seen);
      else {
        expect(drawn).toBe(seen);
        expect(drawn).toBeLessThanOrEqual(last);
        last = drawn;
      }
    }
    // At six metres hardly more than half of them, and each of half as many triangles. Near by all.
    expect(last).toBeLessThan(0.65 * many);
    const off = view.triangles;
    view.update({ ...frame(), eye: v3(mid.x, mid.y, mid.z - 30), dot: 0.00134, ahead: v3(0, 0, 1) });
    expect(meshes()[0].geometry.instanceCount).toBe(many + SPARES);
    expect(view.triangles).toBe((many + SPARES) * 8);
    expect(off).toBeLessThan(0.4 * view.triangles);
    // Both shapes lie in the same list, one after the other, and neither has a corner that isn't there.
    const { index, attributes: { position }, drawRange } = meshes()[0].geometry;
    expect([drawRange.start, drawRange.count, index!.count, position.count]).toEqual([0, 24, 36, 12]);
    expect(Math.max(...(index!.array as Uint16Array))).toBe(11);
  });

  it('comes by and by if she stands before it, and is there at once if she comes to it', () => {
    view.update(frame(14 * web.across));
    view.update(frame());
    expect(meshes()[0].material.uniforms.uThere.value).toBe(1);
    near = [];
    view.update(frame());
    near = [{ name: SEAT, web }];
    view.update(frame());
    expect(meshes()[0].material.uniforms.uThere.value).toBeLessThan(0.1);
    for (let i = 0; i < 60; i += 1) view.update(frame());
    expect(meshes()[0].material.uniforms.uThere.value).toBe(1);
  });

  it('shows torn what was torn before she came, lets hang down what tears now, and is whole where it was mended', () => {
    view.update(frame());
    const [, , , was] = bent(feet[3]);
    expect(was).toBeGreaterThan(0);
    expect(was).toBeLessThan(1);
    // It has been down for long.
    expect(bent(feet[3])[0]).toBeLessThan(-5);
    expect(bent(feet[0])[3]).toBe(0);
    snare.begins(1 / 60);
    snare.bites(feet[0], 1e6, 'a1');
    view.update(frame());
    const [since, , , along] = bent(feet[0]);
    expect(along).toBeCloseTo(0.96, 5);
    expect(since).toBeGreaterThanOrEqual(0);
    snare.mends(feet[3]);
    view.update(frame());
    expect(bent(feet[3])[3]).toBe(0);
  });

  it('draws what holds her to where she is, the foot off the ground with her, and lets it go with her', () => {
    const foot = feet[1], end = knotAt(web, web.to[foot]), her = v3(end.x, end.y + 0.2, end.z);
    view.update(frame());
    snare.begins(0.05);
    snare.meets('a1', WORKER, { at: her, touching: [touch(web, foot)], wants: 0, stands: true, flies: false }, 0.05);
    view.update(frame());
    expect(bent(foot)[3]).toBeGreaterThanOrEqual(4);
    const y = bent(foot)[1];
    for (let i = 0; i < 40; i += 1) {
      snare.begins(0.05);
      snare.meets('a1', WORKER, { at: snare.placed('a1')!, touching: [], wants: 0, stands: false, flies: false }, 0.05);
      snare.keeps('a1', v3());
      view.update(frame());
    }
    // The thread has drawn together, and the end that has her is as high as she is.
    const [x2, y2, z2] = bent(foot), hangs = snare.of('a1')!.hangs!;
    expect(y2).toBeGreaterThan(y + 0.5);
    expect(Math.hypot(x2 + at.x - hangs.x, y2 + at.y - hangs.y, z2 + at.z - hangs.z)).toBeLessThan(WORKER.round);
    // How far it is bitten through is to be seen before it parts.
    const whole = bent(foot)[3];
    snare.bites(foot, 0.4 * SNARE.tough.foot, 'a1');
    view.update(frame());
    expect(bent(foot)[3]).toBeGreaterThan(whole);
    snare.frees('a1');
    view.update(frame());
    expect(bent(foot)[3]).toBeGreaterThan(0);
    expect(bent(foot)[3]).toBeLessThan(1);
  });

  it('trembles with every jolt, and draws the thread its spider lets herself down on for as long as she does', () => {
    view.update(frame());
    const { uShakes } = meshes()[0].material.uniforms;
    expect(uShakes.value).toBe(0);
    snare.begins(1 / 60);
    snare.bites(feet[0], 0.01, 'a1');
    view.update(frame());
    expect(uShakes.value).toBe(1);
    snare.begins(1 / 60);
    for (let i = 0; i < 100; i += 1) view.update(frame());
    expect(uShakes.value).toBe(0);
    const knots = meshes()[0].material.uniforms.uKnots.value as THREE.DataTexture, first = web.held.length, height = (n: number): number => (knots.image.data as Float32Array)[(first + n) * 4 + 1], isThere = (): boolean => (knots.image.data as Float32Array)[first * 4 + 3] >= 0;
    expect(isThere()).toBe(false);
    lines = [{ web: SEAT, from: v3(at.x, at.y + 2, at.z), to: v3(at.x, at.y - 3, at.z) }, { web: 'i:black-widow:9.9.9', from: v3(), to: v3() }];
    view.update(frame());
    expect(isThere()).toBe(true);
    // But for how far the web has moved there: one of its feet is torn.
    expect(Math.abs(height(0) - 2) + Math.abs(height(1) + 3)).toBeLessThan(0.06);
    lines = [];
    view.update(frame());
    expect(isThere()).toBe(false);
  });

  it('lets whoever is on it go along with it: as far as its threads there have moved, and not at all without wind, jolts or anybody in it', () => {
    const thread = Array.from({ length: threadsIn(web) }, (_, i) => i).find((i) => sortOf(web, i) === 'tangle' && web.give[web.from[i]] > 0.3 && web.give[web.to[i]] > 0.3)!, on = onThread(web, thread, 0.5), gone = (): number => { const { x, y, z } = view.sways(web, on, v3()); return Math.hypot(x, y, z); };
    // Whole, or it would have given a little.
    const rest = 1e-6;
    snare = new Snare(SEAT, web);
    expect(gone()).toBe(0);
    view.update(frame());
    expect(gone()).toBeLessThan(rest);
    view.update(frame(30, { wind: v3(120, 0, 0) }));
    const { x, y } = view.sways(web, on, v3()), wind = meshes()[0].material.uniforms.uWind.value as THREE.Vector3;
    expect(x).toBeGreaterThan(0.2 * wind.x);
    expect(x).toBeLessThan(wind.x);
    expect(Math.abs(y)).toBeLessThan(rest);
    // A jolt runs through it, and dies away.
    snare.begins(1 / 60);
    snare.bites(thread, 0.01, 'a1');
    let most = 0;
    for (let i = 0; i < 20; i += 1) {
      view.update(frame());
      most = Math.max(most, gone());
      snare.begins(1 / 60);
    }
    expect(most).toBeGreaterThan(0.004);
    for (let i = 0; i < 100; i += 1) view.update(frame());
    expect(gone()).toBeLessThan(rest);
    // Off its threads nobody goes along with it, and there is no line where that begins.
    view.update(frame(30, { wind: v3(120, 0, 0) }));
    const off = (far: number): number => { const { x: dx } = view.sways(web, v3(web.at.x, web.at.y - 60 - far, web.at.z), v3()); return dx; };
    expect(off(0)).toBe(0);
    let last = view.sways(web, on, v3());
    for (let k = 1; k <= 60; k += 1) {
      const next = view.sways(web, v3(on.x + 0.1 * k, on.y + 0.4 * k, on.z), v3());
      expect(Math.abs(next.x - last.x)).toBeLessThan(0.3 * wind.x);
      last = next;
    }
    expect(last.x).toBe(0);
    // Another web, or one that isn't drawn, has never moved.
    expect(view.sways(webOf('tangle', 2), on, v3(1, 1, 1))).toEqual(v3());
  });

  it('takes whoever hangs in it along, with the wind as far as its threads and with jolts less; what the web gives to her isn’t counted twice', () => {
    const snares = new Snares({ near: () => near, sways: (w, p, out) => view.sways(w, p, out, false), link: { webs: new WebBook(), worldMs: () => 0, settings: { now: DEFAULT_SETTINGS } as never, ask: () => {} } });
    snares.begins(1 / 60);
    snare = snares.of(SEAT)!;
    const foot = feet[1], end = knotAt(web, web.to[foot]), out = v3();
    view.update(frame());
    snare.meets('a1', WORKER, { at: v3(end.x, end.y + 0.2, end.z), touching: [touch(web, foot)], wants: 0, stands: true, flies: false }, 1 / 60);
    for (let i = 0; i < 60; i += 1) {
      snare.begins(1 / 30);
      view.update(frame());
    }
    const held = snare.of('a1')!, hangs = held.hangs!;
    expect(snares.drawnAt(held)).toEqual(hangs);
    view.update(frame(30, { wind: v3(150, 0, 0) }));
    const at = snares.drawnAt(held)!, bare = view.sways(web, hangs, out);
    expect(at.x).toBeGreaterThan(hangs.x);
    expect(at.x - hangs.x).toBeLessThan((meshes()[0].material.uniforms.uWind.value as THREE.Vector3).x);
    // The web has given to her as well, and that is in what her threads do and not in where she is.
    expect(Math.hypot(bare.x, bare.y, bare.z)).toBeGreaterThan(Math.hypot(at.x - hangs.x, at.y - hangs.y, at.z - hangs.z));
    // Whoever stands there with a thread on her stands.
    expect(snares.drawnAt({ ...held, hangs: null })).toBeNull();
  });

  it('winds silk round whoever has some, more and more of it, and closes round what is put by, which hangs under a thread by two of its own', () => {
    const silk = view.group.getObjectByName('bundles') as THREE.InstancedMesh, how = silk.geometry.getAttribute('aHow'), spares = (): number => { const { data } = (meshes()[0].material.uniforms.uKnots.value as THREE.DataTexture).image; return Array.from({ length: SPARES }, (_, i) => (data as Float32Array)[(web.held.length + 2 * i) * 4 + 3]).filter((give) => give >= 0).length; };
    view.update(frame());
    expect([silk.visible, spares()]).toEqual([false, 0]);
    snare.begins(1 / 60);
    snare.winds('a1', WORKER, 3);
    snare.meets('a1', WORKER, { at, touching: [], wants: 0, stands: false, flies: false }, 1 / 60);
    view.update(frame());
    const first = how.getX(0);
    expect([silk.visible, silk.count, how.getZ(0), spares()]).toEqual([true, 1, 0, 0]);
    for (let i = 0; i < 60; i += 1) view.update(frame());
    const three = how.getX(0);
    expect(three).toBeGreaterThan(first);
    expect(three).toBeCloseTo(1 - Math.exp(-3 / 4), 2);
    snare.winds('a1', WORKER, 9);
    for (let i = 0; i < 60; i += 1) view.update(frame());
    expect(how.getX(0)).toBeGreaterThan(0.9);
    // Dead and hung away: right under a thread, closed at once, and never without its own two threads.
    const thread = Array.from({ length: threadsIn(web) }, (_, i) => i).find((i) => sortOf(web, i) === 'tangle')!, spot = onThread(web, thread, 0.5);
    snare.frees('a1');
    snare.stores('x:0.ant', WORKER, v3(spot.x, spot.y - 0.2, spot.z), 6);
    view.update(frame());
    expect([silk.count, how.getX(0), how.getZ(0), spares()]).toEqual([1, 1, 1, 2]);
    const m = new THREE.Matrix4(), p = new THREE.Vector3();
    silk.getMatrixAt(0, m);
    p.setFromMatrixPosition(m);
    // Counted from the eye.
    expect(Math.hypot(p.x + at.x - spot.x, p.y + at.y - (spot.y - 0.2), p.z + at.z - 30 - spot.z)).toBeLessThan(0.05);
    // That thread is bitten through. It hangs on by another one near by.
    snare.begins(1 / 60);
    snare.bites(thread, 1e6, 'a2');
    view.update(frame());
    expect([silk.count, spares()]).toEqual([1, 2]);
    snare.frees('x:0.ant');
    view.update(frame());
    expect([silk.visible, spares()]).toEqual([false, 0]);
  });

  it('draws a sheet with a funnel as cloth too, which hangs on the same knots: the tube first, that hides what is behind it, and then the sheet', () => {
    const grass = webOf('funnel', 1), { of, how } = grass.cloth!;
    near = [{ name: SEAT, web: grass }];
    view.update({ ...frame(), eye: v3(grass.at.x, grass.at.y + 5, grass.at.z - 30) });
    const threads = meshes()[0], cloth = threads.children[0] as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial[]>, [tube, sheet] = cloth.geometry.groups;
    expect([tube.start, tube.count + sheet.count, sheet.start]).toEqual([0, of.length, tube.count]);
    for (let i = 0; i < of.length; i += 3) expect(Math.max(...[0, 1, 2].map((c) => how[of[i + c] * 2])) > 0, `${i}`).toBe(i < tube.count);
    expect(cloth.material.map(({ depthWrite }) => depthWrite)).toEqual([true, false]);
    // What is told to the threads is told to it: where the knots are, the wind, the light.
    for (const { uniforms } of cloth.material) for (const key of ['uKnots', 'uTime', 'uWind', 'uThere', 'uFelt']) expect(uniforms[key], key).toBe(threads.material.uniforms[key]);
    expect(view.triangles).toBe((threads.geometry.instanceCount * threads.geometry.drawRange.count) / 3 + of.length / 3);
    // Every other web is threads and nothing else.
    near = [{ name: SEAT, web }];
    view.update(frame());
    view.update(frame());
    expect(meshes()[0].children).toEqual([]);
  });

  it('is lit up under her feelers, as far as they reach by then', () => {
    view.update(frame(30, { felt: { at: v3(at.x + 1, at.y, at.z - 2), reach: 7, much: 0.5, tint: new THREE.Color(0.2, 0.4, 0.6) } }));
    const { uFelt, uFeltHow, uFeltTint } = meshes()[0].material.uniforms;
    expect((uFelt.value as THREE.Vector4).toArray()).toEqual([1, 0, -2, 7]);
    expect(uFeltHow.value).toBe(0.5);
    expect((uFeltTint.value as THREE.Color).toArray()).toEqual([0.2, 0.4, 0.6]);
    view.update(frame());
    expect(uFeltHow.value).toBe(0);
  });
});
