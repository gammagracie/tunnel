// Pastel Paradise — a spur artery, styled after a 1980 movie heaven:
// nested pink-tiled oval arches receding forever, indoor-garden greenery,
// cobalt grid skylights, a turquoise pool-tile floor, and robed figures
// hovering in the colonnade wearing dark star-halo discs.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { glowSprite, sharedGlow, normalTexture, fbm, rng } from '../lib/helpers.js';

function tileTexture(base, grout, variance, r) {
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
  const geo = new THREE.ExtrudeGeometry(shape, { depth, curveSegments: 20, bevelEnabled: true, bevelThickness: 0.5, bevelSize: 0.5, bevelSegments: 5 });
  geo.computeVertexNormals();
  return geo;
}

export default function paradise({ length = 240, seed = 177 } = {}) {
  return {
    id: `paradise-${seed}`,
    name: 'Pastel Paradise',
    length,
    env: {
      fog: 0x5a3350, density: 0.011,
      skyTop: 0x05071a, skyBot: 0x4a2a4c,
      sun: 0.35, stars: 1, lamp: 1.2, ambient: 0.95, ambientColor: 0xffe4d8,
    },
    audio: { drone: 0.2, pad: 0.65, bells: 0.5, chant: 0.35, wind: 0.1, bright: 0.7, melody: 0.5 },

    build() {
      const g = new THREE.Group();
      const r = rng(seed * 53);

      const pink = tileTexture(0xf0c8c8, '#c08c94', 0.06, r);
      pink.repeat.set(0.11, 0.11);
      const pinkMat = new THREE.MeshPhongMaterial({ map: pink, color: 0xf4dcdc, specular: 0x443338, shininess: 50 });

      // the receding oval arches
      for (let z = 10; z < length - 6; z += 22) {
        const arch = new THREE.Mesh(archGeometry(30, 24, 15, 3), pinkMat);
        arch.position.set(0, 8, -z);
        g.add(arch);
      }

      // turquoise pool-tile floor
      const aqua = tileTexture(0x3a8fc8, '#2a6a98', 0.08, r);
      aqua.repeat.set(5, Math.round(length / 12));
      const ripple = normalTexture((u, v) => 0.5 * fbm(u * 5, v * 5, 3, 5), 128, 2.2);
      ripple.repeat.set(4, length / 8);
      const floor = new THREE.Mesh(
        new THREE.PlaneGeometry(30, length + 10),
        new THREE.MeshPhongMaterial({ map: aqua, color: 0xbfe8ff, specular: 0x3a4a5a, shininess: 60, normalMap: ripple })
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
          new THREE.MeshBasicMaterial({ map: sky, color: 0x8888aa })
        );
        sl.rotation.x = Math.PI / 2;
        sl.position.set(0, 19.4, -z);
        g.add(sl);
      }

      // hedges walling the garden in on both sides, thick with leaves
      const leaf = new THREE.PlaneGeometry(0.62, 1.5, 1, 3);
      leaf.translate(0, 0.75, 0);
      {
        const p = leaf.attributes.position;
        for (let i = 0; i < p.count; i++) {
          const v = p.getY(i) / 1.5;
          p.setX(i, p.getX(i) * Math.sin(Math.PI * (0.12 + v * 0.86)));
          p.setZ(i, v * v * 0.5);
        }
        leaf.computeVertexNormals();
      }
      const LN = 7500, dummy = new THREE.Object3D(), tint = new THREE.Color();
      const foliage = new THREE.InstancedMesh(leaf,
        new THREE.MeshPhongMaterial({ color: 0xffffff, specular: 0x223322, shininess: 20, side: THREE.DoubleSide }), LN);
      for (let i = 0; i < LN; i++) {
        const side = i % 2 ? 1 : -1, z = -r() * length, y = -2 + Math.pow(r(), 1.3) * 15;
        const bulge = fbm(z * 0.18 + side * 40, y * 0.22, 3);
        dummy.position.set(side * (15.2 - bulge * 6.5 + r() * 1.2), y, z);
        dummy.rotation.set(r() * 2.6 - 0.8, r() * 6.28, (r() - 0.5) * 1.6);
        dummy.scale.setScalar(0.8 + r() * 1.1);
        dummy.updateMatrix(); foliage.setMatrixAt(i, dummy.matrix);
        foliage.setColorAt(i, tint.setHSL(0.31 + r() * 0.08, 0.5, 0.08 + bulge * 0.2 + r() * 0.05));
      }
      g.add(foliage);
      // deep shade behind the leaves, so the hedge reads as solid
      for (const side of [-1, 1]) {
        const shade = new THREE.Mesh(new THREE.PlaneGeometry(length, 15), new THREE.MeshBasicMaterial({ color: 0x030a06 }));
        shade.rotation.y = -side * Math.PI / 2;
        shade.position.set(side * 15.4, 5, -length / 2);
        g.add(shade);
      }
      const FN = 420, petals = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.2, 1),
        new THREE.MeshPhongMaterial({ color: 0xffffff, emissive: 0x401028, shininess: 30 }), FN);
      for (let i = 0; i < FN; i += 7) {
        const side = r() < 0.5 ? 1 : -1, z = -r() * length, y = -1 + r() * 12;
        const x = side * (14 - fbm(z * 0.18 + side * 40, y * 0.22, 3) * 6.5);
        tint.setHSL(0.9 + r() * 0.07, 0.85, 0.55 + r() * 0.15);
        for (let k = 0; k < 7; k++) {
          dummy.position.set(x + (r() - 0.5) * 0.8, y + (r() - 0.5) * 0.8, z + (r() - 0.5) * 0.8);
          dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(0.8 + r());
          dummy.updateMatrix(); petals.setMatrixAt(i + k, dummy.matrix); petals.setColorAt(i + k, tint);
        }
      }
      g.add(petals);
      foliage.frustumCulled = petals.frustumCulled = false;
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
        // robe: heavy cloth falling in folds, trailing to a taper as they float
        const prof = [[0.05, -0.7], [0.75, -0.3], [1.35, 0.3], [1.2, 1.4], [0.95, 2.6], [0.85, 3.6], [0.7, 4.1], [0.28, 4.4]];
        const robeGeo = new THREE.LatheGeometry(new THREE.SplineCurve(prof.map(([a, b]) => new THREE.Vector2(a, b))).getPoints(26), 60);
        {
          const p = robeGeo.attributes.position;
          for (let v = 0; v < p.count; v++) {
            const a = Math.atan2(p.getZ(v), p.getX(v)), y = p.getY(v), low = Math.max(0, 1 - y / 4.2);
            const k = 1 + low * (0.16 * Math.sin(a * 9 + y * 0.6) + 0.08 * Math.sin(a * 17));
            p.setX(v, p.getX(v) * k); p.setZ(v, p.getZ(v) * k * 0.8);
          }
          robeGeo.computeVertexNormals();
        }
        const cloth = new THREE.MeshPhongMaterial({ color: robeCols[i], shininess: 14, side: THREE.DoubleSide });
        fig.add(new THREE.Mesh(robeGeo, cloth));
        const lacquer = new THREE.MeshPhongMaterial({ color: robeCols[i], specular: 0x666666, shininess: 90, side: THREE.DoubleSide });
        // pointed hood, open at the face
        const hood = new THREE.Mesh(new THREE.LatheGeometry(
          [[0.95, 3.95], [0.72, 4.5], [0.66, 5], [0.5, 5.55], [0.22, 6.2], [0.02, 7]].map(([a, b]) => new THREE.Vector2(a, b)),
          40, 0.62, Math.PI * 2 - 1.24), lacquer);
        fig.add(hood);
        const head = new THREE.Mesh(new THREE.SphereGeometry(0.46, 24, 18),
          new THREE.MeshPhongMaterial({ color: 0xf2c8b8, emissive: 0x2a1414, shininess: 40 }));
        head.scale.set(0.85, 1.2, 0.9);
        head.position.set(0, 4.85, 0.08);
        fig.add(head);
        // the star-field halo, a deep dish with a lacquered rim
        const halo = new THREE.Mesh(
          new THREE.CircleGeometry(1.9, 48),
          new THREE.MeshBasicMaterial({ color: 0x060a18, side: THREE.DoubleSide })
        );
        halo.position.set(0, 5.6, -0.6);
        fig.add(halo);
        const rim = new THREE.Mesh(new THREE.TorusGeometry(1.95, 0.13, 12, 60), lacquer);
        rim.position.copy(halo.position);
        fig.add(rim);
        const SN = 22;
        const spos = new Float32Array(SN * 3);
        for (let s = 0; s < SN; s++) {
          const a = r() * Math.PI * 2, rad = r() * 1.5;
          spos[s * 3] = Math.cos(a) * rad;
          spos[s * 3 + 1] = 5.6 + Math.sin(a) * rad;
          spos[s * 3 + 2] = -0.5;
        }
        const sg = new THREE.BufferGeometry();
        sg.setAttribute('position', new THREE.BufferAttribute(spos, 3));
        const stars = new THREE.Points(sg, new THREE.PointsMaterial({
          map: sharedGlow(), color: 0xcfe0ff, size: 0.42,
          transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
        }));
        fig.add(stars);
        fig.position.set(side * 4.6, -1 + r(), z);
        fig.rotation.y = -side * 0.7;
        figures.push({ fig, ph: r() * 6, base: fig.position.y });
        g.add(fig);
      }

      return {
        group: g,
        update(t) {
          ripple.offset.set(t * 0.012, t * 0.02);
          for (const f of figures)
            f.fig.position.y = f.base + Math.sin(t * 0.5 + f.ph) * 0.5;  // they drift, feet off the floor
        },
      };
    },
  };
}
