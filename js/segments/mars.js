// Mars Overlook — the rail crosses a Martian desert under a butterscotch
// sky: rust terrain, scattered boulders, mesas dissolving into dust-haze,
// and NASA's newest Mars surface photographs standing in the landscape as
// giant illuminated steles, each with a caption plaque.
// Images: assets/mars/ (NASA/JPL-Caltech, public domain — see captions).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { glowSprite, sharedGlow, rng, terrain, rockPortal, rockGeometry, railBeam, fbm, smoothstep, loadPhoto } from '../lib/helpers.js';

// The exhibition. `size` is the source file; `crop` [x0, y0, x1, y1] frames the
// complete part of each picture, clear of the stepped gaps NASA's stitching leaves.
const PHOTOS = [
  { src: 'assets/mars/PIA26727.jpg', size: [952, 1280], crop: [0, 0, 1, 0.92],
    title: 'Martian Sulfur Crystals', note: 'Curiosity · 2026 · NASA/JPL-Caltech' },
  { src: 'assets/mars/PIA26680.jpg', size: [1920, 1080], crop: [0, 0, 1, 1],
    title: 'Postcard from Mount Sharp', note: 'Curiosity · boxwork region · NASA/JPL-Caltech' },
  { src: 'assets/mars/PIA26559.jpg', size: [1920, 507], crop: [0.125, 0.235, 0.66, 0.79],
    title: 'Boxwork Patterns in 360°', note: 'Curiosity · Gale Crater · NASA/JPL-Caltech' },
  { src: 'assets/mars/PIA26695.jpg', size: [1280, 1141], crop: [0, 0.3, 0.68, 1],
    title: "'Nevado Sajama' at Night", note: 'Curiosity, lit by rover lamp · NASA/JPL-Caltech' },
  { src: 'assets/mars/PIA26644.jpg', size: [1920, 469], crop: [0.24, 0, 0.685, 0.85],
    title: "Perseverance at 'Falbreen'", note: 'Jezero Crater rim · NASA/JPL-Caltech' },
  { src: 'assets/mars/PIA26671.jpg', size: [1920, 192], crop: [0.02, 0.11, 0.62, 0.89],
    title: 'Ancient River Channel', note: "Curiosity views Gale's rim · NASA/JPL-Caltech" },
].map((p) => ({ ...p, aspect: (p.size[0] * (p.crop[2] - p.crop[0])) / (p.size[1] * (p.crop[3] - p.crop[1])) }));

function plaqueTexture(title, note) {
  const w = 512, h = 72;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.shadowColor = 'rgba(20,6,2,0.95)'; g.shadowBlur = 9;
  g.textAlign = 'center';
  g.fillStyle = 'rgba(255,224,196,0.92)';
  g.font = 'italic 26px Georgia';
  g.fillText(title, w / 2, 32, w - 20);
  g.font = '17px Georgia';
  g.fillStyle = 'rgba(255,224,196,0.55)';
  g.fillText(note, w / 2, 58, w - 20);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Feather a photo into the haze instead of ending on a hard border.
function dissolveEdges(mat) {
  mat.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('void main() {', 'varying vec2 vEdge;\nvoid main() {\n vEdge = uv;');
    s.fragmentShader = s.fragmentShader.replace('void main() {', 'varying vec2 vEdge;\nvoid main() {')
      .replace('#include <map_fragment>', `#include <map_fragment>
        vec2 ed = min(vEdge, 1.0 - vEdge);
        diffuseColor.a *= smoothstep(0.0, 0.07, ed.x) * smoothstep(0.0, 0.12, ed.y);`);
  };
}

export default function mars({ length = 250, seed = 571 } = {}) {
  return {
    id: `mars-${seed}`,
    name: 'Mars Overlook',
    length,
    env: {
      fog: 0xc98a58, density: 0.006,
      skyTop: 0x7a4a36, skyBot: 0xdfa066,
      sun: 0.75, lamp: 0.2, ambient: 0.6, ambientColor: 0xe8b088,
    },
    audio: { drone: 0.3, pad: 0.3, bells: 0.12, chant: 0.08, wind: 0.65, bright: 0.7, melody: 0.25 },

    build() {
      const g = new THREE.Group();
      const r = rng(seed * 137);

      // rust desert: rippled flats rising into stepped, banded mesas
      const heightAt = (x, z) => {
        const n = fbm(x * 0.009 + 20, z * 0.012 + 20, 5);
        const m = smoothstep(0.42, 0.62, n) * smoothstep(40, 190, Math.abs(x));
        const steps = m * 5, s = Math.floor(steps) + smoothstep(0.55, 1, steps % 1);
        return -22 + s * 13 + (fbm(x * 0.09, z * 0.09, 3) - 0.5) * 3;
      };
      const dust = new THREE.Color(0xb0603a), rust = new THREE.Color(0x6e2f1c), pale = new THREE.Color(0xdba273);
      g.add(terrain({
        width: 1400, near: 90, far: -length - 70, nx: 120, nz: 130, height: heightAt,
        paint(x, z, h, c) {
          const n = fbm(x * 0.05, z * 0.05, 3);
          const band = 0.5 + 0.5 * Math.sin(h * 0.9 + n * 2);
          c.copy(dust).lerp(h > -17 ? (band > 0.5 ? pale : rust) : rust, h > -17 ? 0.55 : n * 0.6);
        },
      }));
      const cliff = rockPortal({ color: 0xa8583a, face: 1, seed: 3 });
      cliff.position.z = -length + 1;
      g.add(cliff);

      // scattered boulders near the line, one merged mesh
      const rockGeos = [];
      for (let i = 0; i < 80; i++) {
        const s = 0.5 + r() * 2.4;
        const rock = rockGeometry(s, i, 2, 0.45);
        rock.scale(1, 0.75, 1);
        const side = r() > 0.5 ? 1 : -1;
        rock.rotateY(r() * Math.PI);
        rock.rotateX(r() * 0.6);
        rock.translate(0, 0, 0);
        const bx = side * (8 + r() * 60), bz = -r() * length;
        rock.translate(bx, heightAt(bx, bz) + s * 0.3, bz);
        rockGeos.push(rock);
      }
      g.add(new THREE.Mesh(mergeGeometries(rockGeos),
        new THREE.MeshLambertMaterial({ color: 0x6e3a24 })));

      // the suspended beam continues (same steel as openair, dust-tinted)
      g.add(railBeam({ length, color: 0xc9a98a }));

      // ---- the NASA photo steles
      const lamps = [];
      const spacing = (length - 60) / PHOTOS.length;
      PHOTOS.forEach((ph, i) => {
        const side = i % 2 === 0 ? -1 : 1;
        const z = -(36 + i * spacing);
        // size from aspect: portraits stand tall, panoramas stretch long
        const H = ph.aspect > 2.5 ? Math.min(4.6, 24 / ph.aspect) : 5.2;
        const W = Math.min(24, H * ph.aspect);
        const x = side * (8.5 + (W > 12 ? 4 : 0));

        // the photo as a concave panorama arc wrapping around the rail —
        // you ride through the middle of the image, not past a flat screen
        const HH = Math.min(ph.aspect > 2.5 ? 7.5 : 7, 34 / ph.aspect);
        const WW = HH * ph.aspect;
        const R = Math.max(9, WW / 2.2);
        const arc = WW / R;
        const center = side < 0 ? -Math.PI / 2 : Math.PI / 2;  // face the arc at its side
        const mat = new THREE.MeshBasicMaterial({ color: 0x9a6a4c, side: THREE.BackSide, transparent: true, depthWrite: false });
        dissolveEdges(mat);
        const pano = new THREE.Mesh(
          new THREE.CylinderGeometry(R, R, HH, 36, 1, true, center - arc / 2, arc),
          mat
        );
        pano.position.set(0, 3, z);
        g.add(pano);
        loadPhoto(ph.src, (tex) => {
          tex.wrapS = THREE.RepeatWrapping;
          const [x0, y0, x1, y1] = ph.crop;
          tex.repeat.set(x0 - x1, y1 - y0);  // seen from inside, so un-mirror
          tex.offset.set(x1, 1 - y1);
          mat.map = tex;
          mat.color.set(0xffffff);
          mat.needsUpdate = true;
        });

        const plaque = new THREE.Mesh(
          new THREE.PlaneGeometry(4.2, 0.6),
          new THREE.MeshBasicMaterial({ map: plaqueTexture(ph.title, ph.note), transparent: true })
        );
        plaque.position.set(side * 5.5, 3 - HH / 2 - 0.4, z);
        plaque.rotation.y = -side * Math.PI / 2;
        g.add(plaque);

        // warm exhibition lamp over the mouth of each panorama
        const lamp = glowSprite(0xffd9a8, 1.8, 0.8);
        lamp.position.set(side * (R - 2.5), 3 + HH / 2 + 0.9, z);
        lamps.push({ lamp, ph: r() * 6 });
        g.add(lamp);
      });

      // wind-blown dust streaming low across the ground
      const DN = 420;
      const dpos = new Float32Array(DN * 3);
      const dspd = new Float32Array(DN);
      for (let i = 0; i < DN; i++) {
        dpos[i * 3] = (r() - 0.5) * 120;
        dpos[i * 3 + 1] = -21 + r() * 10;
        dpos[i * 3 + 2] = -r() * length;
        dspd[i] = 2 + r() * 5;
      }
      const dgeo = new THREE.BufferGeometry();
      dgeo.setAttribute('position', new THREE.BufferAttribute(dpos, 3));
      const dustPts = new THREE.Points(dgeo, new THREE.PointsMaterial({
        map: sharedGlow(), color: 0xd9a070, size: 0.5,
        transparent: true, opacity: 0.22,
        blending: THREE.AdditiveBlending, depthWrite: false,
      }));
      g.add(dustPts);

      // two tiny moons low in the sky (Phobos & Deimos, suggested)
      const phobos = glowSprite(0xd8c8b8, 1.6, 0.7);
      phobos.position.set(90, 55, -length * 0.4);
      const deimos = glowSprite(0xcfc0b0, 0.9, 0.55);
      deimos.position.set(-140, 70, -length * 0.7);
      g.add(phobos, deimos);

      return {
        group: g,
        update(t, dt) {
          for (const l of lamps)
            l.lamp.material.opacity = 0.7 + 0.12 * Math.sin(t * 1.1 + l.ph);
          const a = dgeo.attributes.position.array;
          for (let i = 0; i < DN; i++) {
            a[i * 3] += dspd[i] * dt;
            if (a[i * 3] > 60) a[i * 3] = -60;
          }
          dgeo.attributes.position.needsUpdate = true;
        },
      };
    },
  };
}
