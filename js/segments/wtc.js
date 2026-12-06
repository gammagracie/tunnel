// One World Observatory — a spur artery. The cab swings onto an escalator
// shaft and climbs 58 units through a cool light-ribbed tube, emerging onto
// an open observation roof: glass parapet, dusk sky, and a sea of lit
// towers far below. Spin all the way around up there. The last stretch is
// the express ride back down.
// Uses the engine's per-segment `elevation(camZ)` hook.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { neonBars, glowSprite, sharedGlow, rng } from '../lib/helpers.js';

const RISE = 58;            // roof height
const UP_END = 110;         // ascent finishes here
const DOWN_START = 260;     // descent begins here (of length 300)

const smooth = (a, b, v) => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export default function wtc({ length = 300, seed = 452 } = {}) {
  return {
    id: `wtc-${seed}`,
    name: 'One World Observatory',
    length,
    env: {
      fog: 0x10131e, density: 0.0022,
      skyTop: 0x0a1226, skyBot: 0x3c2a46,
      sun: 0.25, ambient: 0.5, ambientColor: 0xb8c4e8,
    },
    audio: { drone: 0.25, pad: 0.4, bells: 0.15, chant: 0, wind: 0.7, bright: 0.6, melody: 0.4 },

    elevation(z) {
      return RISE * (smooth(0, UP_END, z) - smooth(DOWN_START, length, z));
    },

    build() {
      const g = new THREE.Group();
      const r = rng(seed * 61);

      // ---- the escalator shaft: a tilted ribbed tube matching the climb
      const slope = Math.atan2(RISE, UP_END);
      const shaftLen = Math.hypot(RISE, UP_END) + 14;
      const shaft = new THREE.Group();
      shaft.rotation.x = slope;                 // -z now climbs
      {
        const tube = new THREE.Mesh(
          new THREE.CylinderGeometry(8.5, 8.5, shaftLen, 18, 1, true),
          new THREE.MeshBasicMaterial({ color: 0x0b0e16, side: THREE.BackSide })
        );
        tube.rotation.x = Math.PI / 2;
        tube.position.z = -shaftLen / 2 + 6;
        shaft.add(tube);
        // twin light ribbons running up both sides of the climb
        const step = shaftLen / 30;
        for (const sx of [-6.2, 6.2])
          shaft.add(neonBars(
            Array.from({ length: 30 }, (_, i) => ({
              from: [sx, -1.5, -(i * step)],
              to: [sx, -1.5, -(i * step) - step + 0.8],
              thick: 0.12,
            })), 0x9fc8ff));
      }
      g.add(shaft);

      // ---- the roof deck (y ≈ RISE): floor, glass parapet, rail beam
      const deck = new THREE.Group();
      deck.position.y = RISE;
      const deckZ0 = -UP_END, deckZ1 = -DOWN_START;
      const deckLen = UP_END ? (DOWN_START - UP_END) : 0;
      // glass skywalk: narrow and translucent, so the city shows below
      const floor = new THREE.Mesh(
        new THREE.PlaneGeometry(13, deckLen + 30),
        new THREE.MeshBasicMaterial({
          color: 0x16202e, transparent: true, opacity: 0.5,
          side: THREE.DoubleSide, depthWrite: false,
        })
      );
      floor.rotation.x = -Math.PI / 2;
      floor.position.set(0, -2.1, deckZ0 - deckLen / 2);
      deck.add(floor);

      // glass parapet: faint panels + bright top rail
      for (let side = -1; side <= 1; side += 2) {
        const glass = new THREE.Mesh(
          new THREE.PlaneGeometry(deckLen + 20, 3.4),
          new THREE.MeshBasicMaterial({
            color: 0x8fb0d8, transparent: true, opacity: 0.1,
            side: THREE.DoubleSide, depthWrite: false,
          })
        );
        glass.position.set(side * 6.5, -0.5, deckZ0 - deckLen / 2);
        glass.rotation.y = Math.PI / 2;
        deck.add(glass);
        const rail = new THREE.Mesh(
          new THREE.BoxGeometry(0.1, 0.1, deckLen + 20),
          new THREE.MeshBasicMaterial({ color: 0x5a7494 })
        );
        rail.position.set(side * 6.5, 1.2, deckZ0 - deckLen / 2);
        deck.add(rail);
      }
      // overhead rail beam continuing across the roof
      const beam = new THREE.Mesh(
        new THREE.BoxGeometry(0.6, 0.45, deckLen + 26),
        new THREE.MeshLambertMaterial({ color: 0x3a4152, emissive: 0x11141c })
      );
      beam.position.set(0, 6, deckZ0 - deckLen / 2);
      deck.add(beam);
      // the spire, glowing above the far end of the deck
      const spire = new THREE.Mesh(
        new THREE.CylinderGeometry(0.06, 0.3, 30, 6),
        new THREE.MeshBasicMaterial({ color: 0xcfe0ff })
      );
      spire.position.set(-16, 16, deckZ1 - 10);
      deck.add(spire);
      const beacon = glowSprite(0xff4a4a, 1.4, 0.9);
      beacon.position.set(-16, 31.5, deckZ1 - 10);
      deck.add(beacon);
      g.add(deck);

      // ---- the city far below: dark towers + thousands of lit windows
      const towerGeos = [];
      const towers = [];
      for (let i = 0; i < 110; i++) {
        const w = 6 + r() * 16, d = 6 + r() * 16;
        const h = 14 + r() * 46;
        const x = (r() - 0.5) * 2 * (40 + r() * 320);
        if (Math.abs(x) < 22) continue;                   // keep the rail corridor clear
        const z = -(r() * (length + 200)) + 60;
        const box = new THREE.BoxGeometry(w, h, d);
        box.translate(x, -70 + h / 2, z);
        towerGeos.push(box);
        towers.push({ x, z, w, d, h });
      }
      g.add(new THREE.Mesh(mergeGeometries(towerGeos),
        new THREE.MeshLambertMaterial({ color: 0x232a3c, emissive: 0x0e1322 })));

      // window lights sampled on tower faces
      const WN = 3200;
      const wpos = new Float32Array(WN * 3);
      const warm = new THREE.Color(0xffd9a0), cool = new THREE.Color(0xa8c8ff);
      const wcol = new Float32Array(WN * 3);
      for (let i = 0; i < WN; i++) {
        const tw = towers[Math.floor(r() * towers.length)];
        const face = r() > 0.5 ? 1 : -1;
        const alongX = r() > 0.5;
        wpos[i * 3] = tw.x + (alongX ? (r() - 0.5) * tw.w : face * tw.d / 2);
        wpos[i * 3 + 1] = -70 + r() * tw.h;
        wpos[i * 3 + 2] = tw.z + (alongX ? face * tw.d / 2 : (r() - 0.5) * tw.d);
        const c = r() > 0.35 ? warm : cool;
        wcol[i * 3] = c.r; wcol[i * 3 + 1] = c.g; wcol[i * 3 + 2] = c.b;
      }
      const wgeo = new THREE.BufferGeometry();
      wgeo.setAttribute('position', new THREE.BufferAttribute(wpos, 3));
      wgeo.setAttribute('color', new THREE.BufferAttribute(wcol, 3));
      const windows = new THREE.Points(wgeo, new THREE.PointsMaterial({
        map: sharedGlow(), size: 3.4, vertexColors: true, sizeAttenuation: false,
        transparent: true, opacity: 1,
        blending: THREE.AdditiveBlending, depthWrite: false,
      }));
      g.add(windows);

      // avenues: long faint light strips threading the grid
      for (let i = 0; i < 7; i++) {
        const ave = new THREE.Mesh(
          new THREE.PlaneGeometry(2.2, length + 260),
          new THREE.MeshBasicMaterial({
            color: 0xff9a50, transparent: true, opacity: 0.34,
            blending: THREE.AdditiveBlending, depthWrite: false,
          })
        );
        ave.rotation.x = -Math.PI / 2;
        ave.position.set((r() - 0.5) * 640, -69.6, -length / 2);
        g.add(ave);
      }

      // a low moon over the skyline
      const moon = glowSprite(0xe8e4d8, 10, 0.8);
      moon.position.set(180, 40, -length - 160);
      g.add(moon);

      return { group: g };
    },
  };
}
