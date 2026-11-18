// Red Canyon — a spur artery off Mars Overlook. Twilight on Mars: the rail
// runs down a deep rust canyon under a dark ember sky, and NASA's iconic
// surface photographs stand as huge glowing monoliths leaning out of the
// rock, each with a caption plaque.
// Images: assets/mars2/ (NASA/JPL-Caltech/UArizona, public domain).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { glowSprite, sharedGlow, rng } from '../lib/helpers.js';

const PHOTOS = [
  { src: 'assets/mars2/PIA08812.jpg', aspect: 1176 / 942,
    title: 'Opportunity at Victoria Crater', note: 'HiRISE orbital view · NASA/JPL-Caltech/UArizona' },
  { src: 'assets/mars2/PIA18244.jpg', aspect: 1280 / 800,
    title: 'The Dunes of Nili Patera', note: 'HiRISE · NASA/JPL-Caltech/UArizona' },
  { src: 'assets/mars2/PIA08763.jpg', aspect: 2048 / 476,
    title: 'First Glimpse into Victoria Crater', note: 'Opportunity panorama · NASA/JPL-Caltech' },
  { src: 'assets/mars2/PIA21457.jpg', aspect: 1280 / 800,
    title: 'A Dust Devil on Hilly Terrain', note: 'HiRISE · NASA/JPL-Caltech/UArizona' },
  { src: 'assets/mars2/PIA04262.jpg', aspect: 1463 / 1203,
    title: 'Ganges Chasma', note: 'Valles Marineris · NASA/JPL-Caltech/ASU' },
  { src: 'assets/mars2/PIA06926.jpg', aspect: 1920 / 960,
    title: 'Valles Marineris', note: 'Viking mosaic · NASA/JPL-Caltech/USGS' },
];

function plaqueTexture(title, note) {
  const w = 512, h = 72;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.fillStyle = '#1c0d08';
  g.fillRect(0, 0, w, h);
  g.textAlign = 'center';
  g.fillStyle = 'rgba(255,206,170,0.92)';
  g.font = 'italic 26px Georgia';
  g.fillText(title, w / 2, 32, w - 20);
  g.font = '17px Georgia';
  g.fillStyle = 'rgba(255,206,170,0.55)';
  g.fillText(note, w / 2, 58, w - 20);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export default function marsvista({ length = 240, seed = 733 } = {}) {
  return {
    id: `marsvista-${seed}`,
    name: 'Red Canyon',
    length,
    env: {
      fog: 0x2e100a, density: 0.012,
      skyTop: 0x16080a, skyBot: 0x803622,
      sun: 0.1, ambient: 0.4, ambientColor: 0xff8a5c,
    },
    audio: { drone: 0.5, pad: 0.35, bells: 0.1, chant: 0.12, wind: 0.5, bright: 0.45, melody: 0.3 },

    build() {
      const g = new THREE.Group();
      const r = rng(seed * 31);

      // canyon floor
      const floor = new THREE.Mesh(
        new THREE.PlaneGeometry(140, length + 160),
        new THREE.MeshLambertMaterial({ color: 0x4a1d10 })
      );
      floor.rotation.x = -Math.PI / 2;
      floor.position.set(0, -16, -length / 2);
      g.add(floor);

      // canyon walls: jagged merged slabs rising on both sides
      const wallGeos = [];
      for (let side = -1; side <= 1; side += 2) {
        for (let z = 0; z < length + 60; z += 9) {
          const h = 30 + r() * 34;
          const w = 7 + r() * 9;
          const slab = new THREE.BoxGeometry(w, h, 10.5);
          slab.rotateZ(side * (0.04 + r() * 0.1));
          slab.translate(side * (22 + r() * 9), -16 + h / 2, -z);
          wallGeos.push(slab);
        }
      }
      g.add(new THREE.Mesh(mergeGeometries(wallGeos),
        new THREE.MeshLambertMaterial({ color: 0x61230f, emissive: 0x1c0803 })));

      // a thin ember river of light tracing the canyon floor
      const river = new THREE.Mesh(
        new THREE.PlaneGeometry(1.4, length + 40),
        new THREE.MeshBasicMaterial({
          color: 0xff5a22, transparent: true, opacity: 0.5,
          blending: THREE.AdditiveBlending, depthWrite: false,
        })
      );
      river.rotation.x = -Math.PI / 2;
      river.position.set(3.5, -15.8, -length / 2);
      g.add(river);

      // the glowing NASA monoliths, leaning back out of the rock
      const loader = new THREE.TextureLoader();
      const lamps = [];
      const spacing = (length - 50) / PHOTOS.length;
      PHOTOS.forEach((ph, i) => {
        const side = i % 2 === 0 ? 1 : -1;        // Red Canyon branches LEFT, vary hang
        const z = -(30 + i * spacing);
        const H = ph.aspect > 2.5 ? Math.min(4.8, 26 / ph.aspect) : 6.2;
        const W = Math.min(26, H * ph.aspect);
        const x = side * (9.5 + (W > 14 ? 3.5 : 0));

        const holder = new THREE.Group();
        holder.position.set(x, 1.5, z);
        holder.rotation.y = -side * Math.PI / 2;
        holder.rotation.x = -0.1;                 // leaning back slightly

        const frame = new THREE.Mesh(
          new THREE.BoxGeometry(W + 0.5, H + 0.5, 0.3),
          new THREE.MeshLambertMaterial({ color: 0x200c06, emissive: 0x0e0502 })
        );
        holder.add(frame);

        const mat = new THREE.MeshBasicMaterial({ color: 0x7a4030 });
        const pane = new THREE.Mesh(new THREE.PlaneGeometry(W, H), mat);
        pane.position.z = 0.17;
        holder.add(pane);
        loader.load(ph.src, (tex) => {
          tex.colorSpace = THREE.SRGBColorSpace;
          mat.map = tex;
          mat.color.set(0xffffff);
          mat.needsUpdate = true;
        });

        const plaque = new THREE.Mesh(
          new THREE.PlaneGeometry(2.8, 0.4),
          new THREE.MeshBasicMaterial({ map: plaqueTexture(ph.title, ph.note), transparent: true })
        );
        plaque.position.set(0, -H / 2 - 0.55, 0.2);
        holder.add(plaque);

        const lamp = glowSprite(0xff9a60, 2.2, 0.75);
        lamp.position.set(0, H / 2 + 1.0, 0.6);
        lamps.push({ lamp, ph: r() * 6 });
        holder.add(lamp);
        g.add(holder);
      });

      // drifting embers rising off the canyon floor
      const EN = 260;
      const epos = new Float32Array(EN * 3);
      const espd = new Float32Array(EN);
      for (let i = 0; i < EN; i++) {
        epos[i * 3] = (r() - 0.5) * 50;
        epos[i * 3 + 1] = -15 + r() * 22;
        epos[i * 3 + 2] = -r() * length;
        espd[i] = 0.5 + r() * 1.4;
      }
      const egeo = new THREE.BufferGeometry();
      egeo.setAttribute('position', new THREE.BufferAttribute(epos, 3));
      const embers = new THREE.Points(egeo, new THREE.PointsMaterial({
        map: sharedGlow(), color: 0xff7a3a, size: 0.34,
        transparent: true, opacity: 0.6,
        blending: THREE.AdditiveBlending, depthWrite: false,
      }));
      g.add(embers);

      return {
        group: g,
        update(t, dt) {
          for (const l of lamps)
            l.lamp.material.opacity = 0.65 + 0.14 * Math.sin(t * 1.2 + l.ph);
          const a = egeo.attributes.position.array;
          for (let i = 0; i < EN; i++) {
            a[i * 3 + 1] += espd[i] * dt;
            if (a[i * 3 + 1] > 8) a[i * 3 + 1] = -15;
          }
          egeo.attributes.position.needsUpdate = true;
        },
      };
    },
  };
}
