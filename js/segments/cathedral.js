// Light cathedral — tall golden arches, shafts of heavenly light falling
// through haze, motes drifting. The brightest, most chant-heavy room.
import * as THREE from 'three';
import { tunnelShell, tunnelRibs, wallNormals, portalRing, glowSprite, lightBeam, rng } from '../lib/helpers.js';

// a round arch standing on straight legs that meet the floor
function archTube(radius, thick) {
  const V = (x, y) => new THREE.Vector3(x, y, 0);
  const pts = [V(radius, -4.2), V(radius, -1.3)];
  for (let i = 0; i <= 32; i++) pts.push(V(Math.cos(i / 32 * Math.PI) * radius, -0.5 + Math.sin(i / 32 * Math.PI) * radius));
  pts.push(V(-radius, -1.3), V(-radius, -4.2));
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 90, thick, 10);
}

export default function cathedral({ length = 240, seed = 67 } = {}) {
  return {
    id: `cathedral-${seed}`,
    name: 'Light Cathedral',
    length,
    env: {
      fog: 0x2a2114, density: 0.020,
      skyTop: 0x1a140a, skyBot: 0x2a2114,
      sun: 0, ambient: 0.35, ambientColor: 0xffe9b8,
    },
    audio: { drone: 0.32, pad: 0.6, bells: 0.3, chant: 0.8, wind: 0.04, bright: 1.0, melody: 0.25 },

    build() {
      const g = new THREE.Group();
      const r = rng(seed * 101);
      g.add(tunnelShell({ length, radius: 12, color: 0x6a5230, style: 'stone', light: 0.3 }));

      const mouthA = portalRing(0xffd98a, 6); mouthA.position.set(0, 1.5, -2); g.add(mouthA);
      const mouthB = portalRing(0xffd98a, 6); mouthB.position.set(0, 1.5, -(length - 2)); g.add(mouthB);

      g.add(tunnelRibs({ length, radius: 12, step: 14, color: 0x8a6a3a, thick: 0.5, sides: 32 }));
      const paving = wallNormals('stone').clone();
      paving.repeat.set(4, length / 5); paving.needsUpdate = true;
      const floor = new THREE.Mesh(new THREE.PlaneGeometry(24, length),
        new THREE.MeshPhongMaterial({ color: 0x5a4424, specular: 0xffd98a, shininess: 45, normalMap: paving }));
      floor.rotation.x = -Math.PI / 2;
      floor.position.set(0, -2, -length / 2);
      g.add(floor);

      // golden arches marching down the nave
      const archMat = new THREE.MeshBasicMaterial({
        color: 0xffd98a, transparent: true, opacity: 0.85,
        blending: THREE.AdditiveBlending, depthWrite: false,
      });
      const arches = [];
      for (let z = 8; z < length - 4; z += 14) {
        const arch = new THREE.Mesh(archTube(7.2, 0.16), archMat.clone());
        arch.position.z = -z;
        arches.push({ m: arch, ph: z * 0.11 });
        g.add(arch);
        // inner halo arch
        const halo = new THREE.Mesh(archTube(6.4, 0.05), archMat.clone());
        halo.material.opacity = 0.4;
        halo.position.z = -z;
        g.add(halo);
      }

      // god-ray shafts falling from the crown of the vault
      const shafts = [];
      for (let z = 18; z < length - 12; z += 22) {
        const w = 2.2 + r() * 2.4;
        const m = lightBeam({ top: w * 0.22, bottom: w * 0.85, height: 15, color: 0xffe2a8, opacity: 0.13 });
        m.position.set((r() - 0.5) * 7, 4.5, -z);
        m.rotation.z = (r() - 0.5) * 0.5;
        shafts.push({ m, ph: r() * 6 });
        g.add(m);
        // source bloom at the top of each shaft
        const src = glowSprite(0xfff3d0, 2.6, 0.8);
        src.position.set(m.position.x, 9.6, -z);
        g.add(src);
      }

      // central high altar of light at the midpoint
      const altar = glowSprite(0xfff7e0, 9, 0.9);
      altar.position.set(0, 7, -length / 2);
      g.add(altar);

      // drifting motes
      const n = 320;
      const pos = new Float32Array(n * 3);
      const ph = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        pos[i * 3] = (r() - 0.5) * 16;
        pos[i * 3 + 1] = -0.5 + r() * 11;
        pos[i * 3 + 2] = -r() * length;
        ph[i] = r() * 6.28;
      }
      const pgeo = new THREE.BufferGeometry();
      pgeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const motes = new THREE.Points(pgeo, new THREE.PointsMaterial({
        color: 0xffe9b8, size: 0.1, transparent: true, opacity: 0.75,
        blending: THREE.AdditiveBlending, depthWrite: false,
      }));
      g.add(motes);

      return {
        group: g,
        update(t, dt) {
          for (const a of arches) a.m.material.opacity = 0.6 + 0.3 * Math.sin(t * 0.4 + a.ph);
          for (const s of shafts) s.m.material.uniforms.opacity.value = 0.13 + 0.05 * Math.sin(t * 0.3 + s.ph);
          altar.material.opacity = 0.8 + 0.15 * Math.sin(t * 0.25);
          const arr = pgeo.attributes.position.array;
          for (let i = 0; i < n; i++) {
            arr[i * 3] += Math.sin(t * 0.2 + ph[i]) * 0.003;
            arr[i * 3 + 1] += Math.cos(t * 0.15 + ph[i]) * 0.002 - dt * 0.05;
            if (arr[i * 3 + 1] < -0.5) arr[i * 3 + 1] = 10.5;
          }
          pgeo.attributes.position.needsUpdate = true;
        },
      };
    },
  };
}
