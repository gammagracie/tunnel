// Lumen Rail — engine. Builds the ride from segments/registry.js, moves the
// suspended cab along it, and crossfades fog / sky / light / audio between
// segments. Segments are self-contained; this file shouldn't need editing
// to add new rooms.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ride, spurs } from './segments/registry.js';
import { AudioEngine } from './audio.js';
import { createEvents } from './events.js';
import { glowSprite, portalRing } from './lib/helpers.js';

// ---------- renderer / scene ----------
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
document.getElementById('app').appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0xffc9a0, 0.0035);

const camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.1, 1200);
const rig = new THREE.Group();          // moves along the track
rig.add(camera);
scene.add(rig);
camera.position.y = 2.3;

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.75, 0.65, 0.5);
composer.addPass(bloom);
composer.addPass(new OutputPass());

// lights
const hemi = new THREE.HemisphereLight(0xfff0dd, 0x33414f, 0.9);
scene.add(hemi);

// ---------- sky dome + sun (engine-owned, blended per segment) ----------
const skyUniforms = {
  topColor: { value: new THREE.Color(0x3c6fb8) },
  botColor: { value: new THREE.Color(0xffcf96) },
};
const sky = new THREE.Mesh(
  new THREE.SphereGeometry(900, 24, 16),
  new THREE.ShaderMaterial({
    uniforms: skyUniforms,
    side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: `varying vec3 vP; void main(){ vP = position;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `uniform vec3 topColor; uniform vec3 botColor; varying vec3 vP;
      void main(){ float h = clamp(normalize(vP).y * 1.6 + 0.35, 0.0, 1.0);
        gl_FragColor = vec4(mix(botColor, topColor, pow(h, 0.8)), 1.0); }`,
  })
);
sky.renderOrder = -10;
scene.add(sky);
const sun = glowSprite(0xffe9c0, 160, 1);
sun.position.set(-500, 60, -500);
scene.add(sun);

// ---------- cab (attached to rig): hanger arm + canopy edge ----------
{
  const dark = new THREE.MeshBasicMaterial({ color: 0x272b31 });
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.07, 1.0), dark);
  canopy.position.set(0, 3.9, -0.7);
  const armL = new THREE.Mesh(new THREE.BoxGeometry(0.09, 2.2, 0.09), dark);
  armL.position.set(-0.65, 5.0, -0.5);
  const armR = armL.clone(); armR.position.x = 0.65;
  rig.add(canopy, armL, armR);
}

// ---------- build the ride: the main loop, then each spur line beyond it ----------
const defs = ride;
const mainTotal = defs.reduce((s, d) => s + d.length, 0);
const segs = [];           // routing + env list: { def, start } (no ghost)
const instances = [];      // render list (includes the ghost)
const ctx = { THREE, scene };
let acc = 0;
function place(def) {
  const inst = def.build(ctx);
  inst.group.position.z = -acc;        // travel is -Z; segment local z in [0,-len]
  scene.add(inst.group);
  instances.push({ def, start: acc, built: inst });
  segs.push({ def, start: acc });
  acc += def.length;
}
for (const def of defs) place(def);
// ghost copy of the first segment appended at the end so the loop seam is seamless
{
  const ghost = defs[0].build(ctx);
  ghost.group.position.z = -mainTotal;
  scene.add(ghost.group);
  instances.push({ def: defs[0], start: mainTotal, built: ghost, ghost: true });
}
// spur lines (arteries branching off the loop) are laid out past the ghost
const routes = [];
acc = mainTotal + defs[0].length + 60;
for (const sp of spurs) {
  const forkSeg = segs[sp.after];
  const firstIdx = segs.length, start = acc;
  for (const def of sp.line) place(def);
  routes.push({
    label: sp.label, side: sp.side,
    fork: forkSeg.start + forkSeg.def.length,   // where on the main loop it forks
    start, end: acc,                            // the spur's own dist window
    rejoin: segs[sp.rejoin].start,              // where it rejoins the loop
    firstIdx, lastIdx: segs.length - 1,
    forkIdx: sp.after, rejoinIdx: sp.rejoin,
  });
  acc += 40;                                    // dead gap between lines
}
const WORLD = acc;
const total = mainTotal;                        // loop length (debug/back-compat)

// ---------- exit signage: every fork gets a glowing highway sign + gate ----------
function exitSignTexture(label, side) {
  const w = 1024, h = 232;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.fillStyle = '#0c1c12';
  g.fillRect(0, 0, w, h);
  g.strokeStyle = 'rgba(240,255,240,0.9)';
  g.lineWidth = 8;
  g.strokeRect(10, 10, w - 20, h - 20);
  g.fillStyle = '#eafbea';
  g.textAlign = 'center';
  g.font = 'bold 86px Georgia';
  const arrow = side === 'left' ? '⬅' : '➡';
  g.fillText(side === 'left' ? `${arrow}  ${label}` : `${label}  ${arrow}`, w / 2, 112, w - 70);
  g.font = 'italic 52px Georgia';
  g.fillStyle = 'rgba(234,251,234,0.75)';
  g.fillText(`look ${side} to take the exit`, w / 2, 184, w - 70);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
for (const rt of routes) {
  const s = rt.side === 'left' ? -1 : 1;
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(8.2, 1.86),
    new THREE.MeshBasicMaterial({ map: exitSignTexture(rt.label, rt.side), transparent: true })
  );
  sign.position.set(s * 4.6, 6.1, -(rt.fork - 26));
  sign.rotation.y = -s * 0.22;
  scene.add(sign);
  const gate = portalRing(0x8aff9a, 4.4);      // green = an open branch
  gate.position.set(s * 5.2, 2.2, -(rt.fork - 3));
  gate.rotation.y = -s * 0.85;
  scene.add(gate);
  const gateGlow = glowSprite(0x8aff9a, 6, 0.4);
  gateGlow.position.copy(gate.position);
  scene.add(gateGlow);
  rt.markers = [sign, gate, gateGlow];
}

// ---------- env blending ----------
const C = (hex) => new THREE.Color(hex);
const envs = segs.map(({ def: d }) => ({
  fog: C(d.env.fog), density: d.env.density,
  skyTop: C(d.env.skyTop), skyBot: C(d.env.skyBot),
  sun: d.env.sun, ambient: d.env.ambient, ambientColor: C(d.env.ambientColor),
  audio: d.audio, name: d.name,
}));
// which env each segment blends toward at its edges (loop seam + spur joins)
const NSEG = segs.length, LASTMAIN = defs.length - 1;
const PREVI = segs.map((_, i) => (i - 1 + NSEG) % NSEG);
const NEXTI = segs.map((_, i) => (i + 1) % NSEG);
PREVI[0] = LASTMAIN; NEXTI[LASTMAIN] = 0;
for (const rt of routes) {
  PREVI[rt.firstIdx] = rt.forkIdx;      // a spur fades in from its fork
  NEXTI[rt.lastIdx] = rt.rejoinIdx;     // and fades out toward its rejoin
}
const BLEND = 28;
const tmpA = { fog: new THREE.Color(), skyTop: new THREE.Color(), skyBot: new THREE.Color(), amb: new THREE.Color() };

function segAt(dist) {
  let i = 0;
  while (i < segs.length - 1 && dist >= segs[i + 1].start) i++;
  return i;
}
function applyEnv(dist) {
  const i = segAt(dist);
  const local = dist - segs[i].start;
  const len = segs[i].def.length;
  let j = i, f = 0; // neighbor + blend weight toward neighbor
  if (local < BLEND) { j = PREVI[i]; f = 0.5 - (local / BLEND) * 0.5; }
  else if (local > len - BLEND) { j = NEXTI[i]; f = 0.5 - ((len - local) / BLEND) * 0.5; }
  const a = envs[i], b = envs[j];
  tmpA.fog.copy(a.fog).lerp(b.fog, f);
  tmpA.skyTop.copy(a.skyTop).lerp(b.skyTop, f);
  tmpA.skyBot.copy(a.skyBot).lerp(b.skyBot, f);
  tmpA.amb.copy(a.ambientColor).lerp(b.ambientColor, f);
  scene.fog.color.copy(tmpA.fog);
  scene.fog.density = a.density + (b.density - a.density) * f;
  skyUniforms.topColor.value.copy(tmpA.skyTop);
  skyUniforms.botColor.value.copy(tmpA.skyBot);
  hemi.color.copy(tmpA.amb);
  hemi.intensity = a.ambient + (b.ambient - a.ambient) * f;
  sun.material.opacity = a.sun + (b.sun - a.sun) * f;
  return { i, j, f };
}
function blendedAudio(i, j, f) {
  const a = envs[i].audio, b = envs[j].audio, out = {};
  for (const k of ['drone', 'pad', 'bells', 'chant', 'wind', 'bright', 'melody'])
    out[k] = (a[k] ?? 0) + ((b[k] ?? 0) - (a[k] ?? 0)) * f;
  return out;
}

// ---------- audio ----------
const audio = new AudioEngine();
let muted = true;              // sound starts OFF — tap ♪ to turn it on

// ---------- journey events (shooting stars, lanterns, sparkle showers) ----------
const events = createEvents(scene);

// ---------- route state (null = the main loop, else the spur being ridden) ----------
let route = null;
function setDist(d) {
  dist = Math.max(0, Math.min(WORLD - 0.001, d));
  route = routes.find((rt) => dist >= rt.start && dist < rt.end) || null;
}
const flashEl = document.getElementById('flash');
function transition(d) {
  setDist(d);
  if (audio.started) audio.swell();
  flashEl.classList.remove('on'); void flashEl.offsetWidth; flashEl.classList.add('on');
}

// ---------- controls ----------
let dist = 0;
let speed = 9, targetSpeed = 9;
let paused = false;
const MINS = -10, MAXS = 28;   // negative = ride in reverse
let yaw = 0, pitch = 0, tYaw = 0, tPitch = 0;
let dragging = false, lx = 0, ly = 0, lastLook = 0;

addEventListener('wheel', (e) => {
  targetSpeed = Math.max(MINS, Math.min(MAXS, targetSpeed + (e.deltaY > 0 ? 1.2 : -1.2)));
}, { passive: true });
// arrow keys look around (hold); +/- change speed; M mutes
const held = new Set();
addEventListener('keydown', (e) => {
  if (e.key.startsWith('Arrow')) { held.add(e.key); e.preventDefault(); }
  if (e.key === '+' || e.key === '=') targetSpeed = Math.min(MAXS, targetSpeed + 2);
  if (e.key === '-' || e.key === '_') targetSpeed = Math.max(MINS, targetSpeed - 2);
  if (e.key === 'm') toggleMute();
  if (e.key === ' ') {
    e.preventDefault();
    // a previously clicked HUD button must not swallow the spacebar
    if (document.activeElement && document.activeElement.tagName === 'BUTTON')
      document.activeElement.blur();
    if (e.repeat) return;
    const now = performance.now();
    if (now - lastSpace < 450) togglePause();   // double-tap space
    lastSpace = now;
  }
});
let lastSpace = 0;
addEventListener('keyup', (e) => {
  if (e.key.startsWith('Arrow')) { held.delete(e.key); lastLook = performance.now(); }
});
addEventListener('blur', () => held.clear());
const el = renderer.domElement;
el.addEventListener('pointerdown', (e) => { dragging = true; lx = e.clientX; ly = e.clientY; });
addEventListener('pointerup', () => { dragging = false; lastLook = performance.now(); });
addEventListener('pointermove', (e) => {
  if (!dragging) return;
  tYaw += (e.clientX - lx) * 0.004;        // free spin — no yaw limit
  tPitch += (e.clientY - ly) * 0.003;
  tPitch = Math.max(-0.9, Math.min(0.45, tPitch));
  lx = e.clientX; ly = e.clientY;
  lastLook = performance.now();
});

// HUD
const hud = {
  name: document.getElementById('segname'),
  speedFill: document.getElementById('speedfill'),
  mute: document.getElementById('mute'),
};
document.getElementById('slower').addEventListener('click', () => {
  targetSpeed = Math.max(MINS, targetSpeed - 3);
});
document.getElementById('faster').addEventListener('click', () => {
  targetSpeed = Math.min(MAXS, targetSpeed + 3);
});
const pauseBtn = document.getElementById('pause');
let lastPauseToggle = 0;
function togglePause() {
  if (!began) return;
  // a fast double-click must not pause+resume and look like a dead button
  const now = performance.now();
  if (now - lastPauseToggle < 350) return;
  lastPauseToggle = now;
  paused = !paused;
  pauseBtn.textContent = paused ? '▶' : '❙❙';
  pauseBtn.classList.toggle('off', paused);
  hud.name.textContent = paused ? '❙❙  paused' : '▶';
  hud.name.classList.remove('show');
  void hud.name.offsetWidth;
  hud.name.classList.add('show');
}
pauseBtn.addEventListener('click', togglePause);

function toggleMute() {
  muted = !muted;
  audio.setMuted(muted);
  hud.mute.textContent = muted ? '♪̷' : '♪';
  hud.mute.classList.toggle('off', muted);
}
hud.mute.addEventListener('click', toggleMute);
hud.mute.textContent = muted ? '♪̷' : '♪';
hud.mute.classList.toggle('off', muted);
// buttons must not keep focus, or the spacebar re-activates them
for (const b of document.querySelectorAll('#hud button'))
  b.addEventListener('click', () => b.blur());

// start overlay — first tap starts audio (required by browsers) and the ride
const overlay = document.getElementById('overlay');
let began = false;
function begin() {
  if (began) return;
  began = true;
  audio.start();
  audio.setMuted(muted);
  audio.setSpeed(speed);
  overlay.classList.add('gone');
}
overlay.addEventListener('pointerdown', begin);
addEventListener('keydown', begin, { once: true });

// segment name toast
let lastSeg = -1;
function showName(i) {
  hud.name.textContent = envs[i].name;
  hud.name.classList.remove('show');
  void hud.name.offsetWidth;
  hud.name.classList.add('show');
}

// debug / dev hook: ?at=900 jumps there; window.lumen.{jump,dist,speed}
window.lumen = {
  jump(d) { setDist(((d % WORLD) + WORLD) % WORLD); },
  get dist() { return dist; },
  get total() { return total; },
  get world() { return WORLD; },
  routes,
  speed(v) {
    if (Number.isFinite(+v)) targetSpeed = Math.max(MINS, Math.min(MAXS, +v));
    return targetSpeed;
  },
  look(y = 0, p = 0) { tYaw = y; tPitch = p; lastLook = performance.now() + 30000; },
  audio,
  renderer,
  scene,
};
{
  const at = new URLSearchParams(location.search).get('at');
  if (at !== null) setDist(((+at % WORLD) + WORLD) % WORLD);
}

// ---------- main loop ----------
const clock = new THREE.Clock();
let audioTimer = 0;
let wasReverse = false;
const forkHint = document.getElementById('forkhint');
let hintShown = null;

function frame() {
  requestAnimationFrame(frame);
  const dt = Math.min(clock.getDelta(), 0.1);
  const t = clock.elapsedTime;

  if (began) {
    const goal = paused ? 0 : targetSpeed;
    // brake gently, but pick up briskly on resume so the button feels alive
    speed += (goal - speed) * Math.min(1, dt * (paused ? 1.5 : 3.5));
    const nd = dist + speed * dt;
    if (route) {
      if (nd >= route.end) transition(route.rejoin + (nd - route.end));
      else if (nd < route.start) transition(route.fork - (route.start - nd));
      else dist = nd;
    } else {
      // at a fork, looking toward the branch side takes the spur
      let taken = false;
      if (speed > 0) for (const r of routes) {
        const looking = r.side === 'left'
          ? yaw < -0.18 || tYaw < -0.18 || held.has('ArrowLeft')
          : yaw > 0.18 || tYaw > 0.18 || held.has('ArrowRight');
        if (dist < r.fork && nd >= r.fork && looking) {
          transition(r.start + (nd - r.fork));
          taken = true; break;
        }
      }
      if (!taken) dist = ((nd % mainTotal) + mainTotal) % mainTotal;
    }
  }

  // upcoming-fork hint
  let upcoming = null;
  if (began && !route && speed >= 0)
    for (const r of routes) {
      const gap = r.fork - dist;
      if (gap > 0 && gap < 80) { upcoming = r; break; }
    }
  // fork markers: visible on approach, sign pulsing gently
  for (const r of routes) {
    const near = !route && dist < r.fork && dist > r.fork - 130;
    for (const m of r.markers) m.visible = near;
    if (near) r.markers[0].material.opacity = 0.82 + 0.18 * Math.sin(t * 3);
  }
  if (upcoming !== hintShown) {
    hintShown = upcoming;
    if (upcoming)
      forkHint.textContent = upcoming.side === 'left'
        ? `⇠ look left to branch off · ${upcoming.label}`
        : `look right to branch off · ${upcoming.label} ⇢`;
    forkHint.classList.toggle('show', !!upcoming);
  }

  // env first (it tells us the current segment, for per-segment elevation)
  const { i, j, f } = applyEnv(dist);
  const elev = segs[i].def.elevation ? segs[i].def.elevation(dist - segs[i].start) : 0;

  // cab sway + gentle breathing height (+ segment elevation, e.g. an ascent)
  rig.position.set(
    Math.sin(t * 0.5) * 0.12,
    Math.sin(t * 0.9) * 0.05 + Math.sin(t * 0.23) * 0.04 + elev,
    -dist
  );
  // held arrow keys steer the gaze
  if (held.size) {
    const rate = 1.7 * dt;
    if (held.has('ArrowLeft')) tYaw -= rate;
    if (held.has('ArrowRight')) tYaw += rate;
    if (held.has('ArrowUp')) tPitch -= rate;
    if (held.has('ArrowDown')) tPitch += rate;
    tPitch = Math.max(-0.9, Math.min(0.45, tPitch));
    lastLook = performance.now();
  }
  // auto-recenter look a few seconds after the last drag
  if (!dragging && performance.now() - lastLook > 2600) {
    // shed whole turns first so recentering never unwinds a full spin
    const off = Math.round(tYaw / (Math.PI * 2)) * Math.PI * 2;
    tYaw -= off; yaw -= off;
    tYaw *= 1 - Math.min(1, dt * 0.5);
    tPitch *= 1 - Math.min(1, dt * 0.5);
  }
  yaw += (tYaw - yaw) * Math.min(1, dt * 6);
  pitch += (tPitch - pitch) * Math.min(1, dt * 6);
  camera.rotation.set(-pitch, -yaw, Math.sin(t * 0.5) * 0.006, 'YXZ');

  sky.position.copy(rig.position);
  sun.position.set(rig.position.x - 500, 60, rig.position.z - 300);

  // segment updates
  if (i !== lastSeg) {
    const first = lastSeg === -1;
    lastSeg = i;
    showName(i);
    if (!first && began) audio.swell();   // soft riser crossing each threshold
  }
  if (began) events.update(t, dt, rig.position, sun.material.opacity);
  for (const it of instances) {
    const near = dist > it.start - 80 && dist < it.start + it.def.length + 80;
    it.built.group.visible = near || it.ghost === true && !route && dist > mainTotal - 120;
    if (near && it.built.update) it.built.update(t, dt, dist - it.start);
  }

  // audio follow
  audioTimer += dt;
  if (audioTimer > 0.3 && audio.started) {
    audioTimer = 0;
    audio.setProfile(blendedAudio(i, j, f), 0.6);
    audio.setSpeed(speed);
  }

  // direction toast when crossing into / out of reverse
  const rev = targetSpeed < -0.01;
  if (began && rev !== wasReverse) {
    wasReverse = rev;
    hud.name.textContent = rev ? '◀  reverse' : '▶';
    hud.name.classList.remove('show');
    void hud.name.offsetWidth;
    hud.name.classList.add('show');
  }

  // HUD speed bar
  hud.speedFill.style.width = `${((speed - MINS) / (MAXS - MINS)) * 100}%`;

  composer.render();
}
frame();

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  composer.setSize(innerWidth, innerHeight);
});
