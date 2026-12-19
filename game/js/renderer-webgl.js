'use strict';
/* Renderer WebGL: hand-written shaders, golden-hour sky, fog, emissive rings
   and lit instruments over recognisable island terrain. No libraries. */
window.SW = window.SW || {};

/* Minimal column-major mat4 helpers (perspective, lookAt, basis models). */
SW.mat4 = {
  identity() { return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]; },
  multiply(a, b) {
    const out = new Array(16).fill(0);
    for (let col = 0; col < 4; col++) {
      for (let row = 0; row < 4; row++) {
        let sum = 0;
        for (let k = 0; k < 4; k++) sum += a[k * 4 + row] * b[col * 4 + k];
        out[col * 4 + row] = sum;
      }
    }
    return out;
  },
  perspective(fovDeg, aspect, near, far) {
    const f = 1 / Math.tan(SW.rad(fovDeg) / 2);
    const nf = 1 / (near - far);
    return [f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) * nf, -1,
      0, 0, 2 * far * near * nf, 0];
  },
  lookAt(eye, target, upHint) {
    let zx = eye[0] - target[0], zy = eye[1] - target[1], zz = eye[2] - target[2];
    let len = Math.hypot(zx, zy, zz) || 1;
    zx /= len; zy /= len; zz /= len;
    let xx = upHint[1] * zz - upHint[2] * zy;
    let xy = upHint[2] * zx - upHint[0] * zz;
    let xz = upHint[0] * zy - upHint[1] * zx;
    len = Math.hypot(xx, xy, xz) || 1;
    xx /= len; xy /= len; xz /= len;
    const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
    return [
      xx, yx, zx, 0, xy, yy, zy, 0, xz, yz, zz, 0,
      -(xx * eye[0] + xy * eye[1] + xz * eye[2]),
      -(yx * eye[0] + yy * eye[1] + yz * eye[2]),
      -(zx * eye[0] + zy * eye[1] + zz * eye[2]), 1,
    ];
  },
  /* Model matrix from aircraft basis vectors and a position. */
  fromBasis(right, up, back, pos, scale) {
    const s = scale || 1;
    return [
      right[0] * s, right[1] * s, right[2] * s, 0,
      up[0] * s, up[1] * s, up[2] * s, 0,
      back[0] * s, back[1] * s, back[2] * s, 0,
      pos[0], pos[1], pos[2], 1,
    ];
  },
  translate(x, y, z) {
    const m = SW.mat4.identity();
    m[12] = x; m[13] = y; m[14] = z;
    return m;
  },
  rotateZ(deg) {
    const r = SW.rad(deg), c = Math.cos(r), s = Math.sin(r);
    return [c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  },
  rotateX(deg) {
    const r = SW.rad(deg), c = Math.cos(r), s = Math.sin(r);
    return [1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1];
  },
  rotateY(deg) {
    const r = SW.rad(deg), c = Math.cos(r), s = Math.sin(r);
    return [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1];
  },
  scale(sx, sy, sz) { return [sx, 0, 0, 0, 0, sy, 0, 0, 0, 0, sz, 0, 0, 0, 0, 1]; },
};

const MESH_VERTEX_FULL = `
attribute vec3 aPos;
attribute vec4 aColour;
uniform mat4 uMVP;
uniform mat4 uModel;
uniform vec3 uCameraPos;
varying vec4 vColour;
varying float vDist;
void main() {
  vec4 world = uModel * vec4(aPos, 1.0);
  gl_Position = uMVP * vec4(aPos, 1.0);
  vColour = aColour;
  vDist = length(world.xyz - uCameraPos);
}`;
const MESH_FRAGMENT = `
precision mediump float;
varying vec4 vColour;
varying float vDist;
uniform float uAlpha;
uniform vec3 uFogColour;
uniform float uFogDensity;
void main() {
  float fog = 1.0 - exp(-vDist * uFogDensity);
  vec3 lit = vColour.rgb * (1.0 + vColour.a * 0.85);
  vec3 colour = mix(lit, uFogColour, clamp(fog, 0.0, 0.92) * (1.0 - vColour.a * 0.55));
  gl_FragColor = vec4(colour, uAlpha);
}`;
const SKY_VERTEX = `
attribute vec2 aClip;
varying vec2 vClip;
void main() { vClip = aClip; gl_Position = vec4(aClip, 0.999, 1.0); }`;
const SKY_FRAGMENT = `
precision mediump float;
varying vec2 vClip;
uniform vec2 uSunScreen;
uniform float uDusk;
void main() {
  float t = clamp(vClip.y * 0.5 + 0.5, 0.0, 1.0);
  vec3 horizon = mix(vec3(1.0, 0.72, 0.48), vec3(0.98, 0.52, 0.38), uDusk);
  vec3 middle = mix(vec3(0.62, 0.78, 0.88), vec3(0.45, 0.55, 0.78), uDusk);
  vec3 zenith = mix(vec3(0.20, 0.46, 0.74), vec3(0.14, 0.28, 0.58), uDusk);
  vec3 colour = mix(horizon, middle, smoothstep(0.38, 0.62, t));
  colour = mix(colour, zenith, smoothstep(0.60, 0.98, t));
  float sunDist = length((vClip - uSunScreen) * vec2(1.6, 1.0));
  colour += vec3(1.0, 0.72, 0.42) * exp(-sunDist * 4.2) * 0.75;
  colour += vec3(1.0, 0.88, 0.62) * smoothstep(0.085, 0.055, sunDist);
  gl_FragColor = vec4(colour, 1.0);
}`;

function compileShader(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    throw new Error('shader: ' + gl.getShaderInfoLog(shader));
  }
  return shader;
}
function makeProgram(gl, vertexSource, fragmentSource) {
  const program = gl.createProgram();
  gl.attachShader(program, compileShader(gl, gl.VERTEX_SHADER, vertexSource));
  gl.attachShader(program, compileShader(gl, gl.FRAGMENT_SHADER, fragmentSource));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    throw new Error('program: ' + gl.getProgramInfoLog(program));
  }
  return program;
}

SW.Renderer = class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl', { antialias: true, alpha: false }) ||
      canvas.getContext('experimental-webgl');
    if (!gl) throw new Error('WebGL is not available in this browser.');
    this.gl = gl;
    this.meshProgram = makeProgram(gl, MESH_VERTEX_FULL, MESH_FRAGMENT);
    this.skyProgram = makeProgram(gl, SKY_VERTEX, SKY_FRAGMENT);
    this.skyBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.skyBuffer);
    gl.bufferData(gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    this.dusk = 0.25;
    this.resize();
  }
  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.floor(this.canvas.clientWidth * dpr);
    const h = Math.floor(this.canvas.clientHeight * dpr);
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    this.aspect = w / Math.max(1, h);
  }
  /* Upload a {positions, colours, indices} mesh; returns a drawable handle. */
  upload(mesh, dynamic) {
    const gl = this.gl;
    const usage = dynamic ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW;
    const posBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, posBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(mesh.positions), usage);
    const colourBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, colourBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(mesh.colours), usage);
    const indexBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indexBuffer);
    const use32 = mesh.positions.length / 3 > 65535;
    if (use32) gl.getExtension('OES_element_index_uint');
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,
      use32 ? new Uint32Array(mesh.indices) : new Uint16Array(mesh.indices), usage);
    return { posBuffer, colourBuffer, indexBuffer,
      count: mesh.indices.length, use32, dynamic: !!dynamic };
  }
  update(handle, mesh) {
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, handle.posBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(mesh.positions), gl.DYNAMIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, handle.colourBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(mesh.colours), gl.DYNAMIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, handle.indexBuffer);
    const use32 = mesh.positions.length / 3 > 65535;
    if (use32) gl.getExtension('OES_element_index_uint');
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,
      use32 ? new Uint32Array(mesh.indices) : new Uint16Array(mesh.indices), gl.DYNAMIC_DRAW);
    handle.count = mesh.indices.length;
    handle.use32 = use32;
  }
  beginFrame(cameraPos, sunScreen) {
    const gl = this.gl;
    this.resize();
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clearColor(0.98, 0.70, 0.48, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    // Sky gradient with sun glow, depth parked at the far plane.
    gl.useProgram(this.skyProgram);
    gl.depthMask(false);
    const aClip = gl.getAttribLocation(this.skyProgram, 'aClip');
    gl.bindBuffer(gl.ARRAY_BUFFER, this.skyBuffer);
    gl.enableVertexAttribArray(aClip);
    gl.vertexAttribPointer(aClip, 2, gl.FLOAT, false, 0, 0);
    gl.uniform2f(gl.getUniformLocation(this.skyProgram, 'uSunScreen'),
      sunScreen[0], sunScreen[1]);
    gl.uniform1f(gl.getUniformLocation(this.skyProgram, 'uDusk'), this.dusk);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.disableVertexAttribArray(aClip);
    gl.depthMask(true);
    gl.useProgram(this.meshProgram);
    this.cameraPos = cameraPos;
    const fog = [0.94 - this.dusk * 0.10, 0.68 - this.dusk * 0.08, 0.52];
    gl.uniform3f(gl.getUniformLocation(this.meshProgram, 'uFogColour'), fog[0], fog[1], fog[2]);
    gl.uniform1f(gl.getUniformLocation(this.meshProgram, 'uFogDensity'), 0.00021);
    gl.uniform3f(gl.getUniformLocation(this.meshProgram, 'uCameraPos'),
      cameraPos[0], cameraPos[1], cameraPos[2]);
  }
  draw(handle, viewProjection, model, alpha) {
    const gl = this.gl;
    const program = this.meshProgram;
    const mvp = SW.mat4.multiply(viewProjection, model);
    gl.uniformMatrix4fv(gl.getUniformLocation(program, 'uMVP'), false, mvp);
    gl.uniformMatrix4fv(gl.getUniformLocation(program, 'uModel'), false, model);
    gl.uniform1f(gl.getUniformLocation(program, 'uAlpha'), alpha === undefined ? 1 : alpha);
    const aPos = gl.getAttribLocation(program, 'aPos');
    const aColour = gl.getAttribLocation(program, 'aColour');
    gl.bindBuffer(gl.ARRAY_BUFFER, handle.posBuffer);
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, handle.colourBuffer);
    gl.enableVertexAttribArray(aColour);
    gl.vertexAttribPointer(aColour, 4, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, handle.indexBuffer);
    if ((alpha === undefined ? 1 : alpha) < 1) gl.depthMask(false);
    gl.drawElements(gl.TRIANGLES, handle.count,
      handle.use32 ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT, 0);
    gl.depthMask(true);
    gl.disableVertexAttribArray(aPos);
    gl.disableVertexAttribArray(aColour);
  }
};
