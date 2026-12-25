/**
 * A LITTLE OF EVERYTHING, DRAWN ONCE.
 *
 * A phone gets a thing ready to be drawn when it first is, and holds the picture up for that: its shader for this very
 * screen, its shape, its pictures. Having three build the shaders (`compile`) isn't enough. So whatever isn't in the first
 * pictures is drawn once behind the loading screen, wherever it stands: a single triangle of it, and one of its many copies.
 */
import * as THREE from 'three';

const ONE = 3;

/** `draw`: takes a picture, which is good for nothing but this. Everything is as it was when this comes back. */
export function drawEach(roots: readonly THREE.Object3D[], draw: () => void): void {
  const undo: (() => void)[] = [];
  const show = (o: THREE.Object3D): void => {
    const { visible } = o;
    o.visible = true;
    undo.push(() => { o.visible = visible; });
  };
  for (const root of roots) {
    root.traverse((o) => {
      // Not the lights: another light is another shader for everything.
      if ((o as THREE.Group).isGroup) show(o);
      if (!(o instanceof THREE.Mesh)) return;
      show(o);
      const { frustumCulled, geometry, material } = o as THREE.Mesh, { start, count } = geometry.drawRange, { userData } = o;
      o.frustumCulled = false;
      // A shape worn in several materials needs all of itself to show them all.
      geometry.setDrawRange(0, Array.isArray(material) ? Infinity : ONE);
      undo.push(() => {
        o.frustumCulled = frustumCulled;
        geometry.setDrawRange(start, count);
      });
      if (!(o instanceof THREE.InstancedMesh)) return;
      const { count: copies } = o, thrown = userData.count as number;
      // What throws a shade is counted only while the shadow map is drawn (`engine/view/InSight.ts`).
      if (userData.isShade === true) userData.count = 1;
      else o.count = 1;
      undo.push(() => {
        o.count = copies;
        if (userData.isShade === true) userData.count = thrown;
      });
    });
  }
  try {
    draw();
  } finally {
    // Backwards: two of them may share a shape.
    for (let back = undo.pop(); back !== undefined; back = undo.pop()) back();
  }
}
