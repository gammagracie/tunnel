// Shared helpers for segment builders.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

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
  photoLoader.load(src, async (tex) => {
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
export function rockPortal({ color, face = 1, inner = 5.95, outer = 120, seed = 1 }) {
  const A = 72, K = 22, pos = [], idx = [];
  for (let k = 0; k <= K; k++)
    for (let a = 0; a <= A; a++) {
      const th = (a % A) / A * Math.PI * 2, cx = Math.cos(th), cy = Math.sin(th);
      const f = Math.pow(k / K, 1.7);
      const reach = outer * (0.55 + 0.75 * noise2(cx * 3 + seed + 9, cy * 3 + 9)) * (1 + 0.9 * Math.abs(cx));
      const rad = inner + (reach - inner) * f;
      const n = fbm(cx * rad * 0.09 + seed * 7 + 40, cy * rad * 0.09 + 40, 5) - 0.5;
      const rise = Math.min(1, f * 5);
      pos.push(cx * rad * (1 + n * 0.12 * rise), 0.6 + cy * rad * (1 + n * 0.12 * rise),
        face * (n * 16 * rise - (rad - inner) * 0.28));
    }
  for (let k = 0; k < K; k++)
    for (let a = 0; a < A; a++) {
      const p = k * (A + 1) + a, q = p + A + 1;
      idx.push(p, q, p + 1, q, q + 1, p + 1);
    }
  let geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo = geo.toNonIndexed();
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide }));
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
