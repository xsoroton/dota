// Thin helpers around WebGL2: programs, textures, render targets, meshes.
import { GRAIN, makeGrain } from './grain.js';

export class GL {
  /** Returns null if the browser cannot do what the 3D view needs. */
  static create(canvas, options = {}) {
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance', ...options });
    if (!gl) return null;
    const full = gl.getExtension('EXT_color_buffer_float');
    if (!full && !gl.getExtension('EXT_color_buffer_half_float')) return null;
    return new GL(gl, full ? 'R11F' : 'RGBA16F');
  }

  /** @param {string} bright format for pictures with light brighter than white; R11F takes half the memory traffic */
  constructor(gl, bright) {
    this.gl = gl;
    this.bright = bright;
    gl.getExtension('OES_texture_float_linear');
    this.aniso = gl.getExtension('EXT_texture_filter_anisotropic');
    this.empty = gl.createVertexArray();
    this.programs = new Map(); // source -> program
    makeGrain(this);
  }

  /** Name of the graphics card, if the browser tells. */
  get card() {
    const { gl } = this;
    const e = gl.getExtension('WEBGL_debug_renderer_info');
    return String(gl.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  }

  // --- programs ----------------------------------------------------------------------------------------------

  /** Asking twice for the same program returns the same one. */
  program(vs, fs, defines = {}) {
    const { gl } = this;
    const head = `#version 300 es\nprecision highp float;precision highp int;precision highp sampler2DShadow;precision highp sampler2DArray;\n${Object.entries(defines).filter(([, v]) => v !== false).map(([k, v]) => `#define ${k} ${v === true ? 1 : v}\n`).join('')}`;
    const key = `${head}\0${vs}\0${fs}`;
    const have = this.programs.get(key);
    if (have) return have;
    const p = gl.createProgram();
    const shaders = [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].map(([type, src]) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, head + src);
      gl.compileShader(s);
      gl.attachShader(p, s);
      return s;
    });
    gl.linkProgram(p);
    const prog = { p, u: null, shaders, src: [vs, fs], head };
    this.programs.set(key, prog);
    return prog;
  }

  /** Programs compile in parallel; ask for the result as late as possible. */
  finish(prog) {
    const { gl } = this;
    if (!gl.getProgramParameter(prog.p, gl.LINK_STATUS)) {
      const log = prog.shaders.map((s, i) => {
        const e = gl.getShaderInfoLog(s);
        const line = Number(/ERROR: \d+:(\d+)/.exec(e ?? '')?.[1] ?? 0);
        const near = (prog.head + prog.src[i]).split('\n').slice(Math.max(0, line - 3), line + 1).join('\n');
        return e ? `${e}\n${near}` : '';
      }).join('\n');
      throw new Error(`Shader: ${gl.getProgramInfoLog(prog.p)}\n${log}`);
    }
    prog.u = {};
    const n = gl.getProgramParameter(prog.p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) {
      const info = gl.getActiveUniform(prog.p, i);
      const at = gl.getUniformLocation(prog.p, info.name);
      if (at) prog.u[info.name.replace('[0]', '')] = { at, type: info.type, size: info.size };
    }
    const block = gl.getUniformBlockIndex(prog.p, 'Frame');
    if (block !== gl.INVALID_INDEX) gl.uniformBlockBinding(prog.p, block, 0);
    gl.useProgram(prog.p);
    for (const [name, unit] of Object.entries(GRAIN)) if (prog.u[name]) gl.uniform1i(prog.u[name].at, unit);
    for (const s of prog.shaders) gl.deleteShader(s);
    prog.src = prog.shaders = null;
  }

  /** Wait for all programs without holding up the page. */
  async ready(progress = () => {}) {
    const { gl } = this;
    const done = gl.getExtension('KHR_parallel_shader_compile')?.COMPLETION_STATUS_KHR;
    const all = [...this.programs.values()].filter((p) => !p.u);
    let left = all;
    while (left.length) {
      if (done) left = left.filter((p) => !gl.getProgramParameter(p.p, done));
      else this.finish(left.pop());
      progress(1 - left.length / all.length);
      await new Promise((r) => { setTimeout(r, done ? 12 : 0); });
    }
  }

  /** Activate a program and set uniforms: { uName: number | array | texture unit }. */
  use(prog, values) {
    const { gl } = this;
    if (!prog.u) this.finish(prog);
    gl.useProgram(prog.p);
    if (values) this.set(prog, values);
  }

  set(prog, values) {
    const { gl } = this;
    for (const k in values) {
      const u = prog.u[k];
      if (!u) continue;
      const v = values[k];
      if (typeof v === 'number') { // most of them are the same as last time
        if (u.last === v) continue;
        u.last = v;
      }
      switch (u.type) {
        case gl.FLOAT: if (u.size > 1) gl.uniform1fv(u.at, v); else gl.uniform1f(u.at, v); break;
        case gl.FLOAT_VEC2: gl.uniform2fv(u.at, v); break;
        case gl.FLOAT_VEC3: gl.uniform3fv(u.at, v); break;
        case gl.FLOAT_VEC4: gl.uniform4fv(u.at, v); break;
        case gl.FLOAT_MAT4: gl.uniformMatrix4fv(u.at, false, v); break;
        default: gl.uniform1i(u.at, v); // integers, booleans, samplers
      }
    }
  }

  // --- textures ------------------------------------------------------------------------------------------------

  /**
   * @param {{ data?: ArrayBufferView | null, source?: TexImageSource, format?: string, layers?: number, linear?: boolean, repeat?: boolean, mips?: boolean, levels?: number }} o
   */
  texture(w, h, { data = null, source = null, format = 'RGBA8', layers = 0, linear = true, repeat = false, mips = false, levels = mips ? Math.floor(Math.log2(Math.max(w, h))) + 1 : 1, compare = false } = {}) {
    const { gl } = this;
    const [internal, fmt, type] = {
      RGBA8: [gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE], SRGB8: [gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE], R8: [gl.R8, gl.RED, gl.UNSIGNED_BYTE], RG8: [gl.RG8, gl.RG, gl.UNSIGNED_BYTE],
      RGBA16F: [gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT], FIELD: [gl.RGBA16F, gl.RGBA, gl.FLOAT], RGBA32F: [gl.RGBA32F, gl.RGBA, gl.FLOAT], R32F: [gl.R32F, gl.RED, gl.FLOAT], R11F: [gl.R11F_G11F_B10F, gl.RGB, gl.HALF_FLOAT],
      DEPTH: [gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT], DEPTH16: [gl.DEPTH_COMPONENT16, gl.DEPTH_COMPONENT, gl.UNSIGNED_SHORT],
    }[format];
    const target = layers ? gl.TEXTURE_2D_ARRAY : gl.TEXTURE_2D;
    const t = gl.createTexture();
    gl.bindTexture(target, t);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    if (layers) gl.texStorage3D(target, levels, internal, w, h, layers);
    else gl.texStorage2D(target, levels, internal, w, h);
    if (layers && data) gl.texSubImage3D(target, 0, 0, 0, 0, w, h, layers, fmt, type, data);
    else if (source) gl.texSubImage2D(target, 0, 0, 0, fmt, type, source);
    else if (data) gl.texSubImage2D(target, 0, 0, 0, w, h, fmt, type, data);
    if (mips && (source || data)) gl.generateMipmap(target);
    gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, linear ? (levels > 1 ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR) : gl.NEAREST);
    gl.texParameteri(target, gl.TEXTURE_MAG_FILTER, linear ? gl.LINEAR : gl.NEAREST);
    gl.texParameteri(target, gl.TEXTURE_WRAP_S, repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE);
    gl.texParameteri(target, gl.TEXTURE_WRAP_T, repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE);
    if (compare) {
      gl.texParameteri(target, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
      gl.texParameteri(target, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
    }
    if (mips && this.aniso) gl.texParameterf(target, this.aniso.TEXTURE_MAX_ANISOTROPY_EXT, 4);
    return { t, w, h, layers, target, fmt, type, format };
  }

  update(tex, data, x = 0, y = 0, w = tex.w, h = tex.h) {
    const { gl } = this;
    gl.bindTexture(tex.target, tex.t);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texSubImage2D(tex.target, 0, x, y, w, h, tex.fmt, tex.type, data);
  }

  bind(unit, tex) {
    const { gl } = this;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(tex.target, tex.t);
  }

  // --- render targets ---------------------------------------------------------------------------------------------

  /** Frame buffer drawing into textures. depth: texture, true (own buffer) or null; second: another texture to draw into. */
  target(color, depth = null, layer = -1, second = null) {
    const { gl } = this;
    const f = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    if (color) {
      if (layer >= 0) gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, color.t, 0, layer);
      else gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, color.t, 0);
    } else {
      gl.drawBuffers([gl.NONE]);
      gl.readBuffer(gl.NONE);
    }
    if (second) {
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, second.t, 0);
      gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
    }
    let rb = null;
    if (depth === true) {
      rb = gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER, rb);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, color.w, color.h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb);
    } else if (depth) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth.t, 0);
    const size = color ?? depth;
    return { f, rb, w: size.w, h: size.h, color, depth, second };
  }

  /** Multisampled target that is resolved into a texture afterwards. */
  multisampled(w, h, samples, format = this.bright) {
    const { gl } = this;
    const internal = { RGBA16F: gl.RGBA16F, R11F: gl.R11F_G11F_B10F, RGBA8: gl.RGBA8 }[format];
    const n = Math.min(samples, Math.max(0, ...gl.getInternalformatParameter(gl.RENDERBUFFER, internal, gl.SAMPLES)));
    const f = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    const rb = [[internal, gl.COLOR_ATTACHMENT0], [gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]].map(([fmt, at]) => {
      const r = gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER, r);
      if (n > 1) gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, fmt, w, h);
      else gl.renderbufferStorage(gl.RENDERBUFFER, fmt, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, at, gl.RENDERBUFFER, r);
      return r;
    });
    return { f, rbs: rb, w, h, samples: n };
  }

  resolve(from, to, w = from.w, h = from.h) {
    const { gl } = this;
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, from.f);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, to.f);
    gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]);
  }

  to(target, w = target?.w, h = target?.h) {
    const { gl } = this;
    gl.bindFramebuffer(gl.FRAMEBUFFER, target ? target.f : null);
    gl.viewport(0, 0, w, h);
  }

  free(...list) {
    const { gl } = this;
    for (const o of list) {
      if (!o) continue;
      if (o.t) gl.deleteTexture(o.t);
      if (o.f) gl.deleteFramebuffer(o.f);
      if (o.rb) gl.deleteRenderbuffer(o.rb);
      if (o.v) gl.deleteVertexArray(o.v);
      if (o.b) gl.deleteBuffer(o.b);
      for (const r of o.rbs ?? []) gl.deleteRenderbuffer(r);
    }
  }

  // --- geometry --------------------------------------------------------------------------------------------------------

  buffer(data, usage = 'STATIC_DRAW', kind = 'ARRAY_BUFFER') {
    const { gl } = this;
    const b = gl.createBuffer();
    gl.bindBuffer(gl[kind], b);
    gl.bufferData(gl[kind], data, gl[usage]);
    return b;
  }

  /**
   * @param {{ buffer: WebGLBuffer, stride: number, divisor?: number, attrs: [number, number, string, number, string?][] }[]} streams
   *   attrs: [location, components, type, offset, 'norm' | 'int' | undefined]
   */
  vao(streams, index = null) {
    const { gl } = this;
    const v = gl.createVertexArray();
    gl.bindVertexArray(v);
    for (const s of streams) {
      gl.bindBuffer(gl.ARRAY_BUFFER, s.buffer);
      for (const [loc, n, type, offset, how] of s.attrs) {
        gl.enableVertexAttribArray(loc);
        if (how === 'int') gl.vertexAttribIPointer(loc, n, gl[type], s.stride, offset);
        else gl.vertexAttribPointer(loc, n, gl[type], how === 'norm', s.stride, offset);
        if (s.divisor) gl.vertexAttribDivisor(loc, s.divisor);
      }
    }
    if (index) gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, index);
    gl.bindVertexArray(null);
    return v;
  }

  /** Leave out the backs of triangles? Every command costs time, so only changes are sent. */
  cull(on) {
    if (this.culls === on) return;
    this.culls = on;
    const { gl } = this;
    if (on) gl.enable(gl.CULL_FACE);
    else gl.disable(gl.CULL_FACE);
  }

  /** A triangle that covers the whole target. */
  fullscreen() {
    const { gl } = this;
    gl.bindVertexArray(this.empty);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}

/** Buffer of per-instance data that is refilled every frame. */
export class Stream {
  constructor(glx, floats, capacity) {
    this.glx = glx;
    this.floats = floats; // per instance
    this.capacity = capacity;
    this.data = new Float32Array(floats * capacity);
    this.buffer = glx.buffer(this.data.byteLength, 'DYNAMIC_DRAW');
    this.n = 0;
  }

  /** Offset for the next instance in this.data, or -1 when full. */
  next() {
    if (this.n >= this.capacity) return -1;
    return this.n++ * this.floats;
  }

  upload() {
    const { gl } = this.glx;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, this.data, gl.DYNAMIC_DRAW, 0, this.n * this.floats); // a fresh block, the old one may still be in use
  }
}
