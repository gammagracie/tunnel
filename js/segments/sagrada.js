// Sagrada Família — a spur artery. Gaudí's forest-of-stone interior,
// suggested: tree columns that split into branches at the vault, and two
// walls of stained glass — the Nativity side cool (blues/greens), the
// Passion side burning (reds/golds) — each window pouring a pool of
// colored light onto the floor. Heavy chant.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { tunnelShell, tunnelRibs, portalRing, glowSprite, rng } from '../lib/helpers.js';

// A stained-glass panel: cells of kindred hues in a dark stone tracery.
function stainedTexture(hues, r) {
  const w = 96, h = 224;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.fillStyle = '#0b0906';
  g.fillRect(0, 0, w, h);
  const cols = 3, rows = 7, bw = w / cols, bh = h / rows;
  for (let y = 0; y < rows; y++)
    for (let x = 0; x < cols; x++) {
      const hue = hues[Math.floor(r() * hues.length)] + (r() - 0.5) * 24;
      g.fillStyle = `hsl(${hue},${70 + r() * 25}%,${48 + r() * 22}%)`;
      g.fillRect(x * bw + 2, y * bh + 2, bw - 4, bh - 4);
    }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export default function sagrada({ length = 240, seed = 311 } = {}) {
  return {
    id: `sagrada-${seed}`,
    name: 'Sagrada Família',
    length,
    env: {
      fog: 0x141008, density: 0.015,
      skyTop: 0x0a0806, skyBot: 0x141008,
      sun: 0, ambient: 0.55, ambientColor: 0xeedcb0,
    },
    audio: { drone: 0.4, pad: 0.6, bells: 0.5, chant: 0.9, wind: 0, bright: 0.5, melody: 0.45 },

    build() {
      const g = new THREE.Group();
      const r = rng(seed * 97);
      g.add(tunnelShell({ length, radius: 12, color: 0x0d0a07 }));
      g.add(tunnelRibs({ length, radius: 12, step: 16, color: 0x3a2f1e }));

      const mA = portalRing(0xe8c878, 6.2); mA.position.z = -2; g.add(mA);
      const mB = portalRing(0xe8c878, 6.2); mB.position.z = -(length - 2); g.add(mB);

      // floor
      const floor = new THREE.Mesh(
        new THREE.PlaneGeometry(22, length + 8),
        new THREE.MeshLambertMaterial({ color: 0x17120c })
      );
      floor.rotation.x = -Math.PI / 2;
      floor.position.set(0, -2, -length / 2);
      g.add(floor);

      // tree columns: trunk + four canted branches, all merged into one stone mesh
      const colGeos = [];
      for (let z = 16; z < length - 10; z += 16) {
        for (let side = -1; side <= 1; side += 2) {
          const x = side * 6.2;
          const trunk = new THREE.CylinderGeometry(0.42, 0.6, 9.5, 7);
          trunk.translate(x, 2.75, -z);
          colGeos.push(trunk);
          for (let b = 0; b < 4; b++) {
            const az = (b / 4) * Math.PI * 2 + 0.4;
            const br = new THREE.CylinderGeometry(0.16, 0.3, 5.4, 5);
            br.translate(0, 2.7, 0);
            br.rotateX(Math.sin(az) * 0.55);
            br.rotateZ(Math.cos(az) * 0.55);
            br.translate(x, 7.1, -z);
            colGeos.push(br);
          }
        }
      }
      g.add(new THREE.Mesh(mergeGeometries(colGeos),
        new THREE.MeshLambertMaterial({ color: 0xcbbd9e, emissive: 0x1a150c })));

      // stained glass: cool wall left (Nativity), warm wall right (Passion)
      const COOL = [195, 165, 210, 145];       // blues, teals, greens
      const WARM = [8, 28, 45, 352];           // reds, oranges, golds
      const pools = [];
      for (let z = 22; z < length - 14; z += 17) {
        for (let side = -1; side <= 1; side += 2) {
          const hues = side < 0 ? COOL : WARM;
          const win = new THREE.Mesh(
            new THREE.PlaneGeometry(2.4, 7.2),
            new THREE.MeshBasicMaterial({ map: stainedTexture(hues, r) })
          );
          win.position.set(side * 10.6, 5.6, -z - (side < 0 ? 0 : 8));
          win.rotation.y = -side * Math.PI / 2;
          g.add(win);

          // colored light pooled on the floor beneath
          const mid = hues[1];
          const pool = glowSprite(new THREE.Color(`hsl(${mid},80%,60%)`).getHex(), 5.5, 0.22);
          pool.position.set(side * 7.4, -1.4, -z - (side < 0 ? 0 : 8));
          pools.push({ pool, ph: r() * 6 });
          g.add(pool);
        }
      }

      // warm candle glows down the nave + drifting incense motes
      for (let z = 30; z < length - 16; z += 34) {
        const cnd = glowSprite(0xffc878, 1.1, 0.7);
        cnd.position.set((r() - 0.5) * 3, -0.8, -z);
        g.add(cnd);
      }
      const MN = 140;
      const mpos = new Float32Array(MN * 3);
      for (let i = 0; i < MN; i++) {
        mpos[i * 3] = (r() - 0.5) * 16;
        mpos[i * 3 + 1] = r() * 9;
        mpos[i * 3 + 2] = -r() * length;
      }
      const mgeo = new THREE.BufferGeometry();
      mgeo.setAttribute('position', new THREE.BufferAttribute(mpos, 3));
      const motes = new THREE.Points(mgeo, new THREE.PointsMaterial({
        color: 0xe8d0a0, size: 0.04, transparent: true, opacity: 0.5,
        blending: THREE.AdditiveBlending, depthWrite: false,
      }));
      g.add(motes);

      return {
        group: g,
        update(t, dt) {
          for (const p of pools)
            p.pool.material.opacity = 0.18 + 0.07 * Math.sin(t * 0.7 + p.ph);
          const a = mgeo.attributes.position.array;
          for (let i = 0; i < MN; i++) {
            a[i * 3 + 1] -= dt * 0.1;
            if (a[i * 3 + 1] < 0) a[i * 3 + 1] = 9;
          }
          mgeo.attributes.position.needsUpdate = true;
        },
      };
    },
  };
}
