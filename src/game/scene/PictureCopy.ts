/**
 * THE FINISHED PICTURE, COPIED ONCE. Whatever is done to a picture after it is
 * drawn has to read it, and a chip can't read what it is drawing on. So it is
 * copied, and whoever comes after reads the copy: the film finish, the sun's
 * shafts and the blur of speed all read the same one. A frame in which none of
 * them asks makes no copy.
 */
import * as THREE from 'three';

export class PictureCopy {
  private picture: THREE.FramebufferTexture | null = null;
  private taken = false;
  private readonly size = new THREE.Vector2();

  constructor(private readonly gl: THREE.WebGLRenderer) {}

  /** A new picture has been drawn, and the copy is of the one before. */
  stale(): void {
    this.taken = false;
  }

  /** The picture as it was when the first one asked in this frame. */
  take(): THREE.FramebufferTexture {
    const { gl, size } = this;
    gl.getDrawingBufferSize(size);
    let { picture } = this;
    if (picture === null || picture.image.width !== size.x || picture.image.height !== size.y) {
      picture?.dispose();
      picture = this.picture = new THREE.FramebufferTexture(size.x, size.y);
      picture.minFilter = picture.magFilter = THREE.LinearFilter;
      this.taken = false;
    }
    if (!this.taken) gl.copyFramebufferToTexture(picture);
    this.taken = true;
    return picture;
  }

  dispose(): void {
    this.picture?.dispose();
    this.picture = null;
  }
}
