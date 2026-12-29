/**
 * THE NAMES OVER OTHER PLAYERS, in a room (Joshua, 2026-12-29: “Not sure if I saw any agents, but it showed a few”): she who plays can be told from a nestmate, in the colour the game has given her. Where a name stands on the glass is
 * `controls/AnimalTags.ts`, which keeps them apart from each other and off everything there is to press.
 *
 * A NAME NEVER GIVES ANYBODY AWAY (`docs/SENSES.md`, “Names and markers”): it is there as long as nothing is between the eye and her, be it the ground, an anthill, a leaf or a pebble, and goes where she steps behind one.
 * With the crosshair on her the crosshair says it.
 */
import * as THREE from 'three';
import { local, world, type WorldPoint } from '../../engine/world/coords';
import { toLocal, toWorld } from '../../engine/world/origin';
import { bodyLength } from '../ants/kinds';
import type { AnimalTag } from '../dev/AnimalWatch';
import { newHit, type SurfaceWorld } from '../ground/surface';
import type { RemoteAnt } from '../net/link';
import { NAMES, type WorldSettings } from '../settings';
import { v3, type Vec3 } from '../vec';

/** Body lengths over her feet: where she is looked for, and where her name begins. */
const BACK = 0.35, OVER = 0.6;
/** What stands so near before her doesn't hide her, cm and body lengths: what she stands on, the line coming in flat. */
const BEFORE = { cm: 0.3, length: 0.5 };
/** Somewhat outside the picture it is still there. */
const ASIDE = 0.03;

/**
 * How the line to her is felt along, cm: a step is as long as the ground is far, between `least`, which grows by `more` of the way gone, and `most`. `steps` of them reach 3 m along the ground at the least, which is as far as anybody
 * is named or followed (`NAMES.within`, `MARKED.sees`).
 */
const FEEL = { least: 0.15, more: 0.01, most: 2.4, steps: 320, touches: 0.04 };
const hit = newHit(), at = { wx: 0, wz: 0 } as { wx: number; wz: number };

/**
 * Is there nothing between the eye and there? `slack`: so near before it nothing counts, cm. The crosshair's own line (`meets` in `aim/Sight.ts`) gives up after a while and says “nothing”, which is right for a crosshair and would give
 * somebody away here: this one goes all the way, and whoever it can't be sure of is not in view.
 */
export function isInView(surface: Pick<SurfaceWorld, 'nearest'>, eye: Vec3, to: Vec3, slack: number): boolean {
  const x = to.x - eye.x, y = to.y - eye.y, z = to.z - eye.z, far = Math.hypot(x, y, z), end = far - slack;
  for (let t = 0, i = 0; i < FEEL.steps; i += 1) {
    if (t >= end) return true;
    const f = t / far;
    at.wx = eye.x + x * f;
    at.wz = eye.z + z * f;
    const { distance } = surface.nearest(at as WorldPoint, eye.y + y * f, hit);
    if (distance < FEEL.touches) return false;
    t += Math.max(FEEL.least + FEEL.more * t, Math.min(FEEL.most, distance * 0.92));
  }
  return false;
}

/** The eye of a camera, x = wx, y = height, z = wz. */
export function eyeOf({ position: { x, y, z } }: THREE.Camera): Vec3 {
  const at = toWorld(local(x, z));
  return v3(at.wx, y, at.wz);
}

/** How big a name is and how clearly it shows, so far from the eye, cm. Null: too far. */
export function sizeAt(far: number): { readonly size: number; readonly much: number } | null {
  if (far > NAMES.within) return null;
  const t = Math.min(1, Math.max(0, (far - NAMES.whole) / (NAMES.within - NAMES.whole)));
  return { size: 1 - (1 - NAMES.least) * t, much: 1 - (1 - NAMES.faint) * t };
}

interface Seen {
  /** When it was looked at, and when she was in view last, s. */
  looked: number;
  at: number;
}

export class Names {
  private readonly seen = new Map<string, Seen>();
  private readonly tags: AnimalTag[] = [];
  private readonly p = new THREE.Vector3();

  constructor(private readonly surface: () => Pick<SurfaceWorld, 'nearest'>) {}

  /** Once the camera is in its place: the names there are, the nearest first. The same list every time. `but`: whom the crosshair names already. `now`: s. */
  look(camera: THREE.PerspectiveCamera, players: readonly RemoteAnt[], settings: WorldSettings, but: string | null = null, now = performance.now() / 1000): readonly AnimalTag[] {
    const { seen, tags, p } = this, eye = eyeOf(camera), high = 2 * Math.tan((camera.fov * Math.PI) / 360);
    const near = players.map((one) => ({ one, far: Math.hypot(one.pose.at.wx - eye.x, one.pose.height - eye.y, one.pose.at.wz - eye.z) })).filter(({ far }) => far <= NAMES.within).sort((a, b) => a.far - b.far).slice(0, NAMES.most);
    tags.length = 0;
    for (const id of seen.keys()) if (!near.some(({ one }) => one.id === id)) seen.delete(id);
    let oldest: { readonly one: RemoteAnt; readonly s: Seen } | null = null;
    for (const { one } of near) {
      const s = seen.get(one.id);
      if (s === undefined) {
        const first = { looked: now, at: -Infinity };
        seen.set(one.id, first);
        this.feel(eye, one, settings, first, now);
      } else if (now - s.looked >= NAMES.every && (oldest === null || s.looked < oldest.s.looked)) oldest = { one, s };
    }
    if (oldest !== null) this.feel(eye, oldest.one, settings, oldest.s, now);
    for (const { one: { id, name, color, kind, growth, pose: { at, height, up } }, far } of near) {
      const look = sizeAt(far), s = seen.get(id);
      if (look === null || id === but || s === undefined || now - s.at > NAMES.lingers) continue;
      const long = bodyLength({ kind, growth }, settings), { lx, lz } = toLocal(over(at, up, long * OVER)), cm = 1 / (high * Math.max(1, far));
      p.set(lx, height + up.y * long * OVER, lz).project(camera);
      const x = (p.x + 1) / 2, y = (1 - p.y) / 2;
      if (p.z < 1 && x > -ASIDE && x < 1 + ASIDE && y > -ASIDE && y < 1 + ASIDE) tags.push({ name: id, x, y, round: long * 0.5 * cm, low: long * 0.5 * cm, words: name, strong: false, player: { color, ...look } });
    }
    return tags;
  }

  private feel(eye: Vec3, { kind, growth, pose: { at, height, up } }: RemoteAnt, settings: WorldSettings, s: Seen, now: number): void {
    const long = bodyLength({ kind, growth }, settings), back = over(at, up, long * BACK);
    s.looked = now;
    if (isInView(this.surface(), eye, v3(back.wx, height + up.y * long * BACK, back.wz), BEFORE.cm + BEFORE.length * long)) s.at = now;
  }
}

const over = ({ wx, wz }: WorldPoint, up: Vec3, by: number): WorldPoint => world(wx + up.x * by, wz + up.z * by);
