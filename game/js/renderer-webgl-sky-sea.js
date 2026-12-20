'use strict';
/* Raw WebGL renderer: aurora/storm sky shader, sparkling sea, fog, sun specular, glowing rings, rain lines. */
SW.basisFromHeadingPitchRoll = function basisHeadingPitchRoll(heading, pitch, roll) {
  const cp = Math.cos(pitch);
  const fwd = [Math.sin(heading) * cp, Math.sin(pitch), -Math.cos(heading) * cp];
  let right = [fwd[2] * 0 - 1 * fwd[2] * -1, 0, 0]; /* placeholder replaced below */
  right = [Math.cos(heading), 0, Math.sin(heading)];
  const up0 = [right[1] * fwd[2] - right[2] * fwd[1], right[2] * fwd[0] - right[0] * fwd[2],
    right[0] * fwd[1] - right[1] * fwd[0]];
  const cr = Math.cos(roll), sr = Math.sin(roll);
  const r2 = [right[0] * cr - up0[0] * sr, right[1] * cr - up0[1] * sr, right[2] * cr - up0[2] * sr];
  const u2 = [right[0] * sr + up0[0] * cr, right[1] * sr + up0[1] * cr, right[2] * sr + up0[2] * cr];
  return { right: r2, up: u2, back: [-fwd[0], -fwd[1], -fwd[2]], fwd };
};
SW.MeshBuilderVertexColour = class MeshBuilderBoxesConesCylinders {
  constructor() { this.data = []; }
  vertex(p, n, c, e) { this.data.push(p[0], p[1], p[2], n[0], n[1], n[2], c[0], c[1], c[2], e || 0); }
  tri(a, b, c, col, e) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1; nx /= l; ny /= l; nz /= l;
    this.vertex(a, [nx, ny, nz], col, e); this.vertex(b, [nx, ny, nz], col, e); this.vertex(c, [nx, ny, nz], col, e);
  }
  quad(a, b, c, d, col, e) { this.tri(a, b, c, col, e); this.tri(a, c, d, col, e); }
  xform(centre, basis, p) {
    return [centre[0] + basis.right[0] * p[0] + basis.up[0] * p[1] + basis.back[0] * p[2],
      centre[1] + basis.right[1] * p[0] + basis.up[1] * p[1] + basis.back[1] * p[2],
      centre[2] + basis.right[2] * p[0] + basis.up[2] * p[1] + basis.back[2] * p[2]];
  }
  box(centre, size, col, basis, e) {
    basis = basis || SW.basisFromHeadingPitchRoll(0, 0, 0);
    const x = size[0] / 2, y = size[1] / 2, z = size[2] / 2;
    const P = (a, b, c) => this.xform(centre, basis, [a, b, c]);
    this.quad(P(-x, y, -z), P(x, y, -z), P(x, y, z), P(-x, y, z), col, e);
    this.quad(P(-x, -y, z), P(x, -y, z), P(x, -y, -z), P(-x, -y, -z), col, e);
    this.quad(P(-x, -y, -z), P(x, -y, -z), P(x, y, -z), P(-x, y, -z), col, e);
    this.quad(P(x, -y, z), P(-x, -y, z), P(-x, y, z), P(x, y, z), col, e);
    this.quad(P(-x, -y, z), P(-x, -y, -z), P(-x, y, -z), P(-x, y, z), col, e);
    this.quad(P(x, -y, -z), P(x, -y, z), P(x, y, z), P(x, y, -z), col, e);
  }
  taperedBox(centre, front, back, length, col, basis, e) {
    basis = basis || SW.basisFromHeadingPitchRoll(0, 0, 0);
    const P = (a, b, c) => this.xform(centre, basis, [a, b, c]);
    const f = -length / 2, bk = length / 2;
    const A = P(-front[0], -front[1], f), B = P(front[0], -front[1], f), C = P(front[0], front[1], f), D = P(-front[0], front[1], f);
    const E = P(-back[0], -back[1], bk), F = P(back[0], -back[1], bk), G = P(back[0], back[1], bk), H = P(-back[0], back[1], bk);
    this.quad(D, C, G, H, col, e); this.quad(B, A, E, F, col, e);
    this.quad(A, D, H, E, col, e); this.quad(C, B, F, G, col, e);
    this.quad(A, B, C, D, col, e); this.quad(F, E, H, G, col, e);
  }
  cone(centre, radius, height, col, seg, e) {
    seg = seg || 10;
    const apex = [centre[0], centre[1] + height / 2, centre[2]];
    for (let i = 0; i < seg; i++) {
      const a1 = i / seg * Math.PI * 2, a2 = (i + 1) / seg * Math.PI * 2;
      this.tri([centre[0] + Math.cos(a1) * radius, centre[1] - height / 2, centre[2] + Math.sin(a1) * radius],
        [centre[0] + Math.cos(a2) * radius, centre[1] - height / 2, centre[2] + Math.sin(a2) * radius], apex, col, e);
    }
  }
  cylinder(centre, radius, height, col, seg, e) {
    seg = seg || 12;
    for (let i = 0; i < seg; i++) {
      const a1 = i / seg * Math.PI * 2, a2 = (i + 1) / seg * Math.PI * 2;
      const p = (a, y) => [centre[0] + Math.cos(a) * radius, centre[1] + y, centre[2] + Math.sin(a) * radius];
      this.quad(p(a1, -height / 2), p(a2, -height / 2), p(a2, height / 2), p(a1, height / 2), col, e);
      this.tri([centre[0], centre[1] + height / 2, centre[2]], p(a1, height / 2), p(a2, height / 2), col, e);
    }
  }
  ringGlow(centre, heading, radius, col, e) {
    const basis = SW.basisFromHeadingPitchRoll(heading, 0, 0), seg = 30, tube = 1.7;
    for (let i = 0; i < seg; i++) {
      const a1 = i / seg * Math.PI * 2, a2 = (i + 1) / seg * Math.PI * 2;
      const pt = (a, dr, dz) => this.xform(centre, basis,
        [Math.cos(a) * (radius + dr), Math.sin(a) * (radius + dr), dz]);
      this.quad(pt(a1, -tube, -tube), pt(a2, -tube, -tube), pt(a2, tube, -tube), pt(a1, tube, -tube), col, e);
      this.quad(pt(a1, tube, tube), pt(a2, tube, tube), pt(a2, -tube, tube), pt(a1, -tube, tube), col, e);
      this.quad(pt(a1, tube, -tube), pt(a2, tube, -tube), pt(a2, tube, tube), pt(a1, tube, tube), col, e);
      this.quad(pt(a1, -tube, tube), pt(a2, -tube, tube), pt(a2, -tube, -tube), pt(a1, -tube, -tube), col, e);
    }
  }
  sphereGlow(centre, radius, col, e) {
    const seg = 6;
    for (let i = 0; i < seg; i++) for (let j = 0; j < seg / 2; j++) {
      const p = (a, b) => [centre[0] + Math.cos(a) * Math.cos(b) * radius,
        centre[1] + Math.sin(b) * radius, centre[2] + Math.sin(a) * Math.cos(b) * radius];
      const a1 = i / seg * Math.PI * 2, a2 = (i + 1) / seg * Math.PI * 2;
      const b1 = -Math.PI / 2 + j / (seg / 2) * Math.PI, b2 = -Math.PI / 2 + (j + 1) / (seg / 2) * Math.PI;
      this.quad(p(a1, b1), p(a2, b1), p(a2, b2), p(a1, b2), col, e);
    }
  }
};
function matPerspective(fov, aspect, near, far) {
  const f = 1 / Math.tan(fov / 2), nf = 1 / (near - far);
  return [f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) * nf, -1, 0, 0, 2 * far * near * nf, 0];
}
function matView(eye, right, up, fwd) {
  return [right[0], up[0], -fwd[0], 0, right[1], up[1], -fwd[1], 0, right[2], up[2], -fwd[2], 0,
    -(right[0] * eye[0] + right[1] * eye[1] + right[2] * eye[2]),
    -(up[0] * eye[0] + up[1] * eye[1] + up[2] * eye[2]),
    (fwd[0] * eye[0] + fwd[1] * eye[1] + fwd[2] * eye[2]), 1];
}
function matMul(a, b) {
  const o = new Array(16).fill(0);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++)
    for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k];
  return o;
}
SW.createRendererSkySeaFog = function createRendererWebGL(canvas) {
  const gl = canvas.getContext('webgl', { antialias: false, preserveDrawingBuffer: false });
  if (!gl) throw new Error('WebGL unavailable');
  function shader(type, src) {
    const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  }
  function program(vs, fs) {
    const p = gl.createProgram();
    gl.attachShader(p, shader(gl.VERTEX_SHADER, vs)); gl.attachShader(p, shader(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {}; const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const info = gl.getActiveUniform(p, i); u[info.name] = gl.getUniformLocation(p, info.name); }
    return { p, u };
  }
  const meshProg = program(
    'attribute vec3 aPos;attribute vec3 aNor;attribute vec3 aCol;attribute float aEmi;' +
    'uniform mat4 uMVP;varying vec3 vPos;varying vec3 vNor;varying vec3 vCol;varying float vEmi;' +
    'void main(){vPos=aPos;vNor=aNor;vCol=aCol;vEmi=aEmi;gl_Position=uMVP*vec4(aPos,1.0);}',
    'precision mediump float;varying vec3 vPos;varying vec3 vNor;varying vec3 vCol;varying float vEmi;' +
    'uniform vec3 uCam;uniform vec3 uSun;uniform vec3 uSunCol;uniform vec3 uFog;uniform float uFogNear;' +
    'uniform float uFogFar;uniform float uAmbient;uniform float uTime;uniform float uFlash;' +
    'void main(){vec3 N=normalize(vNor);vec3 V=normalize(uCam-vPos);' +
    'float diff=max(dot(N,uSun),0.0);vec3 H=normalize(uSun+V);' +
    'float spec=pow(max(dot(N,H),0.0),16.0)*0.38;' +
    'float sparkle=0.0;if(vPos.y<1.5&&N.y>0.7){sparkle=pow(max(sin(vPos.x*0.11+uTime*1.7)*sin(vPos.z*0.13-uTime*1.3),0.0),6.0)*0.35;}' +
    'vec3 col=vCol*(uAmbient+diff*0.85)+uSunCol*(spec+sparkle)+vCol*vEmi+vec3(uFlash*0.35);' +
    'float d=distance(uCam,vPos);float f=smoothstep(uFogNear,uFogFar,d);' +
    'col=mix(col,uFog,f*(1.0-min(vEmi,0.85)));gl_FragColor=vec4(col,1.0);}'
  );
  const skyProg = program(
    'attribute vec2 aXY;varying vec2 vXY;void main(){vXY=aXY;gl_Position=vec4(aXY,0.999,1.0);}',
    'precision mediump float;varying vec2 vXY;uniform vec3 uTop;uniform vec3 uMid;uniform vec3 uLow;' +
    'uniform vec3 uRight;uniform vec3 uUp;uniform vec3 uFwd;uniform vec3 uSun;uniform vec3 uSunCol;' +
    'uniform float uAspect;uniform float uTanFov;uniform float uTime;uniform float uAurora;uniform float uNight;uniform float uFlash;' +
    'float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}' +
    'void main(){vec3 dir=normalize(uFwd+uRight*vXY.x*uAspect*uTanFov+uUp*vXY.y*uTanFov);' +
    'float h=clamp(dir.y,-0.12,1.0);vec3 col=h<0.18?mix(uLow,uMid,smoothstep(-0.05,0.18,h)):mix(uMid,uTop,smoothstep(0.18,0.75,h));' +
    'float sd=max(dot(dir,uSun),0.0);col+=uSunCol*(pow(sd,240.0)*1.6+pow(sd,10.0)*0.32);' +
    'if(uNight>0.4&&dir.y>0.03){vec2 sp=floor(dir.xz/max(0.12,dir.y)*34.0);float st=step(0.992,hash(sp));' +
    'col+=vec3(st)*uNight*smoothstep(0.03,0.35,dir.y);}' +
    'if(uAurora>0.01&&dir.y>0.05){float band=sin(dir.x*4.0+uTime*0.35+sin(dir.z*5.0-uTime*0.22)*1.4);' +
    'float curtain=exp(-pow((dir.y-0.42-0.13*band)*3.4,2.0));float rays=0.55+0.45*sin(dir.x*46.0+uTime*0.8+dir.y*9.0);' +
    'vec3 aur=mix(vec3(0.05,0.95,0.45),vec3(0.55,0.25,0.95),clamp(dir.y*1.3,0.0,1.0));' +
    'col+=aur*curtain*rays*uAurora*0.85;float curtain2=exp(-pow((dir.y-0.62+0.09*band)*4.2,2.0));' +
    'col+=vec3(0.1,0.7,0.8)*curtain2*rays*uAurora*0.45;}' +
    'col+=vec3(uFlash*0.45);gl_FragColor=vec4(col,1.0);}'
  );
  const lineProg = program(
    'attribute vec3 aPos;uniform mat4 uMVP;void main(){gl_Position=uMVP*vec4(aPos,1.0);}',
    'precision mediump float;uniform vec4 uCol;void main(){gl_FragColor=uCol;}'
  );
  const skyBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, skyBuf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  let staticBuf = null, staticCount = 0;
  const dynBuf = gl.createBuffer(), rainBuf = gl.createBuffer();
  function upload(builder, buf, usage) {
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(builder.data), usage);
    return builder.data.length / 10;
  }
  function drawMesh(buf, count, mvp, theme, cam, time, flash) {
    gl.useProgram(meshProg.p);
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    const stride = 40;
    const loc = name => gl.getAttribLocation(meshProg.p, name);
    gl.enableVertexAttribArray(loc('aPos')); gl.vertexAttribPointer(loc('aPos'), 3, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(loc('aNor')); gl.vertexAttribPointer(loc('aNor'), 3, gl.FLOAT, false, stride, 12);
    gl.enableVertexAttribArray(loc('aCol')); gl.vertexAttribPointer(loc('aCol'), 3, gl.FLOAT, false, stride, 24);
    gl.enableVertexAttribArray(loc('aEmi')); gl.vertexAttribPointer(loc('aEmi'), 1, gl.FLOAT, false, stride, 36);
    const u = meshProg.u;
    gl.uniformMatrix4fv(u.uMVP, false, mvp);
    gl.uniform3fv(u.uCam, cam); gl.uniform3fv(u.uSun, theme.sun); gl.uniform3fv(u.uSunCol, theme.sunCol);
    gl.uniform3fv(u.uFog, theme.fog); gl.uniform1f(u.uFogNear, theme.fogNear); gl.uniform1f(u.uFogFar, theme.fogFar);
    gl.uniform1f(u.uAmbient, theme.ambient); gl.uniform1f(u.uTime, time); gl.uniform1f(u.uFlash, flash);
    gl.drawArrays(gl.TRIANGLES, 0, count);
  }
  return {
    gl,
    setStaticWorld(builder) { staticBuf = gl.createBuffer(); staticCount = upload(builder, staticBuf, gl.STATIC_DRAW); },
    draw(scene) {
      const w = canvas.width, h = canvas.height;
      gl.viewport(0, 0, w, h);
      gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
      const theme = scene.theme, flash = scene.flash || 0;
      gl.useProgram(skyProg.p); gl.disable(gl.DEPTH_TEST);
      gl.bindBuffer(gl.ARRAY_BUFFER, skyBuf);
      const xy = gl.getAttribLocation(skyProg.p, 'aXY');
      gl.enableVertexAttribArray(xy); gl.vertexAttribPointer(xy, 2, gl.FLOAT, false, 0, 0);
      const su = skyProg.u;
      gl.uniform3fv(su.uTop, theme.skyTop); gl.uniform3fv(su.uMid, theme.skyMid); gl.uniform3fv(su.uLow, theme.skyLow);
      gl.uniform3fv(su.uRight, scene.right); gl.uniform3fv(su.uUp, scene.up); gl.uniform3fv(su.uFwd, scene.fwd);
      gl.uniform3fv(su.uSun, theme.sun); gl.uniform3fv(su.uSunCol, theme.sunCol);
      gl.uniform1f(su.uAspect, w / h); gl.uniform1f(su.uTanFov, Math.tan(scene.fov / 2));
      gl.uniform1f(su.uTime, scene.time); gl.uniform1f(su.uAurora, theme.aurora);
      gl.uniform1f(su.uNight, theme.night); gl.uniform1f(su.uFlash, flash);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.enable(gl.DEPTH_TEST); gl.clear(gl.DEPTH_BUFFER_BIT);
      const mvp = matMul(matPerspective(scene.fov, w / h, 0.5, 9000),
        matView(scene.cam, scene.right, scene.up, scene.fwd));
      if (staticBuf) drawMesh(staticBuf, staticCount, mvp, theme, scene.cam, scene.time, flash);
      const dynCount = upload(scene.dynamic, dynBuf, gl.DYNAMIC_DRAW);
      drawMesh(dynBuf, dynCount, mvp, theme, scene.cam, scene.time, flash);
      if (scene.rain && scene.rain.length) {
        gl.useProgram(lineProg.p);
        gl.bindBuffer(gl.ARRAY_BUFFER, rainBuf);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(scene.rain), gl.DYNAMIC_DRAW);
        const lp = gl.getAttribLocation(lineProg.p, 'aPos');
        gl.enableVertexAttribArray(lp); gl.vertexAttribPointer(lp, 3, gl.FLOAT, false, 0, 0);
        gl.uniformMatrix4fv(lineProg.u.uMVP, false, mvp);
        gl.uniform4f(lineProg.u.uCol, 0.75, 0.85, 0.95, 0.75);
        gl.drawArrays(gl.LINES, 0, scene.rain.length / 3);
      }
    }
  };
};
SW.buildTerrainSeaMesh = function buildTerrainSeaArchipelago(themeSea) {
  const b = new SW.MeshBuilderVertexColour();
  const N = 86, extent = 3600, step = extent * 2 / N;
  const heights = [];
  for (let j = 0; j <= N; j++) { heights.push([]);
    for (let i = 0; i <= N; i++) heights[j].push(SW.terrainHeightCollision(-extent + i * step, -extent + j * step)); }
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = -extent + i * step, z = -extent + j * step;
    const p = (di, dj) => [x + di * step, heights[j + dj][i + di], z + dj * step];
    const c = SW.terrainColourByHeightSlope(x + step / 2, z + step / 2, heights[j][i]);
    b.quad(p(0, 0), p(0, 1), p(1, 1), p(1, 0), c, 0);
  }
  const seaN = 26, seaStep = extent * 2 / seaN;
  for (let j = 0; j < seaN; j++) for (let i = 0; i < seaN; i++) {
    const x = -extent + i * seaStep, z = -extent + j * seaStep;
    const shade = 0.92 + 0.08 * Math.sin(x * 0.01 + z * 0.013);
    b.quad([x, 0, z], [x, 0, z + seaStep], [x + seaStep, 0, z + seaStep], [x + seaStep, 0, z],
      [themeSea[0] * shade, themeSea[1] * shade, themeSea[2] * shade], 0.04);
  }
  return b;
};
