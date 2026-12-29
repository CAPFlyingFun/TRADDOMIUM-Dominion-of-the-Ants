/**
 * HOW MANY TRIANGLES A PICTURE TAKES, for the test numbers: those that are seen, and apart from them those drawn into the
 * shadow maps, which nobody sees and are easily forgotten. three counts them, but starts again after the shadows.
 */
import type { Camera, Object3D, WebGLRenderer } from 'three';

export interface Triangles {
  readonly seen: number;
  /** All the shadow maps together. */
  readonly shade: number;
}

export interface Part {
  seen: number;
  shadows: number;
  draws: number;
}

const round = (n: number): string => (Math.round(n / 1000) * 1000).toLocaleString('en-US');
export const trianglesWords = ({ seen, shade }: Triangles): string => `${round(seen)} seen, ${round(shade)} in shadows`;

const counts = new WeakMap<WebGLRenderer, TriangleCount>();

export class TriangleCount {
  /** The last whole picture's, and how often the chip was told to draw something for it. */
  now: Triangles = { seen: 0, shade: 0 };
  draws = 0;
  /** The last picture that was asked for by its parts. */
  readonly parts = new Map<string, Part>();
  /** Whose layers say what throws a shadow, whichever half of the picture they are drawn with. */
  shadesFor: Camera | null = null;
  private shade = 0;
  private inShade = false;
  private restore: (() => void) | null = null;

  /** The one for a renderer, which outlives the worlds that are drawn with it. */
  static of(gl: WebGLRenderer): TriangleCount {
    let count = counts.get(gl);
    if (count === undefined) counts.set(gl, count = new TriangleCount(gl));
    return count;
  }

  private constructor(private readonly gl: WebGLRenderer) {
    const { shadowMap, info } = gl, draw = shadowMap.render;
    info.autoReset = false;
    shadowMap.render = (lights, scene, camera) => {
      const before = info.render.triangles;
      this.inShade = true;
      draw.call(shadowMap, lights, scene, this.shadesFor ?? camera);
      this.inShade = false;
      this.shade += info.render.triangles - before;
    };
  }

  /** `partOf`: what a thing belongs to, if this picture is to be counted by that as well. It costs a look at every draw. */
  begin(partOf: ((o: Object3D) => string) | null = null): void {
    const { gl, parts } = this;
    gl.info.reset();
    this.shade = 0;
    if (partOf === null) return;
    parts.clear();
    const { render } = gl.info, draw = gl.renderBufferDirect;
    gl.renderBufferDirect = (...a) => {
      const { triangles, calls } = render;
      draw.apply(gl, a);
      if (render.calls === calls) return;
      const name = partOf(a[4]), part = parts.get(name) ?? { seen: 0, shadows: 0, draws: 0 };
      part[this.inShade ? 'shadows' : 'seen'] += render.triangles - triangles;
      part.draws += render.calls - calls;
      parts.set(name, part);
    };
    this.restore = () => { gl.renderBufferDirect = draw; };
  }

  end(): void {
    this.restore?.();
    this.restore = null;
    this.now = { seen: this.gl.info.render.triangles - this.shade, shade: this.shade };
    this.draws = this.gl.info.render.calls;
  }
}
