// Brings a small picture from the graphics card onto a 2D canvas without waiting for it. Copying straight from the 3D canvas
// would stop everything until the card has finished its work, and some browsers then even fetch the complete picture.
// So the card is asked for the pixels, and they are collected a picture or two later, when they are there.

export class Copy {
  constructor(glx) {
    this.glx = glx;
    this.buffer = glx.gl.createBuffer();
    this.sync = null;
  }

  /** Where to draw. */
  target(w, h) {
    const { glx } = this;
    const { gl } = glx;
    if (this.into?.w === w && this.into.h === h) return this.into;
    if (this.into) glx.free(this.into, this.into.color);
    this.into = glx.target(glx.texture(w, h));
    this.bytes = new Uint8Array(w * h * 4);
    this.image = new ImageData(w, h);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.buffer);
    gl.bufferData(gl.PIXEL_PACK_BUFFER, this.bytes.length, gl.STREAM_READ);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    return this.into;
  }

  /** The picture has been drawn: send for it. */
  ask() {
    const { gl } = this.glx;
    const { w, h } = this.into;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.into.f);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.buffer);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, 0);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
  }

  /** Put what has arrived onto the canvas. False: still on its way. */
  fetch(canvas) {
    const { gl } = this.glx;
    if (!this.sync) return true;
    if (gl.getSyncParameter(this.sync, gl.SYNC_STATUS) !== gl.SIGNALED) return false;
    gl.deleteSync(this.sync);
    this.sync = null;
    const { bytes, image } = this;
    const { w, h } = this.into;
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.buffer);
    gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, bytes);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    // the graphics card counts its rows from below
    for (let y = 0; y < h; y++) image.data.set(bytes.subarray(y * w * 4, (y + 1) * w * 4), (h - 1 - y) * w * 4);
    canvas.getContext('2d').putImageData(image, 0, 0);
    return true;
  }
}
