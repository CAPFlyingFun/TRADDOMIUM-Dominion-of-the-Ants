/**
 * HER OWN ANT, AS THE FIRST OF THOSE A PLAYER MOVES (`contract.ts`). What has hold of her comes before what the thumbs want: jaws, her own bite at something that moves, a web (`carries`). Else she steps by herself, and whoever wards her off
 * from something is in her way for real (`bars`).
 *
 * Pure.
 */
import type { AntBody, AntIntent } from '../ants/body';
import { bodyLength } from '../ants/kinds';
import { stepAnt } from '../ants/motion';
import { heldOff } from '../fight/inTheWay';
import type { Bar } from '../fight/inTheWay';
import type { SurfaceWorld } from '../ground/surface';
import type { WorldSettings } from '../settings';
import type { Steered } from './contract';

export interface HerAntOptions {
  readonly name: string;
  readonly body: AntBody;
  readonly surface: SurfaceWorld;
  readonly settings: () => WorldSettings;
  /** Something has hold of her and takes her along in this frame. */
  readonly carries: (dt: number, wish: AntIntent) => boolean;
  readonly bars: () => readonly Bar[];
}

export class HerAnt implements Steered {
  constructor(private readonly o: HerAntOptions) {}

  get name(): string {
    return this.o.name;
  }

  get length(): number {
    return bodyLength(this.o.body, this.o.settings());
  }

  get body(): AntBody {
    return this.o.body;
  }

  step(wish: AntIntent, dt: number): void {
    const { body, surface, carries, bars } = this.o, settings = this.o.settings();
    if (carries(dt, wish)) return;
    const from = { at: body.at, height: body.height };
    stepAnt(body, wish, surface, settings, dt);
    heldOff(body, from, this.length, bars(), surface);
  }
}
