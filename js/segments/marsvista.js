// Polar Mars — a spur artery off Mars Overlook, styled after HiRISE images
// of the Martian poles: pale frost plains eaten into gold-rimmed
// "swiss-cheese" melt shapes, soft pink dunes crested with dark sand
// cascades that look like rows of burnt trees, and a deep pit crater.
// A sudden burst of alien daylight in the middle of the night ride.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { glowSprite, sharedGlow, rng } from '../lib/helpers.js';

// frost sheet eaten into tan holes with layered gold rims (swiss-cheese terrain)
function frostTexture(r) {
  const s = 512;
  const c = document.createElement('canvas');
  c.width = c.height = s;
  const g = c.getContext('2d');
  g.fillStyle = '#dfdde4';
  g.fillRect(0, 0, s, s);
  for (let i = 0; i < 26; i++) {
    const x = r() * s, y = r() * s, rad = 14 + r() * 52;
    // lobed blob
    g.beginPath();
    for (let a = 0; a <= 12; a++) {
      const th = (a / 12) * Math.PI * 2;
      const rr = rad * (0.7 + r() * 0.5);
      const px = x + Math.cos(th) * rr, py = y + Math.sin(th) * rr;
      a === 0 ? g.moveTo(px, py) : g.lineTo(px, py);
    }
    g.closePath();
    g.fillStyle = '#8f7f62';
    g.strokeStyle = '#a8862e';
    g.lineWidth = 5;
    g.fill(); g.stroke();
    g.strokeStyle = '#c9a845';
    g.lineWidth = 2;
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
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
      sun: 0.9, ambient: 0.85, ambientColor: 0xffe0cc,
    },
    audio: { drone: 0.25, pad: 0.3, bells: 0.15, chant: 0, wind: 0.9, bright: 0.8, melody: 0.35 },

    build() {
      const g = new THREE.Group();
      const r = rng(seed * 31);

      // the frost plain, swiss-cheese terrain stretching away on both sides
      const ftex = frostTexture(r);
      ftex.repeat.set(6, Math.round((length + 160) / 60));
      const plain = new THREE.Mesh(
        new THREE.PlaneGeometry(360, length + 160),
        new THREE.MeshLambertMaterial({ map: ftex, color: 0xf2eef4 })
      );
      plain.rotation.x = -Math.PI / 2;
      plain.position.set(0, -6, -length / 2);
      g.add(plain);

      // soft pink dunes — squashed domes drifting over the plain
      const duneGeos = [], crestGeos = [];
      const dunes = [];
      for (let i = 0; i < 46; i++) {
        const dx = (r() - 0.5) * 2 * (16 + r() * 150);
        if (Math.abs(dx) < 9) continue;                 // keep the rail clear
        const dz = -(r() * (length + 80)) + 20;
        const dw = 10 + r() * 26, dh = 2 + r() * 4.5;
        const dome = new THREE.SphereGeometry(1, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2);
        dome.scale(dw, dh, dw * (0.6 + r() * 0.5));
        dome.rotateY(r() * Math.PI);
        dome.translate(dx, -6, dz);
        duneGeos.push(dome);
        dunes.push({ dx, dz, dw, dh });
        // icy crest sheen on the windward shoulder
        const cap = new THREE.SphereGeometry(1, 10, 6, 0, Math.PI * 2, 0, Math.PI / 3);
        cap.scale(dw * 0.55, dh * 0.8, dw * 0.35);
        cap.translate(dx - dw * 0.2, -5.6, dz);
        crestGeos.push(cap);
      }
      g.add(new THREE.Mesh(mergeGeometries(duneGeos),
        new THREE.MeshLambertMaterial({ color: 0xd8a28c })));
      g.add(new THREE.Mesh(mergeGeometries(crestGeos),
        new THREE.MeshLambertMaterial({ color: 0xdfe2ea, transparent: true, opacity: 0.55 })));

      // dark sand cascades on the crests — the "burnt tree" rows
      const treeGeos = [];
      for (const d of dunes) {
        if (r() > 0.6) continue;
        const n = 5 + Math.floor(r() * 9);
        const baseY = -6 + d.dh * 0.82;
        for (let i = 0; i < n; i++) {
          const tr = new THREE.ConeGeometry(0.1 + r() * 0.1, 1 + r() * 1.6, 5);
          tr.translate(
            d.dx + (i - n / 2) * (0.5 + r() * 0.5) - d.dw * 0.15,
            baseY + 0.5,
            d.dz + (r() - 0.5) * d.dw * 0.3);
          treeGeos.push(tr);
        }
      }
      g.add(new THREE.Mesh(mergeGeometries(treeGeos),
        new THREE.MeshLambertMaterial({ color: 0x1e120c })));

      // the pit crater — a dark well with a gold dust rim, off to the right
      {
        const px = 42, pz = -length * 0.55, pr = 16;
        const rim = new THREE.Mesh(
          new THREE.TorusGeometry(pr, 2.6, 10, 36),
          new THREE.MeshLambertMaterial({ color: 0xb08a3a })
        );
        rim.rotation.x = -Math.PI / 2;
        rim.position.set(px, -5.9, pz);
        g.add(rim);
        const hole = new THREE.Mesh(
          new THREE.CircleGeometry(pr - 1, 32),
          new THREE.MeshBasicMaterial({ color: 0x120a08 })
        );
        hole.rotation.x = -Math.PI / 2;
        hole.position.set(px, -5.8, pz);
        g.add(hole);
        // a glint of ice at the bottom of the pit
        const glint = glowSprite(0xcfe4f4, 4, 0.5);
        glint.position.set(px + 3, -5.2, pz - 2);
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
