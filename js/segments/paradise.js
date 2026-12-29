// Pastel Paradise — a spur artery, styled after a 1980 movie heaven.
// Three rooms: pink-tiled arches over a mirror pool; a cobalt-walled garden
// court with white planters, robed processions and floating star-beings; and a
// colossal coral face whose mouth is the way out, into a sky of toy planets.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { glowSprite, normalTexture, planetTexture, railBeam, rippleMirror, fbm, rng, scatter, smoothstep } from '../lib/helpers.js';
import { sculpt, lathe } from '../lib/kit.js';
import { pick } from '../lib/quality.js';

const ARCH_END = 92, FACE = 236, WATER = -2.1;

function tileTexture(base, grout, variance, r, inset = 1) {
  const s = 256, cell = 16;
  const c = document.createElement('canvas');
  c.width = c.height = s;
  const g = c.getContext('2d');
  g.fillStyle = grout;
  g.fillRect(0, 0, s, s);
  const b = new THREE.Color(base).convertLinearToSRGB();
  for (let y = 0; y < s; y += cell)
    for (let x = 0; x < s; x += cell) {
      const v = (r() - 0.5) * variance;
      g.fillStyle = `rgb(${(b.r + v) * 255 | 0},${(b.g + v) * 255 | 0},${(b.b + v) * 255 | 0})`;
      g.fillRect(x + inset, y + inset, cell - inset * 2, cell - inset * 2);
    }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

// four-armed film-star sparkle
function sparkleTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'); g.translate(64, 64);
  const core = g.createRadialGradient(0, 0, 0, 0, 0, 22);
  core.addColorStop(0, '#fff'); core.addColorStop(0.25, 'rgba(200,215,255,0.7)'); core.addColorStop(1, 'rgba(120,150,255,0)');
  g.fillStyle = core; g.fillRect(-64, -64, 128, 128);
  for (let k = 0; k < 4; k++) {
    g.rotate(Math.PI / 2);
    const ray = g.createLinearGradient(0, 0, 0, -62);
    ray.addColorStop(0, 'rgba(255,255,255,0.95)'); ray.addColorStop(1, 'rgba(150,175,255,0)');
    g.fillStyle = ray;
    g.beginPath(); g.moveTo(-2.4, 0); g.lineTo(0, -62); g.lineTo(2.4, 0); g.fill();
  }
  return new THREE.CanvasTexture(c);
}

function roundRect(s, ww, hh, rad) {
  s.moveTo(-ww / 2 + rad, -hh / 2);
  s.lineTo(ww / 2 - rad, -hh / 2);
  s.quadraticCurveTo(ww / 2, -hh / 2, ww / 2, -hh / 2 + rad);
  s.lineTo(ww / 2, hh / 2 - rad);
  s.quadraticCurveTo(ww / 2, hh / 2, ww / 2 - rad, hh / 2);
  s.lineTo(-ww / 2 + rad, hh / 2);
  s.quadraticCurveTo(-ww / 2, hh / 2, -ww / 2, hh / 2 - rad);
  s.lineTo(-ww / 2, -hh / 2 + rad);
  s.quadraticCurveTo(-ww / 2, -hh / 2, -ww / 2 + rad, -hh / 2);
  return s;
}

function archGeometry() {
  const shape = roundRect(new THREE.Shape(), 46, 30, 3);
  shape.holes.push(roundRect(new THREE.Path(), 15, 19, 6.3));
  return new THREE.ExtrudeGeometry(shape, { depth: 3, curveSegments: 28, bevelEnabled: true, bevelThickness: 0.7, bevelSize: 0.7, bevelSegments: 8 });
}

// Surface swept over (u, v): at(u, v) -> [x, y, z]; uv(u, v) -> [s, t]
function sheet(nu, nv, at, uvAt) {
  const pos = [], uv = [], idx = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    pos.push(...at(i / nu, j / nv));
    uv.push(...(uvAt ? uvAt(i / nu, j / nv) : [i / nu, j / nv]));
    if (i < nu && j < nv) { const a = j * (nu + 1) + i, b = a + nu + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx); geo.computeVertexNormals();
  return geo;
}

// The face: rings from the lips (which frame the track) out to the hairline.
function faceGeometry() {
  const A = pick(260, 170), K = pick(130, 85), pos = [], col = [], idx = [], c = new THREE.Color();
  const skin = new THREE.Color(0xf0705c), blush = new THREE.Color(0xe04a62), lip = new THREE.Color(0xc4122a), shade = new THREE.Color(0x8a2c58);
  const bump = (x, y, cx, cy, sx, sy) => Math.exp(-(((x - cx) / sx) ** 2) - ((y - cy) / sy) ** 2);
  for (let k = 0; k <= K; k++) for (let a = 0; a < A; a++) {
    const th = a / A * Math.PI * 2, cs = Math.cos(th), sn = Math.sin(th), f = Math.pow(k / K, 1.25);
    // mouth opening: wide, with a cupid's bow on the upper lip
    const mx = cs * 8.4, my = 2.4 + sn * (sn > 0 ? 6.1 - 0.9 * bump(mx, 0, 0, 0, 1.6, 1) : 4);
    const ox = cs * 27, oy = 17 + sn * 31;
    const x = mx + (ox - mx) * f, y = my + (oy - my) * f;
    const d = Math.min(1, Math.hypot(x / 27, (y - 17) / 31));
    let z = Math.sqrt(Math.max(0, 1 - d * d)) * 15;
    const ax = Math.abs(x);
    z += 7 * bump(x, y, 0, 13.4, 2.7, 3.2) + 4.6 * bump(x, y, 0, 19, 2, 6.5);          // nose: tip, bridge
    z += 2.4 * bump(ax, y, 3.1, 12.4, 1.5, 1.6);                                        // nostril wings
    z -= 4.4 * bump(ax, y, 9.6, 23, 4.4, 2.9);                                          // eye sockets
    z += 2.6 * bump(ax, y, 10, 28, 6, 1.9);                                             // brows
    z += 3 * bump(ax, y, 14, 12, 5.5, 5) + 3 * bump(x, y, 0, -8.4, 6, 3.4);             // cheeks, chin
    const lipF = Math.min(1, f / 0.1);
    z += 3.4 * Math.sin(Math.PI * Math.min(1, lipF * 0.9 + 0.1)) * (f < 0.1 ? 1 : 0);   // full lips
    z -= (1 - Math.min(1, lipF * 3)) * 3.5;                                             // curling inside
    pos.push(x, y, z);
    c.copy(skin).lerp(blush, 0.8 * bump(ax, y, 15, 12, 6, 6)).lerp(shade, 0.75 * bump(ax, y, 9.6, 24.5, 5.4, 3.4));
    c.lerp(lip, 1 - smoothstep(0.085, 0.115, f));
    c.multiplyScalar(0.9 + 0.1 * (1 - d));
    col.push(c.r, c.g, c.b);
    if (k < K) { const n = (a + 1) % A, p = k * A + a, q = k * A + n; idx.push(p, q, p + A, q, q + A, p + A); }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx); geo.computeVertexNormals();
  return geo;
}

export default function paradise({ length = 320, seed = 177 } = {}) {
  return {
    id: `paradise-${seed}`,
    name: 'Pastel Paradise',
    length,
    env: {
      fog: 0x4a2c58, density: 0.0062,
      skyTop: 0x03041a, skyBot: 0x4a2a5c,
      sun: 0.5, stars: 1, lamp: 1.1, ambient: 1.0, ambientColor: 0xffe0dc,
    },
    audio: { drone: 0.2, pad: 0.65, bells: 0.5, chant: 0.35, wind: 0.1, bright: 0.7, melody: 0.5 },

    build(ctx) {
      const g = new THREE.Group(), r = rng(seed * 53);
      const dummy = new THREE.Object3D(), tint = new THREE.Color();
      const sparkle = sparkleTexture();
      g.add(railBeam({ length, color: 0x7a6078, light: 0xffc8e0 }));

      // ---- the pool: one long rippling mirror under everything
      const pool = rippleMirror({ width: 74, length: FACE + 18, tint: 0x0c3f78, fog: ctx.scene.fog, fogDensity: 0.0062, ripple: 0.7, strength: 0.75 });
      pool.position.set(0, WATER, -FACE / 2 + 9);
      g.add(pool);

      // ---- room one: receding oval arches, joined by glowing cobalt vaults
      const pink = tileTexture(0xf0c0c6, '#b9808e', 0.06, r);
      pink.repeat.set(0.11, 0.11);
      const pinkMat = new THREE.MeshPhongMaterial({ map: pink, color: 0xf8dce0, specular: 0x665058, shininess: 60 });
      const archGeo = archGeometry(), archZ = [];
      for (let z = 8; z <= ARCH_END; z += 21) {
        const arch = new THREE.Mesh(archGeo, pinkMat);
        arch.position.set(0, 8, -z);
        g.add(arch); archZ.push(z);
      }
      const cobalt = tileTexture(0x1530d8, '#05081c', 0.12, r, 2);
      const vaultLen = ARCH_END - 6, vault = sheet(40, 1, (u, v) => {
        const a = (u - 0.5) * 2.3;
        return [Math.sin(a) * 11, 8.4 + Math.cos(a) * 11, -8 - v * vaultLen];
      }, (u, v) => [u * 1.8, v * vaultLen / 14]);
      g.add(new THREE.Mesh(vault, new THREE.MeshBasicMaterial({ map: cobalt, color: 0x9a9ac8, side: THREE.DoubleSide })));
      // tangerine ceiling discs, set in pairs, with their light on the water
      const discs = sculpt(), rims = sculpt();
      for (let i = 0; i < archZ.length - 1; i++) for (const s of [-1, 1]) {
        const z = -(archZ[i] + 9), x = s * 4.3;
        discs.add(new THREE.CylinderGeometry(1.8, 1.8, 0.12, 48), 0xff6a2a, x, 17.1, z);
        rims.add(new THREE.TorusGeometry(1.95, 0.2, 14, 56), 0xf6e4e8, x, 17.1, z, 0, Math.PI / 2);
        rims.drum(0xe8c8d0, x, 17.1, z, 0.06, 0.06, 1.6, 8);
      }
      g.add(discs.mesh({}, true), rims.mesh({ shininess: 60 }));

      // ---- hedges: a rolling green body, then leaves and blossom over it
      const bodyAt = (s, z, y) => 14.6 - fbm(z * 0.16 + s * 40 + 60, y * 0.2 + 10, 3) * 7 + Math.pow(Math.max(0, y) / 14, 3) * -2;
      const hedges = [-1, 1].map((s) => sheet(110, 22, (u, v) => {
        const z = 6 - u * (ARCH_END + 4), y = WATER - 0.6 + v * 17;
        return [s * bodyAt(s, z, y), y, z];
      }));
      g.add(new THREE.Mesh(mergeGeometries(hedges), new THREE.MeshLambertMaterial({ color: 0x0e2a14, side: THREE.DoubleSide })));

      const leafAt = (n) => sheet(2, n, (u, v) => {
        const w = Math.pow(Math.sin(Math.PI * Math.min(1, v * 0.93 + 0.05)), 0.8) * 0.36, x = (u - 0.5) * 2 * w;
        return [x, v * 1.6, v * v * 0.55 + Math.abs(x) * 0.45];
      });
      const spots = [];                      // [x, y, z, size, hue shift, light]
      for (let i = 0; i < 5200; i++) {
        const s = i % 2 ? 1 : -1, z = 5 - r() * (ARCH_END + 2), y = WATER + Math.pow(r(), 1.15) * 16.5;
        const x = bodyAt(s, z, y);
        spots.push([s * (x - 0.1 - r() * 0.3), y, z, 0.7 + r() * 0.9, r() * 0.08, 0.1 + (14.6 - x) * 0.022 + r() * 0.05]);
      }

      // ---- room two: the garden court. White decks lap the pool in waves
      const lilac = tileTexture(0xe6dcf2, '#a89cc0', 0.05, r);
      const inner = (s, z) => 8.6 + 2.6 * Math.sin(z * 0.075 + s * 1.3) + 1.2 * Math.sin(z * 0.19);
      const deckMat = new THREE.MeshPhongMaterial({ map: lilac, color: 0xffffff, specular: 0x555566, shininess: 60, side: THREE.DoubleSide });
      const D0 = ARCH_END + 4, D1 = FACE - 4;
      const prof = [[0.5, -3], [0.12, -2.2], [0, -1.85], [0.12, -1.6], [0.4, -1.5], [30, -1.5]];
      g.add(new THREE.Mesh(mergeGeometries([-1, 1].map((s) => sheet(prof.length - 1, 150, (u, v) => {
        const [dx, y] = prof[Math.round(u * (prof.length - 1))], z = -(D0 + v * (D1 - D0));
        return [s * (inner(s, z) + dx), y, z];
      }, (u, v) => { const [dx, y] = prof[Math.round(u * (prof.length - 1))]; return [(dx - y) * 0.12, v * (D1 - D0) * 0.12]; }))), deckMat));

      // cobalt window-grid towers wrap the court and close in on the face
      const wallPath = new THREE.CatmullRomCurve3([[23, 90], [35, 97], [39, 125], [39, 175], [37, 210], [31, 231], [20, 247]].map(([x, z]) => new THREE.Vector3(x, 0, -z)));
      const wp = wallPath.getSpacedPoints(90), wl = wallPath.getLength(), WH = 74;
      const windows = (() => {
        const c = document.createElement('canvas'); c.width = c.height = 128;
        const x = c.getContext('2d');
        x.fillStyle = '#2c43c4'; x.fillRect(0, 0, 128, 128);
        const sh = x.createLinearGradient(0, 24, 0, 104); sh.addColorStop(0, '#05071c'); sh.addColorStop(1, '#141d5c');
        x.fillStyle = sh; x.fillRect(26, 24, 76, 80);
        x.fillStyle = '#5a72f0'; x.fillRect(26, 101, 76, 4);
        const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
        return t;
      })();
      const wallMat = new THREE.MeshPhongMaterial({ map: windows, specular: 0x334488, shininess: 40, emissive: 0x2238a0, emissiveMap: windows, emissiveIntensity: 0.5, side: THREE.DoubleSide });
      g.add(new THREE.Mesh(mergeGeometries([-1, 1].map((s) => sheet(90, 2, (u, v) => {
        const p = wp[Math.round(u * 90)];
        return [s * p.x, -3 + v * WH, p.z];
      }, (u, v) => [u * wl / 5, v * WH / 5]))), wallMat));
      const coping = sculpt();
      for (const s of [-1, 1]) for (const [y, rad, col] of [[WH - 3, 0.9, 0xf0e4f4], [22, 0.45, 0xff7a4a]])
        coping.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(wp.map((p) => new THREE.Vector3(s * p.x * (y < 40 ? 0.985 : 1), y, p.z))), 90, rad, 10), col);
      g.add(coping.mesh({ emissive: 0x442233 }));

      // planters: lacquered white bowls, clipped cypress and cloud trees
      const bowls = sculpt(), wood = sculpt(), mounds = [];
      const blob = (x, y, z, rx, ry, n, light = 0.13) => {
        mounds.push(new THREE.SphereGeometry(1, 22, 16).scale(rx * 0.9, ry * 0.9, rx * 0.9).translate(x, y, z));
        for (let i = 0; i < n; i++) {
          const a = r() * 6.283, h = r() * 2 - 1, q = Math.sqrt(1 - h * h);
          spots.push([x + Math.cos(a) * q * rx, y + h * ry, z + Math.sin(a) * q * rx, 0.45 + r() * 0.5, r() * 0.07, light + h * 0.05 + r() * 0.05]);
        }
      };
      for (let i = 0; i < 12; i++) {
        const s = i % 2 ? 1 : -1, z = -(D0 + 8 + i * 9.2), x = s * (inner(s, z) + 5 + r() * 5), R = 2.2 + r() * 1.1;
        bowls.add(lathe([[R * 0.75, 0], [R * 0.7, 0.5], [R * 0.9, 1.1], [R * 1.05, 1.5], [R * 1.08, 1.7], [R * 0.98, 1.8], [R * 0.9, 1.65], [0.01, 1.6]], 56), 0xf2ecf6, x, -1.5, z);
        blob(x, 0.35, z, R * 0.95, 0.8, 90);
        if (i % 3 === 0) {
          wood.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0, 0, 0], [0.5, 2, 0.2], [-0.2, 4, 0], [0.2, 6, 0]].map((p) => new THREE.Vector3(...p))), 20, 0.26, 10), 0xe8dcd4, x, 0, z);
          blob(x, 7.4, z, 2.6, 1.9, 230); blob(x + 1.9, 6, z + 0.6, 1.5, 1.1, 90); blob(x - 1.8, 6.4, z - 0.5, 1.6, 1.2, 90);
        } else {
          const h = 7 + r() * 4;
          for (let k = 0; k < 7; k++) blob(x, 1.4 + k * h / 7, z, 1.45 * (1 - k / 8), h / 9, 46 - k * 4, 0.1);
        }
      }
      g.add(bowls.mesh({ specular: 0xaaaaaa, shininess: 90 }), wood.mesh());
      g.add(new THREE.Mesh(mergeGeometries(mounds), new THREE.MeshLambertMaterial({ color: 0x0f3016 })));

      const leaves = spots.map(([x, y, z, size, hue, light]) => {
        dummy.position.set(x, y, z);
        dummy.rotation.set(r() * 2.6 - 0.8, r() * 6.28, (r() - 0.5) * 1.6);
        dummy.scale.setScalar(size);
        dummy.updateMatrix();
        return { matrix: dummy.matrix.clone(), color: new THREE.Color().setHSL(0.31 + hue, 0.5, light) };
      });
      const petal = sheet(4, 4, (u, v) => {
        const w = Math.sin(Math.PI * Math.min(1, v * 0.8 + 0.12)) * 0.3, x = (u - 0.5) * 2 * w;
        return [x, v * 0.6, v * 0.3 + x * x * 1.6];
      });
      const FN = 130 * 5, flowers = new THREE.InstancedMesh(petal, new THREE.MeshPhongMaterial({ color: 0xffffff, emissive: 0x50122e, shininess: 40, side: THREE.DoubleSide }), FN);
      for (let i = 0; i < FN; i += 5) {
        const s = r() < 0.5 ? 1 : -1, z = 4 - r() * ARCH_END, y = -1 + r() * 13, x = s * (bodyAt(s, z, y) - 0.7), size = 0.9 + r() * 0.9;
        tint.setHSL(0.9 + r() * 0.08, 0.85, 0.6 + r() * 0.15);
        for (let k = 0; k < 5; k++) {
          dummy.position.set(x, y, z);
          dummy.rotation.set(0.75, 0, 0); dummy.updateMatrix();
          const bloom = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0.3, -s * 1.1, 0)).multiply(new THREE.Matrix4().makeRotationZ(k * 1.2566));
          const m = bloom.multiply(new THREE.Matrix4().makeRotationX(0.75)).scale(new THREE.Vector3(size, size, size)).setPosition(x, y, z);
          flowers.setMatrixAt(i + k, m); flowers.setColorAt(i + k, tint);
        }
      }
      g.add(flowers, scatter({
        levels: [[0, leafAt(6)], [32, leafAt(3)], [70, leafAt(2)]], items: leaves, cell: 20,
        material: new THREE.MeshPhongMaterial({ color: 0xffffff, specular: 0x335533, shininess: 30, side: THREE.DoubleSide }),
      }));

      // ---- the congregation
      const robe = lathe([[1.5, 0], [1.42, 0.5], [1.15, 1.7], [0.95, 2.8], [0.86, 3.6], [0.72, 4.1], [0.3, 4.4]], 72);
      {
        const p = robe.attributes.position;
        for (let v = 0; v < p.count; v++) {
          const a = Math.atan2(p.getZ(v), p.getX(v)), y = p.getY(v), low = Math.max(0, 1 - y / 4.3);
          const k = 1 + low * (0.12 * Math.sin(a * 11 + y * 0.5) + 0.06 * Math.sin(a * 19));
          p.setX(v, p.getX(v) * k); p.setZ(v, p.getZ(v) * k * 0.8);
        }
        robe.computeVertexNormals();
      }
      const cloth = (c) => new THREE.MeshPhongMaterial({ color: c, shininess: 18, specular: 0x332222, side: THREE.DoubleSide });
      const lacquer = (c) => new THREE.MeshPhongMaterial({ color: c, specular: 0xbbbbbb, shininess: 110, side: THREE.DoubleSide });
      const coralRobe = cloth(0xff5a28), coralShell = lacquer(0xff5a28), paleFace = lacquer(0xffc4a4);
      const cowl = new THREE.SphereGeometry(0.72, 40, 30, Math.PI * 0.5 + 0.72, Math.PI * 2 - 1.44, 0, Math.PI * 0.8).scale(1, 1.25, 1);
      const cap = lathe([[0.86, 0], [0.74, 0.5], [0.66, 0.95]], 40);
      const faceGeo = new THREE.SphereGeometry(0.5, 32, 24);
      {                                        // brow, nose and chin in low relief
        const p = faceGeo.attributes.position;
        for (let i = 0; i < p.count; i++) {
          const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
          if (z > 0) p.setZ(i, z + 0.13 * Math.exp(-((x / 0.07) ** 2) - ((y + 0.02) / 0.16) ** 2) - 0.07 * Math.exp(-(((Math.abs(x) - 0.17) / 0.09) ** 2) - ((y - 0.08) / 0.06) ** 2)
            + 0.04 * Math.exp(-((x / 0.12) ** 2) - ((y + 0.22) / 0.05) ** 2));
        }
        faceGeo.scale(0.95, 1.3, 1); faceGeo.computeVertexNormals();
      }
      const walkers = [], floaters = [];
      const acolyte = (x, z, ry, size = 1) => {
        const f = new THREE.Group();
        f.add(new THREE.Mesh(robe, coralRobe));
        const neck = new THREE.Mesh(cap, coralShell); neck.position.y = 3.7;
        const hood = new THREE.Mesh(cowl, coralShell); hood.position.y = 5;
        const face = new THREE.Mesh(faceGeo, paleFace); face.position.set(0, 4.92, 0.34);
        f.add(neck, hood, face);
        f.position.set(x, -1.5, z); f.rotation.y = ry; f.scale.setScalar(size);
        walkers.push({ f, ph: walkers.length * 0.9, y: -1.5, ry });
        g.add(f);
      };
      for (const [s, z0] of [[1, 104], [-1, 128], [1, 158], [-1, 186]])
        for (let k = 0; k < 4; k++) { const z = -(z0 + k * 4.2); acolyte(s * (inner(s, z) + 1.9), z, -s * 0.95); }

      const starDish = (n, rad) => {
        const pos = [];
        for (let i = 0; i < n; i++) { const a = r() * 6.283, q = Math.sqrt(r()) * rad * 0.86; pos.push(Math.cos(a) * q, Math.sin(a) * q, 0.12); }
        const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        return new THREE.Points(geo, new THREE.PointsMaterial({ map: sparkle, color: 0xdfe8ff, size: 1.1, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
      };
      const dishStars = [];
      const sage = (x, y, z, ry, size, float) => {
        const f = new THREE.Group(), shell = lacquer(0xc6aef0);
        f.add(new THREE.Mesh(robe, cloth(0xb89ae0)));
        const hood = new THREE.Mesh(new THREE.LatheGeometry(new THREE.SplineCurve([[1.05, 3.8], [0.8, 4.4], [0.7, 5], [0.5, 5.6], [0.22, 6.3], [0.02, 7.4]].map(([a, b]) => new THREE.Vector2(a, b))).getPoints(30), 48, 0.62, Math.PI * 2 - 1.24), shell);
        const face = new THREE.Mesh(faceGeo, lacquer(0xf0a890)); face.position.set(0, 4.85, 0.1);
        // halo: a shallow night-sky dish with a rolled lavender rim
        const halo = new THREE.Group();
        halo.add(new THREE.Mesh(new THREE.CircleGeometry(2.15, 72), new THREE.MeshBasicMaterial({ color: 0x02030e, side: THREE.DoubleSide })));
        halo.add(new THREE.Mesh(lathe([[2.05, 0.1], [2.2, 0.28], [2.42, 0.2], [2.4, 0], [2.1, -0.18], [1, -0.4], [0.01, -0.45]], 72).rotateX(Math.PI / 2), shell));
        const st = starDish(26, 2.15); dishStars.push(st.material); halo.add(st);
        halo.position.set(0, 5.9, -0.75);
        f.add(hood, face, halo);
        f.position.set(x, y, z); f.rotation.y = ry; f.scale.setScalar(size);
        g.add(f);
        (float ? floaters : walkers).push({ f, ph: r() * 6, y, ry });
      };
      sage(6, -0.8, -38, -0.7, 0.9, true);
      sage(-6, -0.8, -59, 0.7, 0.9, true);
      sage(-(inner(-1, -112) + 3), -1.5, -112, 0.9, 1.5, false);
      sage(inner(1, -146) + 3, -1.5, -146, -0.9, 1.5, false);

      // star-beings: translucent four-pointed veils hanging over the water
      const star = new THREE.Shape();
      star.moveTo(0, 3.6);
      star.quadraticCurveTo(0.3, 1.25, 2.9, 0.75); star.quadraticCurveTo(1.05, 0.05, 1.15, -2.2);
      star.quadraticCurveTo(0.7, -4.4, 0.95, -6.2); star.quadraticCurveTo(0.45, -5.9, 0.15, -6.7); star.quadraticCurveTo(-0.3, -5.8, -0.95, -6.3);
      star.quadraticCurveTo(-0.7, -4.4, -1.15, -2.2); star.quadraticCurveTo(-1.05, 0.05, -2.9, 0.75); star.quadraticCurveTo(-0.3, 1.25, 0, 3.6);
      for (const s of [-1, 1]) star.holes.push(new THREE.Path().absellipse(s * 0.62, 0.92, 0.3, 0.42, 0, Math.PI * 2, true, s * -0.35));
      const veil = new THREE.ExtrudeGeometry(star, { depth: 0.12, curveSegments: 30, bevelEnabled: true, bevelThickness: 0.13, bevelSize: 0.13, bevelSegments: 5 });
      const veilMat = new THREE.MeshPhongMaterial({ color: 0xd8b48e, emissive: 0x3a2018, specular: 0x998877, shininess: 90, transparent: true, opacity: 0.86, side: THREE.DoubleSide });
      const bodyGeo = lathe([[0.85, -5.6], [0.62, -4], [0.72, -2.2], [0.6, -1], [0.22, -0.4]], 48).scale(1, 1, 0.55);
      for (const [x, z, size] of [[-4.6, -80, 0.8], [5.4, -132, 1], [-5.6, -166, 1.15], [5.6, -198, 1.3], [-6.5, -214, 1]]) {
        const f = new THREE.Group();
        f.add(new THREE.Mesh(bodyGeo, veilMat));
        const face = new THREE.Mesh(faceGeo, lacquer(0xe0b898)); face.scale.setScalar(1.05); face.position.set(0, 0.1, 0.12); f.add(face);
        const v = new THREE.Mesh(veil, veilMat); f.add(v);
        f.position.set(x, 5.6, z); f.rotation.y = -Math.sign(x) * 0.6; f.scale.setScalar(size);
        const halo = glowSprite(0xffd8b0, 7, 0.08); halo.position.z = -1.2; f.add(halo);
        floaters.push({ f, ph: r() * 6, y: 5.6, ry: f.rotation.y, sway: true });
        g.add(f);
      }

      // ---- the face
      const face = new THREE.Group();
      face.position.set(0, 0, -FACE);
      face.add(new THREE.Mesh(faceGeometry(), new THREE.MeshPhongMaterial({ vertexColors: true, emissive: 0x3c1418, specular: 0xaa8888, shininess: 70, side: THREE.DoubleSide })));
      const eyeMat = new THREE.MeshBasicMaterial({ color: 0xe8f0ff }), lids = sculpt();
      const eyeGlow = [];
      for (const s of [-1, 1]) {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(2.5, 36, 24).scale(1.25, 0.72, 0.8), eyeMat);
        eye.position.set(s * 9.6, 22.6, 9.3); face.add(eye);
        lids.add(new THREE.SphereGeometry(2.72, 40, 20, 0, 6.283, 0, 1.15).scale(1.28, 0.86, 0.95), 0xc05a9a, s * 9.6, 22.6, 9.2, 0, 0.35);
        const gl = glowSprite(0xffd8f0, 17, 0.6); gl.position.set(s * 9.6, 22.6, 14); face.add(gl); eyeGlow.push(gl);
        const ray = new THREE.Sprite(new THREE.SpriteMaterial({ map: sparkle, color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
        ray.position.set(s * 9.6, 22.6, 15); face.add(ray); eyeGlow.push(ray);
      }
      const teeth = sculpt();
      for (let k = -2; k <= 2; k++) teeth.add(new THREE.SphereGeometry(0.9, 20, 16).scale(1, 0.85, 0.6), 0xfff4ea, k * 2.05, 8.6 - Math.abs(k) * 0.55, 11.6);
      face.add(lids.mesh({ shininess: 80, side: THREE.DoubleSide }), teeth.mesh({ shininess: 90, specular: 0x888888 }));
      const throat = glowSprite(0xff4a5a, 15, 0.35); throat.position.set(0, 2, 2); face.add(throat);
      g.add(face);

      // ---- room three: beyond the lips, a sky of toy planets and gardens
      const spin = [];
      for (const [x, y, z, R, a, b, ring] of [[-17, 9, -266, 5, 0xff6a3a, 0xffc080, 0xffa070], [16, 13, -276, 3.6, 0x3a5af0, 0xbfd4ff, 0], [-11, -8, -286, 3, 0xe04a8a, 0xffc4dc, 0],
        [21, -3, -298, 5.6, 0x8a4ae0, 0xf0c0ff, 0xc8a0ff], [-26, 3, -318, 8, 0x1a9a9a, 0xc8fff0, 0], [11, 19, -334, 6, 0xff5a3a, 0xffe0a0, 0xffd090]]) {
        const p = new THREE.Group();
        const ball = new THREE.Mesh(new THREE.SphereGeometry(R, 56, 40), new THREE.MeshPhongMaterial({ map: planetTexture(a, b, R), shininess: 40, specular: 0x555555, emissive: a, emissiveIntensity: 0.12 }));
        p.add(ball); spin.push(ball);
        if (ring) {
          const rg = new THREE.Mesh(new THREE.RingGeometry(R * 1.45, R * 2.05, 120, 1), new THREE.MeshPhongMaterial({ color: ring, emissive: ring, emissiveIntensity: 0.35, side: THREE.DoubleSide, transparent: true, opacity: 0.8 }));
          rg.rotation.set(1.25, 0.3, 0); p.add(rg);
        }
        p.position.set(x, y, z); g.add(p);
      }
      const islands = [];
      for (const [x, y, z, R] of [[-13, -5.5, -302, 7], [14, 3.5, -314, 5.5], [-9, 12, -340, 8]]) {
        const isle = sculpt();
        isle.add(lathe([[0.01, 0.9], [R * 0.5, 0.75], [R * 0.9, 0.25], [R, 0]], 64), 0x4a8a3a);
        isle.add(lathe([[R, 0], [R * 0.92, -0.7], [R * 0.6, -1.7], [R * 0.2, -2.6], [0.01, -2.8]], 64), 0x3458b8);
        for (let k = 0; k < 16; k++) {
          const a = r() * 6.283, q = Math.sqrt(r()) * R * 0.78, h = 0.8 + r() * 1.7, c = [0xff8ab0, 0xc8a0f0, 0xff7a4a, 0xfff0f0][k % 4];
          const px = Math.cos(a) * q, pz = Math.sin(a) * q;
          isle.drum(c, px, 0.3, pz, 0.24, 0.2, h, 20).add(new THREE.SphereGeometry(0.36, 20, 14), 0xffffff, px, 0.3 + h, pz).drum(c, px, 0.5 + h, pz, 0.12, 0.01, 0.8, 14);
        }
        const m = isle.mesh({ shininess: 50, specular: 0x444444, side: THREE.DoubleSide });
        m.position.set(x, y, z); g.add(m); islands.push({ m, y, ph: r() * 6 });
      }
      const sky = [], sg = new THREE.BufferGeometry();
      for (let i = 0; i < 420; i++) { const a = r() * 6.283, q = 10 + r() * 60; sky.push(Math.cos(a) * q, 3 + Math.sin(a) * q, -FACE - 12 - r() * 150); }
      sg.setAttribute('position', new THREE.Float32BufferAttribute(sky, 3));
      const starMat = new THREE.PointsMaterial({ map: sparkle, color: 0xcfdcff, size: 3.4, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
      g.add(new THREE.Points(sg, starMat));

      // ---- soap bubbles and loose petals on the air
      const bubbleMat = new THREE.ShaderMaterial({
        uniforms: { t: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        vertexShader: `varying vec3 n, e; varying vec3 w; void main(){ vec4 m = modelViewMatrix * instanceMatrix * vec4(position,1.0);
          n = normalize(mat3(modelViewMatrix) * mat3(instanceMatrix) * normal); e = normalize(-m.xyz); w = position; gl_Position = projectionMatrix * m; }`,
        fragmentShader: `uniform float t; varying vec3 n, e, w; void main(){ vec3 N = normalize(n), V = normalize(e); float f = pow(clamp(1.0 - abs(dot(N,V)), 0.0, 1.0), 2.4);
          vec3 c = 0.55 + 0.45*cos(6.283*(vec3(0.0,0.33,0.67) + f*1.4 + w.y*0.5 + t*0.05));
          float hi = pow(clamp(dot(N, normalize(vec3(-0.5,0.7,0.5))),0.0,1.0), 60.0);
          gl_FragColor = vec4(c*f*0.9 + hi*0.8, 1.0); }`,
      });
      const BN = 46, bubbles = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 28, 20), bubbleMat, BN), bs = [];
      const PN = 190, drift = new THREE.InstancedMesh(petal, new THREE.MeshPhongMaterial({ color: 0xff9ac4, emissive: 0x5a1a38, side: THREE.DoubleSide }), PN), ds = [];
      for (let i = 0; i < BN; i++) bs.push([(r() < 0.5 ? -1 : 1) * (2.6 + r() * 8), r() * 14, -r() * FACE, 0.18 + r() * r() * 1.1, r() * 6]);
      for (let i = 0; i < PN; i++) ds.push([(r() - 0.5) * 24, r() * 15, -r() * FACE, 0.3 + r() * 0.4, r() * 6]);
      bubbles.frustumCulled = drift.frustumCulled = false;
      g.add(bubbles, drift);

      return {
        group: g,
        update(t) {
          pool.material.uniforms.t.value = t;
          bubbleMat.uniforms.t.value = t;
          for (const w of walkers) { w.f.position.y = w.y + Math.abs(Math.sin(t * 0.9 + w.ph)) * 0.09; w.f.rotation.z = Math.sin(t * 0.9 + w.ph) * 0.025; w.f.rotation.y = w.ry + Math.sin(t * 0.3 + w.ph) * 0.12; }
          for (const f of floaters) { f.f.position.y = f.y + Math.sin(t * 0.5 + f.ph) * 0.55; f.f.rotation.y = f.ry + Math.sin(t * 0.35 + f.ph) * (f.sway ? 0.3 : 0.1); if (f.sway) f.f.rotation.z = Math.sin(t * 0.6 + f.ph) * 0.07; }
          dishStars.forEach((m, i) => { m.size = 1.1 + 0.3 * Math.sin(t * 2.3 + i * 2); });
          starMat.size = 3.4 + 0.7 * Math.sin(t * 1.7);
          const blaze = 0.6 + 0.4 * Math.sin(t * 0.8);
          eyeGlow.forEach((e, i) => { if (i % 2) e.scale.setScalar(9 + blaze * 11); else e.material.opacity = 0.2 + blaze * 0.35; });
          spin.forEach((b, i) => { b.rotation.y = t * (0.08 + i * 0.02); });
          for (const i of islands) { i.m.position.y = i.y + Math.sin(t * 0.4 + i.ph) * 0.6; i.m.rotation.y = t * 0.06; }
          bs.forEach(([x, y, z, s, ph], i) => {
            dummy.position.set(x + Math.sin(t * 0.4 + ph) * 0.8, -1.6 + ((y + t * 0.35) % 15), z + Math.cos(t * 0.3 + ph));
            dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(s * (1 + 0.03 * Math.sin(t * 3 + ph)));
            dummy.updateMatrix(); bubbles.setMatrixAt(i, dummy.matrix);
          });
          ds.forEach(([x, y, z, s, ph], i) => {
            const fall = (y + 60 - (t * 0.55) % 15) % 15;
            dummy.position.set(x + Math.sin(t * 0.7 + ph) * 1.2, -1.9 + fall, z + Math.sin(t * 0.5 + ph * 2));
            dummy.rotation.set(t * 0.9 + ph, t * 0.6 + ph, ph); dummy.scale.setScalar(s);
            dummy.updateMatrix(); drift.setMatrixAt(i, dummy.matrix);
          });
          bubbles.instanceMatrix.needsUpdate = drift.instanceMatrix.needsUpdate = true;
        },
      };
    },
  };
}
