/**
 * HOW MANY TRIANGLES A PICTURE TAKES, for the test numbers: those that are seen, and apart from them those drawn into the
 * shadow maps, which nobody sees and are easily forgotten. three counts them, but starts again after the shadows.
 */
import type { WebGLRenderer } from 'three';

export interface Triangles {
  readonly seen: number;
  /** All the shadow maps together. */
  readonly shade: number;
}

const round = (n: number): string => (Math.round(n / 1000) * 1000).toLocaleString('en-US');
export const trianglesWords = ({ seen, shade }: Triangles): string => `${round(seen)} seen, ${round(shade)} in shadows`;

export class TriangleCount {
  /** The last whole picture's. */
  now: Triangles = { seen: 0, shade: 0 };
  private shade = 0;

  constructor(private readonly gl: WebGLRenderer) {
    const { shadowMap, info } = gl, draw = shadowMap.render;
    info.autoReset = false;
    shadowMap.render = (...into) => {
      const before = info.render.triangles;
      draw.apply(shadowMap, into);
      this.shade += info.render.triangles - before;
    };
  }

  begin(): void {
    this.gl.info.reset();
    this.shade = 0;
  }

  end(): void {
    this.now = { seen: this.gl.info.render.triangles - this.shade, shade: this.shade };
  }
}
