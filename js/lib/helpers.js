// Shared helpers for segment builders.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { LITE, pick } from './quality.js';

let _glowTex = null;

// Soft radial glow texture, shared.
export function sharedGlow() {
  if (_glowTex) return _glowTex;
  const size = 128;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.25, 'rgba(255,255,255,0.55)');
  grad.addColorStop(0.6, 'rgba(255,255,255,0.12)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  _glowTex = new THREE.CanvasTexture(c);
  return _glowTex;
}

export function glowSprite(color = 0xffffff, scale = 4, opacity = 1) {
  const m = new THREE.SpriteMaterial({
    map: sharedGlow(), color, transparent: true, opacity,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const s = new THREE.Sprite(m);
  s.scale.setScalar(scale);
  return s;
}

// Load an image without stalling the ride: it is decoded off the main thread,
// then the engine uploads at most one queued texture per frame.
export const photoQueue = [];
const photoLoader = new THREE.TextureLoader();
export function loadPhoto(src, apply) {
  // phones load the 1024px copies in assets/small
  photoLoader.load(LITE ? src.replace('assets/', 'assets/small/') : src, async (tex) => {
    tex.colorSpace = THREE.SRGBColorSpace;
    try { await tex.image.decode(); } catch { /* the upload will decode it instead */ }
    photoQueue.push({ tex, apply });
  });
}

// ---------- noise ----------
const hash = (x, y) => {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
// Value noise 0..1. `period` (integer) makes it tile.
export function noise2(x, y, period = 0) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const w = (n) => (period ? ((n % period) + period) % period : n);
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const x0 = w(xi), x1 = w(xi + 1), y0 = w(yi), y1 = w(yi + 1);
  const a = hash(x0, y0), b = hash(x1, y0), c = hash(x0, y1), d = hash(x1, y1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function fbm(x, y, octaves = 4, period = 0) {
  let sum = 0, amp = 0.5, norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * noise2(x, y, period); norm += amp;
    x *= 2; y *= 2; period *= 2; amp *= 0.5;
  }
  return sum / norm;
}
export const smoothstep = (a, b, v) => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// Tiling normal map from a height function h(u, v), u and v in 0..1.
export function normalTexture(height, size = 256, strength = 2) {
  const H = new Float32Array(size * size);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) H[y * size + x] = height(x / size, y / size);
  const data = new Uint8Array(size * size * 4);
  const at = (x, y) => H[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const dx = (at(x - 1, y) - at(x + 1, y)) * strength * size / 64;
      const dy = (at(x, y - 1) - at(x, y + 1)) * strength * size / 64;
      const l = Math.hypot(dx, dy, 1), i = (y * size + x) * 4;
      data[i] = (dx / l * 0.5 + 0.5) * 255;
      data[i + 1] = (dy / l * 0.5 + 0.5) * 255;
      data[i + 2] = (1 / l * 0.5 + 0.5) * 255;
      data[i + 3] = 255;
    }
  const t = new THREE.DataTexture(data, size, size);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

const groove = (v, n, w) => smoothstep(0, w, Math.min((v * n) % 1, 1 - ((v * n) % 1)));
const WALLS = {
  // machined plates with seams and rivets
  panel: (u, v) => {
    const row = Math.floor(v * 4), uu = (u + (row % 2) * 0.125) % 1;
    const rivet = Math.hypot(((uu * 4) % 1) - 0.12, ((v * 4) % 1) - 0.12);
    return 0.5 * Math.min(groove(uu, 4, 0.04), groove(v, 4, 0.04)) + 0.25 * (1 - smoothstep(0.02, 0.05, rivet));
  },
  rock: (u, v) => 1.6 * fbm(u * 6, v * 6, 5, 6),
  // coursed masonry
  stone: (u, v) => {
    const row = Math.floor(v * 6), uu = (u + (row % 2) * 0.125) % 1;
    return 0.6 * Math.min(groove(uu, 4, 0.05), groove(v, 6, 0.07)) + 0.35 * fbm(u * 12, v * 12, 3, 12);
  },
};
const wallMaps = {};
export function wallNormals(style) {
  return wallMaps[style] ??= normalTexture(WALLS[style]);
}

// Enclosing tube for a tunnel segment, lit by the cab lamp so its relief reads
// as you pass. Local z runs 0 .. -length. `rough` pushes the wall inward by up
// to that fraction of the radius, for cave walls.
export function tunnelShell({ length, radius = 6, color = 0x04050a, style = 'panel', rough = 0, light = 0.11 }) {
  const geo = new THREE.CylinderGeometry(radius, radius, length + 4, 48, Math.ceil(length / (rough ? 3 : 12)), true);
  if (rough) {
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const a = Math.atan2(p.getZ(i), p.getX(i)), y = p.getY(i);
      const n = fbm(Math.cos(a) * 2.4 + 9 + y * 0.09, Math.sin(a) * 2.4 + 9 - y * 0.06, 4);
      const k = 1 - rough * n;
      p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k);
    }
    geo.computeVertexNormals();
  }
  const normalMap = wallNormals(style).clone();
  normalMap.repeat.set(5, length / (radius * Math.PI * 2 / 5));
  normalMap.needsUpdate = true;
  const hsl = new THREE.Color(color).getHSL({});
  const mat = new THREE.MeshPhongMaterial({
    color: new THREE.Color().setHSL(hsl.h, hsl.s * 0.75, light),
    specular: 0x333333, shininess: 24,
    normalMap, side: THREE.BackSide,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = Math.PI / 2;
  mesh.position.z = -length / 2;
  return mesh;
}

// Sculpted ground. height(x, z) and paint(x, z, h, outColor) take local coords;
// vertices bunch toward the rail, where the eye is.
export function terrain({ width, near, far, nx = 90, nz = 120, height, paint }) {
  if (LITE) { nx = Math.round(nx * 0.7); nz = Math.round(nz * 0.7); }
  const pos = [], col = [], idx = [], c = new THREE.Color();
  for (let j = 0; j <= nz; j++)
    for (let i = 0; i <= nx; i++) {
      const u = (i / nx) * 2 - 1;
      const x = Math.sign(u) * Math.pow(Math.abs(u), 1.9) * width / 2;
      const z = near + (far - near) * (j / nz);
      const h = height(x, z);
      pos.push(x, h, z);
      paint(x, z, h, c);
      col.push(c.r, c.g, c.b);
    }
  for (let j = 0; j < nz; j++)
    for (let i = 0; i < nx; i++) {
      const a = j * (nx + 1) + i, b = a + nx + 1;
      idx.push(a, a + 1, b, b, a + 1, b + 1);
    }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true }));
}

// A cliff face with the track passing through it. face +1: seen on approach
// (place at a segment's end); -1: seen looking back (place at its start).
export function rockPortal({ color, moss = null, face = 1, inner = 5.95, outer = 120, seed = 1 }) {
  const A = pick(168, 112), K = pick(56, 36), pos = [], col = [], uv = [], idx = [];
  const base = new THREE.Color(color), c = new THREE.Color(), green = new THREE.Color(moss ?? color);
  for (let k = 0; k <= K; k++)
    for (let a = 0; a <= A; a++) {
      const th = (a % A) / A * Math.PI * 2, cx = Math.cos(th), cy = Math.sin(th);
      const f = Math.pow(k / K, 1.7);
      const reach = outer * (0.5 + 0.5 * noise2(cx * 3 + seed + 9, cy * 3 + 9) + 0.22 * fbm(cx * 13 + seed + 30, cy * 13 + 30, 3)) * (1 + 0.9 * Math.abs(cx));
      const rad = inner + (reach - inner) * f, x = cx * rad, y = cy * rad;
      const big = fbm(x * 0.05 + seed * 7 + 40, y * 0.05 + 40, 4) - 0.5;
      const fine = Math.abs(fbm(x * 0.16 + seed + 80, y * 0.24 + 80, 4) - 0.5);
      const rise = Math.min(1, f * 5);
      pos.push(x * (1 + big * 0.12 * rise), 0.6 + y * (1 + big * 0.12 * rise),
        face * ((big * 24 - fine * 11) * rise - (rad - inner) * 0.28));
      uv.push(x * 0.045, y * 0.045);
      // bedding planes, darker in the cracks, planted on the shoulders
      const band = 0.5 + 0.5 * Math.sin(y * 0.55 + big * 9);
      c.copy(base).multiplyScalar(0.72 + band * 0.32 + big * 0.5 - fine * 0.9);
      if (moss !== null) c.lerp(green, smoothstep(0.1, 0.3, big + 0.1) * smoothstep(0.05, 0.25, f) * 0.85);
      col.push(c.r, c.g, c.b);
    }
  for (let k = 0; k < K; k++)
    for (let a = 0; a < A; a++) {
      const p = k * (A + 1) + a, q = p + A + 1;
      idx.push(p, q, p + 1, q, q + 1, p + 1);
    }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, new THREE.MeshPhongMaterial({
    vertexColors: true, side: THREE.DoubleSide, normalMap: wallNormals('rock'), shininess: 4, specular: 0x111111,
  }));
}

// Weathered boulder: smooth-shaded, no visible facets. Indexed, position+normal.
export function rockGeometry(radius, seed = 1, detail = 4, rough = 0.5) {
  let geo = new THREE.IcosahedronGeometry(1, detail);
  geo.deleteAttribute('uv'); geo.deleteAttribute('normal');
  geo = mergeVertices(geo, 1e-4);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const n = fbm(x * 1.5 + z * 0.7 + seed * 3.7 + 20, y * 1.5 - z * 0.9 + 20, 4);
    const k = radius * (1 + (n - 0.5) * 2 * rough);
    p.setXYZ(i, x * k, y * k, z * k);
  }
  geo.computeVertexNormals();
  return geo;
}

// Volumetric shaft of light. Fades where the cone turns edge-on, so it never
// shows an outline. Vertical gradient: bright at the top, gone at the bottom.
export function lightBeam({ top = 0.5, bottom = 2, height = 14, color = 0xffffff, opacity = 0.3 }) {
  const mat = new THREE.ShaderMaterial({
    uniforms: { c: { value: new THREE.Color(color) }, opacity: { value: opacity } },
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: `varying vec3 n, e; varying float h; void main(){ h = uv.y; n = normalMatrix * normal;
      vec4 m = modelViewMatrix * vec4(position,1.0); e = -m.xyz; gl_Position = projectionMatrix * m; }`,
    fragmentShader: `uniform vec3 c; uniform float opacity; varying vec3 n, e; varying float h;
      void main(){ float rim = abs(dot(normalize(n), normalize(e)));
        float a = pow(rim, 2.2) * smoothstep(0.0, 0.75, h) * smoothstep(1.0, 0.82, h);
        gl_FragColor = vec4(c * a * opacity, 1.0); }`,
  });
  return new THREE.Mesh(new THREE.CylinderGeometry(top, bottom, height, 40, 1, true), mat);
}

// Glow lying flat on a floor (a sprite would be sliced by the ground).
export function floorGlow(color, size, opacity) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({
    map: sharedGlow(), color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  m.rotation.x = -Math.PI / 2;
  return m;
}

// Overhead running rail: I-beam with ties and a thin guide light.
export function railBeam({ length, color = 0xaeb8c4, light = 0xffd9a0 }) {
  const parts = [[0.7, 0.09, 6.24], [0.2, 0.4, 6.02], [0.56, 0.09, 5.8]].map(([w, h, y]) =>
    new THREE.BoxGeometry(w, h, length + 8).translate(0, y, -length / 2));
  for (let z = 2; z < length; z += 4)
    parts.push(new THREE.BoxGeometry(0.62, 0.36, 0.1).translate(0, 6.02, -z));
  const g = new THREE.Group();
  g.add(new THREE.Mesh(mergeGeometries(parts),
    new THREE.MeshPhongMaterial({ color, emissive: color, emissiveIntensity: 0.16, specular: 0x333333, shininess: 40 })));
  g.add(new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.03, length + 8).translate(0, 5.74, -length / 2),
    new THREE.MeshBasicMaterial({ color: light })));
  return g;
}

const GLSL_NOISE = `
  float hash(vec2 p){ p = fract(p * vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
  float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.0-2.0*f);
    return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }`;

// Open sea between x0..x1. groundAt(x, z) gives the seabed, which turns the
// water turquoise over shallows and lays moving foam along the shore.
export function openSea({ x0, x1, near, far, level, fog, fogDensity, groundAt, sunSide = 'left',
  deep = 0x08213a, shallow = 0x2fa8a0, sky = 0xcc8468, sun = 1 }) {
  const NX = pick(90, 64), NZ = Math.min(pick(220, 150), Math.ceil((near - far) / 4)), pos = [], dep = [], idx = [];
  const anchor = Math.max(x0, Math.min(x1, 0)), span = [x0 - anchor, x1 - anchor];
  const xs = [];
  for (let i = 0; i <= NX; i++) {               // finer toward the rail
    const u = i / NX, a = span[0], b = span[1];
    const raw = a + (b - a) * u;
    const m = raw < 0 ? -a : b;
    xs.push(anchor + (m ? Math.sign(raw) * Math.pow(Math.abs(raw) / m, 1.8) * m : 0));
  }
  for (let j = 0; j <= NZ; j++) for (const x of xs) {
    const z = near + (far - near) * (j / NZ);
    pos.push(x, level, z); dep.push(level - groundAt(x, z));
  }
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    const a = j * (NX + 1) + i, b = a + NX + 1;
    idx.push(a, a + 1, b, b, a + 1, b + 1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('depth', new THREE.Float32BufferAttribute(dep, 1));
  geo.setIndex(idx);
  const C = (h) => ({ value: new THREE.Color(h) });
  return new THREE.Mesh(geo, new THREE.ShaderMaterial({
    uniforms: { t: { value: 0 }, fc: { value: fog.color }, fd: { value: fogDensity }, deep: C(deep), shallow: C(shallow), sky: C(sky), sunny: { value: sun }, sd: { value: sunSide === 'right' ? 1 : -1 } },
    vertexShader: `attribute float depth; varying vec3 w; varying float dp; void main(){ dp = depth;
      vec4 p = modelMatrix * vec4(position,1.0); w = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }`,
    fragmentShader: `uniform float t, fd, sunny, sd; uniform vec3 fc, deep, shallow, sky; varying vec3 w; varying float dp;
      ${GLSL_NOISE}
      float wave(vec2 p){ return vn(p*0.16+vec2(t*0.5,t*0.2))*0.6 + vn(p*0.41-vec2(t*0.4,-t*0.5))*0.3 + vn(p*1.1+t)*0.1; }
      void main(){ vec3 v = w - cameraPosition; float d = length(v); v /= d;
        vec2 e = vec2(0.6,0.0); float h = wave(w.xz), fl = 1.6 / (1.0 + d * 0.006);
        vec3 n = normalize(vec3((h-wave(w.xz+e.xy))*fl, 1.0, (h-wave(w.xz+e.yx))*fl));
        float fres = pow(clamp(1.0 - dot(-v,n), 0.0, 1.0), 4.0);
        float sh = exp(-max(dp,0.0) * 0.16);
        vec3 col = mix(deep, shallow, sh) * (0.82 + 0.36*h);
        col = mix(col, sky, fres * 0.85);
        float s = max(dot(reflect(v,n), normalize(vec3(500.0*sd,75.0,-300.0))), 0.0);
        col += vec3(1.0,0.72,0.42) * (pow(s,160.0)*1.3 + pow(s,14.0)*0.12) * sunny;
        float line = dp + (vn(w.xz*0.35 + t*0.3) - 0.5) * 2.6 + sin(t*0.8 + w.z*0.05) * 0.5;
        float foam = smoothstep(1.5,0.1,line) * smoothstep(0.42,0.7,vn(w.xz*1.7 - t*0.4) + 0.1);
        col = mix(col, vec3(0.62,0.66,0.66), foam * 0.7);
        col = mix(fc, col, exp(-fd*fd*d*d));
        gl_FragColor = vec4(col,1.0); }`,
  }));
}

// True mirror broken up by ripples: rivers and pools. Set .material.uniforms.t.
export function rippleMirror({ width, length, tint = 0x0a1a28, fog, fogDensity, ripple = 1, strength = 0.9 }) {
  const m = new Reflector(new THREE.PlaneGeometry(width, length), {
    clipBias: 0.003, textureWidth: pick(1024, 512), textureHeight: pick(1024, 512), multisample: 0,
    shader: {
      name: 'RippleMirror',
      uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null },
        t: { value: 0 }, fc: { value: null }, fd: { value: 0 }, amp: { value: 1 }, strength: { value: 1 } },
      vertexShader: `uniform mat4 textureMatrix; varying vec4 vUv; varying vec3 w; void main(){
        vUv = textureMatrix * vec4(position,1.0); w = (modelMatrix * vec4(position,1.0)).xyz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `uniform vec3 color, fc; uniform sampler2D tDiffuse; uniform float t, fd, amp, strength; varying vec4 vUv; varying vec3 w;
        ${GLSL_NOISE}
        float wave(vec2 p){ return vn(p*vec2(0.5,0.3)+vec2(t*0.3,t*0.5))*0.6 + vn(p*vec2(1.6,0.9)-vec2(t*0.5,-t*0.4))*0.3 + vn(p*3.4+t*0.8)*0.1; }
        void main(){ vec3 v = w - cameraPosition; float d = length(v); v /= d;
          float h = wave(w.xz); vec2 n = vec2(h - wave(w.xz+vec2(0.4,0.0)), h - wave(w.xz+vec2(0.0,0.4)));
          vec2 uv = vUv.xy / vUv.w + n * amp * vec2(0.10,0.22) / (1.0 + d*0.02);
          vec3 r = min(texture2D(tDiffuse, clamp(uv,0.002,0.998)).rgb, vec3(3.0));
          float fres = 0.28 + 0.72 * pow(1.0 - clamp(-v.y,0.0,1.0), 2.5);
          vec3 col = color * (0.75 + 0.6*h) + r * fres * strength;
          col = mix(fc, col, exp(-fd*fd*d*d));
          gl_FragColor = vec4(col,1.0); }`,
    },
  });
  const u = m.material.uniforms;
  u.color.value = new THREE.Color(tint);
  u.fc.value = fog.color; u.fd.value = fogDensity; u.amp.value = ripple; u.strength.value = strength;
  m.rotation.x = -Math.PI / 2;
  if (LITE) {                    // the ripples hide a reflection that is one frame old
    const draw = m.onBeforeRender;
    let n = 0;
    m.onBeforeRender = (...a) => { if (n++ % 2 === 0) draw(...a); };
  }
  return m;
}

// Many copies of one thing (trees, leaves), cheap at any distance: they are split
// into cells along the track, so cells behind you are skipped and far cells use
// simpler shapes. levels: [[fromDistance, geometry], ...] nearest first;
// items: [{ matrix: Matrix4, color?: Color }].
export function scatter({ levels, material, items, cell = 50 }) {
  const group = new THREE.Group(), cells = new Map(), p = new THREE.Vector3();
  for (const it of items) {
    p.setFromMatrixPosition(it.matrix);
    const k = `${Math.floor(p.x / (cell * 2))},${Math.floor(p.z / cell)}`;
    if (!cells.has(k)) cells.set(k, []);
    cells.get(k).push(it);
  }
  for (const list of cells.values()) {
    const mid = new THREE.Vector3(), lod = new THREE.LOD(), m = new THREE.Matrix4();
    for (const it of list) mid.add(p.setFromMatrixPosition(it.matrix));
    lod.position.copy(mid.divideScalar(list.length));
    let first = null;
    for (const [from, geo] of levels) {
      const mesh = new THREE.InstancedMesh(geo, material, list.length);
      if (first) { mesh.instanceMatrix = first.instanceMatrix; mesh.instanceColor = first.instanceColor; }
      else list.forEach((it, i) => {
        m.copy(it.matrix); m.elements[12] -= mid.x; m.elements[13] -= mid.y; m.elements[14] -= mid.z;
        mesh.setMatrixAt(i, m);
        if (it.color) mesh.setColorAt(i, it.color);
      });
      first ??= mesh;
      lod.addLevel(mesh, from * pick(1, 0.6), 0.08);
    }
    group.add(lod);
  }
  return group;
}

// Banded planet surface that wraps cleanly around a sphere.
export function planetTexture(a, b, seed) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 128;
  const g = c.getContext('2d'), img = g.createImageData(256, 128);
  const A = new THREE.Color(a), B = new THREE.Color(b), m = new THREE.Color();
  for (let y = 0; y < 128; y++) for (let x = 0; x < 256; x++) {
    const n = fbm(x / 32, y / 32 + seed * 9, 4, 8), band = 0.5 + 0.5 * Math.sin(y * 0.22 + n * 7);
    m.copy(A).lerp(B, band * 0.8).convertLinearToSRGB();
    img.data.set([m.r * 255, m.g * 255, m.b * 255, 255], (y * 256 + x) * 4);
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping;
  return t;
}

// Neon whose brightness travels: pulses race down the line ahead of the cab.
export function pulseBars(bars, color, fogDensity) {
  const mesh = neonBars(bars, color);
  mesh.material = new THREE.ShaderMaterial({
    uniforms: { c: { value: new THREE.Color(color) }, t: { value: 0 }, d: { value: fogDensity } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `varying float vz; varying float vd; void main(){ vz = position.z;
      vec4 m = modelViewMatrix * vec4(position,1.0); vd = -m.z; gl_Position = projectionMatrix * m; }`,
    fragmentShader: `uniform vec3 c; uniform float t; uniform float d; varying float vz; varying float vd;
      void main(){ float w = pow(0.5 + 0.5 * sin(vz * 0.11 + t * 2.2), 5.0);
        float fog = exp(-d * d * vd * vd);
        gl_FragColor = vec4(c * (0.3 + 1.5 * w) * fog, 1.0); }`,
  });
  return mesh;
}

// Glowing ring that marks a tunnel mouth.
export function portalRing(color, radius = 5.2, tube = 0.14) {
  const geo = new THREE.TorusGeometry(radius, tube, 10, 56);
  const mat = new THREE.MeshBasicMaterial({
    color, transparent: true, opacity: 0.95,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });
  return new THREE.Mesh(geo, mat);
}

// Merge many thin "neon bar" boxes into one mesh (one draw call).
// bars: [{from:[x,y,z], to:[x,y,z], thick}]
export function neonBars(bars, color, opacity = 1) {
  const geos = [];
  const up = new THREE.Vector3(0, 1, 0);
  for (const b of bars) {
    const a = new THREE.Vector3(...b.from);
    const z = new THREE.Vector3(...b.to);
    const len = a.distanceTo(z);
    const t = b.thick ?? 0.07;
    const g = new THREE.BoxGeometry(t, len, t);
    const mid = a.clone().add(z).multiplyScalar(0.5);
    const dir = z.clone().sub(a).normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(up, dir);
    const m = new THREE.Matrix4().compose(mid, q, new THREE.Vector3(1, 1, 1));
    g.applyMatrix4(m);
    geos.push(g);
  }
  const merged = mergeGeometries(geos);
  const mat = new THREE.MeshBasicMaterial({
    color, transparent: true, opacity,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });
  return new THREE.Mesh(merged, mat);
}

// Vertical linear-gradient canvas texture (for light shafts, liquid columns).
export function gradientTexture(stops, w = 4, h = 256) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, h);
  for (const [o, col] of stops) grad.addColorStop(o, col);
  g.fillStyle = grad;
  g.fillRect(0, 0, w, h);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

// Animated "liquid" texture: gradient plus bubbles/blobs; scroll offset.y for motion.
export function liquidTexture(baseStops, blobColor = 'rgba(255,230,180,0.5)') {
  const w = 64, h = 512;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, h);
  for (const [o, col] of baseStops) grad.addColorStop(o, col);
  g.fillStyle = grad;
  g.fillRect(0, 0, w, h);
  g.fillStyle = blobColor;
  for (let i = 0; i < 46; i++) {
    const r = 1.5 + Math.random() * 5;
    g.beginPath();
    g.arc(Math.random() * w, Math.random() * h, r, 0, Math.PI * 2);
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

// Structural ribs along a tunnel — rings sweeping past give strong depth
// cues and make the tube feel physically built around you. One merged mesh.
export function tunnelRibs({ length, radius = 6, step = 8, color = 0x11131c, thick = 0.22, sides = 18 }) {
  const geos = [];
  for (let z = step / 2; z < length; z += step) {
    const g = new THREE.TorusGeometry(radius - 0.15, thick, 5, sides);
    g.translate(0, 0, -z);
    geos.push(g);
  }
  return new THREE.Mesh(
    mergeGeometries(geos),
    new THREE.MeshLambertMaterial({ color, emissive: color, emissiveIntensity: 0.25 })
  );
}

// Open lattice truss pylon (Tibidabo style): four corner legs + zig-zag
// cross-bracing, tapering slightly. Returns ONE merged geometry (caller
// translates/merges further), so a whole row of pylons stays one draw call.
export function trussPylonGeometry({ height = 26, base = 2.2, top = 1.1 } = {}) {
  const geos = [];
  const leg = 0.09;
  const lerp = (a, b, f) => a + (b - a) * f;
  const bar = (x1, y1, z1, x2, y2, z2, t = leg) => {
    const a = new THREE.Vector3(x1, y1, z1), b = new THREE.Vector3(x2, y2, z2);
    const len = a.distanceTo(b);
    const g = new THREE.BoxGeometry(t, len, t);
    const mid = a.clone().add(b).multiplyScalar(0.5);
    const q = new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
    g.applyMatrix4(new THREE.Matrix4().compose(mid, q, new THREE.Vector3(1, 1, 1)));
    geos.push(g);
  };
  const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  // legs
  for (const [cx, cz] of corners)
    bar(cx * base / 2, 0, cz * base / 2, cx * top / 2, height, cz * top / 2, 0.12);
  // horizontal rings + zig-zag braces on each face
  const bands = 6;
  for (let i = 0; i < bands; i++) {
    const y0 = (height / bands) * i, y1 = (height / bands) * (i + 1);
    const w0 = lerp(base, top, y0 / height) / 2, w1 = lerp(base, top, y1 / height) / 2;
    for (let f = 0; f < 4; f++) {
      const [ax, az] = corners[f], [bx, bz] = corners[(f + 1) % 4];
      bar(ax * w0, y0, az * w0, bx * w0, y0, bz * w0, 0.06);           // ring
      if (i % 2 === 0) bar(ax * w0, y0, az * w0, bx * w1, y1, bz * w1, 0.055); // diag
      else bar(bx * w0, y0, bz * w0, ax * w1, y1, az * w1, 0.055);
    }
  }
  return mergeGeometries(geos);
}

// Simple deterministic pseudo-random (so rebuilds look identical per seed).
export function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
