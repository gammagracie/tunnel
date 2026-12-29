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
import { createMap } from './map.js';
import { createExit } from './exits.js';
import { glowSprite, sharedGlow, photoQueue } from './lib/helpers.js';
import { LITE, pick } from './lib/quality.js';

// ---------- renderer / scene ----------
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, pick(2, 1.5)));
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

// multisampled target: thin rails and truss work shimmer without it
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(innerWidth, innerHeight, {
  type: THREE.HalfFloatType, samples: 4,
}));
composer.setPixelRatio(renderer.getPixelRatio());
composer.setSize(innerWidth, innerHeight);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.7, 0.6, 0.62);
if (LITE) {                               // the glow is soft anyway: work it out at half size
  const size = bloom.setSize.bind(bloom);
  bloom.setSize = (w, h) => size(Math.round(w / 2), Math.round(h / 2));
}
composer.addPass(bloom);
composer.addPass(new OutputPass());

// lights
const hemi = new THREE.HemisphereLight(0xfff0dd, 0x33414f, 0.9);
scene.add(hemi);
const SUN_DIR = new THREE.Vector3(-0.75, 0.42, -0.35).normalize();
const key = new THREE.DirectionalLight(0xffe2bd, 0);   // follows each world's `sun`
key.position.copy(SUN_DIR);
scene.add(key);
// lamp on the cab: rakes light across walls as they pass
const lamp = new THREE.PointLight(0xffffff, 0, 70, 1.25);
lamp.position.set(0, 3.2, -5);
rig.add(lamp);

// ---------- sky dome + sun (engine-owned, blended per segment) ----------
const skyUniforms = {
  topColor: { value: new THREE.Color(0x3c6fb8) },
  botColor: { value: new THREE.Color(0xffcf96) },
  sunDir: { value: new THREE.Vector3(-500, 60, -300).normalize() },
  sunAmt: { value: 1 }, clouds: { value: 1 }, stars: { value: 0 }, time: { value: 0 },
};
const sky = new THREE.Mesh(
  new THREE.SphereGeometry(900, 24, 16),
  new THREE.ShaderMaterial({
    uniforms: skyUniforms,
    side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: `varying vec3 vP; void main(){ vP = position;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `uniform vec3 topColor, botColor, sunDir; uniform float sunAmt, clouds, stars, time;
      varying vec3 vP;
      float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x), f.y); }
      float fbm(vec2 p){ float s=0.0, a=0.5; for(int i=0;i<5;i++){ s+=a*vn(p); p=p*2.03+7.1; a*=0.5; } return s; }
      void main(){ vec3 d = normalize(vP);
        float h = clamp(d.y * 1.6 + 0.35, 0.0, 1.0);
        vec3 col = mix(botColor, topColor, pow(h, 0.8));
        float s = max(dot(d, sunDir), 0.0);
        col += vec3(1.0,0.62,0.3) * (0.10*pow(s,8.0) + 0.22*pow(s,90.0)) * sunAmt;
        if (d.y > 0.01) {
          vec2 q = d.xz / (d.y + 0.12);
          if (clouds > 0.01) {
            vec2 p = q * 0.9 + time * 0.006;
            float n = fbm(p + 0.6 * fbm(p * 1.7));
            float lit = fbm(p + sunDir.xz * 0.22);
            float m = smoothstep(0.46, 0.8, n) * smoothstep(0.02, 0.22, d.y) * clouds;
            vec3 cc = mix(botColor * 0.72, vec3(0.92,0.76,0.66), clamp(0.45 + (n - lit) * 3.0, 0.0, 1.0));
            col = mix(col, cc, m * 0.75);
          }
          if (stars > 0.01) {
            vec2 g = q * 46.0, c = floor(g);
            float k = hash(c);
            float tw = 0.7 + 0.3 * sin(time * (1.0 + 3.0*k) + k * 40.0);
            float r = length(fract(g) - 0.5);
            col += vec3(0.8,0.88,1.0) * step(0.965, k) * smoothstep(0.32, 0.0, r) * tw * stars * smoothstep(0.03,0.3,d.y);
          }
        }
        col += (hash(gl_FragCoord.xy) - 0.5) / 160.0;   // dither: no banding in the gradients
        gl_FragColor = vec4(col, 1.0); }`,
  })
);
sky.renderOrder = -10;
scene.add(sky);
const sun = glowSprite(0xffc480, 95, 1);
sun.position.set(-500, 60, -500);
scene.add(sun);

// ---------- cab (attached to rig): hanger arm + canopy edge ----------
{
  // bowed glass canopy in a tubular frame, hung on two arms
  const steel = new THREE.MeshPhongMaterial({ color: 0x59616c, emissive: 0x14171b, specular: 0x9aa4b0, shininess: 60 });
  const bow = (z) => new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(-1.5, 3.55, z), new THREE.Vector3(0, 4.45, z), new THREE.Vector3(1.5, 3.55, z));
  for (const z of [0.4, -1.7]) rig.add(new THREE.Mesh(new THREE.TubeGeometry(bow(z), 28, 0.045, 10), steel));
  for (const f of [0, 0.5, 1]) {
    const p = bow(0).getPoint(f);
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 2.1, 10), steel);
    rail.rotation.x = Math.PI / 2;
    rail.position.set(p.x, p.y, -0.65);
    rig.add(rail);
  }
  const glassGeo = new THREE.PlaneGeometry(1, 2.1, 24, 1), gp = glassGeo.attributes.position;
  for (let i = 0; i < gp.count; i++) {
    const p = bow(0).getPoint(gp.getX(i) + 0.5);
    gp.setXYZ(i, p.x, p.y, gp.getY(i) - 0.65);
  }
  glassGeo.computeVertexNormals();
  rig.add(new THREE.Mesh(glassGeo, new THREE.MeshPhongMaterial({
    color: 0x9fb8cc, specular: 0xffffff, shininess: 90, transparent: true, opacity: 0.1, side: THREE.DoubleSide, depthWrite: false,
  })));
  for (const x of [-0.5, 0.5]) {
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.9, 10), steel);
    arm.position.set(x * 0.75, 4.85, -0.65);
    arm.rotation.z = x * 0.5;
    rig.add(arm);
  }
}

// ---------- build the ride: the main loop, then each spur line beyond it ----------
const defs = ride;
const mainTotal = defs.reduce((s, d) => s + d.length, 0);
const segs = [];           // routing + env list: { def, start } (no ghost)
const instances = [];      // render list (includes the ghost)
const ctx = { THREE, scene };
let acc = 0;
function buildDef(def) {
  const inst = def.build(ctx);
  // particles without a sprite render as hard squares; give them the soft glow
  inst.group.traverse((o) => {
    if (o.isPoints && !o.material.map) { o.material.map = sharedGlow(); o.material.size *= 2.2; }
  });
  return inst;
}
function place(def) {
  const inst = buildDef(def);
  inst.group.position.z = -acc;        // travel is -Z; segment local z in [0,-len]
  scene.add(inst.group);
  instances.push({ def, start: acc, built: inst });
  segs.push({ def, start: acc });
  acc += def.length;
}
// one world at a time, so the page stays responsive and shows its progress
const loadNote = document.getElementById('loadnote');
const worldCount = defs.length + spurs.reduce((s, sp) => s + sp.line.length, 0);
const breathe = () => {
  loadNote.textContent = `laying the track · ${Math.round((segs.length / worldCount) * 100)}%`;
  return new Promise((r) => setTimeout(r));
};
for (const def of defs) { await breathe(); place(def); }
// ghost copy of the first segment appended at the end so the loop seam is seamless
{
  const ghost = buildDef(defs[0]);
  ghost.group.position.z = -mainTotal;
  scene.add(ghost.group);
  instances.push({ def: defs[0], start: mainTotal, built: ghost, ghost: true });
}
// spur lines (arteries branching off the loop) are laid out past the ghost
const routes = [];
acc = mainTotal + defs[0].length + 60;
for (const [n, sp] of spurs.entries()) {
  const forkSeg = segs[sp.after];
  const firstIdx = segs.length, start = acc;
  const firstInst = instances.length;
  for (const def of sp.line) { await breathe(); place(def); }
  const rt = {
    exit: n + 1, label: sp.label, side: sp.side,
    fork: forkSeg.start + forkSeg.def.length,   // where on the main loop it forks
    start, end: acc,                            // the spur's own dist window
    rejoin: segs[sp.rejoin].start,              // where it rejoins the loop
    firstIdx, lastIdx: segs.length - 1,
    forkIdx: sp.after, rejoinIdx: sp.rejoin,
  };
  routes.push(rt);
  for (const it of instances.slice(firstInst)) it.route = rt;
  acc += 40;                                    // dead gap between lines
}
const WORLD = acc;
const total = mainTotal;                        // loop length (debug/back-compat)

// ---------- exits: each fork gets a sign, a lit side track and an open gate ----------
for (const rt of routes) {
  const env = segs[rt.firstIdx].def.env;
  rt.marker = createExit(rt, env.skyTop, env.skyBot);
  scene.add(rt.marker.group);
}

// ---------- env blending ----------
const C = (hex) => new THREE.Color(hex);
const envs = segs.map(({ def: d }) => ({
  fog: C(d.env.fog), density: d.env.density,
  skyTop: C(d.env.skyTop), skyBot: C(d.env.skyBot),
  sun: d.env.sun, ambient: d.env.ambient, ambientColor: C(d.env.ambientColor),
  clouds: d.env.clouds ?? 0, stars: d.env.stars ?? 0, lamp: d.env.lamp ?? 1,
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
const WHITE = new THREE.Color(0xffffff);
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
  const mix = (k) => a[k] + (b[k] - a[k]) * f;
  const sunny = mix('sun');
  hemi.intensity = mix('ambient');
  sun.material.opacity = sunny * 0.55;
  key.intensity = sunny * 2.6;
  lamp.color.copy(tmpA.amb).lerp(WHITE, 0.35);
  lamp.intensity = mix('lamp') * 22;
  skyUniforms.sunAmt.value = sunny;
  skyUniforms.clouds.value = mix('clouds');
  skyUniforms.stars.value = mix('stars');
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
let exitChoice = null;         // the exit picked with the button on the exit card
function transition(d) {
  const from = route;
  setDist(d);
  exitChoice = null;
  if (route && route !== from) arrival = `Exit ${route.exit} · branch begins`;
  else if (from && !route) arrival = 'back on the main loop';
  if (audio.started) audio.swell();
  flashEl.classList.remove('on'); void flashEl.offsetWidth; flashEl.classList.add('on');
}

// ---------- controls ----------
let dist = 0;
let speed = 9, targetSpeed = 9;
let paused = false;
const MAXDOWN = 1.1;           // how far down the gaze can tip (radians)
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
  if (e.key === 'm' || e.key === 'M') toggleMute();
  if (e.key === 'n' || e.key === 'N') map.toggle();
  if (e.key === 'Escape') map.close();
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
for (const end of ['pointerup', 'pointercancel'])
  addEventListener(end, () => { dragging = false; lastLook = performance.now(); });
addEventListener('pointermove', (e) => {
  if (!dragging) return;
  tYaw += (e.clientX - lx) * 0.004;        // free spin — no yaw limit
  tPitch += (e.clientY - ly) * 0.003;
  tPitch = Math.max(-0.9, Math.min(MAXDOWN, tPitch));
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
  if (!muted) audio.start();     // no audio exists until the rider asks for it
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

// start overlay — first tap starts the ride (silently; ♪ or M turns sound on)
const overlay = document.getElementById('overlay');
let began = false;
function begin() {
  if (began) return;
  began = true;
  overlay.classList.add('gone');
}
overlay.addEventListener('pointerdown', begin);
addEventListener('keydown', begin, { once: true });

// wayfinding map
const map = createMap({
  root: document.getElementById('map'),
  stops: defs.map((d, i) => ({ name: d.name, start: segs[i].start, length: d.length })),
  routes,
  onTravel: transition,
});
document.getElementById('mapbtn').addEventListener('click', map.toggle);

// segment name toast, with a second line when you join or leave a branch
let lastSeg = -1, lastPlace = null, arrival = '';
function showName(i) { toast(envs[i].name, arrival); arrival = ''; }
function toast(text, note = '') {
  hud.name.textContent = text;
  if (note) hud.name.appendChild(document.createElement('small')).textContent = note;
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
let lean = 0;
// exit card: names the next branch, counts down to it, and can take it for you
const card = {
  el: document.getElementById('exitcard'), num: document.getElementById('exitnum'),
  name: document.getElementById('exitname'), how: document.getElementById('exithow'),
  bar: document.getElementById('exitbar'), take: document.getElementById('exittake'),
};
let cardFor = null, cardTaking = null;
const warmQueue = [];
const WARN = 110;               // how far ahead a branch is announced
card.take.addEventListener('click', () => {
  exitChoice = exitChoice === cardFor ? null : cardFor;
  card.take.blur();
});
function updateCard(r, taking) {
  if (r !== cardFor) {
    cardFor = r; cardTaking = null;
    card.el.classList.toggle('show', !!r);
    if (r) {
      card.el.classList.toggle('right', r.side === 'right');
      card.num.textContent = r.side === 'left' ? `← Exit ${r.exit}` : `Exit ${r.exit} →`;
      card.name.textContent = r.label;
    }
  }
  if (!r) return;
  card.bar.style.transform = `scaleX(${Math.max(0, (r.fork - dist) / WARN).toFixed(3)})`;
  if (taking === cardTaking) return;
  cardTaking = taking;
  card.el.classList.toggle('taking', taking);
  card.how.textContent = taking ? 'taking this branch' : `look ${r.side}, or tap`;
  card.take.textContent = exitChoice === r ? 'Stay on' : 'Take it';
}

// if the device can't keep up, render fewer pixels rather than stutter
let slowTime = 0;
function watchFrameRate(dt) {
  if (!began || document.hidden || dt >= 0.1) return;
  slowTime = Math.max(0, slowTime + (dt > 0.026 ? dt : -dt));
  const pr = renderer.getPixelRatio();
  if (slowTime > 2.5 && pr > 0.8) {
    slowTime = 0;
    renderer.setPixelRatio(Math.max(0.8, pr * 0.75));
    composer.setPixelRatio(renderer.getPixelRatio());
  }
}

// looking toward the branch, or having tapped "Take it", takes the exit
function takes(r) {
  if (exitChoice === r) return true;
  return r.side === 'left'
    ? yaw < -0.18 || tYaw < -0.18 || held.has('ArrowLeft')
    : yaw > 0.18 || tYaw > 0.18 || held.has('ArrowRight');
}

function frame() {
  requestAnimationFrame(frame);
  const dt = Math.min(clock.getDelta(), 0.1);
  const t = clock.elapsedTime;
  watchFrameRate(dt);
  const photo = photoQueue.shift();
  if (photo) { photo.apply(photo.tex); renderer.initTexture(photo.tex); }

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
        if (dist < r.fork && nd >= r.fork && takes(r)) {
          transition(r.start + (nd - r.fork));
          taken = true; break;
        }
      }
      if (!taken) dist = ((nd % mainTotal) + mainTotal) % mainTotal;
    }
  }

  // announce the next exit, and light its side track on approach
  let upcoming = null;
  if (began && !route && speed >= 0)
    upcoming = routes.find((r) => r.fork > dist && r.fork - dist < WARN) ?? null;
  if (exitChoice !== upcoming) exitChoice = null;
  if (LITE && upcoming && !upcoming.warmed) {     // get its pictures ready on the way there
    upcoming.warmed = true;
    for (const it of instances) if (it.route === upcoming) warmQueue.push(...texturesOf(it));
  }
  if (warmQueue.length) renderer.initTexture(warmQueue.shift());
  updateCard(upcoming, !!upcoming && takes(upcoming));
  for (const r of routes) {
    const near = !route && dist < r.fork && dist > r.fork - 150;
    r.marker.group.visible = near;
    if (near) r.marker.update(t, r === upcoming && takes(r));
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
    tPitch = Math.max(-0.9, Math.min(MAXDOWN, tPitch));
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
  // the cab leans into a turn of the head, and the view opens up with speed
  lean += (Math.max(-1, Math.min(1, tYaw - yaw)) * -0.05 - lean) * Math.min(1, dt * 4);
  camera.rotation.set(-pitch, -yaw, Math.sin(t * 0.5) * 0.006 + lean, 'YXZ');
  const fov = 70 + 12 * Math.pow(Math.min(1, Math.abs(speed) / MAXS), 1.5);
  if (Math.abs(fov - camera.fov) > 0.02) { camera.fov = fov; camera.updateProjectionMatrix(); }
  skyUniforms.time.value = t;

  sky.position.copy(rig.position);
  // most worlds are lit from the left; env.sunSide: 'right' moves the sun across
  const sx = segs[i].def.env.sunSide === 'right' ? 1 : -1;
  sun.position.set(rig.position.x + sx * 500, 60, rig.position.z - 300);
  skyUniforms.sunDir.value.x = sx * Math.abs(skyUniforms.sunDir.value.x);
  key.position.x = sx * Math.abs(SUN_DIR.x);

  // segment updates
  if (i !== lastSeg) {
    const first = lastSeg === -1;
    lastSeg = i;
    showName(i);
    if (!first && began) audio.swell();   // soft riser crossing each threshold
    lastPlace = null;
  }
  // named places within a long segment: places: [{ at, name }]
  const place = segs[i].def.places?.findLast((p) => dist - segs[i].start >= p.at) ?? null;
  if (place && place !== lastPlace) { lastPlace = place; toast(place.name); }
  if (began) events.update(t, dt, rig.position, key.intensity / 2.6);
  for (const it of instances) {
    // a line only ever shows its own worlds, never its neighbour's
    const near = (it.route ?? null) === route && dist > it.start - 80 && dist < it.start + it.def.length + 80;
    const seen = near || it.ghost === true && !route && dist > mainTotal - 120;
    // hidden worlds cost nothing: their object tree is not walked either
    it.built.group.visible = it.built.group.matrixWorldAutoUpdate = seen;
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

  map.update(dist);

  // HUD speed bar
  hud.speedFill.style.width = `${((speed - MINS) / (MAXS - MINS)) * 100}%`;

  composer.render();
}
// compile every shader and upload every texture before boarding, so no world
// hitches the first time it comes into view (phones save the memory instead,
// and upload each branch when it is first ridden)
scene.matrixAutoUpdate = false;
function texturesOf(it) {
  const all = new Set();
  it.built.group.traverse((o) => {
    for (const m of [].concat(o.material || []))
      for (const k of ['map', 'normalMap']) if (m[k]?.image) all.add(m[k]);
  });
  return all;
}
renderer.compile(scene, camera);
for (const it of instances) {
  if (LITE && it.route) continue;
  for (const tex of texturesOf(it)) renderer.initTexture(tex);
}
loadNote.textContent = 'tap to board';
document.getElementById('overlay').classList.add('ready');
frame();

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  composer.setSize(innerWidth, innerHeight);
});
