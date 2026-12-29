// Neon lattice tunnel — electric violet-white diamond geometry on dark walls,
// inspired by the LED lattice corridor footage.
import * as THREE from 'three';
import { tunnelShell, tunnelRibs, portalRing, neonBars, pulseBars, glowSprite, rng } from '../lib/helpers.js';

export default function neon({ length = 220, seed = 11 } = {}) {
  return {
    id: `neon-${seed}`,
    name: 'Neon Lattice',
    length,
    env: {
      fog: 0x0b0718, density: 0.028,
      skyTop: 0x060412, skyBot: 0x0b0718,
      sun: 0, ambient: 0.12, ambientColor: 0x8f7bff,
    },
    audio: { drone: 0.5, pad: 0.4, bells: 0.4, chant: 0.18, wind: 0.08, bright: 0.6, melody: 0.35 },

    build() {
      const g = new THREE.Group();
      const r = rng(seed * 313);
      g.add(tunnelShell({ length, radius: 6.5, color: 0x07060e }));
      g.add(tunnelRibs({ length, radius: 6.5, step: 9, color: 0x1c1535 }));

      const mouthA = portalRing(0xb9a4ff); mouthA.position.z = -2; g.add(mouthA);
      const mouthB = portalRing(0xb9a4ff); mouthB.position.z = -(length - 2); g.add(mouthB);

      // diagrid of light wrapping the full tube: over, under and around you
      const R = 6.1, N = 10, STEP = 7;
      const at = (k, z) => {
        const a = (k / N) * Math.PI * 2;
        return [Math.cos(a) * R, Math.sin(a) * R, -z];
      };
      const violet = [], white = [];
      for (let i = 0, z = 8; z < length - 12; i++, z += STEP)
        for (let k = 0; k < N; k++) {
          const o = (i % 2) * 0.5;
          (k % 2 ? violet : white).push(
            { from: at(k + o, z), to: at(k + o + 0.5, z + STEP), thick: 0.06 },
            { from: at(k + o, z), to: at(k + o - 0.5, z + STEP), thick: 0.06 });
        }
      const latA = pulseBars(violet, 0x9a78ff, 0.02);
      const latB = pulseBars(white, 0xe4daff, 0.02);
      g.add(latA, latB);

      // ceiling runner lights
      const runner = [];
      for (let z = 8; z < length - 6; z += 6.5) {
        runner.push({ from: [-0.6, 5.6, -z], to: [0.6, 5.6, -z - 3.2], thick: 0.05 });
      }
      g.add(neonBars(runner, 0x8f7bff, 0.8));

      // sparse hovering glow orbs
      const orbs = [];
      for (let i = 0; i < 10; i++) {
        const s = glowSprite(i % 2 ? 0xb9a4ff : 0xffffff, 2 + r() * 2, 0.5);
        s.position.set((r() - 0.5) * 7, 1 + r() * 4, -r() * length);
        orbs.push({ s, ph: r() * 6 });
        g.add(s);
      }

      return {
        group: g,
        update(t) {
          latA.material.uniforms.t.value = t;
          latB.material.uniforms.t.value = t + 1.4;
          for (const o of orbs) {
            o.s.position.y += Math.sin(t * 0.8 + o.ph) * 0.004;
            o.s.material.opacity = 0.32 + 0.22 * Math.sin(t * 1.7 + o.ph);
          }
        },
      };
    },
  };
}
