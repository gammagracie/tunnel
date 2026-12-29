// What a branch looks like as you come up to it: an exit sign on that side, a
// second rail peeling away from yours with chevrons running along it, and a
// round gate at the end filled with the sky of the world behind it.
// Tunnel walls are ignored on purpose (no depth test), so the opening always shows.
import * as THREE from 'three';

const GREEN = 0x7dffa0;
const seen = { transparent: true, depthTest: false, depthWrite: false, fog: false };

function signTexture(exit, label, side) {
  const c = document.createElement('canvas');
  c.width = 768; c.height = 320;
  const g = c.getContext('2d');
  g.beginPath(); g.roundRect(8, 8, 752, 304, 34);
  g.fillStyle = '#0a4a2a'; g.fill();
  g.lineWidth = 8; g.strokeStyle = '#d8ffe4'; g.stroke();
  g.fillStyle = '#d8ffe4';
  g.textAlign = side === 'left' ? 'left' : 'right';
  const x = side === 'left' ? 52 : 716;
  g.font = 'bold 74px Georgia';
  g.fillText(side === 'left' ? `←  EXIT ${exit}` : `EXIT ${exit}  →`, x, 118);
  g.font = 'bold 82px Georgia'; g.fillStyle = '#fff';
  g.fillText(label, x, 238, 664);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function createExit(rt, skyTop, skyBot) {
  const s = rt.side === 'left' ? -1 : 1, group = new THREE.Group();
  group.position.z = -rt.fork;                       // local z > 0 is before the fork
  const add = (mesh, order) => { mesh.renderOrder = order; group.add(mesh); return mesh; };

  // the gate: a window onto the branch
  const gateAt = new THREE.Vector3(s * 5.4, 2.4, 1);
  const gate = new THREE.Group();
  gate.position.copy(gateAt); gate.rotation.y = -s * 0.6;
  group.add(gate);
  const view = new THREE.Mesh(new THREE.CircleGeometry(3.3, 64), new THREE.ShaderMaterial({
    ...seen, uniforms: { t: { value: 0 }, top: { value: new THREE.Color(skyTop) }, bot: { value: new THREE.Color(skyBot) }, on: { value: 0 } },
    vertexShader: 'varying vec2 p; void main(){ p = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform float t, on; uniform vec3 top, bot; varying vec2 p;
      void main(){ float r = length(p);
        vec3 c = mix(bot, top, smoothstep(-0.5, 0.8, p.y)) * 0.7;
        float rings = pow(0.5 + 0.5 * sin(log(max(r, 0.02)) * 9.0 - t * 3.0), 6.0) * smoothstep(0.05, 0.4, r);
        c += vec3(0.3, 1.0, 0.55) * (rings * (0.16 + 0.3 * on) + 0.25 * smoothstep(0.75, 1.0, r));
        gl_FragColor = vec4(c, 0.94 * smoothstep(1.0, 0.97, r)); }`,
  }));
  const rim = new THREE.Mesh(new THREE.TorusGeometry(3.35, 0.13, 10, 72), new THREE.MeshBasicMaterial({ ...seen, color: GREEN }));
  view.renderOrder = 20; rim.renderOrder = 21;
  gate.add(view, rim);

  // the side track, leaving from your own rail
  const path = new THREE.CatmullRomCurve3([[0, 5.7, 62], [s * 0.35, 5.65, 44], [s * 1.7, 5.45, 24], [s * 3.6, 5.3, 9], [s * 5.4, 5.5, 1]]
    .map((p) => new THREE.Vector3(...p)));
  add(new THREE.Mesh(new THREE.TubeGeometry(path, 60, 0.09, 8), new THREE.MeshBasicMaterial({ ...seen, color: GREEN, opacity: 0.9 })), 22);

  // chevrons lit in turn, pointing the way
  const chev = new THREE.Shape([[-0.5, 0.62], [-0.12, 0.62], [0.5, 0], [-0.12, -0.62], [-0.5, -0.62], [0.12, 0]].map(([x, y]) => new THREE.Vector2(x * s, y)));
  const chevGeo = new THREE.ShapeGeometry(chev), chevrons = [];
  for (let k = 0; k < 7; k++) {
    const f = k / 6, m = add(new THREE.Mesh(chevGeo, new THREE.MeshBasicMaterial({ ...seen, color: GREEN, side: THREE.DoubleSide })), 23);
    m.position.set(s * (1.5 + f * f * 2.1), 3.5 - f * 0.9, 52 - f * 44);
    m.scale.setScalar(0.85);
    chevrons.push(m);
  }

  // the sign, twice: well ahead, then right under the gate
  const signMat = new THREE.MeshBasicMaterial({ ...seen, color: 0xb0b0b0, map: signTexture(rt.exit, rt.label, rt.side) });
  for (const [x, y, z, w] of [[3.9, 4.3, 66, 5], [4.7, -1.7, 4, 5]]) {
    const m = add(new THREE.Mesh(new THREE.PlaneGeometry(w, w * 320 / 768), signMat), 24);
    m.position.set(s * x, y, z); m.rotation.y = -s * 0.3;
  }

  return {
    group,
    // on: the rider is set to take this exit
    update(t, on) {
      view.material.uniforms.t.value = t;
      view.material.uniforms.on.value = on ? 1 : 0;
      rim.scale.setScalar(1 + 0.02 * Math.sin(t * 4));
      chevrons.forEach((m, k) => { m.material.opacity = 0.25 + 0.75 * Math.pow(0.5 + 0.5 * Math.sin(t * (on ? 9 : 5) - k * 0.9), 3); });
    },
  };
}
