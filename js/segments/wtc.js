// One World Observatory — a spur artery. The cab swings onto an escalator
// shaft and climbs 58 units through a cool light-ribbed tube, emerging onto
// an open observation roof: glass parapet, dusk sky, and a sea of lit
// towers far below. Spin all the way around up there. The last stretch is
// the express ride back down.
// Uses the engine's per-segment `elevation(camZ)` hook.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { neonBars, tunnelRibs, glowSprite, sharedGlow, rng } from '../lib/helpers.js';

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
      sun: 0.12, stars: 1, clouds: 0.25, lamp: 0.25, ambient: 0.6, ambientColor: 0xb8c4e8,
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
        const ribs = tunnelRibs({ length: shaftLen, radius: 8.4, step: 7, color: 0x5a7aa8, thick: 0.16, sides: 28 });
        ribs.position.z = 6;
        shaft.add(ribs);
        // escalator treads, passing beneath the cab
        const steps = [];
        for (let i = 0; i < 90; i++) {
          const s = new THREE.BoxGeometry(5.6, 0.5, 0.9);
          s.translate(0, -2.6, -i * (shaftLen / 90));
          steps.push(s);
        }
        shaft.add(new THREE.Mesh(mergeGeometries(steps),
          new THREE.MeshPhongMaterial({ color: 0x4a5468, specular: 0x9fc8ff, shininess: 60 })));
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

      // ---- the city below: a street grid of towers with lit facades
      const facade = (() => {
        const c = document.createElement('canvas'); c.width = 256; c.height = 512;
        const x = c.getContext('2d');
        x.fillStyle = '#070a14'; x.fillRect(0, 0, 256, 512);
        for (let j = 0; j < 64; j++) {
          const floorLit = r();
          for (let i = 0; i < 32; i++) {
            if (r() > 0.16 + floorLit * 0.42) continue;
            const l = 45 + r() * 40;
            x.fillStyle = r() > 0.28 ? `hsl(${34 + r() * 14},85%,${l}%)` : `hsl(${205 + r() * 20},60%,${l}%)`;
            x.fillRect(i * 8 + 2, j * 8 + 2, 4, 5);
          }
        }
        const t = new THREE.CanvasTexture(c);
        t.colorSpace = THREE.SRGBColorSpace;
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.anisotropy = 8;
        return t;
      })();
      const BASE = -70, towerGeos = [], roofs = [];
      const tower = (x, z, w, h, d, y = BASE) => {
        const box = new THREE.BoxGeometry(w, h, d), uv = box.attributes.uv;
        const ox = Math.floor(r() * 32) / 32, oy = Math.floor(r() * 64) / 64;
        for (let i = 0; i < uv.count; i++) {
          const top = i >= 8 && i < 16, side = i < 8 ? d : w;     // roofs sample one dark texel
          uv.setXY(i, top ? 0.002 : ox + uv.getX(i) * Math.max(1, Math.round(side / 1.1)) / 32,
            top ? 0.002 : oy + uv.getY(i) * Math.round(h / 1.4) / 64);
        }
        box.translate(x, y + h / 2, z);
        towerGeos.push(box);
      };
      for (let gx = -15; gx <= 15; gx++)
        for (let gz = 0; gz < 24; gz++) {
          const x = gx * 21 + (r() - 0.5) * 4, z = 70 - gz * 21 + (r() - 0.5) * 4;
          if (r() < 0.12 || (Math.abs(x) < 24 && z > -UP_END - 26)) continue;   // clear of the escalator
          if (Math.abs(x) < 24 && z < -DOWN_START + 12) continue;               // and of the descent
          const near = 1 - Math.min(1, Math.abs(gx) / 15);
          const h = 16 + Math.pow(r(), 2) * (34 + near * 62), w = 9 + r() * 6, d = 9 + r() * 6;
          tower(x, z, w, h, d);
          if (h > 44) {                                     // setbacks on the tall ones
            tower(x, z, w * 0.66, h * 0.16, d * 0.66, BASE + h);
            roofs.push(x, BASE + h * 1.16 + 1.2, z);
          }
        }
      g.add(new THREE.Mesh(mergeGeometries(towerGeos), new THREE.MeshBasicMaterial({ map: facade, color: 0xffffff })));
      const rgeo = new THREE.BufferGeometry();
      rgeo.setAttribute('position', new THREE.Float32BufferAttribute(roofs, 3));
      const beacons = new THREE.Points(rgeo, new THREE.PointsMaterial({
        map: sharedGlow(), color: 0xff3a30, size: 3.2, transparent: true,
        blending: THREE.AdditiveBlending, depthWrite: false,
      }));
      g.add(beacons);

      // traffic streaming both ways down every avenue and cross street
      const CN = 1500, cpos = new Float32Array(CN * 3), ccol = new Float32Array(CN * 3), cars = [];
      for (let i = 0; i < CN; i++) {
        const along = r() < 0.65, lane = Math.round((r() - 0.5) * 28) * 21 + 10.5, dir = r() < 0.5 ? 1 : -1;
        cars.push({ along, lane: lane + dir * 0.9, dir, p: r() * 520, v: 7 + r() * 9 });
        const c = dir > 0 ? [1, 0.86, 0.62] : [1, 0.16, 0.08];
        ccol.set(c, i * 3);
      }
      const cgeo = new THREE.BufferGeometry();
      cgeo.setAttribute('position', new THREE.BufferAttribute(cpos, 3));
      cgeo.setAttribute('color', new THREE.BufferAttribute(ccol, 3));
      const traffic = new THREE.Points(cgeo, new THREE.PointsMaterial({
        map: sharedGlow(), size: 2, vertexColors: true, transparent: true, opacity: 0.9,
        blending: THREE.AdditiveBlending, depthWrite: false,
      }));
      traffic.frustumCulled = false;
      g.add(traffic);
      const street = new THREE.Mesh(new THREE.PlaneGeometry(760, 640),
        new THREE.MeshBasicMaterial({ color: 0x140d12 }));
      street.rotation.x = -Math.PI / 2;
      street.position.set(0, BASE - 0.2, -180);
      g.add(street);

      // a low moon over the skyline
      const moon = glowSprite(0xe8e4d8, 10, 0.8);
      moon.position.set(180, 40, -length - 160);
      g.add(moon);

      return {
        group: g,
        update(t) {
          for (let i = 0; i < CN; i++) {
            const c = cars[i], s = ((c.p + c.dir * c.v * t) % 520 + 520) % 520;
            cpos[i * 3] = c.along ? c.lane : s - 260;
            cpos[i * 3 + 1] = BASE + 0.6;
            cpos[i * 3 + 2] = c.along ? 80 - s : c.lane - 160;
          }
          cgeo.attributes.position.needsUpdate = true;
          beacons.material.opacity = 0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(t * 2), 4);
        },
      };
    },
  };
}
