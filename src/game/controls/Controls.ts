/**
 * THE THUMBS. Turns touches and keys into what the ant wants and how the camera
 * turns.
 *
 * FOUNDATION VERSION: keyboard and mouse drag, plus a bare touch stick. The
 * Controls agent owns this folder: the real stick, the buttons, the two cameras
 * and the on-screen information.
 */
export interface ControlFrame {
  /** −1..1 each, never longer than 1 together. Up is away from the camera. */
  readonly moveX: number;
  readonly moveY: number;
  /** Look drag since the last frame, radians. */
  readonly turn: number;
  readonly tilt: number;
  /** Pinch or wheel since the last frame: above 1 is farther away. */
  readonly zoom: number;
  readonly sprint: boolean;
  readonly pace: number;
  /** Pressed since the last frame. */
  readonly fly: boolean;
  readonly lift: number;
  readonly switchView: boolean;
}

export class Controls {
  private readonly keys = new Set<string>();
  private readonly off: (() => void)[] = [];
  private turn = 0;
  private tilt = 0;
  private zoom = 1;
  private fly = false;
  private view = false;
  private stick: { id: number; x: number; y: number; dx: number; dy: number } | null = null;
  private look: { id: number; x: number; y: number } | null = null;

  constructor(private readonly surface: HTMLElement) {
    this.on(window, 'keydown', (e) => {
      if (e.repeat) return;
      this.keys.add(e.code);
      if (e.code === 'Space') this.fly = true;
      if (e.code === 'KeyV') this.view = true;
    });
    this.on(window, 'keyup', (e) => this.keys.delete(e.code));
    this.on(window, 'blur', () => this.keys.clear());
    this.on(surface, 'wheel', (e) => {
      this.zoom *= Math.exp(e.deltaY * 0.001);
    });
    this.on(surface, 'pointerdown', (e) => {
      if (e.pointerType === 'touch' && e.clientX < window.innerWidth * 0.4 && this.stick === null) {
        this.stick = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 };
      } else if (this.look === null) this.look = { id: e.pointerId, x: e.clientX, y: e.clientY };
    });
    this.on(window, 'pointermove', (e) => {
      if (this.stick?.id === e.pointerId) {
        this.stick.dx = (e.clientX - this.stick.x) / 60;
        this.stick.dy = (this.stick.y - e.clientY) / 60;
      } else if (this.look?.id === e.pointerId) {
        this.turn += (e.clientX - this.look.x) * 0.006;
        this.tilt += (e.clientY - this.look.y) * 0.005;
        this.look.x = e.clientX;
        this.look.y = e.clientY;
      }
    });
    const lift = (e: PointerEvent): void => {
      if (this.stick?.id === e.pointerId) this.stick = null;
      if (this.look?.id === e.pointerId) this.look = null;
    };
    this.on(window, 'pointerup', lift);
    this.on(window, 'pointercancel', lift);
  }

  private on<K extends keyof WindowEventMap>(target: Window | HTMLElement, type: K, cb: (e: WindowEventMap[K]) => void): void {
    target.addEventListener(type, cb as EventListener, { passive: true });
    this.off.push(() => target.removeEventListener(type, cb as EventListener));
  }

  read(): ControlFrame {
    const held = (...codes: string[]): number => (codes.some((c) => this.keys.has(c)) ? 1 : 0);
    let x = held('KeyD', 'ArrowRight') - held('KeyA', 'ArrowLeft') + (this.stick?.dx ?? 0);
    let y = held('KeyW', 'ArrowUp') - held('KeyS', 'ArrowDown') + (this.stick?.dy ?? 0);
    const l = Math.hypot(x, y);
    if (l > 1) {
      x /= l;
      y /= l;
    }
    const frame: ControlFrame = {
      moveX: x, moveY: y, turn: this.turn, tilt: this.tilt, zoom: this.zoom, sprint: held('ShiftLeft', 'ShiftRight') === 1,
      pace: 0.75, fly: this.fly, lift: held('KeyE') - held('KeyQ'), switchView: this.view,
    };
    this.turn = this.tilt = 0;
    this.zoom = 1;
    this.fly = this.view = false;
    return frame;
  }

  get element(): HTMLElement {
    return this.surface;
  }

  dispose(): void {
    for (const off of this.off) off();
  }
}
