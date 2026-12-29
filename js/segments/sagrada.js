// Sagrada Família — a spur artery. Gaudí's forest-of-stone interior,
// suggested: tree columns that split into branches at the vault, and two
// walls of stained glass — the Nativity side cool (blues/greens), the
// Passion side burning (reds/golds) — each window pouring a pool of
// colored light onto the floor. Heavy chant.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { tunnelShell, tunnelRibs, portalRing, glowSprite, gradientTexture, wallNormals, rng } from '../lib/helpers.js';

// A stained-glass panel: cells of kindred hues in a dark stone tracery.
function stainedTexture(hues, r) {
  const w = 256, h = 512;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.fillStyle = '#0b0906';
  g.fillRect(0, 0, w, h);
  // shards of glass on a jittered grid, leaded together
  const cols = 8, rows = 18, pt = [];
  for (let y = 0; y <= rows; y++) for (let x = 0; x <= cols; x++)
    pt.push([(x + (x % cols ? (r() - 0.5) * 0.7 : 0)) * w / cols, (y + (y % rows ? (r() - 0.5) * 0.7 : 0)) * h / rows]);
  g.lineWidth = 3; g.strokeStyle = '#0b0906';
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const i = y * (cols + 1) + x, q = [pt[i], pt[i + 1], pt[i + cols + 2], pt[i + cols + 1]];
    for (const tri of [[q[0], q[1], q[2]], [q[0], q[2], q[3]]]) {
      const hue = hues[Math.floor(r() * hues.length)] + (r() - 0.5) * 24;
      g.fillStyle = `hsl(${hue},${75 + r() * 25}%,${26 + r() * 30}%)`;
      g.beginPath(); tri.forEach(([a, b], k) => (k ? g.lineTo(a, b) : g.moveTo(a, b))); g.closePath(); g.fill(); g.stroke();
    }
  }
  // rose at the centre
  for (let k = 0; k < 12; k++) {
    const a = k / 12 * Math.PI * 2;
    g.fillStyle = `hsl(${hues[k % hues.length]},95%,62%)`;
    g.beginPath(); g.ellipse(w / 2 + Math.cos(a) * 52, h * 0.36 + Math.sin(a) * 52, 34, 11, a, 0, 7); g.fill(); g.stroke();
  }
  g.fillStyle = '#ffe9b0'; g.beginPath(); g.arc(w / 2, h * 0.36, 16, 0, 7); g.fill(); g.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// tall pointed window curving with the wall
function lancetGeometry(side) {
  const geo = new THREE.PlaneGeometry(1, 1, 10, 24), p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const v = p.getY(i) + 0.5, taper = v < 0.68 ? 1 : Math.sqrt(Math.max(0, 1 - Math.pow((v - 0.68) / 0.32, 2)));
    const phi = 0.06 + v * 0.78;
    p.setXYZ(i, side * Math.cos(phi) * 11.7, Math.sin(phi) * 11.7, side * p.getX(i) * 6.4 * taper);
  }
  return geo;
}

// Gaudí's double-twist column: star section that turns as it rises
function flutedTrunk() {
  const geo = new THREE.CylinderGeometry(0.42, 0.62, 9.5, 32, 12, true), p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const a = Math.atan2(p.getZ(i), p.getX(i)), k = 1 + 0.09 * Math.cos(a * 8 + p.getY(i) * 0.35);
    p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k);
  }
  geo.computeVertexNormals();
  return geo;
}

export default function sagrada({ length = 240, seed = 311 } = {}) {
  return {
    id: `sagrada-${seed}`,
    name: 'Sagrada Família',
    length,
    env: {
      fog: 0x141008, density: 0.015,
      skyTop: 0x0a0806, skyBot: 0x141008,
      sun: 0, lamp: 1.1, ambient: 0.8, ambientColor: 0xeedcb0,
    },
    audio: { drone: 0.4, pad: 0.6, bells: 0.5, chant: 0.9, wind: 0, bright: 0.5, melody: 0.45 },

    build() {
      const g = new THREE.Group();
      const r = rng(seed * 97);
      g.add(tunnelShell({ length, radius: 12, color: 0x8a7452, style: 'stone', light: 0.36 }));
      g.add(tunnelRibs({ length, radius: 12, step: 16, color: 0x9a8258, thick: 0.4, sides: 32 }));

      const mA = portalRing(0xe8c878, 6.2); mA.position.z = -2; g.add(mA);
      const mB = portalRing(0xe8c878, 6.2); mB.position.z = -(length - 2); g.add(mB);

      // floor
      const floor = new THREE.Mesh(
        new THREE.PlaneGeometry(22, length + 8),
        new THREE.MeshPhongMaterial({ color: 0x5a4a34, specular: 0xffe0b0, shininess: 70 })
      );
      floor.rotation.x = -Math.PI / 2;
      floor.position.set(0, -2, -length / 2);
      g.add(floor);

      // tree columns: trunk + four canted branches, all merged into one stone mesh
      const colGeos = [];
      const grain = wallNormals('rock').clone(); grain.repeat.set(1, 3); grain.needsUpdate = true;
      for (let z = 16; z < length - 10; z += 16) {
        for (let side = -1; side <= 1; side += 2) {
          const x = side * 6.2;
          const trunk = flutedTrunk();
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
        new THREE.MeshPhongMaterial({ color: 0xcbbd9e, emissive: 0x1a150c, shininess: 18, normalMap: grain })));

      // stained glass: cool wall left (Nativity), warm wall right (Passion)
      const COOL = [195, 165, 210, 145];       // blues, teals, greens
      const WARM = [8, 28, 45, 352];           // reds, oranges, golds
      const pools = [];
      const beamGeo = new THREE.CylinderGeometry(1.5, 2.3, 12.5, 20, 1, true);
      const beamTex = gradientTexture([[0, 'rgba(255,255,255,0.6)'], [0.5, 'rgba(255,255,255,0.22)'], [1, 'rgba(255,255,255,0)']]);
      for (let z = 22; z < length - 14; z += 17) {
        for (let side = -1; side <= 1; side += 2) {
          const hues = side < 0 ? COOL : WARM;
          const win = new THREE.Mesh(
            lancetGeometry(side),
            new THREE.MeshBasicMaterial({ map: stainedTexture(hues, r), side: THREE.DoubleSide })
          );
          win.position.z = -z - (side < 0 ? 0 : 8);
          g.add(win);

          // the window's colour falling across the nave as a visible beam
          const beam = new THREE.Mesh(beamGeo, new THREE.MeshBasicMaterial({
            map: beamTex, color: new THREE.Color(`hsl(${hues[1]},85%,60%)`), transparent: true,
            blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, opacity: 0.2,
          }));
          beam.position.set(side * 6.4, 2.6, win.position.z);
          beam.rotation.z = -side * 0.82;
          g.add(beam);

          // colored light pooled on the floor beneath
          const mid = hues[1];
          const pool = glowSprite(new THREE.Color(`hsl(${mid},80%,60%)`).getHex(), 5.5, 0.22);
          pool.position.set(side * 7.4, -1.4, -z - (side < 0 ? 0 : 8));
          pools.push({ pool, ph: r() * 6 });
          g.add(pool);
        }
      }

      // the vault: hyperboloid stars, gold-hearted, between the branch crowns
      const starGeos = [];
      for (let z = 8; z < length - 6; z += 8)
        for (const x of [-4.2, 0, 4.2]) {
          const st = new THREE.CylinderGeometry(0.35, 1.7, 1.1, 16, 1, true), p = st.attributes.position;
          for (let i = 0; i < p.count; i++) {
            const a = Math.atan2(p.getZ(i), p.getX(i)), k = p.getY(i) < 0 ? 0.72 + 0.28 * Math.cos(a * 8) : 1;
            p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k);
          }
          st.translate(x, 11.2 - Math.abs(x) * 0.22, -z);
          starGeos.push(st);
        }
      const vault = new THREE.Mesh(mergeGeometries(starGeos), new THREE.MeshPhongMaterial({
        color: 0xffd98a, emissive: 0xc88a30, emissiveIntensity: 0.55, side: THREE.DoubleSide, flatShading: true }));
      g.add(vault);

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
