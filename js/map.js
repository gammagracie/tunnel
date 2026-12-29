// Wayfinding map: a transit-style diagram of the loop and its branches, with
// a live "you are here" light. Built from the ride's own segment and route
// lists, so new worlds and spurs appear here automatically.
const NS = 'http://www.w3.org/2000/svg';
const ROW = 52, TOP = 34, X = 188, REACH = 42, W = 436;

const node = (tag, attrs, parent) => {
  const n = document.createElementNS(NS, tag);
  for (const k in attrs) n.setAttribute(k, attrs[k]);
  if (parent) parent.appendChild(n);
  return n;
};
const lerp = (a, b, f) => a + (b - a) * f;

// stops: [{ name, start, length }] in loop order
// routes: [{ label, side, start, end, forkIdx }]
export function mapPosition(dist, stops, routes) {
  const rt = routes.find((r) => dist >= r.start && dist < r.end);
  if (rt) {
    const s = rt.side === 'left' ? -1 : 1;
    const f = (dist - rt.start) / (rt.end - rt.start);
    return {
      x: X + s * REACH * Math.sin(f * Math.PI),
      y: TOP + (rt.forkIdx + 1) * ROW - 10 * Math.cos(f * Math.PI),
    };
  }
  let i = 0;
  while (i < stops.length - 1 && dist >= stops[i + 1].start) i++;
  const f = Math.min(1, Math.max(0, (dist - stops[i].start) / stops[i].length));
  return { x: X, y: TOP + (i + f) * ROW };
}

export function createMap({ root, stops, routes, onTravel }) {
  const bottom = TOP + stops.length * ROW;
  const svg = node('svg', { viewBox: `0 0 ${W} ${bottom + 34}` }, null);

  // the loop: main line, plus a dashed return from the last stop to the first
  node('path', {
    class: 'return',
    d: `M${X} ${bottom} v10 q0 12 -12 12 H18 q-12 0 -12 -12 V${TOP - 10} q0 -12 12 -12 H${X - 12} q12 0 12 12 v10`,
  }, svg);
  node('line', { class: 'main', x1: X, y1: TOP, x2: X, y2: bottom }, svg);

  function stop(cls, x, y, label, tx, anchor, target) {
    const g = node('g', { class: `stop ${cls}`, role: 'button', tabindex: 0, 'aria-label': `Go to ${label}` }, svg);
    const left = anchor === 'end' ? tx - 130 : x - 14;
    const right = anchor === 'end' ? x + 14 : W;
    node('rect', { x: left, y: y - 18, width: right - left, height: 36, fill: 'transparent' }, g);
    node('circle', { cx: x, cy: y, r: 6 }, g);
    node('text', { x: tx, y: y + 5, 'text-anchor': anchor }, g).textContent = label;
    g.addEventListener('click', () => { api.close(); onTravel(target); });
    g.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return;
      api.close(); onTravel(target);
    });
    return g;
  }

  const stopEls = stops.map((s, i) =>
    stop('', X, TOP + (i + 0.5) * ROW, s.name, X + 16, 'start', s.start + Math.min(30, s.length / 2)));

  const routeEls = routes.map((r) => {
    const s = r.side === 'left' ? -1 : 1;
    const y = TOP + (r.forkIdx + 1) * ROW, ex = X + s * REACH;
    node('path', {
      class: 'branch',
      d: `M${X} ${y - 10} C${X + s * 26} ${y - 10} ${ex} ${y - 10} ${ex} ${y} C${ex} ${y + 10} ${X + s * 26} ${y + 10} ${X} ${y + 10}`,
    }, svg);
    return stop('spur', ex, y, `${r.exit}  ${r.label}`, ex + s * 12, s < 0 ? 'end' : 'start', r.start + 2);
  });

  // the same branches as a plain list, in the order you meet them
  const list = root.querySelector('.exitlist');
  const stopName = (i) => {                // two worlds can share a name
    const same = stops.filter((s) => s.name === stops[i].name);
    return same.length > 1 ? `${stops[i].name} (${same.indexOf(stops[i]) ? 'second' : 'first'} time)` : stops[i].name;
  };
  const rowEls = routes.map((r) => {
    const b = list.appendChild(document.createElement('li')).appendChild(document.createElement('button'));
    const n = b.appendChild(document.createElement('div')), text = b.appendChild(document.createElement('div'));
    n.className = 'n'; n.textContent = r.exit;
    text.appendChild(document.createElement('b')).textContent = r.label;
    text.appendChild(document.createElement('span')).textContent = `on the ${r.side}, at the end of ${stopName(r.forkIdx)}`;
    b.addEventListener('click', () => { api.close(); onTravel(r.start + 2); });
    return b;
  });

  const here = node('g', { class: 'here' }, svg);
  node('circle', { class: 'halo', r: 13 }, here);
  node('circle', { r: 5.5 }, here);

  root.querySelector('.mapbody').appendChild(svg);

  let current = null;
  const api = {
    get open() { return root.classList.contains('open'); },
    show() { root.classList.add('open'); root.setAttribute('aria-hidden', 'false'); },
    close() {
      root.classList.remove('open'); root.setAttribute('aria-hidden', 'true');
      if (root.contains(document.activeElement)) document.activeElement.blur();
    },
    toggle() { api.open ? api.close() : api.show(); },
    update(dist) {
      if (!api.open) return;
      const p = mapPosition(dist, stops, routes);
      here.setAttribute('transform', `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)})`);
      const ri = routes.findIndex((r) => dist >= r.start && dist < r.end);
      rowEls.forEach((b, k) => b.classList.toggle('current', k === ri));
      let si = 0;
      while (si < stops.length - 1 && dist >= stops[si + 1].start) si++;
      const now = ri >= 0 ? routeEls[ri] : stopEls[si];
      if (now !== current) {
        current?.classList.remove('current');
        now.classList.add('current');
        current = now;
      }
    },
  };
  root.addEventListener('click', (e) => {
    if (e.target === root || e.target.closest('.mapclose')) api.close();
  });
  // scrolling the map must not change ride speed
  root.addEventListener('wheel', (e) => e.stopPropagation(), { passive: true });
  return api;
}
