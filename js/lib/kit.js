// Modelling kit for the built worlds: collect many simple shapes, coloured
// per part, into one mesh (one draw call), plus lit building facades.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { pick } from './quality.js';

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler();
const P = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1), C = new THREE.Color();

export function sculpt() {
  const parts = [];
  const api = {
    add(geo, color, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0) {
      const g = geo.index ? geo.toNonIndexed() : geo.clone();
      g.deleteAttribute('uv');
      g.applyMatrix4(M.compose(P.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz, 'YXZ')), ONE));
      const n = g.attributes.position.count, col = new Float32Array(n * 3);
      C.set(color);
      for (let i = 0; i < n; i++) col.set([C.r, C.g, C.b], i * 3);
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      parts.push(g);
      return api;
    },
    // y is the underside of the box
    box(color, x, y, z, w, h, d, ry = 0) { return api.add(new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0), color, x, y, z, ry); },
    // tapered round or n-sided column standing on y
    drum(color, x, y, z, r0, r1, h, seg = 20, ry = 0) { return api.add(new THREE.CylinderGeometry(r1, r0, h, seg).translate(0, h / 2, 0), color, x, y, z, ry); },
    // straight strut between two points
    strut(color, a, b, r = 0.1, seg = 6) {
      const A = new THREE.Vector3(...a), D = new THREE.Vector3(...b).sub(A), len = D.length();
      const g = new THREE.CylinderGeometry(r, r, len, seg).translate(0, len / 2, 0);
      g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), D.normalize()));
      return api.add(g, color, ...a);
    },
    get empty() { return !parts.length; },
    mesh(opts = {}, basic = false) {
      const mat = basic ? new THREE.MeshBasicMaterial({ vertexColors: true, ...opts })
        : new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 12, specular: 0x1a1a1a, ...opts });
      return new THREE.Mesh(mergeGeometries(parts), mat);
    },
  };
  return api;
}

// gable roof: ridge along z, standing on y = 0
export function gable(w, h, d) {
  const s = new THREE.Shape([[-w / 2, 0], [w / 2, 0], [0, h]].map(([a, b]) => new THREE.Vector2(a, b)));
  return new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }).translate(0, 0, -d / 2);
}

export const lathe = (pts, seg = 40) =>
  new THREE.LatheGeometry(new THREE.SplineCurve(pts.map(([a, b]) => new THREE.Vector2(a, b))).getPoints(pts.length * pick(4, 3)), Math.max(8, Math.round(seg * pick(1, 0.7))));

// Buildings sharing one facade: stone by day, windows lit from within.
export function city(r, { wall = '#8d8378', glass = '#20262e', lit = 0.4, cool = 0.25, color = 0xffffff, glow = 0.9 } = {}) {
  const W = 32, H = 64, cell = 8;
  const mk = () => { const c = document.createElement('canvas'); c.width = W * cell; c.height = H * cell; return c; };
  const a = mk(), b = mk(), ga = a.getContext('2d'), gb = b.getContext('2d');
  ga.fillStyle = wall; ga.fillRect(0, 0, a.width, a.height);
  gb.fillStyle = '#000'; gb.fillRect(0, 0, b.width, b.height);
  for (let j = 0; j < H; j++) {
    const floorLit = r();
    ga.fillStyle = 'rgba(0,0,0,0.12)'; ga.fillRect(0, j * cell, a.width, 1);
    for (let i = 0; i < W; i++) {
      ga.fillStyle = glass; ga.fillRect(i * cell + 2, j * cell + 2, 4, 5);
      if (r() > lit * (0.4 + floorLit)) continue;
      const l = 40 + r() * 35;
      gb.fillStyle = r() > cool ? `hsl(${32 + r() * 14},85%,${l}%)` : `hsl(${205 + r() * 20},55%,${l}%)`;
      gb.fillRect(i * cell + 2, j * cell + 2, 4, 5);
    }
  }
  const tex = (c) => {
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
    return t;
  };
  const geos = [];
  const wrap = (geo, round, h, isRoof) => {
    const uv = geo.attributes.uv, ox = Math.floor(r() * W) / W, oy = Math.floor(r() * H) / H;
    for (let i = 0; i < uv.count; i++) {
      const roof = isRoof(i);
      uv.setXY(i, roof ? 0.002 : ox + uv.getX(i) * Math.max(1, Math.round(round(i) / 1.25)) / W,
        roof ? 0.002 : oy + uv.getY(i) * Math.max(1, Math.round(h / 1.6)) / H);
    }
    return geo;
  };
  const api = {
    tower(x, y, z, w, h, d, ry = 0) {
      const g = wrap(new THREE.BoxGeometry(w, h, d), (i) => (i < 8 ? d : w), h, (i) => i >= 8 && i < 16);
      geos.push(g.toNonIndexed().rotateY(ry).translate(x, y + h / 2, z));
      return api;
    },
    // any geometry with sensible 0..1 uvs: girth and height set the window count
    shape(geo, girth, h, x, y, z, ry = 0) {
      geos.push(wrap(geo.index ? geo.toNonIndexed() : geo, () => girth, h, () => false).rotateY(ry).translate(x, y, z));
      return api;
    },
    mesh() {
      return new THREE.Mesh(mergeGeometries(geos), new THREE.MeshPhongMaterial({
        map: tex(a), emissiveMap: tex(b), emissive: 0xffffff, emissiveIntensity: glow, color, specular: 0x222222, shininess: 30,
      }));
    },
  };
  return api;
}

// Gulls wheeling on slow circles. spot() -> [x, y, z, radius]
export function flock(n, spot, r) {
  const wing = new THREE.BufferGeometry();
  wing.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.16, 0, 0, -0.2, 0.62, 0.12, 0.02, 0.62, 0.12, 0.02, 0, 0, -0.2, 1.3, 0, -0.16], 3));
  wing.computeVertexNormals();
  const mat = new THREE.MeshBasicMaterial({ color: 0xb4b2b8, side: THREE.DoubleSide });
  const group = new THREE.Group(), birds = [];
  for (let i = 0; i < n; i++) {
    const b = new THREE.Group(), L = new THREE.Mesh(wing, mat), R = new THREE.Mesh(wing, mat);
    L.scale.x = -1; b.add(L, R); group.add(b);
    birds.push({ b, L, R, at: spot(), ph: r() * 6, v: 0.3 + r() * 0.3 });
  }
  return {
    group,
    update(t) {
      for (const u of birds) {
        const a = t * u.v + u.ph, [x, y, z, rad] = u.at;
        u.b.position.set(x + Math.cos(a) * rad, y, z + Math.sin(a) * rad * 1.6); u.b.rotation.y = Math.PI - a;
        const f = Math.sin(t * 5 + u.ph) * 0.45 * (0.4 + 0.6 * Math.max(0, Math.sin(t * 0.6 + u.ph)));
        u.R.rotation.z = f; u.L.rotation.z = -f;
      }
    },
  };
}
