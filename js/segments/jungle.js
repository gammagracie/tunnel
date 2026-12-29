// Jungle — a deep rainforest passage. The track runs beneath a dense canopy:
// layered leaf silhouettes close overhead, hanging vines brush past, green
// god-rays slant through gaps, bioluminescent flowers glow in the understory
// and fireflies drift everywhere. Misty, humid, alive.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { glowSprite, sharedGlow, gradientTexture, wallNormals, rng } from '../lib/helpers.js';

// Painted frond/leaf-cluster texture on transparent canvas.
function frondTexture(r, fill) {
  const w = 256, h = 256;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.translate(w / 2, h);
  const [cr, cg, cb] = fill.match(/\d+/g).map(Number);
  const shade = (k) => `rgb(${cr * k | 0},${cg * k | 0},${cb * k | 0})`;
  for (let i = 0; i < 11; i++) {                      // fan of long leaves, lit along the rib
    const a = (i - 5) * 0.25 + (r() - 0.5) * 0.12;
    const len = h * (0.55 + r() * 0.4), wd = 11 + r() * 9, k = 0.9 + r() * 0.8;
    g.save();
    g.rotate(a);
    const grad = g.createLinearGradient(-wd, 0, wd, 0);
    grad.addColorStop(0, shade(k * 0.6)); grad.addColorStop(0.48, shade(k * 1.5));
    grad.addColorStop(0.52, shade(k * 0.8)); grad.addColorStop(1, shade(k * 1.2));
    g.fillStyle = grad;
    g.beginPath();
    g.moveTo(0, 0);
    g.quadraticCurveTo(-wd * 1.5, -len * 0.5, 0, -len);
    g.quadraticCurveTo(wd * 1.5, -len * 0.5, 0, 0);
    g.fill();
    g.strokeStyle = shade(k * 2.1); g.lineWidth = 1.4;
    g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -len * 0.95); g.stroke();
    g.lineWidth = 0.6;
    for (let v = 0.15; v < 0.9; v += 0.08) {
      g.beginPath(); g.moveTo(-wd * 0.6, -len * (v + 0.05)); g.lineTo(0, -len * v); g.lineTo(wd * 0.6, -len * (v + 0.05)); g.stroke();
    }
    g.restore();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;   // keep the painted greens dark
  return t;
}

export default function jungle({ length = 230, seed = 47 } = {}) {
  return {
    id: `jungle-${seed}`,
    name: 'Deep Jungle',
    length,
    env: {
      fog: 0x12351f, density: 0.024,
      skyTop: 0x0c2a18, skyBot: 0x1f5230,
      sun: 0.3, lamp: 1.1, ambient: 0.75, ambientColor: 0x7fb573,
    },
    audio: { drone: 0.3, pad: 0.4, bells: 0.45, chant: 0.15, wind: 0.5, bright: 0.55, melody: 0.35 },

    build() {
      const g = new THREE.Group();
      const r = rng(seed * 991);

      // ground far below (we're suspended) — dark undergrowth
      const moss = wallNormals('rock').clone();
      moss.repeat.set(14, 14); moss.needsUpdate = true;
      const ground = new THREE.Mesh(
        new THREE.PlaneGeometry(260, length + 30),
        new THREE.MeshPhongMaterial({ color: 0x1c3a20, shininess: 4, normalMap: moss })
      );
      ground.rotation.x = -Math.PI / 2;
      ground.position.set(0, -20, -length / 2);
      g.add(ground);

      // canopy ceiling: big dark leaf planes overlapping just above the cab
      const canopyTex = frondTexture(r, 'rgb(20,62,30)');
      const canopyTex2 = frondTexture(r, 'rgb(30,84,38)');
      const canopyMat = (tex) => new THREE.MeshLambertMaterial({
        map: tex, alphaTest: 0.45, side: THREE.DoubleSide,
      });
      // fronds arch under their own weight
      const frondGeo = new THREE.PlaneGeometry(1, 1, 6, 10);
      {
        const p = frondGeo.attributes.position;
        for (let i = 0; i < p.count; i++) {
          const v = p.getY(i) + 0.5, x = p.getX(i);
          p.setZ(i, 0.42 * v * v - 0.35 * x * x);
          p.setY(i, p.getY(i) - 0.16 * v * v * v);
        }
        frondGeo.computeVertexNormals();
      }
      const leaves = [];
      for (let z = 0; z < length; z += 7) {
        const m = new THREE.Mesh(frondGeo, canopyMat(r() < 0.5 ? canopyTex : canopyTex2));
        m.scale.setScalar(14 + r() * 8);
        m.position.set((r() - 0.5) * 14, 7.5 + r() * 4, -z - r() * 6);
        m.rotation.set(-Math.PI / 2 + (r() - 0.5) * 0.7, r() * Math.PI, 0);
        g.add(m);
      }

      // wall foliage: frond fans crowding both sides (closer than other rooms —
      // the jungle presses in)
      const wallTexA = frondTexture(r, 'rgb(34,96,46)');
      const wallTexB = frondTexture(r, 'rgb(62,122,48)');
      for (let z = 4; z < length; z += 6) {
        for (const side of [-1, 1]) {
          if (r() < 0.12) continue;
          const s = 6 + r() * 8;
          const m = new THREE.Mesh(frondGeo, canopyMat(r() < 0.5 ? wallTexA : wallTexB));
          m.scale.setScalar(s);
          m.position.set(side * (6 + r() * 6), -3 + r() * 8, -z);
          m.rotation.y = -side * (Math.PI / 2) + (r() - 0.5) * 0.9;
          m.rotation.z = (r() - 0.5) * 0.8;
          leaves.push({ m, z: m.rotation.z, ph: r() * 6 });
          g.add(m);
        }
      }

      // giant trunks with flared buttress roots and strangler ridges
      const trunkGeos = [];
      for (let z = 8; z < length; z += 11) {
        const side = r() < 0.5 ? -1 : 1, rad = 0.9 + r() * 1.3;
        const tk = new THREE.CylinderGeometry(rad * 0.75, rad, 46, 20, 26, true), p = tk.attributes.position;
        for (let i = 0; i < p.count; i++) {
          const a = Math.atan2(p.getZ(i), p.getX(i)), y = p.getY(i) + 23;
          const k = 1 + 0.13 * Math.sin(a * 5 + y * 0.25) + 1.6 * Math.exp(-y * 0.28) * (0.6 + 0.4 * Math.sin(a * 5));
          p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k);
        }
        tk.computeVertexNormals();
        tk.translate(side * (8.5 + r() * 9), 3, -z);
        trunkGeos.push(tk);
      }
      // ranks of thinner trees fading into the mist behind them
      for (let i = 0; i < 130; i++) {
        const rad = 0.3 + r() * 0.7, tk = new THREE.CylinderGeometry(rad * 0.7, rad, 60, 8, 1, true);
        tk.rotateZ((r() - 0.5) * 0.12);
        tk.translate((r() < 0.5 ? -1 : 1) * (19 + r() * 42), 8, -r() * (length + 30) + 10);
        trunkGeos.push(tk);
      }
      const bark = wallNormals('rock').clone();
      bark.repeat.set(2, 9); bark.needsUpdate = true;
      g.add(new THREE.Mesh(mergeGeometries(trunkGeos),
        new THREE.MeshPhongMaterial({ color: 0x4a3a26, shininess: 6, normalMap: bark })));

      // hanging vines: thin dark cylinders at varying depths, some close enough
      // to whip past the canopy edge
      const vineGeos = [];
      for (let i = 0; i < 90; i++) {
        const len = 3 + r() * 9;
        const v = new THREE.CylinderGeometry(0.02 + r() * 0.035, 0.015, len, 4);
        const side = r() < 0.5 ? -1 : 1;
        v.translate(side * (1.8 + r() * 7), 9 - len / 2 - r() * 2, -r() * length);
        vineGeos.push(v);
      }
      g.add(new THREE.Mesh(mergeGeometries(vineGeos),
        new THREE.MeshLambertMaterial({ color: 0x1a3320 })));

      // god-rays slanting through canopy gaps
      const rayTex = gradientTexture([
        [0, 'rgba(220,255,190,0.0)'], [0.25, 'rgba(210,255,180,0.28)'],
        [0.8, 'rgba(190,240,160,0.06)'], [1, 'rgba(190,240,160,0)'],
      ]);
      const rays = [];
      for (let z = 18; z < length - 10; z += 26 + r() * 18) {
        const m = new THREE.Mesh(
          new THREE.CylinderGeometry(0.5, 1.6 + r() * 1.4, 24, 18, 1, true),
          new THREE.MeshBasicMaterial({
            map: rayTex, transparent: true, depthWrite: false,
            blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
          })
        );
        m.position.set((r() - 0.5) * 10, 0, -z);
        m.rotation.z = 0.3 + r() * 0.25;
        rays.push({ m, ph: r() * 6 });
        g.add(m);
      }

      // bioluminescent flowers in the understory (teal / magenta glows)
      const flowers = [];
      for (let i = 0; i < 46; i++) {
        const color = r() < 0.6 ? 0x3fe8c8 : 0xe86bd8;
        const s = glowSprite(color, 0.5 + r() * 0.9, 0.8);
        const side = r() < 0.5 ? -1 : 1;
        s.position.set(side * (3 + r() * 8), -2 - r() * 10, -r() * length);
        flowers.push({ s, ph: r() * 6, rate: 0.4 + r() * 0.8 });
        g.add(s);
      }

      // fireflies: small warm points drifting through the corridor
      const FN = 260;
      const fpos = new Float32Array(FN * 3);
      const fph = new Float32Array(FN * 2);
      for (let i = 0; i < FN; i++) {
        fpos[i * 3] = (r() - 0.5) * 14;
        fpos[i * 3 + 1] = -2 + r() * 9;
        fpos[i * 3 + 2] = -r() * length;
        fph[i * 2] = r() * Math.PI * 2;
        fph[i * 2 + 1] = 0.5 + r();
      }
      const fgeo = new THREE.BufferGeometry();
      fgeo.setAttribute('position', new THREE.BufferAttribute(fpos, 3));
      const fireflies = new THREE.Points(fgeo, new THREE.PointsMaterial({
        map: sharedGlow(), color: 0xd8ff9a, size: 0.14,
        transparent: true, opacity: 0.9,
        blending: THREE.AdditiveBlending, depthWrite: false,
      }));
      g.add(fireflies);
      const fbase = fpos.slice();

      // low mist layer drifting between the trunks
      const mist = [];
      for (let i = 0; i < 12; i++) {
        const s = glowSprite(0x9fd8a8, 8 + r() * 9, 0.05);
        s.position.set((r() - 0.5) * 16, -4 - r() * 6, -r() * length);
        mist.push({ s, v: 0.2 + r() * 0.3 });
        g.add(s);
      }

      return {
        group: g,
        update(t, dt) {
          for (const l of leaves) l.m.rotation.z = l.z + Math.sin(t * 0.9 + l.ph) * 0.045;
          for (const f of flowers)
            f.s.material.opacity = 0.4 + 0.45 * Math.sin(t * f.rate + f.ph);
          for (const ry of rays)
            ry.m.material.opacity = 0.15 + 0.07 * Math.sin(t * 0.3 + ry.ph);
          const a = fgeo.attributes.position.array;
          for (let i = 0; i < FN; i++) {
            const ph = fph[i * 2] + t * fph[i * 2 + 1];
            a[i * 3] = fbase[i * 3] + Math.sin(ph) * 0.8;
            a[i * 3 + 1] = fbase[i * 3 + 1] + Math.sin(ph * 0.7 + 1) * 0.5;
          }
          fgeo.attributes.position.needsUpdate = true;
          for (const m of mist) {
            m.s.position.x += m.v * dt;
            if (m.s.position.x > 10) m.s.position.x = -10;
          }
        },
      };
    },
  };
}
