// The Thames — a spur artery. Low over the river at dusk, heading downstream
// through London in the order you would really pass it: Battersea, Westminster,
// the Eye, St Paul's, Bankside, the Shard, the Tower, then between the towers
// of Tower Bridge and out toward Canary Wharf. Left is north, right is south.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { glowSprite, sharedGlow, railBeam, rippleMirror, rockGeometry, fbm, scatter, rng } from '../lib/helpers.js';
import { sculpt, gable, lathe, city, flock } from '../lib/kit.js';

const WATER = -11, BANK = -5.6, HALF = 38;      // river level, street level, half-width

export default function thames({ length = 700, seed = 41 } = {}) {
  return {
    id: `thames-${seed}`,
    name: 'The Thames',
    length,
    places: [
      { at: 28, name: 'Battersea Power Station' }, { at: 105, name: 'Westminster' }, { at: 212, name: 'The London Eye' },
      { at: 290, name: 'St Paul’s & Bankside' }, { at: 392, name: 'London Bridge & the Shard' },
      { at: 468, name: 'The Tower of London' }, { at: 520, name: 'Tower Bridge' }, { at: 600, name: 'Canary Wharf' },
    ],
    env: {
      fog: 0x8a6478, density: 0.0026,
      skyTop: 0x1a2a62, skyBot: 0xe08a62,
      sun: 0.75, clouds: 0.9, stars: 0.25, lamp: 0.25, ambient: 0.85, ambientColor: 0xc8c4e8,
    },
    audio: { drone: 0.16, pad: 0.45, bells: 0.4, chant: 0.05, wind: 0.35, bright: 0.8, melody: 0.35 },

    build(ctx) {
      const g = new THREE.Group(), r = rng(seed * 97);
      g.add(railBeam({ length, color: 0x9aa2b0, light: 0xffd9a0 }));

      const river = rippleMirror({ width: HALF * 2 + 2, length: length + 420, tint: 0x141c2c, fog: ctx.scene.fog, fogDensity: 0.0026, ripple: 1.3, strength: 0.85 });
      river.position.set(0, WATER, -length / 2 - 60);
      g.add(river);

      const s = sculpt(), lights = sculpt(), flood = sculpt();   // stonework / self-lit / floodlit landmarks
      const stone = 0xb9a888, dark = 0x3c3a40, slate = 0x4a525c;
      const glows = [], glowCols = [];
      const spark = (x, y, z, c = 0xffd49a) => { glows.push(x, y, z); const k = new THREE.Color(c); glowCols.push(k.r, k.g, k.b); };

      // ---- embankments: granite walls, streets, plane trees and globe lamps
      const Z0 = 130, Z1 = -length - 260, LEN = Z0 - Z1, MID = (Z0 + Z1) / 2;
      for (const b of [-1, 1]) {
        s.box(0x5c5a5e, b * (HALF + 330), WATER - 4, MID, 660, BANK - WATER + 4, LEN);
        s.box(0x9a948c, b * (HALF + 0.6), WATER - 4, MID, 1.6, BANK - WATER + 5, LEN);
        s.box(0xb8b0a4, b * (HALF + 0.6), BANK + 1, MID, 2.1, 0.35, LEN);
        for (let z = 90; z > -length - 60; z -= 13) {
          const x = b * (HALF + 0.6);
          s.drum(0x23262c, x, BANK + 1.3, z, 0.16, 0.09, 3, 10);
          s.add(new THREE.TorusGeometry(0.3, 0.08, 8, 20), 0x23262c, x, BANK + 1.7, z);
          lights.add(new THREE.SphereGeometry(0.36, 16, 12), 0xffe6b8, x, BANK + 4.6, z);
          spark(x, BANK + 4.6, z);
        }
      }
      const treeAt = (detail) => mergeGeometries([[0, 5, 0, 2.3], [1.3, 4.1, 0.6, 1.6], [-1.2, 4.3, -0.5, 1.7], [0.2, 6.5, 0.3, 1.5]].map(([x, y, z, q], i) => rockGeometry(q, i + 2, detail, 0.45).translate(x, y, z)));
      const spots = [];
      for (let z = 80; z > -length - 40; z -= 6.5) for (const b of [-1, 1]) {
        const clear = b < 0 ? (z < -138 && z > -226) || (z < -480 && z > -524) || Math.abs(z + 540) < 10 : (z < -238 && z > -290) || Math.abs(z + 362) < 26 || Math.abs(z + 540) < 10 || Math.abs(z + 62) < 30;
        if (!clear && r() < 0.85) spots.push([b * (HALF + 5 + r() * 1.5), z + r() * 2, 0.75 + r() * 0.5]);
      }
      const dummy = new THREE.Object3D(), tint = new THREE.Color();
      const trees = spots.map(([x, z, q]) => {
        dummy.position.set(x, BANK, z); dummy.rotation.y = r() * 6; dummy.scale.setScalar(q); dummy.updateMatrix();
        const color = new THREE.Color().setHSL(0.2 + r() * 0.1, 0.35, 0.12 + r() * 0.08);
        s.drum(0x3a3028, x, BANK, z, 0.24 * q, 0.16 * q, 4 * q, 8);
        return { matrix: dummy.matrix.clone(), color };
      });
      g.add(scatter({ levels: [[0, treeAt(3)], [80, treeAt(2)], [150, treeAt(1)]], material: new THREE.MeshLambertMaterial({ color: 0xffffff }), items: trees, cell: 40 }));

      // ---- the city behind: terraces near the water, height further back
      const old = city(r, { wall: '#a08c74', glass: '#2a2c34', lit: 0.42, cool: 0.08 });
      const glassy = city(r, { wall: '#5f7288', glass: '#243850', lit: 0.5, cool: 0.55 });
      const keep = [[1, -62, 70, 46], [-1, -182, 70, 58], [1, -262, 66, 40], [-1, -345, 84, 42], [1, -360, 64, 34], [1, -396, 52, 16], [1, -432, 78, 24], [-1, -505, 72, 40], [-1, -445, 130, 60], [1, -545, 60, 22], [-1, -545, 60, 14]];
      for (const b of [-1, 1]) for (let row = 0; row < 9; row++)
        for (let z = 100; z > -length - 230; z -= 15 + r() * 7) {
          const x = b * (HALF + 17 + row * 19 + r() * 6);
          if (keep.some(([kb, kz, kx, kr]) => kb === b && Math.abs(z - kz) < kr && Math.abs(Math.abs(x) - kx) < 34)) continue;
          const w = 11 + r() * 6, d = 11 + r() * 6, h = 8 + r() * 9 + row * 1.3;
          if (r() < 0.86 || row < 2) {
            old.tower(x, BANK, z, w, h, d);
            if (r() < 0.6) s.add(gable(w + 0.6, 2.6 + r() * 2, d + 0.6), r() < 0.5 ? slate : 0x5c4238, x, BANK + h, z);
            else { s.box(0x7a7068, x, BANK + h, z, w + 0.7, 0.6, d + 0.7); s.box(slate, x + w * 0.2, BANK + h, z, 2.4, 2.2, 2.4); }
            for (let k = 0; k < 2; k++) s.box(0x6a4a3c, x + (r() - 0.5) * w * 0.7, BANK + h + 1, z + (r() - 0.5) * d * 0.7, 0.9, 3, 0.9);
          } else glassy.tower(x, BANK, z, w, h + 12 + r() * 22, d);
        }

      // ---- bridges: decks pass just beneath the rail
      const buses = [];
      const bridge = (z, col, { arch = 5, w = 9, rail = col, red = 1 } = {}) => {
        const deck = -5.4, span = (HALF * 2) / arch;
        s.box(0x3e3e44, 0, deck, z, HALF * 2 + 14, 0.7, w);
        for (const e of [-1, 1]) {
          // arched fascia over each span
          const f = new THREE.Shape(); f.moveTo(-HALF, 1); f.lineTo(-HALF, -4.6);
          for (let i = 0; i < arch; i++) { const x0 = -HALF + i * span; f.lineTo(x0 + 0.9, -4.6); f.absellipse(x0 + span / 2, -4.6, span / 2 - 0.9, 4.3, Math.PI, 0, true); }
          f.lineTo(HALF, -4.6); f.lineTo(HALF, 1);
          s.add(new THREE.ExtrudeGeometry(f, { depth: 0.6, bevelEnabled: false, curveSegments: 20 }), col, 0, deck, z + e * w / 2 - 0.3);
          s.box(rail, 0, deck + 1.5, z + e * w / 2, HALF * 2 + 14, 0.18, 0.5);
          for (let x = -HALF; x <= HALF; x += 2) s.box(rail, x, deck + 0.7, z + e * w / 2, 0.16, 0.9, 0.16);
          for (let x = -HALF + span / 2; x < HALF; x += span) { s.drum(0x202226, x, deck + 1.5, z + e * w / 2, 0.12, 0.08, 2.2, 8); lights.add(new THREE.SphereGeometry(0.28, 14, 10), 0xffe6b8, x, deck + 3.9, z + e * w / 2); spark(x, deck + 3.9, z + e * w / 2); }
        }
        for (let i = 0; i <= arch; i++) { const x = -HALF + i * span; s.box(0x8d857a, x, WATER - 2, z, 2, 6, w + 1.4); s.add(new THREE.CylinderGeometry(1, 1, 6, 16), 0x8d857a, x, WATER + 1, z + w / 2 + 0.7).add(new THREE.CylinderGeometry(1, 1, 6, 16), 0x8d857a, x, WATER + 1, z - w / 2 - 0.7); }
        for (let i = 0; i < red; i++) buses.push({ z, deck: deck + 0.7, dir: i % 2 ? 1 : -1, w, p: r() * 90 });
      };
      bridge(-122, 0x9a3a34, { arch: 5, rail: 0xb8564c });              // Lambeth
      bridge(-228, 0x4a7a5c, { arch: 7, w: 11, rail: 0x5c9070, red: 2 }); // Westminster
      bridge(-318, 0xc9c2b4, { arch: 5, rail: 0xd8d2c6 });              // Waterloo
      bridge(-412, 0xb4aca0, { arch: 3, w: 10, red: 2 });               // London Bridge

      // ---- Battersea Power Station (south)
      {
        const x = 70, z = -62, brick = 0x8a4a34, y = BANK;
        s.box(brick, x, y, z, 34, 24, 44).box(0x74402e, x, y + 24, z, 28, 5, 34).box(0xa8604a, x, y + 23.4, z, 35, 1, 45);
        for (const a of [-1, 1]) for (const b of [-1, 1]) {
          const cx = x + a * 15, cz = z + b * 20;
          s.box(brick, cx, y, cz, 9.5, 29, 9.5).box(0x9a5a44, cx, y + 29, cz, 8.4, 2, 8.4).box(0x9a5a44, cx, y + 31, cz, 7, 1.5, 7);
          s.add(lathe([[2.9, 0], [2.6, 6], [2.35, 14], [2.2, 21], [2.35, 21.6], [1.7, 21.8]], 28), 0xf0e8da, cx, y + 32.5, cz);
          spark(cx, y + 55, cz, 0xff3a2a);
          for (let k = 0; k < 3; k++) lights.box(0xffc27a, cx + (a < 0 ? -4.8 : 4.8), y + 3, cz + (k - 1) * 2.4, 0.12, 21, 0.6);
        }
        for (let k = 0; k < 9; k++) lights.box(0xffb868, x - 17.1, y + 3, z - 12 + k * 3, 0.15, 17, 1.3);
      }

      // ---- the Palace of Westminster and Big Ben (north)
      const clockFaces = [];
      {
        const s = flood;
        const x = -53, honey = 0xc89a5a, roof = 0x6a6658, y = BANK;
        s.box(honey, x, y, -178, 16, 13, 72).add(gable(12, 5, 72), roof, x, y + 13, -178);
        s.box(0x9a8a70, -43.4, y - 5, -178, 4, 5.6, 80);              // river terrace
        for (let z = -143; z >= -213; z -= 3.5) {
          s.box(0xd8ac6a, x + 8.2, y, z, 0.9, 14.5, 0.9).add(new THREE.ConeGeometry(0.62, 2.8, 4), 0xd8ac6a, x + 8.2, y + 15.9, z);
          for (let k = 0; k < 3; k++) { const m = r(); if (m < 0.8) lights.box(0xffc070, x + 8.06, y + 1.6 + k * 4, z - 1.75, 0.1, 2.6, 1.3); }
        }
        for (const z of [-158, -178, -198]) s.box(honey, x + 4, y, z, 9, 18, 6).add(new THREE.ConeGeometry(4.6, 6, 4), roof, x + 4, y + 21, z, Math.PI / 4);
        const spike = (cx, cz, w, h, tip) => { for (const a of [-1, 1]) for (const b of [-1, 1]) { s.drum(0xd8ac6a, cx + a * w, y, cz + b * w, 0.75, 0.62, h, 8).add(new THREE.ConeGeometry(0.75, tip, 8), roof, cx + a * w, y + h + tip / 2, cz + b * w); } };
        // Victoria Tower, square and heavy
        s.box(honey, -60, y, -142, 12, 38, 12); spike(-60, -142, 6, 40, 4.5);
        s.add(new THREE.ConeGeometry(5, 5, 4), roof, -60, y + 40.5, -142, Math.PI / 4).drum(0x222222, -60, y + 42, -142, 0.12, 0.08, 9, 6);
        for (const k of [6, 16, 26]) for (const o of [-2.6, 2.6]) lights.box(0xffc070, -53.95, y + k, -142 + o, 0.1, 7, 1.6).box(0xffc070, -60 + o, y + k, -135.95, 1.6, 7, 0.1);
        // Elizabeth Tower
        const bx = -46, bz = -216.5;
        s.box(honey, bx, y, bz, 5.6, 31, 5.6).box(0xd8ac6a, bx, y + 31, bz, 6.8, 7, 6.8).box(0xe8c080, bx, y + 38, bz, 7.3, 0.7, 7.3);
        for (let k = -2; k <= 2; k++) for (const [ox, oz] of [[k * 1.15, 2.85], [2.85, k * 1.15], [k * 1.15, -2.85]]) s.box(0xe0b474, bx + ox, y, bz + oz, 0.32, 31, 0.32);
        s.add(new THREE.CylinderGeometry(3.2, 4.9, 4.4, 4), slate, bx, y + 40.8, bz, Math.PI / 4).box(0xe8c080, bx, y + 43, bz, 4.6, 0.4, 4.6);
        lights.box(0xffd890, bx, y + 43.4, bz, 3.2, 2.2, 3.2);
        for (const a of [-1, 1]) for (const b of [-1, 1]) s.box(0xd8ac6a, bx + a * 1.9, y + 43.2, bz + b * 1.9, 0.5, 2.7, 0.5);
        s.add(new THREE.ConeGeometry(3.4, 9.5, 4), slate, bx, y + 50.6, bz, Math.PI / 4).drum(0xffd890, bx, y + 55, bz, 0.1, 0.04, 3, 6);
        const c = document.createElement('canvas'); c.width = c.height = 256;
        const q = c.getContext('2d'); q.translate(128, 128);
        q.fillStyle = '#c89a4a'; q.fillRect(-128, -128, 256, 256);
        q.fillStyle = '#fff3d0'; q.beginPath(); q.arc(0, 0, 112, 0, 7); q.fill();
        q.strokeStyle = '#1d2a4a'; q.lineWidth = 7; q.stroke(); q.beginPath(); q.arc(0, 0, 80, 0, 7); q.lineWidth = 2; q.stroke();
        for (let k = 0; k < 60; k++) { q.save(); q.rotate(k * Math.PI / 30); q.fillStyle = '#1d2a4a'; q.fillRect(-(k % 5 ? 1 : 3.5), -108, k % 5 ? 2 : 7, k % 5 ? 9 : 26); q.restore(); }
        const now = new Date(), hr = (now.getHours() % 12 + now.getMinutes() / 60) * Math.PI / 6, mn = now.getMinutes() * Math.PI / 30;
        for (const [a, l, w] of [[hr, 58, 11], [mn, 96, 7]]) { q.save(); q.rotate(a); q.fillStyle = '#10182c'; q.fillRect(-w / 2, -l, w, l + 14); q.restore(); }
        const ct = new THREE.CanvasTexture(c); ct.colorSpace = THREE.SRGBColorSpace; ct.anisotropy = 8;
        const cm = new THREE.MeshBasicMaterial({ map: ct, color: 0xf0f0f0 });
        for (const [ox, oz, ry] of [[0, 3.45, 0], [3.45, 0, Math.PI / 2], [0, -3.45, Math.PI], [-3.45, 0, -Math.PI / 2]]) {
          const f = new THREE.Mesh(new THREE.PlaneGeometry(5.8, 5.8), cm);
          f.position.set(bx + ox, y + 34.5, bz + oz); f.rotation.y = ry; g.add(f);
        }
        const halo = glowSprite(0xffd890, 13, 0.22); halo.position.set(bx + 4, y + 34.5, bz + 4); g.add(halo); clockFaces.push(halo);
      }

      // ---- the London Eye (south), turning slowly
      const eye = new THREE.Group(), pods = [];
      {
        const R = 27, w = sculpt(), ew = sculpt();
        for (const o of [-1.3, 1.3]) w.add(new THREE.TorusGeometry(R, 0.24, 10, 160), 0xe8eef6, 0, 0, o);
        w.add(new THREE.TorusGeometry(R - 2, 0.16, 8, 140), 0xe8eef6);
        for (let k = 0; k < 64; k++) {
          const a = k / 64 * Math.PI * 2, x = Math.cos(a), y = Math.sin(a);
          w.strut(0xd4dce8, [x * 0.9, y * 0.9, k % 2 ? 1.6 : -1.6], [x * (R - 2), y * (R - 2), 0], 0.045, 5);
          w.strut(0xe8eef6, [x * R, y * R, 1.3], [x * (R - 2), y * (R - 2), 0], 0.08).strut(0xe8eef6, [x * R, y * R, -1.3], [x * (R - 2), y * (R - 2), 0], 0.08);
          ew.add(new THREE.SphereGeometry(0.17, 8, 6), 0xff5a8a, x * (R + 0.35), y * (R + 0.35), 0);
        }
        w.add(new THREE.CylinderGeometry(1.1, 1.1, 6, 24).rotateX(Math.PI / 2), 0xf4f6fa);
        const rim = ew; rim.add(new THREE.TorusGeometry(R + 0.35, 0.07, 6, 160), 0xff4a80);
        const wheel = new THREE.Group(); wheel.add(w.mesh({ shininess: 60, specular: 0x666666 }), rim.mesh({}, true));
        const pg = new THREE.SphereGeometry(1.05, 20, 14).scale(1.45, 1, 1);
        const pm = new THREE.MeshPhongMaterial({ color: 0x9cc4e0, emissive: 0x4a6a88, specular: 0xffffff, shininess: 90 });
        for (let k = 0; k < 32; k++) { const p = new THREE.Mesh(pg, pm); const a = k / 32 * Math.PI * 2; p.position.set(Math.cos(a) * (R + 1.6), Math.sin(a) * (R + 1.6), 0); wheel.add(p); pods.push(p); }
        eye.add(wheel); eye.userData.wheel = wheel;
        eye.position.set(47, BANK + R + 4, -262); eye.rotation.y = -Math.PI / 2 + 0.12;
        g.add(eye);
        for (const o of [-10, 10]) s.strut(0xe8eef6, [48.5, BANK + R + 4, -262], [58, BANK, -262 + o], 0.75, 14);
        for (const o of [-14, 14]) s.strut(0xe8eef6, [48.5, BANK + R + 4, -262], [84, BANK, -262 + o], 0.1, 6);
      }

      // ---- St Paul's (north), floodlit
      {
        const s = flood;
        const x = -84, z = -345, y = BANK, pale = 0xe0d4bc;
        s.box(pale, x, y, z, 48, 17, 17).box(pale, x, y, z, 18, 17, 34).add(gable(17, 4, 48), slate, x, y + 17, z, Math.PI / 2).add(gable(18, 4, 34), slate, x, y + 17, z);
        for (const o of [-6, 6]) {
          s.box(pale, x + 24, y, z + o, 6, 24, 6).drum(pale, x + 24, y + 24, z + o, 2.2, 2, 5, 16).add(lathe([[2.2, 0], [1.7, 1.6], [0.5, 2.8], [0.2, 4.4]], 20), slate, x + 24, y + 29, z + o);
        }
        for (let k = -3; k <= 3; k++) s.drum(0xf0e6d0, x + 9.6, y, z + k * 2.2, 0.55, 0.45, 13, 14);
        s.add(gable(17, 4, 1.4), pale, x + 9.6, y + 13.4, z, Math.PI / 2).box(pale, x + 9.6, y + 13, z, 1.6, 0.8, 17);
        s.drum(pale, x, y + 17, z, 9.6, 9.6, 5, 48).drum(0xc8bca4, x, y + 22, z, 7.4, 7.4, 8, 48).drum(pale, x, y + 30, z, 9.4, 9.2, 1.2, 48);
        for (let k = 0; k < 28; k++) { const a = k / 28 * Math.PI * 2; s.drum(0xf4ead6, x + Math.cos(a) * 8.7, y + 22, z + Math.sin(a) * 8.7, 0.42, 0.36, 8, 10); }
        s.add(lathe([[8.6, 0], [8.4, 3], [7.3, 7], [5, 10.4], [2, 12.4]], 56), 0x8a98a4, x, y + 31.2, z);
        for (let k = 0; k < 24; k++) { const a = k / 24 * Math.PI * 2, C = Math.cos(a), S = Math.sin(a); s.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[8.65, 0], [8.45, 3], [7.35, 7], [5.05, 10.4], [2, 12.5]].map(([q, h]) => new THREE.Vector3(C * q, h, S * q))), 14, 0.13, 5), 0x9eacb6, x, y + 31.2, z); }
        s.drum(pale, x, y + 43.4, z, 2, 1.7, 5, 20).add(lathe([[1.8, 0], [1.2, 1.6], [0.2, 2.4]], 20), 0x8a98a4, x, y + 48.4, z);
        lights.add(new THREE.SphereGeometry(0.6, 16, 12), 0xffd070, x, y + 51.4, z).box(0xffd070, x, y + 51.8, z, 0.22, 2.8, 0.22).box(0xffd070, x, y + 53.2, z, 0.22, 0.22, 1.5);
        for (let k = 0; k < 20; k++) { const a = k / 20 * Math.PI * 2; spark(x + Math.cos(a) * 9.4, y + 23, z + Math.sin(a) * 9.4, 0xa87a40); }
        const wash = glowSprite(0xffd8a0, 60, 0.12); wash.position.set(x + 12, y + 28, z); g.add(wash);
      }

      // ---- the Millennium Bridge, Tate Modern and the Globe
      {
        const z = -352, y = -5.2;
        s.box(0xb8c0c8, 0, y, z, HALF * 2 + 14, 0.25, 3.4);
        for (const px of [-14, 14]) for (const e of [-1, 1]) s.strut(0xc8d0d8, [px, WATER - 1, z], [px, y + 1.4, z + e * 4.2], 0.42, 12);
        for (const e of [-1, 1]) {
          for (let k = 0; k < 4; k++) s.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[-42, -0.6], [-28, -0.4], [-14, 1.3], [0, -0.2], [14, 1.3], [28, -0.4], [42, -0.6]].map(([px, dy]) => new THREE.Vector3(px, y + dy, z + e * (2.4 + k * 0.45)))), 60, 0.06, 5), 0xd8e0e8);
          for (let px = -40; px <= 40; px += 2) s.box(0xc8d0d8, px, y + 0.2, z + e * 1.7, 0.06, 1, 0.06);
          lights.box(0xbfe0ff, 0, y + 0.3, z + e * 1.6, HALF * 2, 0.06, 0.06);
        }
        const x = 66, tz = -362, b = 0x7a4c3a;
        s.box(b, x, BANK, tz, 26, 19, 58).box(0x684030, x, BANK + 19, tz, 18, 3, 50).box(b, x - 11, BANK, tz, 9, 52, 9).box(0x8a5a46, x - 11, BANK + 52, tz, 7.6, 2, 7.6);
        lights.box(0xc8e4ff, x, BANK + 22, tz, 17, 2.6, 49);
        for (let k = 0; k < 12; k++) if (Math.abs(k - 5.5) > 1.2) lights.box(0xffd8a0, x - 13.1, BANK + 3, tz - 25.5 + k * 4.6, 0.12, 13, 0.9);
        // the Globe: white ring under thatch
        const gx = 53, gz = -400;
        s.add(new THREE.CylinderGeometry(7, 7, 7.5, 20, 1, true), 0xf2ead8, gx, BANK + 3.75, gz).add(lathe([[7.8, 0], [6.6, 2.2], [5.2, 2], [4.6, 0.4]], 40), 0x8a7048, gx, BANK + 7.3, gz);
        for (let k = 0; k < 20; k++) { const a = k / 20 * Math.PI * 2; s.box(0x3a2a20, gx + Math.cos(a) * 7.02, BANK, gz + Math.sin(a) * 7.02, 0.25, 7.5, 0.25, -a); }
        for (let k = 0; k < 10; k++) { const a = k / 10 * Math.PI * 2 + 0.16; lights.box(0xffb860, gx + Math.cos(a) * 7.02, BANK + 3.6, gz + Math.sin(a) * 7.02, 0.12, 1.1, 0.8, -a); }
      }

      // ---- the Shard (south) and the City cluster (north)
      glassy.shape(new THREE.CylinderGeometry(0.9, 11.5, 112, 4, 1), 70, 112, 82, BANK + 56, -432, 0.5);
      for (const [a, h] of [[0.2, 118], [1.77, 114], [3.34, 119], [4.91, 115]]) s.strut(0xa8c4dc, [82 + Math.cos(a) * 14, BANK, -432 + Math.sin(a) * 14], [82 + Math.cos(a) * 0.8, BANK + h, -432 + Math.sin(a) * 0.8], 0.22);
      lights.add(new THREE.ConeGeometry(1.3, 12, 4), 0xd8ecff, 82, BANK + 110, -432, 0.5); spark(82, BANK + 117, -432, 0xff4a3a);
      {
        const gx = -112, gz = -452;                                          // the Gherkin
        const prof = [[8.6, 0], [9.9, 12], [10.4, 24], [9.8, 36], [7.8, 48], [4.4, 57], [0.6, 62]];
        const ger = lathe(prof, 36);
        glassy.shape(ger, 60, 62, gx, BANK, gz);
        const pc = new THREE.SplineCurve(prof.map(([a, b]) => new THREE.Vector2(a, b)));
        for (let k = 0; k < 12; k++) for (const d of [-1, 1]) {
          const pts = []; for (let i = 0; i <= 24; i++) { const p = pc.getPoint(i / 24), a = k / 12 * Math.PI * 2 + d * i * 0.075; pts.push(new THREE.Vector3(Math.cos(a) * (p.x + 0.1), p.y, Math.sin(a) * (p.x + 0.1))); }
          s.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.16, 5), 0xdfe8f0, gx, BANK, gz);
        }
        spark(gx, BANK + 63, gz, 0xff4a3a);
        const wt = new THREE.BoxGeometry(19, 52, 15, 6, 14, 1), p = wt.attributes.position;   // Walkie-Talkie
        for (let i = 0; i < p.count; i++) { const v = p.getY(i) / 52 + 0.5, k = 0.8 + v * v * 0.5; p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); if (p.getY(i) > 25.9) p.setY(i, 26 + 3 * (1 - (p.getX(i) / 13) ** 2)); }
        wt.computeVertexNormals(); glassy.shape(wt, 19, 52, -78, BANK + 26, -440, 0.3);
        const cg = new THREE.Shape([[-9, 0], [9, 0], [-7, 74], [-9, 74]].map(([a, b]) => new THREE.Vector2(a, b)));  // Cheesegrater
        const cgg = new THREE.ExtrudeGeometry(cg, { depth: 15, bevelEnabled: false }), uv = cgg.attributes.uv, cp = cgg.attributes.position;
        for (let i = 0; i < uv.count; i++) uv.setXY(i, cp.getZ(i) / 15 + cp.getX(i) / 18, cp.getY(i) / 74);
        glassy.shape(cgg, 16, 74, -140, BANK, -432, 0);
        glassy.tower(-150, BANK, -474, 14, 82, 14).tower(-128, BANK, -486, 13, 58, 13).tower(-96, BANK, -474, 12, 46, 12).tower(-168, BANK, -448, 16, 66, 14).tower(-112, BANK, -420, 14, 40, 14);
        for (const [x, h, z] of [[-150, 83, -474], [-128, 59, -486], [-168, 67, -448]]) spark(x, BANK + h, z, 0xff4a3a);
      }

      // ---- HMS Belfast, moored on the south side
      {
        const hx = 25, hz = -468, hull = new THREE.Shape();
        hull.moveTo(0, 30); hull.quadraticCurveTo(4, 18, 4.2, 4); hull.lineTo(4, -22); hull.quadraticCurveTo(3.4, -28, 0, -29); hull.quadraticCurveTo(-3.4, -28, -4, -22); hull.lineTo(-4.2, 4); hull.quadraticCurveTo(-4, 18, 0, 30);
        const grey = 0x6a7684, camo = 0x4a5a70;
        s.add(new THREE.ExtrudeGeometry(hull, { depth: 4, bevelEnabled: false, curveSegments: 16 }).rotateX(-Math.PI / 2), grey, hx, WATER - 0.6, hz);
        const D = WATER + 3.4;
        s.box(camo, hx, D, hz - 6, 5, 2.4, 14).box(grey, hx, D + 2.4, hz - 9, 4, 2.6, 6).box(camo, hx, D + 5, hz - 9.6, 3, 1.6, 3.6).box(camo, hx, D, hz + 9, 4.6, 2.2, 8);
        for (const o of [-3, 7]) s.drum(0x5a6674, hx, D + 2, hz + o, 1.15, 1, 5.4, 20);
        for (const [o, d, h] of [[-21, -1, 0], [-16.5, -1, 1.2], [17, 1, 1], [21.5, 1, 0]]) { s.drum(grey, hx, D + h, hz + o, 1.7, 1.6, 1.4, 8); for (const e of [-0.7, 0, 0.7]) s.strut(camo, [hx + e, D + h + 0.9, hz + o + d], [hx + e, D + h + 1.5, hz + o + d * 4.6], 0.11); }
        for (const o of [-7, 3]) s.drum(0x8a94a0, hx, D + 3, hz + o, 0.16, 0.08, 13, 8).strut(0x8a94a0, [hx - 2.4, D + 12, hz + o], [hx + 2.4, D + 12, hz + o], 0.07);
        for (let k = 0; k < 14; k++) spark(hx - 4.2, D + 0.9, hz - 22 + k * 3.4, 0xb08a50);
      }

      // ---- the Tower of London (north)
      {
        const s = flood;
        const x = -70, z = -502, y = BANK, kent = 0xd2c6ac;
        const wall = (cx, cz, w, h, d, col = 0xa89c86) => { s.box(col, cx, y, cz, w, h, d); for (let a = -w / 2 + 0.7; a <= w / 2 - 0.5; a += 1.8) for (const e of [-1, 1]) s.box(col, cx + a, y + h, cz + e * (d / 2 - 0.35), 1, 1, 0.7); for (let a = -d / 2 + 0.7; a <= d / 2 - 0.5; a += 1.8) for (const e of [-1, 1]) s.box(col, cx + e * (w / 2 - 0.35), y + h, cz + a, 0.7, 1, 1); };
        wall(x + 25, z, 2.4, 6.5, 50); wall(x + 18, z, 2, 9, 44); wall(x, z - 24, 40, 8, 2.4); wall(x, z + 24, 40, 8, 2.4);
        for (const [a, b] of [[25, -25], [25, -9], [25, 9], [25, 25], [18, -22], [18, 22]]) { s.drum(0xa89c86, x + a, y, z + b, 3, 2.9, 10.5, 24); for (let k = 0; k < 10; k++) { const q = k / 10 * Math.PI * 2; s.box(0xa89c86, x + a + Math.cos(q) * 2.6, y + 10.5, z + b + Math.sin(q) * 2.6, 0.9, 1, 0.7, -q); } }
        wall(x, z, 19, 19, 17, kent);                                         // the White Tower
        for (const a of [-1, 1]) for (const b of [-1, 1]) { const tx = x + a * 9.5, tz = z + b * 8.5; s.box(kent, tx, y, tz, 4, 24, 4).add(lathe([[2.3, 0], [2.2, 1.4], [1.1, 2.8], [0.3, 3.6], [0.05, 5]], 20), 0x6a7884, tx, y + 24, tz); lights.add(new THREE.SphereGeometry(0.24, 10, 8), 0xffd070, tx, y + 29.2, tz); }
        for (let f = 0; f < 3; f++) for (let k = -2; k <= 2; k++) lights.box(0xffb860, x + 9.56, y + 4 + f * 5, z + k * 2.8, 0.1, 1.9, 0.9);
        const wash = glowSprite(0xffc888, 44, 0.12); wash.position.set(x + 14, y + 10, z); g.add(wash);
      }

      // ---- Tower Bridge: the rail runs between the towers, under the walkways
      const leaves = [];
      {
        const s = flood;
        const z = -545, y = WATER, deck = -5.4, TX = 19, portland = 0xd8ccb4, blue = 0x4a86b8;
        for (const b of [-1, 1]) {
          const x = b * TX;
          s.box(0x9a9284, x, y - 2, z, 13, deck - y + 2, 17).add(new THREE.CylinderGeometry(6.5, 6.5, deck - y + 2, 24), 0x9a9284, x, y - 1 + (deck - y) / 2, z + 8.5).add(new THREE.CylinderGeometry(6.5, 6.5, deck - y + 2, 24), 0x9a9284, x, y - 1 + (deck - y) / 2, z - 8.5);
          // each tower stands on an arch the road runs through
          for (const e of [-1, 1]) s.box(portland, x, deck, z + e * 4.1, 9.6, 9, 2.6);
          s.box(portland, x, deck + 8, z, 9.6, 24, 10.8);
          for (const h of [8, 16, 24, 31.4]) s.box(0xe8dec8, x, deck + h, z, 10.4, 0.6, 11.6);
          for (const a of [-1, 1]) for (const e of [-1, 1]) {
            s.drum(portland, x + a * 4.8, deck, z + e * 5.4, 1.35, 1.25, 35, 8).add(new THREE.ConeGeometry(1.6, 6.5, 8), slate, x + a * 4.8, deck + 38.2, z + e * 5.4);
            lights.add(new THREE.SphereGeometry(0.2, 8, 6), 0xffd890, x + a * 4.8, deck + 41.6, z + e * 5.4);
          }
          s.add(new THREE.CylinderGeometry(1.2, 6.6, 10, 4), slate, x, deck + 37, z, Math.PI / 4).box(0xe8dec8, x, deck + 42, z, 1.8, 1.6, 1.8).add(new THREE.ConeGeometry(1.1, 4.5, 4), slate, x, deck + 45.8, z, Math.PI / 4);
          for (const h of [10, 18, 26]) for (const e of [-1, 1]) {
            for (const o of [-2.2, 0, 2.2]) lights.box(0xffc878, x + o, deck + h, z + e * 5.46, 1.05, 4, 0.12);
            for (const o of [-2.4, 0, 2.4]) lights.box(0xffc878, x + e * 4.86, deck + h, z + o, 0.12, 4, 1.05);
          }
          // suspension side: curved chains down to the abutment tower
          const ax = b * (HALF + 5);
          s.box(0x3e3e44, b * 34, deck, z, 24, 0.8, 9.6);
          s.box(portland, ax, BANK, z - 5, 5, 13, 3.4).box(portland, ax, BANK, z + 5, 5, 13, 3.4).box(portland, ax, BANK + 9, z, 5, 5, 13).add(new THREE.CylinderGeometry(0.6, 4.6, 4, 4), slate, ax, BANK + 16, z, Math.PI / 4);
          for (const e of [-1, 1]) {
            const top = new THREE.QuadraticBezierCurve3(new THREE.Vector3(x + b * 4.6, deck + 22, z + e * 5), new THREE.Vector3(x + b * 13, deck + 4, z + e * 5), new THREE.Vector3(ax - b * 2, deck + 11, z + e * 5));
            const low = new THREE.QuadraticBezierCurve3(new THREE.Vector3(x + b * 4.6, deck + 19.5, z + e * 5), new THREE.Vector3(x + b * 12, deck + 0.4, z + e * 5), new THREE.Vector3(ax - b * 2, deck + 9.4, z + e * 5));
            s.add(new THREE.TubeGeometry(top, 30, 0.34, 8), blue).add(new THREE.TubeGeometry(low, 30, 0.26, 8), blue);
            for (let k = 1; k < 12; k++) { const p = top.getPoint(k / 12), q = low.getPoint(k / 12); s.strut(0xe8f0f4, [p.x, p.y, p.z], [q.x, q.y, q.z], 0.09).strut(0xe8f0f4, [q.x, q.y, q.z], [q.x, deck + 0.8, q.z], 0.09); }
            s.box(blue, b * 34, deck + 0.8, z + e * 4.8, 24, 1.1, 0.25);
          }
          // the bascule, already raised for you
          const leaf = new THREE.Group(), lf = sculpt();
          lf.box(0x3e3e44, -b * 6, 0, 0, 12, 0.7, 9.6).box(blue, -b * 6, 0.7, 4.7, 12, 1.1, 0.25).box(blue, -b * 6, 0.7, -4.7, 12, 1.1, 0.25);
          for (const e of [-3.4, 0, 3.4]) lf.add(new THREE.CylinderGeometry(0.2, 1.6, 12, 4).rotateZ(b * Math.PI / 2), 0x5a9ac8, -b * 6, -0.8, e);
          leaf.add(lf.mesh()); leaf.position.set(b * 12.4, deck, z); g.add(leaf); leaves.push({ leaf, b });
        }
        for (const e of [-1, 1]) {
          const wz = z + e * 3.6, wy = deck + 25;
          s.box(0x5a9ac8, 0, wy, wz, TX * 2 - 9, 0.7, 2.6).box(0xe8f0f4, 0, wy + 4, wz, TX * 2 - 9, 0.5, 2.8);
          for (let x = -14; x < 14; x += 2.8) for (const o of [-1.25, 1.25]) s.strut(0xe8f0f4, [x, wy + 0.6, wz + o], [x + 2.8, wy + 4, wz + o], 0.1).strut(0xe8f0f4, [x + 2.8, wy + 0.6, wz + o], [x, wy + 4, wz + o], 0.1);
          lights.box(0xffd890, 0, wy + 1.2, wz, TX * 2 - 10, 0.12, 0.12);
        }
        for (let k = 0; k < 14; k++) spark(-14 + k * 2.15, deck + 25, z, 0x7ab8e8);
      }

      // ---- Canary Wharf, closing the view
      const cw = (x, z, w, h) => { glassy.tower(x, BANK, z, w, h, w); spark(x, BANK + h + 2, z, 0xff4a3a); };
      cw(-62, -700, 20, 86);
      s.add(new THREE.ConeGeometry(15, 13, 4), 0x9aacbc, -62, BANK + 92.5, -700, Math.PI / 4); lights.add(new THREE.SphereGeometry(0.9, 12, 8), 0xffffff, -62, BANK + 99.5, -700);
      for (const [x, z, w, h] of [[-92, -690, 20, 74], [-88, -735, 20, 78], [-58, -742, 17, 58], [-120, -720, 18, 62], [-60, -664, 14, 44], [-98, -650, 14, 36], [64, -690, 15, 38], [88, -720, 17, 52], [62, -748, 14, 46]]) cw(x, z, w, h);

      g.add(s.mesh(), flood.mesh({ emissive: 0x4a3420 }), lights.mesh({}, true), old.mesh(), glassy.mesh());
      const gg = new THREE.BufferGeometry();
      gg.setAttribute('position', new THREE.Float32BufferAttribute(glows, 3));
      gg.setAttribute('color', new THREE.Float32BufferAttribute(glowCols, 3));
      const sparks = new THREE.Points(gg, new THREE.PointsMaterial({ map: sharedGlow(), size: 3.6, vertexColors: true, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
      sparks.frustumCulled = false; g.add(sparks);

      // ---- red buses on the bridges, boats on the water
      const busGeo = sculpt(), busLit = sculpt();
      busGeo.box(0xd01818, 0, 0.5, 0, 6.4, 3.4, 2).box(0xf0ece4, 0, 2.15, 0, 6.44, 0.18, 2.04);
      for (const x of [-2, 2]) busGeo.add(new THREE.CylinderGeometry(0.5, 0.5, 2.1, 16).rotateX(Math.PI / 2), 0x111111, x, 0.5, 0);
      for (const h of [1.2, 2.6]) busLit.box(0xc89860, 0, h, 0, 5.8, 0.8, 2.06);
      const bm = busGeo.mesh({ shininess: 70, specular: 0x555555 }), bl = busLit.mesh({}, true);
      for (const b of buses) { b.m = new THREE.Group(); b.m.add(bm.clone(), bl.clone()); g.add(b.m); }

      const hullGeo = new THREE.SphereGeometry(1, 28, 14, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2).scale(1.9, 1.5, 8);
      const boats = [];
      for (let i = 0; i < 9; i++) {
        const b = new THREE.Group(), q = sculpt(), l = sculpt(), col = [0xf2f0ea, 0x1f4a7a, 0xf2f0ea, 0x8a2a2a][i % 4];
        q.add(hullGeo, col, 0, 0.9, 0).box(0x8a7050, 0, 0.8, 0, 3.4, 0.14, 13).box(0xf6f4f0, 0, 0.9, 0.5, 2.7, 1.8, 7.5).box(0x3a4a5a, 0, 2.7, -1.2, 2, 1.2, 2.6).box(0xf6f4f0, 0, 3.9, -1.2, 2.3, 0.15, 3).drum(0xd0d0d0, 0, 4, -0.6, 0.06, 0.04, 2.6, 6);
        l.box(0xffdca0, 0, 1.5, 0.5, 2.76, 0.7, 6.8);
        b.add(q.mesh({ shininess: 50, side: THREE.DoubleSide }), l.mesh({}, true));
        const lan = glowSprite(i % 2 ? 0xffd8a0 : 0xa8ffc8, 2, 0.6); lan.position.y = 6.6; b.add(lan);
        const x = (i % 2 ? 1 : -1) * (9 + r() * 7), dir = i % 2 ? 1 : -1;
        boats.push({ b, x, dir, p: r() * length, v: 2.5 + r() * 3, ph: r() * 6 });
        b.rotation.y = dir > 0 ? Math.PI : 0;
        g.add(b);
      }
      // gulls working the river
      const gulls = flock(12, () => [0, 1 + r() * 10, -r() * length, 7 + r() * 9], r);
      g.add(gulls.group);

      return {
        group: g,
        update(t, dt, at) {
          river.material.uniforms.t.value = t;
          const w = eye.userData.wheel; w.rotation.z = t * 0.035;
          for (const p of pods) p.rotation.z = -w.rotation.z;            // capsules stay level
          // the bascules lift as you come down the pool
          const up = THREE.MathUtils.smoothstep(at, 440, 512) * 1.32;
          for (const { leaf, b } of leaves) leaf.rotation.z = -b * up;
          for (const b of buses) {
            const p = (b.p + t * 5) % 104 - 52;
            b.m.position.set(b.dir * p, b.deck, b.z + b.dir * (b.w / 2 - 2)); b.m.rotation.y = b.dir > 0 ? 0 : Math.PI;
          }
          for (const b of boats) {
            const p = (b.p + t * b.v) % (length + 60);
            b.b.position.set(b.x, WATER + Math.sin(t * 0.9 + b.ph) * 0.12, b.dir < 0 ? 40 - p : -length - 20 + p);
            b.b.rotation.z = Math.sin(t * 0.7 + b.ph) * 0.03;
            if (Math.abs(b.b.position.z + 468) < 45 && b.x > 0) b.b.position.x = 9;     // give the Belfast room
          }
          gulls.update(t);
        },
      };
    },
  };
}
