/**
 * THE QUIET RING round food and water, round the spot on an animal her jaws are for, and round whom she points at. What she could pick up has a shining rim of its own besides (`ground/MovedView.ts`).
 * A fine line with a soft light on either side of it, as fine round something big as round something small. It always faces the eye, and lies over everything.
 *
 * ONE THAT `lies` is on the ground, under whom or what she points at (Joshua, 2026-12-30: “it should also show on the ground”), and is hidden by what stands before it.
 */
import * as THREE from 'three';
import { keepsColour } from '../scene/ownColour';
import { world } from '../../engine/world/coords';
import { toLocal } from '../../engine/world/origin';
import type { Vec3 } from '../vec';

export const TINT = Object.freeze({ foe: 0xff8a4c });

/** Points: how wide the line is, how far its light goes, and how strong that is against the line. */
const LINE = 1.8, SOFT = 5, LIGHT = 0.42;
/** How big the square is it is drawn in, against the ring: there has to be room for the light round a small one. */
const ROOM = 1.8;

const SKY: Vec3 = Object.freeze({ x: 0, y: 1, z: 0 }), FACES = new THREE.Vector3(0, 0, 1), way = new THREE.Vector3();

interface Uniforms extends Record<string, THREE.IUniform> {
  readonly uColor: THREE.IUniform<THREE.Color>;
  readonly uMuch: THREE.IUniform<number>;
  /** Dots to a point. */
  readonly uDots: THREE.IUniform<number>;
}

export class AimRing {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private readonly uniforms: Uniforms;

  constructor(color: THREE.ColorRepresentation, private readonly lies = false) {
    this.uniforms = { uColor: { value: new THREE.Color(color) }, uMuch: { value: 0.6 }, uDots: { value: 1 } };
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2 * ROOM, 2 * ROOM), new THREE.ShaderMaterial({
      uniforms: this.uniforms, transparent: true, depthTest: lies, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
        varying vec2 vAt;
        void main() {
          vAt = position.xy;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        uniform float uMuch;
        uniform float uDots;
        varying vec2 vAt;
        void main() {
          float far = length(vAt);
          // How far from the line, in points.
          float off = abs(far - 1.0) / max(fwidth(far), 1e-5) / uDots;
          float line = 1.0 - smoothstep(${(LINE / 2 - 0.4).toFixed(2)}, ${(LINE / 2 + 0.6).toFixed(2)}, off);
          float much = max(line, ${LIGHT.toFixed(2)} * exp(-off / ${SOFT.toFixed(1)})) * (1.0 - smoothstep(${(ROOM - 0.35).toFixed(2)}, ${ROOM.toFixed(2)}, far));
          if (much < 0.004) discard;
          gl_FragColor = vec4(uColor, much * uMuch);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    this.mesh.onBeforeRender = (gl) => { this.uniforms.uDots.value = gl.getPixelRatio(); };
    this.mesh.renderOrder = 5;
    keepsColour(this.mesh);
    this.mesh.visible = false;
  }

  set color(to: THREE.ColorRepresentation) {
    this.uniforms.uColor.value.set(to);
  }

  /** How clearly it shows just now, 0..1. */
  get much(): number {
    return this.mesh.visible ? this.uniforms.uMuch.value : 0;
  }

  /** Before the picture is taken. Null: there is nothing. `at`: x = wx, y = height, z = wz. `up`: how the ground lies there, for one that lies on it. */
  look(at: Vec3 | null, round: number, camera: THREE.Camera, opacity = 0.6, up: Vec3 = SKY): void {
    const { mesh } = this;
    mesh.visible = at !== null;
    if (at === null) return;
    const { lx, lz } = toLocal(world(at.x, at.z));
    mesh.position.set(lx, at.y, lz);
    if (this.lies) {
      way.set(up.x, up.y, up.z);
      mesh.quaternion.setFromUnitVectors(FACES, way);
      // Over the grain of it.
      mesh.position.addScaledVector(way, 0.05 + 0.05 * round);
    } else mesh.quaternion.copy(camera.quaternion);
    mesh.scale.setScalar(round);
    this.uniforms.uMuch.value = opacity;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.mesh.removeFromParent();
  }
}
