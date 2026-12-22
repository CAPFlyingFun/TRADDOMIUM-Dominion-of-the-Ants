/**
 * THE ON-SCREEN INFORMATION while playing.
 *
 * FOUNDATION VERSION: one line of text. The Controls agent owns this file.
 */
import type { AntBody } from '../ants/body';
import type { LinkStatus } from '../net/link';
import type { SettingsBox } from '../settings';

export interface HudFrame {
  readonly body: AntBody;
  readonly topSpeed: number;
  /** Such as `BJ22-b5`. */
  readonly place: string;
  readonly clock: string;
  readonly link: LinkStatus;
  readonly fps: number;
  readonly loadingSquares: number;
}

export interface HudOptions {
  readonly settings: SettingsBox;
  /** Send a change to the world. In a room, only its creator's changes stick. */
  readonly changeSetting: (id: string, value: number) => void;
  readonly onLeave: () => void;
  readonly version: string;
}

export class Hud {
  readonly element = document.createElement('div');

  constructor(options: HudOptions) {
    this.element.className = 'hud';
    this.element.textContent = options.version;
  }

  update(f: HudFrame): void {
    this.element.textContent = `${f.place} · ${f.clock} · ${f.body.speed.toFixed(0)} cm/s · ${f.link.players} here · ${f.fps.toFixed(0)} fps`;
  }

  dispose(): void {
    this.element.remove();
  }
}
