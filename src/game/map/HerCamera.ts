/**
 * A CAMERA OVER HER, for the maps (Joshua, 2026-12-28): she herself, live, from straight above her back, always from as far off,
 * with nothing between. It sees her alone, for she stands in a little scene of her own.
 *
 * IT IS SHE. What stands in that scene has her own shapes and skins (`AntView.parts`) and does what she does, only that its legs go
 * slower (`SmallAnt.ts`). Of her shapes it is a light one: the whole model has 100,000 triangles, and on a picture this small nobody sees them.
 *
 * NEVER OUT OF THE GAME'S OWN PICTURE. TOTL's farm did that first: an iPhone then copies the whole screen and waits for it, and the game
 * stutters (its v0.3.122). So as there, she is drawn on a small target of her own, and that is read without waiting: it is there a
 * frame or two later. One is under way at a time, some twenty a second while she moves and fewer while she stands.
 */
import * as THREE from 'three';
import type { AntView } from '../ants/AntView';
import { SmallAnt } from '../ants/SmallAnt';
import { MAPS } from '../settings';

const { dots: SIDE, reach: REACH, shape: SHAPE } = MAPS.her;
/** How far over her back it hangs, and how far it sees, in her lengths. */
const OVER = 3, SEES = 6;
/** So many canvases take turns. A phone copies one later than it is told to (`Tiles.ts`), and by then it must not hold the next picture. */
const TURNS = 4;
/** A red ant on red earth is hard to find: a light edge round her, and a dark one round that. The colour, how far it reaches, dots, and how often it is laid on. */
const EDGES = [['rgba(16, 8, 2, 0.95)', 10, 1], ['#fff1cf', 3.4, 3], ['transparent', 0, 1]] as const;

function empty(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIDE;
  return canvas;
}

/** What a screen is told for so much light, 0..255 of either. */
const SHOWN = Uint8ClampedArray.from({ length: 256 }, (_, i) => {
  const v = i / 255;
  return 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);
});

const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), basis = new THREE.Matrix4();

export class HerCamera {
  /** Counts up with every picture. */
  version = 0;
  /** The last one, with her head up, or null: there is none yet. */
  picture: HTMLCanvasElement | null = null;
  private readonly scene = new THREE.Scene();
  private readonly lamps = new THREE.Group();
  private readonly sun = new THREE.DirectionalLight(0xfff0d8, 3.2);
  private readonly eye = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 100);
  private readonly target = new THREE.WebGLRenderTarget(SIDE, SIDE, { samples: 4 });
  private readonly skins = new Map<THREE.Material, THREE.Material>();
  private readonly dots = new Uint8Array(SIDE * SIDE * 4);
  /** Of each turn: she as she was taken, and with her edge. */
  private readonly canvases: { readonly plain: HTMLCanvasElement; readonly edged: HTMLCanvasElement }[] = [];
  private small: SmallAnt | null = null;
  private wait = 0;
  private busy = false;
  private over = false;

  constructor(private readonly gl: THREE.WebGLRenderer, private readonly her: AntView) {
    this.lamps.add(this.sun, this.sun.target, new THREE.HemisphereLight(0xffffff, 0xb89878, 2.4));
    this.scene.add(this.lamps);
  }

  /**
   * Once a frame, before the game is drawn. `length`: how long she is, cm. `facing`: which way she goes, degrees; the light comes from the north-west of the map.
   * `often`: pictures a second. `legs`: the share of her strides that is seen (`legsAt`).
   */
  update(length: number, facing: number, often: number, legs: number, dt: number): void {
    this.wait -= dt;
    // In the frame that is nearest to its time: waiting until that is past would leave out every fourth.
    if (this.busy || this.over || this.wait > dt / 2 || !this.her.ready) return;
    this.wait = Math.max(this.wait, -dt) + 1 / often;
    this.stand(length, facing, legs);
    const { gl, target, scene, eye } = this, was = { target: gl.getRenderTarget(), shadows: gl.shadowMap.enabled, clear: gl.autoClear, alpha: gl.getClearAlpha(), colour: gl.getClearColor(new THREE.Color()) };
    gl.shadowMap.enabled = false;
    gl.autoClear = true;
    gl.setClearColor(0x000000, 0);
    gl.setRenderTarget(target);
    gl.render(scene, eye);
    gl.setRenderTarget(was.target);
    gl.setClearColor(was.colour, was.alpha);
    gl.autoClear = was.clear;
    gl.shadowMap.enabled = was.shadows;
    this.busy = true;
    void gl.readRenderTargetPixelsAsync(target, 0, 0, SIDE, SIDE, this.dots).then(() => this.develop(), () => undefined).finally(() => {
      this.busy = false;
    });
  }

  /** The small one where she is, and the eye and the lamps over her back. */
  private stand(length: number, facing: number, legs: number): void {
    const { her: { group }, eye, lamps, sun } = this, r = REACH * length, turn = ((-45 - facing) * Math.PI) / 180;
    // While the big map is open nobody else does it.
    group.updateWorldMatrix(true, false);
    this.dress(legs);
    group.matrixWorld.extractBasis(X, Y, Z);
    X.normalize().negate();
    Y.normalize();
    Z.normalize();
    // Her head up, her right to the right, and down onto her back.
    eye.quaternion.setFromRotationMatrix(basis.makeBasis(X, Z, Y));
    eye.position.setFromMatrixPosition(group.matrixWorld);
    lamps.position.copy(eye.position);
    lamps.quaternion.copy(group.quaternion);
    eye.position.addScaledVector(Y, OVER * length);
    Object.assign(eye, { left: -r, right: r, top: r, bottom: -r, near: length * 0.05, far: SEES * length });
    eye.updateProjectionMatrix();
    sun.position.set(-Math.sin(turn), 1.9, Math.cos(turn));
  }

  private dress(legs: number): void {
    const { her, scene } = this, moves = her.moves;
    if (moves === null) return;
    if (this.small?.of !== moves.rig) {
      this.small?.dispose();
      this.small = new SmallAnt(moves.rig, moves.model);
      // It is where she is, and nobody else puts it anywhere.
      this.small.group.matrixAutoUpdate = false;
      for (const mesh of this.small.rig.meshes) mesh.frustumCulled = false;
      scene.add(this.small.group);
    }
    const { small } = this;
    small.pose(moves, legs);
    small.group.matrix.copy(her.group.matrixWorld);
    small.group.matrixWorldNeedsUpdate = true;
    her.parts(SHAPE).forEach(({ geometry, skin }, i) => {
      const mesh = small.rig.meshes[i];
      mesh.geometry = geometry;
      mesh.material = Array.isArray(skin) ? skin.map((s) => this.plain(s)) : this.plain(skin);
    });
  }

  /** Her skin as a plain one, so that neither the dark of a nest nor the camera right behind her has a say in it. */
  private plain(skin: THREE.Material): THREE.Material {
    let made = this.skins.get(skin);
    if (made === undefined) {
      const { map, color, transparent, opacity, side, alphaTest, vertexColors, alphaMap } = skin as THREE.MeshStandardMaterial;
      this.skins.set(skin, made = new THREE.MeshLambertMaterial({ map, color, transparent, opacity, side, alphaTest, vertexColors, alphaMap }));
    }
    return made;
  }

  /** Upside up, in the screen's colours and with her edge, on the canvases whose turn it is. */
  private develop(): void {
    if (this.over) return;
    const { canvases, dots } = this, turn = canvases.length < TURNS ? { plain: empty(), edged: empty() } : canvases.shift() as (typeof canvases)[number];
    canvases.push(turn);
    const ink = turn.plain.getContext('2d'), out = turn.edged.getContext('2d'), image = ink?.createImageData(SIDE, SIDE);
    if (ink === null || out === null || image === undefined) return;
    const { data } = image;
    for (let y = 0; y < SIDE; y += 1) {
      for (let x = 0; x < SIDE; x += 1) {
        const from = ((SIDE - 1 - y) * SIDE + x) * 4, to = (y * SIDE + x) * 4, alpha = dots[from + 3];
        if (alpha === 0) continue;
        for (let c = 0; c < 3; c += 1) data[to + c] = SHOWN[Math.min(255, Math.round((dots[from + c] * 255) / alpha))];
        data[to + 3] = alpha;
      }
    }
    ink.putImageData(image, 0, 0);
    out.clearRect(0, 0, SIDE, SIDE);
    for (const [colour, reach, times] of EDGES) {
      out.shadowColor = colour;
      out.shadowBlur = reach;
      for (let i = 0; i < times; i += 1) out.drawImage(turn.plain, 0, 0);
    }
    this.picture = turn.edged;
    this.version += 1;
  }

  dispose(): void {
    this.over = true;
    this.target.dispose();
    this.small?.dispose();
    for (const skin of this.skins.values()) skin.dispose();
    this.scene.clear();
  }
}
