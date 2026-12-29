// Polar Mars — a spur artery off Mars Overlook, styled after HiRISE images
// of the Martian poles: pale frost plains eaten into gold-rimmed
// "swiss-cheese" melt shapes, soft pink dunes crested with dark sand
// cascades that look like rows of burnt trees, and a deep pit crater.
// A sudden burst of alien daylight in the middle of the night ride.
import * as THREE from 'three';
import { glowSprite, sharedGlow, normalTexture, terrain, fbm, smoothstep, rng } from '../lib/helpers.js';

// Swiss-cheese terrain from one tiling noise field: smooth ice, terraced gold
// rims where it has collapsed, rough tan floor inside the pits.
const SIZE = 512;
const field = (u, v) => fbm(u * 5, v * 5, 3, 5) + (fbm(u * 24, v * 24, 2, 24) - 0.5) * 0.035;
const relief = (u, v) => {
  const f = field(u, v), e = smoothstep(0.36, 0.45, f);
  return e * 1.7 + 0.12 * Math.sin(e * 25) * (e > 0.02 && e < 0.98 ? 1 : 0)
    + (1 - e) * 0.5 * fbm(u * 40, v * 40, 2, 40);
};
function frostTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = SIZE;
  const g = c.getContext('2d'), img = g.createImageData(SIZE, SIZE), d = img.data;
  for (let y = 0; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++) {
      const u = x / SIZE, v = y / SIZE, e = smoothstep(0.36, 0.45, field(u, v));
      const n = fbm(u * 32, v * 32, 3, 32), rim = Math.sin(Math.PI * e), i = (y * SIZE + x) * 4;
      const ring = rim * (0.65 + 0.35 * Math.sin(e * 25));
      d[i] = (112 + e * 108 + n * 26) * (1 - ring) + 176 * ring;
      d[i + 1] = (94 + e * 124 + n * 26) * (1 - ring) + 130 * ring;
      d[i + 2] = (72 + e * 160 + n * 24) * (1 - ring) + 40 * ring;
      d[i + 3] = 255;
    }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

export default function marsvista({ length = 240, seed = 733 } = {}) {
  return {
    id: `marsvista-${seed}`,
    name: 'Polar Mars',
    length,
    env: {
      fog: 0xd8b49e, density: 0.0085,
      skyTop: 0x9a6a58, skyBot: 0xe8c4a8,
      sun: 0.8, clouds: 0.35, lamp: 0.1, ambient: 0.55, ambientColor: 0xffe0cc,
    },
    audio: { drone: 0.25, pad: 0.3, bells: 0.15, chant: 0, wind: 0.9, bright: 0.8, melody: 0.35 },

    build() {
      const g = new THREE.Group();
      const r = rng(seed * 31);

      // the frost plain, swiss-cheese terrain stretching away on both sides
      const ftex = frostTexture(), fnorm = normalTexture(relief, SIZE, 1.1);
      // real hole in the ice where the pit crater sinks through it
      const pit = { x: 42, z: -length * 0.55 };
      const PW = 182, z0 = -length / 2, hl = length / 2 + 80;
      const sheet = new THREE.Shape([[-PW, -hl], [PW, -hl], [PW, hl], [-PW, hl]].map(([a, b]) => new THREE.Vector2(a, b)));
      sheet.holes.push(new THREE.Path().absarc(pit.x, -(pit.z - z0), 17, 0, Math.PI * 2, true));
      ftex.repeat.set(1 / 52, 1 / 52); fnorm.repeat.set(1 / 52, 1 / 52);
      const plain = new THREE.Mesh(
        new THREE.ShapeGeometry(sheet, 64),
        new THREE.MeshPhongMaterial({ map: ftex, normalMap: fnorm, specular: 0x556070, shininess: 30 })
      );
      plain.rotation.x = -Math.PI / 2;
      plain.position.set(0, -6, z0);
      g.add(plain);

      // a sea of dunes breaking over the ice: sharp crests, soft windward backs
      const duneAt = (x, z) => {
        const w = fbm(x * 0.02 + 5, z * 0.02 + 5, 3);
        const ph = x * 0.045 + z * 0.028 + w * 7, s = ph - Math.floor(ph);
        const ridge = s < 0.72 ? smoothstep(0, 0.72, s) : 1 - smoothstep(0.72, 1, s);
        const amount = smoothstep(9, 46, Math.abs(x)) * smoothstep(0.34, 0.6, fbm(x * 0.013 + 60, z * 0.013 + 60, 3));
        const clear = smoothstep(20, 40, Math.hypot(x - pit.x, z - pit.z));
        const sunk = 1 - smoothstep(16, 24, Math.hypot(x - pit.x, z - pit.z));   // clear of the pit shaft
        return { h: -6.8 - sunk * 20 + amount * clear * (2 + ridge * 11), crest: ridge * amount * clear };
      };
      const pink = new THREE.Color(0xd99a84), shadow = new THREE.Color(0xa8604c), ice = new THREE.Color(0xd8e6ec);
      g.add(terrain({
        width: 420, near: 80, far: -length - 80, nx: 150, nz: 190,
        height: (x, z) => duneAt(x, z).h,
        paint(x, z, h, c) {
          const n = fbm(x * 0.11, z * 0.11, 3), { crest } = duneAt(x, z);
          c.copy(shadow).lerp(pink, 0.35 + n * 0.8).lerp(ice, smoothstep(0.58, 0.85, crest) * smoothstep(0.4, 0.62, n) * 0.8);
        },
      }));

      // dark sand cascading off the crests — the rows that read as burnt trees
      const sprigs = [];
      for (let tries = 0; tries < 9000 && sprigs.length < 900; tries++) {
        const x = (r() - 0.5) * 220, z = -r() * (length + 40) + 10, d = duneAt(x, z);
        if (d.crest < 0.72 || fbm(x * 0.07 + 9, z * 0.07, 2) < 0.52) continue;
        sprigs.push([x, d.h, z]);
      }
      const trees = new THREE.InstancedMesh(new THREE.ConeGeometry(0.16, 1, 5),
        new THREE.MeshLambertMaterial({ color: 0x2a140c }), sprigs.length);
      const dummy = new THREE.Object3D();
      sprigs.forEach(([x, y, z], i) => {
        const h = 1 + r() * 2.2;
        dummy.position.set(x, y + h * 0.4, z);
        dummy.rotation.set((r() - 0.5) * 0.3, 0, (r() - 0.5) * 0.3);
        dummy.scale.set(1, h, 1);
        dummy.updateMatrix(); trees.setMatrixAt(i, dummy.matrix);
      });
      trees.frustumCulled = false;
      g.add(trees);

      // the pit crater: terraced, dust-gold walls dropping into shadow
      {
        const px = pit.x, pz = pit.z, S = 96, prof = [[23, -6.3], [19.5, -5.5], [17, -5.3], [15.4, -6.6], [14.4, -9], [13, -11], [12.2, -14], [9.5, -17], [6, -19], [0.01, -19.4]];
        const curve = new THREE.SplineCurve(prof.map(([a, b]) => new THREE.Vector2(a, b)));
        const pos = [], col = [], idx = [], c = new THREE.Color(), gold = new THREE.Color(0xa87c34), dark = new THREE.Color(0x120a08);
        for (let k = 0; k <= 60; k++) {
          const p = curve.getPoint(k / 60);
          for (let a = 0; a <= S; a++) {
            const th = (a % S) / S * Math.PI * 2, n = fbm(Math.cos(th) * 5 + 20, Math.sin(th) * 5 + 20 + k * 0.12, 4);
            const rad = p.x * (0.93 + n * 0.14);
            pos.push(px + Math.cos(th) * rad, p.y + (n - 0.5) * 0.9 * Math.min(1, p.x / 12), pz + Math.sin(th) * rad);
            c.copy(gold).multiplyScalar(0.7 + n * 0.7 + 0.12 * Math.sin(p.y * 5)).lerp(dark, smoothstep(-8, -17, p.y));
            col.push(c.r, c.g, c.b);
            if (k < 60 && a < S) { const q = k * (S + 1) + a; idx.push(q, q + 1, q + S + 1, q + 1, q + S + 2, q + S + 1); }
          }
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
        geo.setIndex(idx); geo.computeVertexNormals();
        g.add(new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })));
        // a glint of ice at the bottom of the pit
        const glint = glowSprite(0xcfe4f4, 4, 0.5);
        glint.position.set(px + 3, -16, pz - 2);
        g.add(glint);
      }

      // a pale sun low in the haze
      const sun = glowSprite(0xffeedd, 14, 0.85);
      sun.position.set(-120, 34, -length - 140);
      g.add(sun);

      // wind-borne frost dust
      const DN = 220;
      const dpos = new Float32Array(DN * 3);
      const dspd = new Float32Array(DN);
      for (let i = 0; i < DN; i++) {
        dpos[i * 3] = (r() - 0.5) * 120;
        dpos[i * 3 + 1] = -5 + r() * 16;
        dpos[i * 3 + 2] = -r() * length;
        dspd[i] = 1 + r() * 3;
      }
      const dgeo = new THREE.BufferGeometry();
      dgeo.setAttribute('position', new THREE.BufferAttribute(dpos, 3));
      const dust = new THREE.Points(dgeo, new THREE.PointsMaterial({
        map: sharedGlow(), color: 0xfff0e0, size: 0.3,
        transparent: true, opacity: 0.4,
        blending: THREE.AdditiveBlending, depthWrite: false,
      }));
      g.add(dust);

      return {
        group: g,
        update(t, dt) {
          const a = dgeo.attributes.position.array;
          for (let i = 0; i < DN; i++) {
            a[i * 3] += dspd[i] * dt;                 // frost dust rides the wind
            if (a[i * 3] > 60) a[i * 3] = -60;
          }
          dgeo.attributes.position.needsUpdate = true;
        },
      };
    },
  };
}
