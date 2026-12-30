// @vitest-environment jsdom
/**
 * Anything that is lit can be tracked, with a picture of its own (Joshua, 2026-12-30), and whoever is looked at or tracked has a shining line round it.
 */
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import type { Target } from '../../src/game/aim/contract';
import { seesNothing } from '../../src/game/aim/contract';
import { Crosshair, isTrackable } from '../../src/game/controls/Crosshair';
import { PAINTED } from '../../src/game/controls/painted';
import { LOOK } from '../../src/game/ground/things';
import { signsOf } from '../../src/game/guide/signs';
import { Looking } from '../../src/game/inspect/Looking';
import { insectName } from '../../src/game/life/names';
import { pictureOf, type PictureAsk } from '../../src/game/map/pictured';
import { aimOf, Waypoints } from '../../src/game/map/waypoints';
import { MY_DEFAULTS } from '../../src/game/mine';
import { Signals } from '../../src/game/orders/Signals';
import { Outline, solidOf } from '../../src/game/scene/Outline';
import { CREATURES } from '../../src/game/wild/species';
import { world } from '../../src/engine/world/coords';

const ask = (over: Partial<PictureAsk> = {}): PictureAsk => ({ ant: () => null, species: () => null, look: () => null, ...over });
const THING = '1.159441.-56953.12';

describe('the picture of what is tracked', () => {
  it('is another one for every species there is', () => {
    const all = Object.keys(CREATURES).map((species) => pictureOf(insectName(species, 1, -2, 3), ask()));
    expect(all).not.toContain(null);
    expect(new Set(all).size).toBe(all.length);
    for (const picture of all) expect(PAINTED[picture as keyof typeof PAINTED]).toMatch(/^data:image\/svg/);
  });

  it('is there for everything that lies about, and says what it is', () => {
    const of = (look: number): string | null => pictureOf(THING, ask({ look: () => look }));
    for (const look of Object.values(LOOK)) expect(PAINTED).toHaveProperty(of(look) as string);
    expect([of(LOOK.stone), of(LOOK.wood), of(LOOK.straw), of(LOOK.seed), of(LOOK.leaf)]).toEqual(['stone', 'twig', 'straw', 'seed', 'leaf']);
  });

  it('knows the kinds of ants, and dew from honeydew', () => {
    for (const kind of ['worker', 'soldier', 'flyer', 'queen']) expect(pictureOf('a7', ask({ ant: () => kind }))).toBe(kind);
    expect(pictureOf('o:3', ask({ species: () => 'black-widow' }))).toBe('widow');
    expect(pictureOf('s:spring:1.0.0', ask())).toBe('water');
  });
});

describe('the pin beside the words under the crosshair', () => {
  const target = (over: Partial<Target> = {}): Target => ({ sort: 'insect', name: 'i:aphid:1.2.3', title: 'Aphid', at: { x: 0, y: 0, z: 0 }, round: 0.2, foe: '', food: '', ...over });
  const show = (cross: Crosshair, on: Target | null, looks: Looking): void => cross.show({ sees: { ...seesNothing(), isOn: true, on }, signals: new Signals(), mine: MY_DEFAULTS, firstPerson: false, still: false, looks });

  it('is there for whoever and whatever has a name, and lit while that is tracked', () => {
    const cross = new Crosshair(), looks = new Looking(), pin = cross.element.querySelector('u') as HTMLElement;
    looks.isOn = true;
    show(cross, target(), looks);
    expect([pin.hidden, pin.classList.contains('is-on'), pin.getAttribute('aria-label')]).toEqual([false, false, 'Track']);
    looks.tracked = true;
    show(cross, target(), looks);
    expect([pin.classList.contains('is-on'), pin.getAttribute('aria-label')]).toEqual([true, 'Stop tracking']);
    show(cross, null, looks);
    expect(pin.closest('span')?.hidden).toBe(true);
  });

  it('is not there for the bare ground, nor for a web, which goes by its spider’s name', () => {
    expect([isTrackable(target({ sort: 'spot', name: '' })), isTrackable(target({ sort: 'web' })), isTrackable(target({ sort: 'thing', name: THING })), isTrackable(target({ sort: 'food' }))]).toEqual([false, false, true, true]);
  });
});

describe('her marks', () => {
  it('get the picture they lacked, once, and what is on the bare ground keeps its dot', () => {
    const w = new Waypoints();
    w.add(world(1, 2), 0, 'Nestmate', { id: 'm:1.2', kind: 'colony', picture: null });
    w.add(world(5, 2), 0);
    w.paint(() => 'worker');
    expect(w.all.map((m) => m.picture)).toEqual(['worker', null]);
    const { version } = w;
    w.paint(() => 'soldier');
    expect(w.version).toBe(version);
  });

  it('are found again on what lies dead, which has no name of its own', () => {
    const w = new Waypoints();
    w.add(world(1, 2), 0, 'Aphid', { id: null, kind: 'colony', picture: 'meat' });
    expect(w.at('Aphid', world(1.2, 2))?.name).toBe('Aphid');
    expect(w.at('Aphid', world(9, 2))).toBeNull();
  });

  it('stand in the world with a fine ring, each its own however near another is', () => {
    const w = new Waypoints();
    w.add(world(1, 2), 3, 'Pebble', { id: THING, kind: 'colony', picture: 'stone' });
    const [sign] = signsOf(w.all.map(aimOf));
    expect(sign).toMatchObject({ look: 'pin', pin: { id: 'w:1', picture: 'stone' }, height: 3 });
  });
});

describe('the shining line', () => {
  it('goes round what is solid, and not round wings that beat', () => {
    const body = new THREE.Group(), shell = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial()), blur = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ depthWrite: false })), hidden = new THREE.Group();
    hidden.visible = false;
    hidden.add(shell.clone());
    body.add(shell, blur, hidden);
    const out: THREE.Mesh[] = [];
    solidOf(body, out);
    expect(out).toEqual([shell]);
  });

  it('draws nothing at all while nobody has one, and gives the chip back as it was', () => {
    const calls: string[] = [], was = { was: true };
    let target: unknown = was;
    const gl = {
      domElement: { height: 430 }, autoClear: false, shadowMap: { needsUpdate: true }, getPixelRatio: () => 2, getDrawingBufferSize: (v: THREE.Vector2) => v.set(932, 430), getRenderTarget: () => target, setRenderTarget: (t: unknown) => { target = t; },
      getClearColor: (c: THREE.Color) => c, getClearAlpha: () => 1, setClearColor: () => {}, render: () => calls.push('render'),
    } as unknown as THREE.WebGLRenderer;
    const outline = new Outline(gl), camera = new THREE.PerspectiveCamera(60, 2, 0.1, 1200), body = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial());
    outline.draw([], camera);
    expect([calls.length, outline.count]).toEqual([0, 0]);
    const one = { body, round: 1, color: '#fff', much: 1 };
    outline.draw([{ ...one, at: new THREE.Vector3(0, 0, -10) }], camera);
    expect([calls.length, outline.count, target, gl.autoClear, gl.shadowMap.needsUpdate, body.parent]).toEqual([1, 1, was, false, true, null]);
    // Behind the eye there is nobody to be seen.
    outline.draw([{ ...one, at: new THREE.Vector3(0, 0, 10) }], camera);
    expect([calls.length, outline.count]).toEqual([1, 0]);
    outline.dispose();
  });
});
