/**
 * WHERE THEY ARE MADE, each kind once: its shapes (`body.ts` in the folder of each), and the cloth its skin is cut from (`spider/fur.ts`, `beetle/skin.ts`). All spiders wear the same cloth, so one more kind of them is one more set of
 * shapes, and no picture and no shader.
 *
 * NOBODY WAITS FOR IT. Behind the loading screen it goes on as fast as it can, with a breath for the page now and then (`ready`). While the game goes on it does a little in every frame (`goOn`), for a kind that has turned up and wasn't
 * reckoned with. Until that is done nothing is seen of those, but they are there: they can be bitten and stood on.
 */
import type * as THREE from 'three';
import { beetleShapes } from './beetle/body';
import { beetleDots, LOOK as SHELL } from './beetle/skin';
import { caneShapes, LOOK as CANE } from './cane/body';
import { cellarShapes, LOOK as CELLAR } from './cellar/body';
import { grassShapes, LOOK as GRASS } from './grass/body';
import type { BodyKey } from './contract';
import type { SkinDots } from './dots';
import { jumpingShapes } from './jumping/body';
import { KINDS } from './kinds';
import { LOOK as MIMIC, mimicShapes } from './mimic/body';
import { LOOK as ORB, orbShapes } from './orb/body';
import { standing, type Rig } from './rig';
import { Cloth, Skins, type SkinLook } from './skin';
import { FURRY, spiderDots } from './spider/fur';
import { forAWhile, type Steps } from './steps';
import { LOOK as WIDOW, widowShapes } from './widow/body';
import { LOOK as WOLF, wolfShapes } from './wolf/body';

/** What one kind is drawn with. */
export interface Made {
  readonly rest: Rig;
  readonly shapes: readonly THREE.BufferGeometry[];
  readonly skins: Skins;
}

type ClothKey = 'fur' | 'shell';
const CLOTHS: Readonly<Record<ClothKey, () => Steps<SkinDots>>> = { fur: spiderDots, shell: beetleDots };

const MAKES: Readonly<Record<BodyKey, { readonly shapes: (rest: Rig) => Steps<THREE.BufferGeometry[]>; readonly cloth: ClothKey; readonly look: SkinLook }>> = {
  'jumping-spider': { shapes: jumpingShapes, cloth: 'fur', look: FURRY },
  'stag-beetle': { shapes: beetleShapes, cloth: 'shell', look: SHELL },
  'wolf-spider': { shapes: wolfShapes, cloth: 'fur', look: WOLF },
  'cane-spider': { shapes: caneShapes, cloth: 'fur', look: CANE },
  'ant-mimic': { shapes: mimicShapes, cloth: 'fur', look: MIMIC },
  'black-widow': { shapes: widowShapes, cloth: 'fur', look: WIDOW },
  'orb-weaver': { shapes: orbShapes, cloth: 'fur', look: ORB },
  'cellar-spider': { shapes: cellarShapes, cloth: 'fur', look: CELLAR },
  'grass-spider': { shapes: grassShapes, cloth: 'fur', look: GRASS },
};

/** All the shapes of one kind, on its joints as it stands: the finest first (`HUNTER_LOOK.dots`). */
export const shapesFor = (key: BodyKey, rest: Rig): Steps<THREE.BufferGeometry[]> => MAKES[key].shapes(rest);

/** So long it works at a stretch, ms: behind the loading screen, and in a frame of the game. */
const LOADING = 6, IN_A_FRAME = 2.5;
/** ms: with no frame for so long the game isn't going on. */
const IDLE = 120;

export class Workshop {
  private readonly made = new Map<BodyKey, Made>();
  private readonly cloths = new Map<ClothKey, Cloth>();
  /** What has been asked for and isn't there yet, and the first of that, which is being made. */
  private readonly wanted: BodyKey[] = [];
  private work: Steps<void> | null = null;
  private frameAt = -Infinity;
  /** Of those who share it, the one who goes on with it in every frame. */
  private by: object | null = null;
  private gone = false;

  /** What that kind is drawn with, if it is there. */
  of(key: BodyKey): Made | undefined {
    return this.made.get(key);
  }

  want(key: BodyKey): void {
    if (!this.made.has(key) && !this.wanted.includes(key)) this.wanted.push(key);
  }

  /** All of these are there. */
  async ready(keys: readonly BodyKey[]): Promise<void> {
    keys.forEach((key) => this.want(key));
    while (!this.gone && keys.some((key) => !this.made.has(key))) {
      // Once the game goes on its frames do it.
      if (performance.now() - this.frameAt > IDLE) this.goesOn(LOADING);
      await new Promise<void>((go) => { setTimeout(go, 0); });
    }
  }

  /** Once a frame. When several share it one of them does it for all, and another only once that one rests. */
  goOn(by: object): void {
    const now = performance.now();
    if (by !== this.by && now - this.frameAt < IDLE) return;
    this.by = by;
    this.frameAt = now;
    this.goesOn(IN_A_FRAME);
  }

  private goesOn(ms: number): void {
    const [key] = this.wanted;
    if (key === undefined || this.gone) return;
    this.work ??= this.make(key);
    if (!forAWhile(this.work, ms)) return;
    this.work = null;
    this.wanted.shift();
  }

  private *make(key: BodyKey): Steps<void> {
    const { joints, legs, gait } = KINDS[key], { cloth, look } = MAKES[key], rest = standing(joints, legs, gait.sole);
    let cut = this.cloths.get(cloth);
    if (cut === undefined) this.cloths.set(cloth, cut = new Cloth(yield* CLOTHS[cloth]()));
    const shapes = yield* shapesFor(key, rest);
    this.made.set(key, { rest, shapes, skins: new Skins(cut, look) });
  }

  dispose(): void {
    this.gone = true;
    for (const { shapes } of this.made.values()) for (const shape of shapes) shape.dispose();
    for (const cloth of this.cloths.values()) cloth.dispose();
    this.made.clear();
    this.cloths.clear();
  }
}
