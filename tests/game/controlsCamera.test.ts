import { MY_DEFAULTS, readMine } from '../../src/game/mine';
import * as THREE from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { world, type WorldPoint } from '../../src/engine/world/coords';
import { setOrigin, toLocal } from '../../src/engine/world/origin';
import { newBody, type AntBody } from '../../src/game/ants/body';
import { AntCamera, type Rail } from '../../src/game/controls/AntCamera';
import type { ControlFrame } from '../../src/game/controls/Controls';
import { angleBetween, IGNORE_TILT, ViewFrame } from '../../src/game/controls/viewFrame';
import { CombinedSurface, type Solid, type SurfaceHit, type SurfaceWorld } from '../../src/game/ground/surface';
import { copy, dot, length, set, v3, type Vec3 } from '../../src/game/vec';

const DT = 1 / 60;
const L = 0.45;
const DEG = Math.PI / 180;
const IDLE: ControlFrame = { moveX: 0, moveY: 0, turn: 0, tilt: 0, zoom: 1, fly: false, lift: 0, yoke: false, nod: 0, jump: false, grab: false, eat: false, reserve: false, here: false, rest: false, wake: false, pull: false, pulls: false, switchView: false, locked: false, lockX: 0, lockY: 1, steer: 0 };
const HERE = world(2_551_015, -914_692);

/** Flat faces, each with a point on it and the way out: a room is six of them. */
class Faces implements SurfaceWorld {
  asked = 0;
  constructor(private readonly faces: { at: [number, number, number]; out: [number, number, number] }[]) {}
  groundAt(): number {
    return 0;
  }
  waterAt(): null {
    return null;
  }
  nearest(at: WorldPoint, height: number, out: SurfaceHit): SurfaceHit {
    this.asked++;
    out.distance = Infinity;
    for (const f of this.faces) {
      const d = (at.wx - HERE.wx - f.at[0]) * f.out[0] + (height - f.at[1]) * f.out[1] + (at.wz - HERE.wz - f.at[2]) * f.out[2];
      if (d < out.distance) {
        out.distance = d;
        set(out.normal, ...f.out);
      }
    }
    return out;
  }
}
const open = (): Faces => new Faces([{ at: [0, 0, 0], out: [0, 1, 0] }]);
/** A floor, a wall 10 cm ahead of the start and a ceiling 10 cm up. */
const room = (): Faces => new Faces([
  { at: [0, 0, 0], out: [0, 1, 0] }, { at: [0, 0, 10], out: [0, 0, -1] }, { at: [0, 10, 0], out: [0, -1, 0] },
]);

function rig(ground: SurfaceWorld = open()) {
  const lens = new THREE.PerspectiveCamera(60, 844 / 390, 0.04, 6000);
  const camera = new AntCamera(lens);
  const body = newBody('worker', world(HERE.wx, HERE.wz), 0);
  const frame = (input: Partial<ControlFrame> = {}, dt = DT) => {
    const answer = camera.aim({ ...IDLE, ...input });
    camera.follow(body, L, ground, dt);
    return answer;
  };
  return { lens, camera, body, frame, ground };
}

/** The camera's place, from the starting point, in true coordinates. */
function eye(lens: THREE.PerspectiveCamera): Vec3 {
  const o = toLocal(HERE);
  return v3(lens.position.x - o.lx, lens.position.y, lens.position.z - o.lz);
}
const facing = (lens: THREE.PerspectiveCamera): THREE.Vector3 => new THREE.Vector3(0, 0, -1).applyQuaternion(lens.quaternion);
const topOf = (lens: THREE.PerspectiveCamera): THREE.Vector3 => new THREE.Vector3(0, 1, 0).applyQuaternion(lens.quaternion);

function onScreen(lens: THREE.PerspectiveCamera, body: AntBody, by: Vec3 = v3()): THREE.Vector3 {
  lens.updateMatrixWorld();
  const p = toLocal(body.at);
  return new THREE.Vector3(p.lx + by.x, body.height + by.y, p.lz + by.z).project(lens);
}

function move(body: AntBody, along: Vec3, cm: number): void {
  copy(body.forward, along);
  body.at = world(body.at.wx + along.x * cm, body.at.wz + along.z * cm);
  body.height += along.y * cm;
}

/** Look and right are unit, at right angles, and what the picture calls ahead and right. */
function expectHonest(answer: { look: Vec3; right: Vec3 }, lens: THREE.PerspectiveCamera, body: AntBody): void {
  expect(length(answer.look)).toBeCloseTo(1, 6);
  expect(length(answer.right)).toBeCloseTo(1, 6);
  expect(dot(answer.look, answer.right)).toBeCloseTo(0, 6);
  const f = facing(lens);
  expect(dot(answer.look, f)).toBeGreaterThan(0.999);
  const step = 0.05;
  const right = v3(answer.right.x * step, answer.right.y * step, answer.right.z * step);
  expect(onScreen(lens, body, right).x).toBeGreaterThan(onScreen(lens, body).x + 0.01);
}

afterEach(() => setOrigin(world(0, 0)));

describe('behind her on open ground', () => {
  it('starts behind and above, about four body lengths off, with her in the lower middle of the picture', () => {
    const { lens, body, frame } = rig();
    for (let i = 0; i < 30; i++) frame();
    const e = eye(lens);
    expect(length(e) / L).toBeGreaterThan(3.5);
    expect(length(e) / L).toBeLessThan(5);
    expect(e.z).toBeLessThan(0);
    expect(e.y).toBeGreaterThan(0.5);
    const at = onScreen(lens, body);
    expect(Math.abs(at.x)).toBeLessThan(0.01);
    expect(at.y).toBeLessThan(0);
    expect(at.y).toBeGreaterThan(-0.6);
  });

  it('turns right when dragged right, looks down when dragged down', () => {
    const { frame } = rig();
    const before = { ...frame().look };
    // Looking along +z, right is −x.
    expect(frame({ turn: 0.3 }).look.x).toBeLessThan(before.x - 0.2);
    expect(frame({ tilt: 0.3 }).look.y).toBeLessThan(before.y - 0.2);
  });

  it('nods with a tipped phone and is back where it was when that is level again, even at the end of how far it can look', () => {
    const { lens, frame } = rig();
    for (const drag of [0, 5]) {
      frame({ tilt: drag });
      for (let i = 0; i < 40; i++) frame();
      const level = frame().look.y, there = facing(lens);
      const dive = frame({ nod: 0.2 }).look.y, climb = frame({ nod: -0.2 }).look.y;
      expect(climb).toBeGreaterThan(level + 0.05);
      expect(dive).toBeLessThanOrEqual(level);
      for (let i = 0; i < 40; i++) frame();
      expect(facing(lens).angleTo(there)).toBeLessThan(1e-3);
    }
  });

  it('never turns by itself, whichever way she walks', () => {
    const { lens, body, frame } = rig();
    frame();
    const before = facing(lens);
    for (let i = 0; i < 600; i++) {
      const h = i * 0.05;
      move(body, v3(Math.sin(h), 0, Math.cos(h)), 0.3);
      frame();
    }
    expect(facing(lens).angleTo(before)).toBeLessThan(1e-6);
  });

  it('keeps a level horizon over bumps and pebbles, and the view does not creep after thousands of them', () => {
    const { lens, body, frame } = rig();
    frame();
    const before = facing(lens);
    let worst = 0;
    for (let i = 0; i < 6000; i++) {
      // Up one side of a pebble and down the other in a sixth of a second, from every side in turn.
      const t = (i % 40) / 10;
      const lean = t < 1 ? Math.cos(t * Math.PI) * 80 * DEG : Math.sin(i) * 18 * DEG;
      const h = Math.floor(i / 40) * 1.7;
      set(body.up, -Math.sin(h) * Math.sin(lean), Math.cos(lean), -Math.cos(h) * Math.sin(lean));
      move(body, v3(Math.sin(h), 0, Math.cos(h)), 0.3);
      frame();
      const side = new THREE.Vector3(1, 0, 0).applyQuaternion(lens.quaternion);
      worst = Math.max(worst, Math.abs(side.y));
    }
    expect(worst).toBeLessThan(0.02);
    expect(facing(lens).angleTo(before)).toBeLessThan(1 * DEG);
  });

  it('has a young one smaller in the picture from the first one on, and one with bars under her higher, and she is steered as before', () => {
    const tall = (farther: number, raises: number): { size: number; y: number; look: Vec3 } => {
      const { lens, camera, body, ground } = rig(), look = v3();
      camera.raises = raises;
      copy(look, camera.aim(IDLE).look);
      camera.follow(body, L, ground, DT, { farther });
      const middle = onScreen(lens, body, v3(0, L * 0.2, 0));
      return { size: onScreen(lens, body, v3(0, L * 0.4, 0)).y - onScreen(lens, body).y, y: middle.y, look: copy(look, camera.aim(IDLE).look) };
    };
    const grown = tall(1, 0), young = tall(1.65, 0), raised = tall(1, 0.085);
    expect(young.size / grown.size).toBeGreaterThan(0.5);
    expect(young.size / grown.size).toBeLessThan(0.7);
    // 0.085 radians in a picture of 60 degrees: some 30 of 430 points.
    expect(((raised.y - grown.y) / 2) * 430).toBeGreaterThan(28);
    expect(((raised.y - grown.y) / 2) * 430).toBeLessThan(40);
    expect(raised.look).toEqual(grown.look);
  });
  it('zooms between 1 and 50 cm for a worker and no farther', () => {
    const { lens, frame } = rig();
    for (let i = 0; i < 90; i++) frame({ zoom: 0.9 });
    expect(length(eye(lens)) / L).toBeLessThan(3);
    for (let i = 0; i < 200; i++) frame({ zoom: 1.1 });
    expect(length(eye(lens))).toBeGreaterThan(49);
    expect(length(eye(lens))).toBeLessThan(57);
  });

  it('takes a jolt underfoot gently', () => {
    const { lens, body, frame } = rig();
    for (let i = 0; i < 10; i++) frame();
    const before = eye(lens).y;
    body.height += 0.1;
    frame();
    expect(eye(lens).y - before).toBeLessThan(0.035);
    for (let i = 0; i < 40; i++) frame();
    expect(eye(lens).y - before).toBeCloseTo(0.1, 2);
  });

  it('hangs in one place over her while she falls, however long each frame takes, and settles softly when she lands', () => {
    const { lens, camera, body } = rig(), long = 0.8, fall = 243.5, ground = open();
    // The frames of Joshua's phone in a fall, ms (2026-12-24): some took her 4 cm down, some 6.
    const took = [21, 25, 23, 26, 24, 25, 28, 28, 17, 16, 16, 15, 15, 14, 17, 18, 16, 18, 17, 19, 18, 21, 22, 22, 21, 24, 32, 25, 14, 13, 15, 17];
    body.height = 700;
    const over: number[] = [];
    const frame = (dt: number): void => {
      camera.aim(IDLE);
      camera.follow(body, long, ground, dt);
      over.push(eye(lens).y - body.height);
    };
    frame(DT);
    body.mode = 'air';
    for (let i = 0, v = 0; body.height > 0; i += 1) {
      const dt = took[i % took.length] / 1000;
      v = Math.min(fall, v + 981 * dt);
      body.speed = v;
      set(body.velocity, 0, -v, 0);
      body.height = Math.max(0, body.height - v * dt);
      if (body.height === 0) { body.mode = 'surface'; body.speed = 0; }
      frame(dt);
    }
    const landed = over.length;
    for (let i = 0; i < 60; i += 1) frame(DT);
    const steps = over.slice(1).map((y, i) => Math.abs(y - over[i]));
    // Falling at full speed: not a hair's breadth. And from there on, down on the ground too, no step that is seen as one.
    const full = steps.slice(40, landed - 2);
    expect(full.length).toBeGreaterThan(60);
    expect(Math.max(...full)).toBeLessThan(0.02);
    expect(Math.max(...steps.slice(40))).toBeLessThan(0.45);
    expect(Math.abs(over[over.length - 1] - over[0])).toBeLessThan(0.02);
  });

  it('is in the same true place after the drawing origin moves', () => {
    const { lens, body, frame, camera, ground } = rig();
    setOrigin(world(HERE.wx - 1000, HERE.wz));
    for (let i = 0; i < 20; i++) {
      move(body, v3(0, 0, 1), 0.2);
      frame();
    }
    const before = eye(lens);
    setOrigin(world(HERE.wx + 3000, HERE.wz - 500));
    camera.follow(body, L, ground, 0);
    const after = eye(lens);
    expect(Math.hypot(after.x - before.x, after.y - before.y, after.z - before.z)).toBeLessThan(1e-6);
  });
});

describe('beginning before the queen', () => {
  /** How high in the picture something is, -1..1, that lies this far from where she began. */
  const highIn = (lens: THREE.PerspectiveCamera, to: Vec3): number => {
    const at = toLocal(HERE);
    lens.updateMatrixWorld();
    return new THREE.Vector3(at.lx + to.x, to.y, at.lz + to.z).project(lens).y;
  };
  const SMALL = L * 0.55, UPHILL = v3(0, 0.65, 1.6);

  it('has her in the picture, and comes down to where it always is as she walks off', () => {
    const plain = rig(), { camera, body, lens, ground } = rig();
    plain.camera.follow(plain.body, SMALL, ground, DT);
    expect(highIn(plain.lens, UPHILL), 'as it was: behind the compass').toBeGreaterThan(0.6);
    camera.startAfresh(UPHILL);
    camera.follow(body, SMALL, ground, DT);
    expect(highIn(lens, UPHILL)).toBeLessThan(0.25);
    expect(highIn(lens, v3(0, SMALL * 0.3, 0)), 'and herself too').toBeGreaterThan(-0.8);
    // With the bars at the bottom both are higher up, and she is clear of what is over those, a quarter of the picture.
    const raised = rig();
    raised.camera.raises = 0.085;
    raised.camera.startAfresh(UPHILL);
    raised.camera.follow(raised.body, SMALL, ground, DT, { farther: 1.65 });
    expect(highIn(raised.lens, UPHILL), 'still under what the Queen says there').toBeLessThan(0.5);
    expect(highIn(raised.lens, v3(0, 0, 0)), 'not behind the hotbar').toBeGreaterThan(-0.42);
    body.speed = 2;
    for (let i = 0; i < 240; i += 1) {
      move(body, v3(0, 0, 1), 2 * DT);
      camera.aim(IDLE);
      camera.follow(body, SMALL, ground, DT);
    }
    expect(camera.aim(IDLE).look.y).toBeCloseTo(plain.camera.aim(IDLE).look.y, 3);
  });

  it('keeps her in it when she turns small there, and looks for nothing that was not in it', () => {
    for (const [to, seen] of [[UPHILL, true], [v3(0, 0.65, -1.6), false], [v3(1.6, 0.65, 0.4), false]] as const) {
      const { camera, body, lens, frame } = rig();
      for (let i = 0; i < 30; i += 1) frame();
      const level = camera.aim(IDLE).look.y;
      camera.keepIn(to, SMALL);
      camera.aim(IDLE);
      camera.follow(body, SMALL, open(), DT);
      if (seen) expect(highIn(lens, to)).toBeLessThan(0.25);
      else expect(camera.aim(IDLE).look.y).toBeCloseTo(level, 6);
    }
  });
});

describe('up a wall and out along a ceiling', () => {
  it('ends behind her back on each face, never flips on the way, and look and right stay true', () => {
    const { lens, body, frame } = rig(room());
    let last = lens.quaternion.clone();
    let worst = 0;
    const walk = (along: Vec3, up: Vec3, cm: number, speed = 9): void => {
      copy(body.up, up);
      for (let gone = 0; gone < cm; gone += speed * DT) {
        move(body, along, speed * DT);
        const answer = frame();
        worst = Math.max(worst, last.angleTo(lens.quaternion));
        last = lens.quaternion.clone();
        expectHonest(answer, lens, body);
      }
    };
    const back = (): number => {
      const p = toLocal(body.at);
      return new THREE.Vector3(lens.position.x - p.lx, lens.position.y - body.height, lens.position.z - p.lz)
        .normalize().dot(new THREE.Vector3(body.up.x, body.up.y, body.up.z));
    };
    frame();
    last = lens.quaternion.clone();
    walk(v3(0, 0, 1), v3(0, 1, 0), 9.99);
    expect(back()).toBeGreaterThan(0.3);

    walk(v3(0, 1, 0), v3(0, 0, -1), 9.99);
    expect(back()).toBeGreaterThan(0.3);
    // Pushing up still means up the wall, and up on the screen.
    expect(onScreen(lens, body, v3(0, 0.1, 0)).y).toBeGreaterThan(onScreen(lens, body).y);
    expect(topOf(lens).z).toBeLessThan(-0.8);

    walk(v3(0, 0, -1), v3(0, -1, 0), 9.5);
    expect(back()).toBeGreaterThan(0.3);
    expect(topOf(lens).y).toBeLessThan(-0.8);

    // 3.6 radians a second is the fastest it may swing: 3.4 degrees a frame.
    expect(worst).toBeLessThan(3.6 * DT + 0.002);
    expect(worst).toBeGreaterThan(0.5 * DEG);
  });

  it('comes back upright when she drops off the ceiling', () => {
    const { lens, body, frame } = rig(room());
    set(body.up, 0, -1, 0);
    body.height = 10;
    for (let i = 0; i < 60; i++) frame();
    expect(topOf(lens).y).toBeLessThan(-0.8);
    body.mode = 'air';
    set(body.up, 0, 1, 0);
    let last = lens.quaternion.clone();
    for (let i = 0; i < 180; i++) {
      frame();
      expect(last.angleTo(lens.quaternion)).toBeLessThan(3.6 * DT + 0.002);
      last = lens.quaternion.clone();
    }
    expect(topOf(lens).y).toBeGreaterThan(0.8);
    // Pitched over, not rolled: the horizon ends level.
    expect(Math.abs(new THREE.Vector3(1, 0, 0).applyQuaternion(lens.quaternion).y)).toBeLessThan(0.02);
  });

  it('does not roll with her while she banks in the air', () => {
    const { lens, body, frame } = rig();
    body.height = 200;
    body.mode = 'air';
    for (let i = 0; i < 120; i++) {
      const a = Math.sin(i / 20) * 60 * DEG;
      set(body.up, Math.sin(a), Math.cos(a), 0);
      frame();
      expect(Math.abs(new THREE.Vector3(1, 0, 0).applyQuaternion(lens.quaternion).y)).toBeLessThan(1e-6);
    }
  });

  it('tips the view by nothing on a gentle slope and fully on a wall', () => {
    const gentle = new ViewFrame();
    const steep = new ViewFrame();
    for (let i = 0; i < 300; i++) {
      gentle.settle(v3(Math.sin(IGNORE_TILT * 0.95), Math.cos(IGNORE_TILT * 0.95), 0), DT);
      steep.settle(v3(1, 0, 0), DT);
    }
    expect(gentle.up).toEqual(v3(0, 1, 0));
    expect(angleBetween(steep.up, v3(1, 0, 0))).toBeLessThan(8 * DEG);
  });
});

describe('staying out of things', () => {
  it('stays above the ground at every angle and distance, with her in the picture', () => {
    const { lens, body, frame } = rig();
    for (const zoom of [0.5, 1, 8]) {
      for (let i = 0; i < 20; i++) frame({ zoom: Math.pow(zoom, 1 / 20) });
      for (let i = 0; i < 120; i++) {
        frame({ tilt: i < 60 ? -0.05 : 0.05 });
        expect(eye(lens).y).toBeGreaterThan(0.19);
        const at = onScreen(lens, body, v3(0, L * 0.2, 0));
        expect(at.y).toBeGreaterThan(-1);
        expect(at.y).toBeLessThan(0.4);
      }
    }
  });

  it('comes in fast when a wall is behind it and eases back out slowly', () => {
    const wall = new Faces([{ at: [0, 0, 0], out: [0, 1, 0] }, { at: [0, 0, -1], out: [0, 0, 1] }]);
    const { lens, body, frame } = rig(wall);
    move(body, v3(0, 0, 1), 3);
    for (let i = 0; i < 60; i++) frame();
    const far = Math.abs(eye(lens).z - 3);
    // Backing toward the wall: it may never go through.
    for (let i = 0; i < 40; i++) {
      move(body, v3(0, 0, -1), 0.08);
      frame();
      expect(eye(lens).z).toBeGreaterThan(-0.93);
    }
    expect(body.at.wz - HERE.wz - eye(lens).z).toBeLessThan(far * 0.65);
    // Free again: most of a second to get back, not a jump.
    move(body, v3(0, 0, 1), 2.5);
    const near = body.at.wz - HERE.wz - eye(lens).z;
    frame();
    for (let i = 0; i < 12; i++) frame();
    expect(body.at.wz - HERE.wz - eye(lens).z).toBeLessThan(near + 0.35 * (far - near));
    for (let i = 0; i < 180; i++) frame();
    expect(body.at.wz - HERE.wz - eye(lens).z).toBeCloseTo(far, 1);
  });

  it('keeps its distance while she marches uphill, and downhill', () => {
    for (const rise of [0.35, -0.35]) {
      const long = Math.hypot(1, rise), { lens, body, frame } = rig(new Faces([{ at: [0, 0, 0], out: [0, 1 / long, -rise / long] }])), away: number[] = [];
      set(body.up, 0, 1 / long, -rise / long);
      set(body.forward, 0, rise / long, 1 / long);
      for (let i = 0; i < 180; i += 1) {
        const went = (16 / 60) * i;
        body.at = world(HERE.wx, HERE.wz + went / long);
        body.height = (went * rise) / long;
        frame();
        const p = toLocal(body.at);
        if (i > 60) away.push(Math.hypot(lens.position.x - p.lx, lens.position.y - body.height, lens.position.z - p.lz) / L);
      }
      expect(Math.min(...away)).toBeGreaterThan(3.4);
    }
  });

  it('is never left inside a pebble, a stem or the ground, wherever the thumb throws it', () => {
    const solid: Solid[] = [
      { shape: 'ellipsoid', kind: 'rock', x: HERE.wx + 1.2, y: 0.3, z: HERE.wz - 0.6, rx: 0.8, ry: 0.6, rz: 0.7, up: v3(0, 1, 0), side: v3(1, 0, 0) },
      { shape: 'capsule', kind: 'plant', ax: HERE.wx - 0.9, ay: 0, az: HERE.wz, bx: HERE.wx - 0.7, by: 6, bz: HERE.wz + 0.4, ra: 0.25, rb: 0.2 },
      { shape: 'slab', kind: 'leaf', x: HERE.wx, y: 1.5, z: HERE.wz, hx: 2, hy: 0.05, hz: 2, round: 0.03, up: v3(0, 1, 0), side: v3(1, 0, 0) },
    ];
    const ground = new CombinedSurface({ heightAt: (p) => 0.15 * Math.sin((p.wx - HERE.wx) * 2) * Math.sin((p.wz - HERE.wz) * 2) }, { solidsNear: () => solid });
    const { lens, frame, body } = rig(ground);
    body.height = ground.groundAt(body.at);
    const hit = { distance: 0, normal: v3(), kind: 'soil' as const };
    let worst = Infinity;
    for (let i = 0; i < 1500; i++) {
      frame({ turn: 0.09 * Math.sin(i / 37), tilt: 0.05 * Math.sin(i / 23), zoom: Math.exp(0.05 * Math.sin(i / 71)) });
      const e = eye(lens);
      worst = Math.min(worst, ground.nearest(world(HERE.wx + e.x, HERE.wz + e.z), e.y, hit).distance);
    }
    // 0.1 cm away the picture is cut off, so nothing nearer than that may ever be.
    expect(worst).toBeGreaterThan(0.1);
  });

  it('asks about the ground only a handful of times a frame, and not at all when only the origin moved', () => {
    const ground = room();
    const { frame, camera, body } = rig(ground);
    frame();
    ground.asked = 0;
    for (let i = 0; i < 100; i++) frame();
    expect(ground.asked / 100).toBeLessThanOrEqual(7);
    ground.asked = 0;
    camera.follow(body, L, ground, 0);
    expect(ground.asked).toBe(0);
  });
});

describe('down a worm’s tunnel', () => {
  const WIDE = 0.71;
  /** One that goes along z, with its middle 5 cm up. */
  const rail = (body: AntBody): Rail => ({ along: v3(0, 0, 1), up: v3(0, 1, 0), wide: WIDE, at: (on, out) => set(out, HERE.wx, 5, body.at.wz + on) });
  /** So far round from its roof she stands on its wall. */
  const down = (round: number, full = false) => {
    const lens = new THREE.PerspectiveCamera(60, 844 / 390, 0.04, 6000), camera = new AntCamera(lens), body = newBody('worker', world(HERE.wx + Math.sin(round) * WIDE, HERE.wz), 5 + Math.cos(round) * WIDE);
    set(body.up, -Math.sin(round), -Math.cos(round), 0);
    set(body.forward, 0, 0, 1);
    const run = (seconds: number, input: Partial<ControlFrame> = {}): void => {
      for (let t = 0; t < seconds; t += DT) {
        body.at = world(body.at.wx, body.at.wz + body.speed * DT);
        camera.aim({ ...IDLE, ...input });
        camera.follow(body, L, open(), DT, { rail: rail(body), full });
      }
      lens.updateMatrixWorld(true);
    };
    const off = (): number => Math.hypot(lens.position.x - toLocal(HERE).lx, lens.position.y - 5);
    const seen = (): THREE.Vector3 => {
      const at = toLocal(body.at);
      return new THREE.Vector3(at.lx, body.height, at.lz).project(lens);
    };
    return { lens, camera, body, run, off, seen };
  };

  it('stays between its walls and has her in the picture, whichever wall she is on and with a worm in there too', () => {
    for (const full of [false, true]) for (let round = 0; round < 6.2; round += 0.5) {
      const t = down(round, full);
      t.run(2);
      expect(t.off()).toBeLessThan(WIDE - 0.2);
      const { x, y, z } = t.seen();
      expect(Math.abs(x)).toBeLessThan(0.6);
      expect(Math.abs(y)).toBeLessThan(0.6);
      expect(z).toBeLessThan(1);
      // The right way up on every wall.
      expect(new THREE.Vector3(0, 1, 0).applyQuaternion(t.lens.quaternion).y).toBeGreaterThan(0.5);
    }
  });

  it('keeps under the roof over a worm’s back, and begins looking along it', () => {
    const t = down(Math.PI, true);
    t.run(2);
    expect(t.lens.position.y).toBeGreaterThan(5.4);
    const across = down(Math.PI);
    set(across.body.forward, 1, 0, 0.2);
    across.run(DT);
    expect(across.camera.ahead.z).toBeGreaterThan(0.99);
  });

  it('comes round with the tunnel as she goes, but not while the thumb turns it', () => {
    const t = down(Math.PI);
    t.run(0.5);
    t.run(0.4, { turn: 0.04 });
    const turned = t.camera.ahead.z;
    expect(turned).toBeLessThan(0.7);
    t.run(1);
    expect(t.camera.ahead.z).toBeCloseTo(turned, 5);
    t.body.speed = 5;
    t.run(1.5);
    expect(t.camera.ahead.z).toBeGreaterThan(0.99);
  });
});

it('comes round when she is pulled into a tunnel by what she holds on to, and then looks where the player has it look, round every bend', () => {
  const lens = new THREE.PerspectiveCamera(60, 844 / 390, 0.04, 6000), camera = new AntCamera(lens), body = newBody('worker', world(HERE.wx, HERE.wz), 4.3);
  set(body.forward, -1, 0, 0.05);
  let bend = 0;
  const pulled = (seconds: number, inside: boolean, input: Partial<ControlFrame> = {}, bends = 0): void => {
    for (let t = 0; t < seconds; t += DT) {
      body.at = world(body.at.wx, body.at.wz + 1.4 * DT);
      bend += bends * DT;
      const rail: Rail = { along: v3(Math.sin(bend), 0, Math.cos(bend)), up: v3(0, 1, 0), wide: 0.71, at: (on, out) => set(out, HERE.wx, 5, body.at.wz + on) };
      camera.aim({ ...IDLE, ...input });
      camera.follow(body, L, open(), DT, { rail: inside ? rail : null, full: inside });
    }
  };
  pulled(1, false);
  expect(Math.abs(camera.ahead.z)).toBeLessThan(0.1);
  pulled(1.6, true);
  expect(Math.abs(camera.ahead.z)).toBeGreaterThan(0.98);
  pulled(0.5, true, { turn: 2 * DT });
  const { x, z } = camera.ahead;
  expect(Math.abs(z)).toBeLessThan(0.7);
  pulled(3, true);
  expect([camera.ahead.x, camera.ahead.z]).toEqual([expect.closeTo(x, 3), expect.closeTo(z, 3)]);
  // A quarter of a circle, and she still looks as far across as before.
  pulled(1, true, {}, Math.PI / 2);
  expect([camera.ahead.x, camera.ahead.z]).toEqual([expect.closeTo(z, 1), expect.closeTo(-x, 1)]);
});

describe('through her eyes', () => {
  it('sits just ahead of and above her head, looks where the thumb drags and leaves the pinch alone', () => {
    const { lens, camera, frame, body } = rig();
    frame();
    frame({ switchView: true });
    expect(camera.firstPerson).toBe(true);
    const e = eye(lens);
    expect(e.z / L).toBeGreaterThan(0.4);
    expect(e.z / L).toBeLessThan(0.6);
    expect(e.y / L).toBeGreaterThan(0.25);
    expect(e.y / L).toBeLessThan(0.5);
    expect(facing(lens).y).toBeCloseTo(0, 6);
    expectHonest(frame({ turn: 0.4, tilt: -0.6, zoom: 3 }), lens, { ...body, at: world(HERE.wx, HERE.wz + 2) });
    expect(facing(lens).y).toBeGreaterThan(0.5);
    frame({ switchView: true });
    for (let i = 0; i < 60; i++) frame();
    expect(length(eye(lens)) / L).toBeLessThan(5);
  });

  it('does not put the eye through a wall she faces', () => {
    const { lens, frame, body } = rig(room());
    move(body, v3(0, 0, 1), 9.95);
    frame({ switchView: true });
    for (let i = 0; i < 20; i++) frame();
    expect(eye(lens).z).toBeLessThan(10 - 0.04);
  });

  it('keeps the whole near edge of the picture out of the ground, on every slope and whichever way she looks (Joshua, 2026-12-25: "I can see through the terrain a little bit")', () => {
    for (const fov of [60, 90]) for (const steep of [0, 0.4, 0.9]) for (const hand of [-1, 1]) for (let k = 0; k < 8; k += 1) for (const tilt of [-0.9, 0, 0.7]) {
      // A floor and, right beside her eyes, a bank. Looking along it is the hard part.
      const a = (k * Math.PI) / 4, s = Math.sin(a), c = Math.cos(a), out: [number, number, number] = [hand * c * Math.cos(steep), Math.sin(steep), -hand * s * Math.cos(steep)];
      const lean = new Faces([{ at: [0, 0, 0], out: [0, 1, 0] }, { at: [s * 0.2 - out[0] * 0.03, 0.16 - out[1] * 0.03, c * 0.2 - out[2] * 0.03], out }]);
      const { lens, frame, body } = rig(lean);
      lens.fov = fov;
      lens.updateProjectionMatrix();
      set(body.forward, s, 0, c);
      frame({ switchView: true });
      frame({ tilt });
      for (let i = 0; i < 30; i += 1) frame();
      lens.updateMatrixWorld();
      for (const x of [-1, 0, 1]) for (const y of [-1, 0, 1]) {
        const p = new THREE.Vector3(x, y, -1).unproject(lens), here = toLocal(HERE), at = world(HERE.wx + p.x - here.lx, HERE.wz + p.z - here.lz);
        const { distance } = lean.nearest(at, p.y, { distance: 0, normal: v3(), kind: 'soil' });
        expect(distance, `${fov}°, slope ${steep}, ${k}, tilt ${tilt}, corner ${x} ${y}`).toBeGreaterThan(0.03);
      }
    }
  });
});

describe('the field of view', () => {
  it('is hers to set, within what still looks like a picture', () => {
    expect(MY_DEFAULTS.fov).toBe(60);
    expect(readMine({ fov: 75 }).fov).toBe(75);
    expect(readMine({ fov: 400 }).fov).toBe(90);
    expect(readMine({ fov: -3 }).fov).toBe(40);
    expect(readMine({ fov: 'wide' }).fov).toBe(60);
  });
});
