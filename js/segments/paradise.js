// Pastel Paradise — a spur artery, styled after a 1980 movie heaven:
// nested pink-tiled oval arches receding forever, indoor-garden greenery,
// cobalt grid skylights, a turquoise pool-tile floor, and robed figures
// hovering in the colonnade wearing dark star-halo discs.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { glowSprite, sharedGlow, rng } from '../lib/helpers.js';

function tileTexture(base, grout, variance, r) {
  const s = 256, cell = 16;
  const c = document.createElement('canvas');
  c.width = c.height = s;
  const g = c.getContext('2d');
  g.fillStyle = grout;
  g.fillRect(0, 0, s, s);
  const b = new THREE.Color(base);
  for (let y = 0; y < s; y += cell)
    for (let x = 0; x < s; x += cell) {
      const v = (r() - 0.5) * variance;
      g.fillStyle = `rgb(${(b.r + v) * 255 | 0},${(b.g + v) * 255 | 0},${(b.b + v) * 255 | 0})`;
      g.fillRect(x + 1, y + 1, cell - 2, cell - 2);
    }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

// one oval arch: a rounded-rectangle wall with a rounded-oval hole
function archGeometry(w, h, hole, depth) {
  const rr = (s, ww, hh, rad) => {
    s.moveTo(-ww / 2 + rad, -hh / 2);
    s.lineTo(ww / 2 - rad, -hh / 2);
    s.quadraticCurveTo(ww / 2, -hh / 2, ww / 2, -hh / 2 + rad);
    s.lineTo(ww / 2, hh / 2 - rad);
    s.quadraticCurveTo(ww / 2, hh / 2, ww / 2 - rad, hh / 2);
    s.lineTo(-ww / 2 + rad, hh / 2);
    s.quadraticCurveTo(-ww / 2, hh / 2, -ww / 2, hh / 2 - rad);
    s.lineTo(-ww / 2, -hh / 2 + rad);
    s.quadraticCurveTo(-ww / 2, -hh / 2, -ww / 2 + rad, -hh / 2);
  };
  const shape = new THREE.Shape();
  rr(shape, w, h, 3);
  const inner = new THREE.Path();
  rr(inner, hole, h - 5, hole * 0.42);
  shape.holes.push(inner);
  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false });
  geo.computeVertexNormals();
  return geo;
}

export default function paradise({ length = 240, seed = 177 } = {}) {
  return {
    id: `paradise-${seed}`,
    name: 'Pastel Paradise',
    length,
    env: {
      fog: 0xdfb0a6, density: 0.011,
      skyTop: 0xc89088, skyBot: 0xe8c0b2,
      sun: 0.5, ambient: 0.95, ambientColor: 0xffe4d8,
    },
    audio: { drone: 0.2, pad: 0.65, bells: 0.5, chant: 0.35, wind: 0.1, bright: 0.7, melody: 0.5 },

    build() {
      const g = new THREE.Group();
      const r = rng(seed * 53);

      const pink = tileTexture(0xd8a49a, '#b2807a', 0.06, r);
      pink.repeat.set(3, 3);
      const pinkMat = new THREE.MeshLambertMaterial({ map: pink, color: 0xffd8cc });

      // the receding oval arches
      for (let z = 10; z < length - 6; z += 22) {
        const arch = new THREE.Mesh(archGeometry(30, 24, 15, 3), pinkMat);
        arch.position.set(0, 8, -z);
        g.add(arch);
      }

      // turquoise pool-tile floor
      const aqua = tileTexture(0x3a8fc8, '#2a6a98', 0.08, r);
      aqua.repeat.set(5, Math.round(length / 12));
      const floor = new THREE.Mesh(
        new THREE.PlaneGeometry(30, length + 10),
        new THREE.MeshLambertMaterial({ map: aqua, color: 0xbfe8ff })
      );
      floor.rotation.x = -Math.PI / 2;
      floor.position.set(0, -2.1, -length / 2);
      g.add(floor);

      // cobalt grid skylights overhead between arches
      const sky = tileTexture(0x2244cc, '#0a1430', 0.1, r);
      sky.repeat.set(2, 2);
      for (let z = 21; z < length - 10; z += 22) {
        const sl = new THREE.Mesh(
          new THREE.PlaneGeometry(14, 12),
          new THREE.MeshBasicMaterial({ map: sky })
        );
        sl.rotation.x = Math.PI / 2;
        sl.position.set(0, 19.4, -z);
        g.add(sl);
      }

      // greenery stuffed around the arch shoulders + pink blossoms
      const leafGeos = [];
      for (let z = 10; z < length - 6; z += 22) {
        for (let side = -1; side <= 1; side += 2) {
          for (let i = 0; i < 7; i++) {
            const s = new THREE.SphereGeometry(1.4 + r() * 1.8, 7, 5);
            s.translate(side * (9 + r() * 4), 2 + r() * 12, -z + (r() - 0.5) * 7);
            leafGeos.push(s);
          }
        }
      }
      g.add(new THREE.Mesh(mergeGeometries(leafGeos),
        new THREE.MeshLambertMaterial({ color: 0x1e4a24 })));
      for (let i = 0; i < 40; i++) {
        const bl = glowSprite([0xff6ab8, 0xff8a9a, 0xd86ae8][i % 3], 0.9, 0.5);
        bl.position.set((r() - 0.5) * 24, 2 + r() * 13, -r() * length);
        g.add(bl);
      }

      // the hovering robed figures with star-halo discs
      const figures = [];
      const robeCols = [0xc8a8e8, 0xff7a58, 0xe8e2da, 0xc8a8e8, 0xff7a58, 0xe8e2da];
      for (let i = 0; i < 6; i++) {
        const fig = new THREE.Group();
        const side = i % 2 === 0 ? 1 : -1;
        const z = -(34 + i * ((length - 60) / 6));
        // robe: a soft cone
        const robe = new THREE.Mesh(
          new THREE.ConeGeometry(1.5, 4.6, 9),
          new THREE.MeshLambertMaterial({ color: robeCols[i] })
        );
        robe.position.y = 2.3;
        fig.add(robe);
        // pale head
        const head = new THREE.Mesh(
          new THREE.SphereGeometry(0.52, 10, 8),
          new THREE.MeshLambertMaterial({ color: 0xf2ded0 })
        );
        head.position.y = 4.9;
        fig.add(head);
        // the dark star-halo disc behind the head
        const halo = new THREE.Mesh(
          new THREE.CircleGeometry(1.7, 24),
          new THREE.MeshBasicMaterial({ color: 0x060a18, side: THREE.DoubleSide })
        );
        halo.position.set(0, 5.4, -0.5);
        fig.add(halo);
        const SN = 22;
        const spos = new Float32Array(SN * 3);
        for (let s = 0; s < SN; s++) {
          const a = r() * Math.PI * 2, rad = r() * 1.5;
          spos[s * 3] = Math.cos(a) * rad;
          spos[s * 3 + 1] = 5.4 + Math.sin(a) * rad;
          spos[s * 3 + 2] = -0.45;
        }
        const sg = new THREE.BufferGeometry();
        sg.setAttribute('position', new THREE.BufferAttribute(spos, 3));
        const stars = new THREE.Points(sg, new THREE.PointsMaterial({
          map: sharedGlow(), color: 0xcfe0ff, size: 0.3,
          transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
        }));
        fig.add(stars);
        fig.position.set(side * 6.5, -1 + r(), z);
        fig.rotation.y = -side * 0.5;
        figures.push({ fig, ph: r() * 6, base: fig.position.y });
        g.add(fig);
      }

      return {
        group: g,
        update(t) {
          for (const f of figures)
            f.fig.position.y = f.base + Math.sin(t * 0.5 + f.ph) * 0.5;  // they drift, feet off the floor
        },
      };
    },
  };
}
