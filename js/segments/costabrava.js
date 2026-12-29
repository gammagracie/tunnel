// Costa Brava — a spur artery. A bright morning run north along the shoreline,
// sea on the right, land on the left: Cap Roig, Calella de Palafrugell, Begur,
// the Medes Islands, Empúries, Cadaqués, over the bare rock of Cap de Creus,
// under Sant Pere de Rodes and into the hill at Portbou, by the French border.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { glowSprite, railBeam, rockPortal, rockGeometry, openSea, terrain, fbm, smoothstep, scatter, rng } from '../lib/helpers.js';
import { sculpt, gable, lathe, flock } from '../lib/kit.js';

const SEA = -15;
// the coast as you ride it: [distance, shoreline x, cliff height, hills behind]
const COAST = [
  [-160, -24, 14, 40], [0, -20, 14, 34], [58, -17, 15, 26], [108, -21, 11, 24], [150, -40, 1.6, 26], [196, -20, 12, 34],
  [245, -17, 21, 74], [296, -18, 17, 60], [338, -26, 6, 14], [380, -44, 1.6, 12], [424, -30, 7, 34], [474, -43, 2, 54],
  [514, -36, 3, 50], [546, -14, 9, 46], [586, 50, 7.5, 30], [624, -13, 12, 60], [684, -19, 15, 130], [734, -36, 2.4, 60],
  [790, -20, 15, 70], [1000, -24, 15, 70],
];
function coastAt(z) {
  const d = -z;
  let i = 0;
  while (i < COAST.length - 2 && d > COAST[i + 1][0]) i++;
  const a = COAST[i], b = COAST[i + 1], f = smoothstep(a[0], b[0], d);
  return [1, 2, 3].map((k) => a[k] + (b[k] - a[k]) * f);
}
function heightAt(x, z) {
  const [line, cliff, hill] = coastAt(z);
  const jag = (fbm(x * 0.03 + 20, z * 0.07 + 90, 4) - 0.5) * (6 + cliff * 1.1);
  const d = line - x + jag;                                 // metres inland
  if (d < 0) return SEA - Math.min(34, 0.2 - d * 0.42);
  const n = fbm(x * 0.02 + 7, z * 0.02 + 70, 5), rough = fbm(x * 0.13 + 4, z * 0.13 + 60, 3) - 0.5;
  let h = SEA + d * 0.05 + cliff * smoothstep(0, 3 + cliff * 0.55, d) * (0.7 + n * 0.6) + rough * Math.min(cliff, 9) * 0.6 * smoothstep(0, 6, d);
  h += hill * smoothstep(14, 230, d) * (0.35 + n * 1.3);
  return Math.abs(x) < 15 ? Math.min(h, -5.5 + Math.max(0, Math.abs(x) - 9) * 1.2) : h;    // room for the line
}

export default function costabrava({ length = 780, seed = 63 } = {}) {
  return {
    id: `costabrava-${seed}`,
    name: 'Costa Brava',
    length,
    places: [
      { at: 26, name: 'Cap Roig' }, { at: 108, name: 'Calella de Palafrugell' }, { at: 200, name: 'Begur' },
      { at: 262, name: 'Illes Medes' }, { at: 340, name: 'Empúries' }, { at: 415, name: 'Cadaqués' },
      { at: 540, name: 'Cap de Creus' }, { at: 632, name: 'Sant Pere de Rodes' }, { at: 700, name: 'Portbou' },
    ],
    env: {
      fog: 0xc8d4dc, density: 0.0019,
      skyTop: 0x1c62b8, skyBot: 0xf4d0ac,
      sun: 1.0, sunSide: 'right', clouds: 0.55, lamp: 0, ambient: 0.85, ambientColor: 0xe8f0ff,
    },
    audio: { drone: 0.08, pad: 0.36, bells: 0.22, chant: 0.0, wind: 0.5, bright: 1.0, melody: 0.35 },

    build(ctx) {
      const g = new THREE.Group(), r = rng(seed * 311), dummy = new THREE.Object3D(), tint = new THREE.Color();
      g.add(railBeam({ length, color: 0xdfe4e8, light: 0xfff0d0 }));

      // ---- land and sea
      const ochre = new THREE.Color(0xb98a5c), pale = new THREE.Color(0xd8bc94), rust = new THREE.Color(0x8a5c40);
      const scrub = new THREE.Color(0x5a6a34), pine = new THREE.Color(0x2e4a26), sand = new THREE.Color(0xe8cfa0), schist = new THREE.Color(0x6e6660);
      g.add(terrain({
        width: 1500, near: 120, far: -length - 160, nx: 210, nz: 380, height: heightAt,
        paint(x, z, h, c) {
          const [, cliff] = coastAt(z), n = fbm(x * 0.09 + 3, z * 0.09 + 50, 3), up = h - SEA;
          const strata = 0.5 + 0.5 * Math.sin(h * 1.1 + n * 7);
          const cape = smoothstep(536, 566, -z) * (1 - smoothstep(620, 650, -z));
          c.copy(rust).lerp(ochre, strata).lerp(pale, n * n * 1.1).lerp(schist, cape * 0.75);
          const green = smoothstep(cliff * 0.55 + 1, cliff * 0.95 + 4, up + n * 5) * (1 - cape * 0.8);
          c.lerp(tint.copy(scrub).lerp(pine, smoothstep(0.35, 0.65, fbm(x * 0.04 + 9, z * 0.04 + 9, 3))), green);
          if (cliff < 6) c.lerp(sand, (1 - smoothstep(2.2, 4.4, up)) * (1 - smoothstep(3, 6, cliff)));
          c.multiplyScalar(0.78 + n * 0.5);
          if (up < 0) c.lerp(sand, 0.4);
        },
      }));
      const sea = openSea({
        x0: -78, x1: 1340, near: 340, far: -length - 380, level: SEA, groundAt: heightAt, sunSide: 'right',
        fog: ctx.scene.fog, fogDensity: 0.0019, deep: 0x06355c, shallow: 0x35c4b4, sky: 0x9cc4dc,
      });
      g.add(sea);

      const s = sculpt(), lit = sculpt();
      const white = 0xf6f1e6, tile = 0xc46a42, blue = 0x2a6ab0;

      // slim pylons wading in the shallows
      const towers = [];
      for (let z = -28; z > -length + 20; z -= 62) {
        const x = 5.6, base = Math.min(SEA, heightAt(x, z)) - 1;
        s.drum(0xe8ecee, x, base, z, 0.62, 0.34, 7.2 - base, 16).add(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(new THREE.Vector3(x, 6, z), new THREE.Vector3(x - 0.4, 8, z), new THREE.Vector3(0, 6.9, z)), 16, 0.24, 10), 0xe8ecee);
        s.drum(0xe8ecee, 0, 6.2, z, 0.12, 0.12, 0.8, 8);
        towers.push([x, z]);
      }

      // ---- a village house: whitewash, terracotta, coloured shutters, facing the sea
      const taken = [];
      const house = (x, z, w, h, d, ry = 0) => {
        const y = Math.min(heightAt(x + w / 2, z - d / 2), heightAt(x + w / 2, z + d / 2), heightAt(x, z));
        const C = Math.cos(ry), S = Math.sin(ry), at = (lx, lz) => [x + lx * C + lz * S, z - lx * S + lz * C];
        const wash = [white, 0xfaf6ee, 0xf4e6d0, 0xefdcc4][Math.min(3, Math.floor(r() * 5.5) % 4)], shut = [blue, 0x3a8a8a, 0x4a7a4a, blue, 0x8a4a34][Math.floor(r() * 5)];
        s.box(wash, x, y - 5, z, w, h + 5, d, ry);
        if (r() < 0.72) s.add(gable(d + 0.7, 1.1 + r() * 0.5, w + 0.7), tile, x, y + h, z, ry + Math.PI / 2);
        else { s.box(wash, x, y + h, z, w, 0.7, d, ry).box(0xb8674a, x, y + h + 0.1, z, w - 0.5, 0.3, d - 0.5, ry); }
        const nz = Math.max(1, Math.round(d / 2.1)), nf = Math.max(1, Math.round(h / 2.8));
        for (let f = 0; f < nf; f++) for (let k = 0; k < nz; k++) {
          const lz = (k - (nz - 1) / 2) * 2.1, door = f === 0 && k === 0;
          const [wx, wz] = at(w / 2 + 0.02, lz), wy = y + (door ? 0 : 0.95 + f * 2.8);
          s.box(door ? shut : 0x2a3a48, wx, wy, wz, 0.14, door ? 2.1 : 1.35, 0.85, ry);
          if (!door) for (const e of [-0.62, 0.62]) { const [a, b] = at(w / 2 + 0.05, lz + e); s.box(shut, a, wy - 0.05, b, 0.12, 1.45, 0.36, ry); }
        }
        // the gable ends you see on the way in
        for (let f = 0; f < nf; f++) { const [a, b] = at(w * 0.15, d / 2 + 0.02); s.box(0x2a3a48, a, y + 0.95 + f * 2.8, b, 0.85, 1.3, 0.14, ry); }
        taken.push([x, z, Math.max(w, d) * 0.62]);
      };
      const village = (z0, z1, tries, reach, hMax) => {
        for (let i = 0; i < tries; i++) {
          const z = z0 + (z1 - z0) * r(), line = coastAt(z)[0], x = line - 9 - Math.pow(r(), 1.3) * reach;
          const d = 5 + r() * 4, w = 5 + r() * 3;
          if (taken.some(([a, b, q]) => Math.hypot(a - x, b - z) < q + Math.max(w, d) * 0.6)) continue;
          if (heightAt(x, z) < SEA + 0.5) continue;
          house(x, z, w, 3.2 + Math.floor(r() * hMax) * 2.8, d, (r() - 0.5) * 0.35);
        }
      };

      // ---- Cap Roig: the castle on its point, gardens stepping to the sea
      {
        const x = -44, z = -66, y = heightAt(x, z) - 1, st = 0xb89468;
        s.box(st, x, y - 4, z, 15, 14, 12);
        const merlons = (cx, cy, cz, w, d) => { for (let a = -w / 2 + 0.4; a <= w / 2; a += 1.5) for (const e of [-1, 1]) s.box(st, cx + a, cy, cz + e * d / 2, 0.8, 0.9, 0.6); for (let a = -d / 2 + 0.4; a <= d / 2; a += 1.5) for (const e of [-1, 1]) s.box(st, cx + e * w / 2, cy, cz + a, 0.6, 0.9, 0.8); };
        merlons(x, y + 10, z, 15, 12);
        s.box(0xc4a074, x + 5, y - 4, z + 5, 6, 21, 6); merlons(x + 5, y + 17, z + 5, 6, 6);
        s.drum(0xc4a074, x + 7, y - 4, z - 6, 3.1, 2.9, 18, 32).add(new THREE.ConeGeometry(3.4, 4, 32), tile, x + 7, y + 16, z - 6);
        for (const [ox, oy, oz] of [[7.56, 2, -2], [7.56, 2, 1], [7.56, 6, -2], [7.56, 6, 1], [8.06, 5, 5], [8.06, 10, 5]]) s.box(0x2a2620, x + ox, y + oy, z + oz, 0.14, 2, 1.1).add(new THREE.CylinderGeometry(0.55, 0.55, 0.14, 16).rotateZ(Math.PI / 2), 0x2a2620, x + ox, y + oy + 2, z + oz);
      }
      const blooms = [];
      for (let i = 0; i < 900; i++) {
        const z = -46 - r() * 50, x = coastAt(z)[0] - 8 - r() * 24;
        blooms.push([x, heightAt(x, z) + 0.45, z, [0xd8408a, 0xf0a0c0, 0x9a5ac8, 0xf6d040, 0xffffff][i % 5]]);
      }

      // ---- Calella: the white arcades on the sand, boats pulled up in front
      {
        const z = -152, x = coastAt(z)[0] - 11, y = heightAt(x + 1, z) + 0.3, n = 9, f = new THREE.Shape();
        f.moveTo(0, 0); f.lineTo(0, 4.6); f.lineTo(n * 3.6, 4.6); f.lineTo(n * 3.6, 0);
        for (let k = n - 1; k >= 0; k--) { const c = k * 3.6 + 1.8; f.lineTo(c + 1.35, 0); f.lineTo(c + 1.35, 2.2); f.absarc(c, 2.2, 1.35, 0, Math.PI, false); f.lineTo(c - 1.35, 0); }
        s.add(new THREE.ExtrudeGeometry(f, { depth: 0.8, bevelEnabled: false, curveSegments: 14 }), white, x, y, z + n * 1.8, Math.PI / 2);
        s.box(0xe8dcc8, x - 2.2, y + 4.6, z, 6.4, 0.4, n * 3.6 + 0.6).box(0xc8b8a0, x - 4.6, y, z, 0.6, 4.6, n * 3.6);
        for (let k = 0; k < 5; k++) { const zz = z - 13 + k * 6.4; s.box([white, 0xf4e2c8, 0xf8f4ea][k % 3], x - 5.5, y, zz, 6.5, 9 + (k % 3) * 2, 6.3).add(gable(6.9, 1.3, 7), tile, x - 5.5, y + 9 + (k % 3) * 2, zz, Math.PI / 2); for (const o of [-1.6, 1.6]) for (const h of [5.6, 8]) if (h < 8 || k % 3) s.box(blue, x - 2.2, y + h, zz + o, 0.16, 1.5, 0.95); taken.push([x - 5, zz, 5]); }
      }
      village(-122, -186, 260, 60, 3);
      const beached = [];
      for (let k = 0; k < 8; k++) { const z = -134 - k * 5; const x = coastAt(z)[0] - 4.5; beached.push([x, heightAt(x, z) + 0.45, z, 1.2 + r() * 0.6, k]); }

      // ---- Begur: castle ruins on the summit, village spilling below
      {
        const x = -112, z = -246, y = heightAt(x, z) - 2, st = 0xc0a47c;
        s.drum(0x9a8462, x, y - 14, z, 15, 9, 15, 10);
        for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2; if (k % 5 === 4) continue; s.box(st, x + Math.cos(a) * 8, y, z + Math.sin(a) * 8, 1.4, 6 + (k % 3) * 1.5, 4.3, -a); for (const e of [-1.3, 0, 1.3]) s.box(st, x + Math.cos(a) * 8 - Math.sin(a) * e, y + 6 + (k % 3) * 1.5, z + Math.sin(a) * 8 + Math.cos(a) * e, 1.2, 0.9, 0.8, -a); }
        s.box(st, x, y, z, 5, 11, 5); s.drum(0xdddddd, x, y + 11, z, 0.09, 0.06, 6, 6);
        for (let k = 0; k < 9; k++) s.box(k % 2 ? 0xd02020 : 0xf6c820, x, y + 14.6 + k * 0.24, z - 1.6, 0.06, 0.25, 3);     // senyera
      }
      for (let i = 0; i < 110; i++) { const z = -222 - r() * 52, x = -72 - r() * 34; if (!taken.some(([a, b, q]) => Math.hypot(a - x, b - z) < q + 5)) house(x, z, 6 + r() * 2, 3.4 + Math.floor(r() * 3) * 2.8, 6 + r() * 3, (r() - 0.5) * 0.4); }

      // ---- Illes Medes, and smaller stacks all along the coast
      const rocks = [];
      const rock = (x, z, w, h, d, k, col = 0xb09a80) => {
        const q = rockGeometry(1, k, 5, 0.55); q.scale(w, h, d);
        rocks.push([q, col, x, SEA - h * 0.12, z]);
      };
      for (const [x, z, w, h, d] of [[118, -312, 26, 21, 18], [92, -338, 13, 13, 9], [148, -330, 14, 17, 12], [84, -298, 5, 9, 5], [104, -352, 5, 12, 5], [172, -304, 8, 8, 9]]) rock(x, z, w, h, d, rocks.length + 1);
      { const y = SEA + 21; s.box(white, 116, y, -312, 6, 3, 4).drum(white, 118, y, -312, 1.3, 1, 6.5, 20).drum(0x9aa4aa, 118, y + 6.5, -312, 1.3, 1.2, 0.3, 20).drum(0x334455, 118, y + 6.8, -312, 0.7, 0.7, 1.3, 14); }
      for (let i = 0; i < 46; i++) {
        const z = -r() * length, [line, cliff] = coastAt(z);
        if (cliff < 6 && r() < 0.7) continue;
        const x = line + 2 + r() * 14, q = 0.8 + r() * r() * 4.2;
        if (Math.abs(x) < q * 1.7 + 4) { if (q > 2.6) continue; }
        rock(x, z, q * 1.4, q, q * 1.2, i + 20, -z > 540 && -z < 630 ? 0x7a726a : 0xa8825e);
      }
      const rs = sculpt(); for (const [q, col, x, y, z] of rocks) rs.add(q, col, x, y, z);
      g.add(rs.mesh({ shininess: 6 }));

      // ---- Empúries: Greek columns, broken walls and mosaic floors by the beach
      {
        const mar = 0xe8dcc4;
        for (let k = 0; k < 11; k++) {
          const z = -360 - k * 4.4, x = -62, y = heightAt(x, z) - 0.4, h = [6, 6, 6, 3.4, 6, 2, 6, 6, 4.6, 6, 1.4][k];
          s.box(0xcdbd9e, x, y, z, 1.9, 0.6, 1.9).drum(mar, x, y + 0.6, z, 0.66, 0.56, h, 20);
          if (h > 5) s.add(lathe([[0.56, 0], [0.62, 0.2], [0.95, 0.5], [0.95, 0.62]], 20), mar, x, y + 0.6 + h, z).box(mar, x, y + 1.2 + h, z, 1.9, 0.4, 1.9);
          if (k < 2 || k === 6) s.box(mar, x, y + 1.6 + h, z - 2.2, 1.5, 0.9, 6);
        }
        for (let k = 0; k < 26; k++) { const z = -352 - r() * 56, x = -56 - r() * 34, turn = r() < 0.5 ? 0 : Math.PI / 2; s.box(0xc8b490, x, heightAt(x, z) - 1.5, z, 5 + r() * 6, 2.2 + r() * 1.6, 0.8, turn); }
        const f = -72; s.box(0xd8ccb0, f, heightAt(f, -382) - 0.7, -382, 9, 1, 9);
        for (let a = -4; a < 4; a++) for (let b = -4; b < 4; b++) if ((a + b) & 1) s.box(0x5a4a44, f + a + 0.5, heightAt(f, -382) + 0.3, -382 + b + 0.5, 1, 0.05, 1);
      }

      // ---- Cadaqués: a white town folded round its bay, church on top
      {
        const z = -484, x = -82, y = heightAt(x, z) + 3;
        s.box(0xc8b89c, x, y - 12, z, 20, 12, 26);
        s.box(white, x, y, z, 11, 11, 20).add(gable(11.8, 3, 20.6), tile, x, y + 11, z).box(white, x + 6.5, y, z, 4, 6, 18);
        s.box(white, x + 1, y, z - 12, 6, 17, 6).box(0xe8e0d0, x + 1, y + 17, z - 12, 6.6, 0.5, 6.6).drum(white, x + 1, y + 17.5, z - 12, 2.8, 2.7, 4, 8).add(lathe([[2.9, 0], [2.5, 1.2], [1.4, 2.3], [0.1, 2.9]], 24), 0xd89a6a, x + 1, y + 21.5, z - 12);
        for (const [ox, oz] of [[3.03, 0], [0, 3.03], [-3.03, 0]]) s.box(0x3a4450, x + 1 + ox, y + 12, z - 12 + oz, ox ? 0.12 : 1.3, 3, ox ? 1.3 : 0.12);
        s.add(new THREE.CylinderGeometry(1.3, 1.3, 0.2, 28).rotateX(Math.PI / 2), 0x3a4450, x, y + 9, z + 10.05);
        for (const o of [-6, 0, 6]) s.box(0x3a4450, x + 8.55, y + 2, z + o, 0.12, 2.4, 1);
        taken.push([x, z, 14]);
      }
      village(-436, -532, 900, 78, 3);
      for (let z = -438; z > -530; z -= 7) { const x = coastAt(z)[0] - 5.6; s.box(0x8a8078, x, SEA - 1, z, 3, 3, 7.2).box(0xd8d0c0, x + 1.3, SEA + 2, z, 0.4, 0.5, 7.2); }

      // ---- Cap de Creus: wind-carved rock and the lighthouse above the sea
      let beamPivot = null;
      {
        const x = 27, z = -590, y = heightAt(x, z) + 0.5;
        s.box(0xc8b894, x, y - 6, z, 13, 7, 10).box(0xf2ead8, x, y + 1, z, 11, 5.2, 8).box(0xc8a070, x, y + 6.2, z, 11.6, 0.5, 8.6);
        for (const o of [-3.2, 0, 3.2]) s.box(0x3a4a5a, x + o, y + 2.3, z + 4.03, 1.2, 2, 0.12).box(0x3a4a5a, x - 5.53, y + 2.3, z + o * 0.8, 0.12, 2, 1.1);
        s.drum(0xf6f0e2, x, y + 6, z, 2, 1.6, 8, 32).drum(0xc8a070, x, y + 14, z, 2.3, 2.3, 0.4, 32);
        for (let k = 0; k < 14; k++) { const a = k / 14 * Math.PI * 2; s.box(0x3a4450, x + Math.cos(a) * 2.15, y + 14.4, z + Math.sin(a) * 2.15, 0.08, 1, 0.08); }
        lit.drum(0xfff0c0, x, y + 14.5, z, 1.05, 1.05, 1.9, 24); s.add(lathe([[1.4, 0], [1.1, 0.7], [0.3, 1.2], [0.08, 2]], 24), 0x4a5a62, x, y + 16.4, z);
        beamPivot = glowSprite(0xfff0c0, 9, 0.6); beamPivot.position.set(x, y + 15.4, z); g.add(beamPivot);
        for (let k = 0; k < 24; k++) { const q = 1 + r() * 2.6, zz = -566 - r() * 46, side = r() < 0.5 ? -1 : 1, xx = side * (9 + q + r() * 20); const m = rockGeometry(q, k + 80, 4, 0.75); m.scale(1.3, 0.8 + r() * 0.6, 1); s.add(m, 0x857a6e, xx, heightAt(xx, zz), zz, r() * 6); }
      }

      // ---- Sant Pere de Rodes, high on the mountain
      {
        const x = -124, z = -690, y = heightAt(x, z) + 2, st = 0xd0b48c;
        s.box(0xb89c78, x, y - 16, z, 30, 16, 40).box(st, x, y, z, 14, 10, 28).add(gable(15, 3.6, 28.6), 0xa88464, x, y + 10, z).box(st, x + 9, y - 2, z + 8, 9, 9, 16).add(gable(9.6, 2.4, 16.4), 0xa88464, x + 9, y + 7, z + 8);
        for (const [ox, oz, h] of [[7, -10, 25], [-2, -18, 21]]) { s.box(st, x + ox, y - 2, z + oz, 6, h, 6).box(0xe0c8a0, x + ox, y + h - 2, z + oz, 6.6, 0.6, 6.6); for (const f of [8, 13, 18]) for (const e of [-1.3, 1.3]) if (f < h - 3) s.box(0x33291f, x + ox + 3.03, y + f, z + oz + e, 0.12, 2.6, 1).box(0x33291f, x + ox + e, y + f, z + oz + 3.03, 1, 2.6, 0.12); }
      }

      // ---- Portbou: the great iron station vault, last stop before France
      {
        const z = -738, x = -72, y = heightAt(-60, z) + 2, R = 11, L = 44;
        s.box(0xc8b89c, x, y - 6, z, 30, 6, L + 8);
        const ribs = [];
        for (let k = 0; k <= 8; k++) ribs.push(new THREE.TorusGeometry(R, 0.28, 8, 40, Math.PI).translate(0, 0, -L / 2 + k * L / 8));
        s.add(mergeGeometries(ribs), 0x5a6a74, x, y + 3, z);
        for (let k = 1; k < 9; k++) { const a = k / 9 * Math.PI; s.box(0x5a6a74, x + Math.cos(a) * R, y + 2.9 + Math.sin(a) * R, z, 0.2, 0.2, L); }
        s.box(0xe0d0b0, x + R, y, z, 1, 3.4, L).box(0xe0d0b0, x - R, y, z, 1, 3.4, L);
        const glass = new THREE.Mesh(new THREE.CylinderGeometry(R - 0.1, R - 0.1, L, 48, 1, true, 0, Math.PI).rotateX(Math.PI / 2).rotateZ(Math.PI / 2),
          new THREE.MeshPhongMaterial({ color: 0x86a8b8, specular: 0x222a30, shininess: 40, transparent: true, opacity: 0.4, side: THREE.DoubleSide, depthWrite: false }));
        glass.position.set(x, y + 3, z); g.add(glass);
        taken.push([x, z, 24], [x, z - 14, 16], [x, z + 14, 16]);
      }
      village(-712, -766, 240, 66, 3);

      // ---- umbrella pines, cypresses and garden colour
      const crownAt = (detail) => mergeGeometries([[0, 0, 0, 2.6], [1.9, -0.25, 0.7, 1.7], [-1.7, -0.2, -0.9, 1.8], [0.4, -0.3, -1.9, 1.6], [-0.7, -0.25, 1.8, 1.6]].map(([x, y, z, q], i) => rockGeometry(q, i + 4, detail, 0.6).scale(1, 0.42, 1).translate(x, y + 6, z)));
      const boleAt = (n, sides) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0, -1.5, 0], [0.35, 1.6, 0.1], [0.1, 3.8, 0.2], [0, 5.9, 0]].map((p) => new THREE.Vector3(...p))), n, 0.24, sides);
      const spots = [];
      for (let i = 0; i < 9000 && spots.length < 900; i++) {
        const z = 40 - r() * (length + 120), [line, cliff] = coastAt(z), x = line - 4 - Math.pow(r(), 1.6) * 200;
        if (-z > 540 && -z < 628) continue;                                        // the cape is bare
        if (cliff < 3 && x > line - 14) continue;
        if (fbm(x * 0.04 + 9, z * 0.04 + 9, 3) < 0.42 || taken.some(([a, b, q]) => Math.hypot(a - x, b - z) < q + 2.5) || Math.abs(x) < 15) continue;
        if (Math.hypot(x + 44, z + 66) < 15 || (z < -350 && z > -408 && x > -92)) continue;
        spots.push([x, heightAt(x, z) - 0.2, z, 0.65 + r() * 0.75]);
      }
      const pines = spots.map(([x, y, z, q]) => {
        dummy.position.set(x, y, z); dummy.rotation.set((r() - 0.5) * 0.16, r() * 6, (r() - 0.5) * 0.16); dummy.scale.set(q, q * (0.8 + r() * 0.4), q); dummy.updateMatrix();
        return { matrix: dummy.matrix.clone(), color: new THREE.Color().setHSL(0.24 + r() * 0.07, 0.45, 0.14 + r() * 0.09) };
      });
      const petals = blooms.map(([x, y, z, c]) => { dummy.position.set(x, y, z); dummy.rotation.set(0, r() * 6, 0); dummy.scale.setScalar(0.7 + r() * 1.1); dummy.updateMatrix(); return { matrix: dummy.matrix.clone(), color: new THREE.Color(c) }; });
      const leafy = new THREE.MeshLambertMaterial({ color: 0xffffff });
      g.add(
        scatter({ levels: [[0, crownAt(3)], [75, crownAt(2)], [130, crownAt(1)], [260, crownAt(0)]], material: leafy, items: pines }),
        scatter({ levels: [[0, boleAt(12, 8)], [90, boleAt(4, 4)]], material: new THREE.MeshLambertMaterial({ color: 0x6a4630 }), items: pines.map(({ matrix }) => ({ matrix })) }),
        scatter({ levels: [[0, rockGeometry(0.27, 3, 2, 0.6)], [40, rockGeometry(0.27, 3, 0, 0.6)]], material: leafy, items: petals, cell: 25 }),
      );
      const cyp = lathe([[0.1, 0], [0.8, 0.8], [0.95, 2.4], [0.7, 5], [0.25, 7.4], [0.01, 8.4]], 18);
      for (let k = 0; k < 14; k++) { const z = -44 - k * 4, x = coastAt(z)[0] - 16 - (k % 2) * 14; if (Math.hypot(x + 44, z + 66) > 13) s.add(cyp, 0x24401e, x, heightAt(x, z) - 0.3, z); }

      g.add(s.mesh(), lit.mesh({}, true));

      // ---- boats: llaguts with lateen sails, moored skiffs, a line of buoys
      const hull = (len, beam) => {
        const pos = [], idx = [], N = 26, K = 12;
        for (let i = 0; i <= N; i++) for (let k = 0; k <= K; k++) {
          const u = i / N * 2 - 1, wd = beam * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(u), 2.6)), 0.7), a = k / K * Math.PI;
          pos.push(Math.cos(a) * wd, (0.7 + u * u * 0.45) * (1 - Math.sin(a)) - Math.sin(a) * 0.45, u * len);
          if (i < N && k < K) { const p = i * (K + 1) + k; idx.push(p, p + 1, p + K + 1, p + 1, p + K + 2, p + K + 1); }
        }
        const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); q.setIndex(idx); q.computeVertexNormals(); return q;
      };
      const hg = hull(3.4, 1.15), boats = [];
      const boat = (x, y, z, size, k, sail, ry) => {
        const b = new THREE.Group(), q = sculpt(), col = [white, 0x2a6ab0, white, 0xc83a2a, 0x3a9a9a][k % 5];
        q.add(hg, col).box(0xb08a5a, 0, 0.25, 0.4, 1.9, 0.1, 0.4).box(0xb08a5a, 0, 0.25, -1, 1.8, 0.1, 0.4).box(0xb08a5a, 0, 0, 0, 1.2, 0.06, 5);
        if (sail) q.drum(0xa07848, 0, 0, 0.5, 0.09, 0.06, 5.4, 8).strut(0xa07848, [0, 1.6, 3], [0, 8.4, -2.6], 0.06);
        b.add(q.mesh({ side: THREE.DoubleSide, shininess: 40 }));
        if (sail) {
          const sg = new THREE.BufferGeometry(), p = [], ix = [], N = 14;       // a sail with wind in it
          for (let i = 0; i <= N; i++) for (let j = 0; j <= N - i; j++) { const u = i / N, v = j / N, w = 1 - u - v; p.push(Math.sin(Math.PI * Math.min(u + 0.15, 1)) * Math.min(v, w) * 2.4, w * 1.5 + v * 8.3 + u * 1.3, w * 3 + v * -2.6 + u * -3.2); }
          let row = 0; for (let i = 0; i < N; i++) { const n = N - i + 1; for (let j = 0; j < n - 1; j++) { ix.push(row + j, row + j + 1, row + n + j); if (j < n - 2) ix.push(row + j + 1, row + n + j + 1, row + n + j); } row += n; }
          sg.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); sg.setIndex(ix); sg.computeVertexNormals();
          b.add(new THREE.Mesh(sg, new THREE.MeshLambertMaterial({ color: 0xfaf4e6, emissive: 0x4a4438, side: THREE.DoubleSide })));
        }
        b.position.set(x, y, z); b.rotation.y = ry; b.scale.setScalar(size); g.add(b);
        return b;
      };
      for (const [x, y, z, size, k] of beached) boat(x, y, z, size, k, false, Math.PI / 2 + (r() - 0.5) * 0.3);
      for (let i = 0; i < 40; i++) {
        const inBay = i < 28, z = inBay ? (i % 7 < 2 ? -132 - r() * 40 : -446 - r() * 80) : -r() * length;
        const x = inBay ? coastAt(z)[0] + 9 + r() * 34 : 34 + r() * 110;
        if (Math.abs(x) < 5 || towers.some(([a, b]) => Math.hypot(a - x, b - z) < 6) || heightAt(x, z) > SEA - 1.5) continue;
        boats.push({ b: boat(x, SEA, z, inBay ? 0.9 + r() * 0.5 : 1.5 + r() * 0.8, i, !inBay || i % 4 === 0, r() * 6.28), ph: r() * 6, z, sail: !inBay });
      }
      const buoys = sculpt();
      for (const [z0, z1] of [[-130, -178], [-440, -528]]) for (let z = z0; z > z1; z -= 5) buoys.add(new THREE.SphereGeometry(0.34, 14, 10), (z / 5) % 2 ? 0xff6a20 : 0xf6f6f0, coastAt(z)[0] + 24, SEA + 0.12, z);
      g.add(buoys.mesh());

      const gulls = flock(16, () => [6 + r() * 26, -4 + r() * 14, -r() * length, 8 + r() * 10], r);
      g.add(gulls.group);

      // the line begins and ends inside the hills
      const p0 = rockPortal({ color: 0xd8b088, moss: 0x4a5e30, face: -1, seed: 5 }), p1 = rockPortal({ color: 0xd8b088, moss: 0x4a5e30, face: 1, seed: 9 });
      p0.position.z = -1; p1.position.z = -length + 1;
      g.add(p0, p1);

      return {
        group: g,
        update(t) {
          sea.material.uniforms.t.value = t;
          gulls.update(t);
          for (const { b, ph, z, sail } of boats) {
            b.position.y = SEA + Math.sin(t * 0.9 + ph) * 0.14; b.rotation.z = Math.sin(t * 0.8 + ph) * 0.05; b.rotation.x = Math.sin(t * 0.6 + ph * 2) * 0.03;
            if (sail) b.position.z = z + Math.sin(t * 0.03 + ph) * 18;
          }
          beamPivot.material.opacity = 0.2 + 0.8 * Math.pow(Math.max(0, Math.sin(t * 0.9)), 12);
        },
      };
    },
  };
}
