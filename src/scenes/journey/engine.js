// Journey A2: an animated technical illustration in SVG.
// A tiny 2.5D engine: geometry lives in 3D (mm), an orthographic camera
// interpolates from plan view to axonometric. Flat artwork (board, die, section)
// sits on planes drawn with one affine transform each; volumes are boxes whose
// visible faces are recomputed per frame and ordered back to front.
// Loaded lazily by Journey.astro when the section approaches the viewport.
import { trackProgress, range, easeInOut, easeOut, clamp01 } from './scroll-progress.js';
import {
  BOARD, U1, J1, J2, Y1, U2, CAPS, HOLES, VIAS, pins, headerPins, traces,
  DIE_BLOCKS, dieCells, sramLines, bondPads, fingerTip, dieToBoard, DIE_SIGNAL,
} from './board-layout.js';

const NS = 'http://www.w3.org/2000/svg';
function E(tag, attrs, parent) {
  const n = document.createElementNS(NS, tag);
  if (attrs) for (const k in attrs) n.setAttribute(k, attrs[k]);
  if (parent) parent.append(n);
  return n;
}
const f4 = (n) => Math.round(n * 10000) / 10000;
const f6 = (n) => Math.round(n * 1e6) / 1e6;
const DEG = Math.PI / 180;
const setD = (el, d) => { if (el && el.__d !== d) { el.setAttribute('d', d); el.__d = d; } };
const setA = (el, k, v) => { const key = '__' + k; if (el[key] !== v) { el.setAttribute(k, v); el[key] = v; } };
const paint = (el, c) => { if (el.__c !== c) { el.setAttribute('fill', c); el.setAttribute('stroke', c); el.__c = c; } };
const show = (el, on) => { const v = on ? '' : 'none'; if (el.style.display !== v) el.style.display = v; };

// Package stack-up, mm above the board's top surface (generic LQFP proportions)
const Z = { standoff: 0.1, top: 1.5, frame: 0.8, frameTop: 0.875, padBot: 0.6, padTop: 0.75, dieTop: 1.0, loop: 1.32, foot: 0.075 };
const CUT_Y = 29.75; // section plane A–A: passes through leads L5 and R6
const BODY = { x0: U1.x - U1.body / 2, x1: U1.x + U1.body / 2, y0: U1.y - U1.body / 2, y1: U1.y + U1.body / 2 };

// Scroll map. The die → package → board timeline (q) runs over p 0..P_OLD; network and software follow.
const P_OLD = 0.54, P_TRAFFIC = 0.715, P_SWTRAFFIC = 0.93;
const STAGES = [
  { name: 'Processor', caption: 'Billions of switches, arranged into logic.', at: 0.027 },
  { name: 'Package', caption: 'Logic, packaged and wired to the outside.', at: 0.254 },
  { name: 'Node', caption: 'One part of a physical system.', at: 0.535 },
  { name: 'Network', caption: 'Nodes talk to each other, by wire and by radio, in both directions.', at: 0.765 },
  { name: 'Software', caption: 'Software turns many machines into one system.', at: 1 },
];
const stageIndex = (p) => (p < 0.127 ? 0 : p < 0.324 ? 1 : p < 0.575 ? 2 : p < 0.8 ? 3 : 4);
// edge-node antenna (board coordinates) and the RF trace that feeds it from U1
const ANT = [90, 50], ANT_H = 44;
const RF_PTS = [[60, 32.75], [61.5, 32.75], [66.75, 38], [82, 38], [90, 46], [90, 47.5]];

// ---------------------------------------------------------------- projection
let ct = 1, st = 0, sp = 1, cp = 0;
function setAngles(th, ph) { ct = Math.cos(th); st = Math.sin(th); sp = Math.sin(ph); cp = Math.cos(ph); }
const P = (x, y, z) => [ct * x - st * y, sp * (st * x + ct * y) - cp * z];
const depth = (x, y, z) => (st * x + ct * y) * cp + z * sp;
const pt = (x, y, z) => { const [u, v] = P(x, y, z); return f4(u) + ' ' + f4(v); };
// plane z = h, local coords = board (x, y)
const planeM = (h) => `matrix(${f6(ct)} ${f6(sp * st)} ${f6(-st)} ${f6(sp * ct)} 0 ${f6(-cp * h)})`;
// vertical plane y = y0, local coords (x, -z)
const vplaneM = (y0, dz = 0) => `matrix(${f6(ct)} ${f6(sp * st)} 0 ${f6(cp)} ${f6(-st * y0)} ${f6(sp * ct * y0 - cp * dz)})`;

// ---------------------------------------------------------------- materials
const MAT = {
  mold: { top: '#35383c', light: '#2b2e31', dark: '#1d1f21' },
  plastic: { top: '#3a3d41', light: '#2e3134', dark: '#212326' },
  gold: { top: '#e2c37a', light: '#c9a75e', dark: '#9a7b3b' },
  tin: { top: '#d6dadd', light: '#bcc2c6', dark: '#8f969b' },
  ceramic: { top: '#d2b98f', light: '#bb9f72', dark: '#977c52' },
  base: { top: '#d9cfb8', light: '#c2b597', dark: '#a39575' },
  silicon: { top: '#b2bbc1', light: '#7b858c', dark: '#5b646a' },
  copper: { top: '#c98a5a', light: '#aa6f44', dark: '#85552f' },
  fr4: { top: '#e1e5db', light: '#d3cba4', dark: '#b7ad85' },
  case: { top: '#dfe2dd', light: '#c6c9c4', dark: '#a5a9a4' },
  radome: { top: '#f3f3ee', light: '#dedfd8', dark: '#bfc0b8' },
  rubber: { top: '#34373b', light: '#27292c', dark: '#1a1c1e' },
  server: { top: '#3b3e42', light: '#2f3236', dark: '#222427' },
  alu: { top: '#d0d4d7', light: '#b9bec2', dark: '#979ca0' },
  screen: { top: '#cfd3d6', light: '#2a2d31', dark: '#a2a7ab' }, // the +y face is the display
  sw: { top: '#fbfbf8', light: '#e4e5e0', dark: '#c9cbc5' },
};

// ---------------------------------------------------------------- boxes
const SIDES = [
  { n: [0, -1], a: [0, 0], b: [1, 0] },
  { n: [1, 0], a: [1, 0], b: [1, 1] },
  { n: [0, 1], a: [1, 1], b: [0, 1] },
  { n: [-1, 0], a: [0, 1], b: [0, 0] },
];
const allBoxes = [];
function makeBox(parent, b, mat, o = {}) {
  const g = E('g', null, parent);
  const faces = o.edgesOnly ? [] : SIDES.map(() => E('path', { class: 'face' }, g));
  const top = o.edgesOnly || o.noTop ? null : E('path', { class: 'face' }, g);
  if (top) paint(top, mat.top);
  const edges = o.noEdges ? null : E('path', { class: o.edgeClass || 'edge' }, g);
  const layers = o.layers ? E('path', { class: 'layer' }, g) : null;
  const box = {
    g, b, edges,
    update(dx = 0, dy = 0, dz = 0, zs = 1) {
      const X = [b.x0 + dx, b.x1 + dx], Y = [b.y0 + dy, b.y1 + dy];
      const z0 = b.z0 + dz, z1 = b.z0 + (b.z1 - b.z0) * zs + dz;
      let ed = '', ld = '';
      SIDES.forEach((s, i) => {
        const vis = cp > 0.003 && s.n[0] * st + s.n[1] * ct > 0.001 && i !== o.skip;
        if (!vis) { if (faces[i]) setD(faces[i], ''); return; }
        const ax = X[s.a[0]], ay = Y[s.a[1]], bx = X[s.b[0]], by = Y[s.b[1]];
        const d = 'M' + pt(ax, ay, z0) + 'L' + pt(bx, by, z0) + 'L' + pt(bx, by, z1) + 'L' + pt(ax, ay, z1) + 'Z';
        if (faces[i]) { setD(faces[i], d); paint(faces[i], s.n[0] * ct - s.n[1] * st >= 0 ? mat.dark : mat.light); }
        ed += d;
        if (layers) for (const lz of o.layers) ld += 'M' + pt(ax, ay, lz + dz) + 'L' + pt(bx, by, lz + dz);
      });
      if (!o.noTop) {
        const d = 'M' + pt(X[0], Y[0], z1) + 'L' + pt(X[1], Y[0], z1) + 'L' + pt(X[1], Y[1], z1) + 'L' + pt(X[0], Y[1], z1) + 'Z';
        if (top) setD(top, d);
        ed += d;
      }
      if (edges) setD(edges, ed);
      if (layers) setD(layers, ld);
    },
  };
  allBoxes.push(box);
  return box;
}
// order children of g back to front by the depth returned from key()
function sortChildren(g, items, key) {
  const order = items.slice().sort((a, b) => key(a) - key(b));
  if (!g.__order || order.some((it, i) => it !== g.__order[i])) { order.forEach((it) => g.append(it.g)); g.__order = order; }
}

// ---------------------------------------------------------------- DOM
const viewport = document.getElementById('journey-viewport');
const svg = E('svg', { class: 'scene2', preserveAspectRatio: 'xMidYMid meet' });
const callSvg = E('svg', { class: 'callouts' });
viewport.prepend(svg, callSvg);
const defs = E('defs', null, svg);
const hatch = E('pattern', { id: 'hatch', patternUnits: 'userSpaceOnUse', width: 0.12, height: 0.12, patternTransform: 'rotate(45)' }, defs);
E('rect', { width: 0.12, height: 0.12, fill: '#dcdfd8' }, hatch);
E('line', { x1: 0, y1: 0, x2: 0, y2: 0.12, stroke: '#1b1d1f', 'stroke-width': 0.014 }, hatch);

const PINS = pins();
const TR = traces();
TR.push({ pts: RF_PTS, w: 0.3 }); // RF feed to the antenna

// ground shadow (the board floats on the sheet)
const groundG = E('g', null, svg);
for (const [grow, op] of [[0, 0.06], [1.2, 0.05], [2.6, 0.04]]) E('rect', { x: 1.5 - grow, y: 2.5 - grow, width: BOARD.w + grow * 2, height: BOARD.h + grow * 2, rx: grow + 1, class: 'shadow', opacity: op }, groundG);

// board body
const boardBox = makeBox(svg, { x0: 0, x1: BOARD.w, y0: 0, y1: BOARD.h, z0: -BOARD.thickness, z1: 0 }, MAT.fr4, { noTop: true, layers: [-0.04, -BOARD.thickness + 0.04] });

// board top artwork
const boardTop = E('g', null, svg);
E('rect', { x: 0, y: 0, width: BOARD.w, height: BOARD.h, class: 'mask' }, boardTop);
const traceEls = TR.map((t) => {
  const d = 'M' + t.pts.map((q) => q.join(' ')).join('L');
  const o = E('path', { d, class: 'tr-o', 'stroke-width': t.w + 0.14, pathLength: 1, 'stroke-dasharray': '1 1' }, boardTop);
  const i = E('path', { d, class: 'tr-i', 'stroke-width': t.w, pathLength: 1, 'stroke-dasharray': '1 1' }, boardTop);
  return [o, i];
});
for (const p of PINS) {
  const horiz = p.dir[1] === 0;
  const x0 = Math.min(p.padIn[0], p.padOut[0]), y0 = Math.min(p.padIn[1], p.padOut[1]);
  E('rect', horiz ? { x: x0, y: p.body[1] - 0.14, width: 1.5, height: 0.28, class: 'pad' } : { x: p.body[0] - 0.14, y: y0, width: 0.28, height: 1.5, class: 'pad' }, boardTop);
}
for (const h of [J1, J2]) for (const [x, y] of headerPins(h)) { E('circle', { cx: x, cy: y, r: 0.85, class: 'pad' }, boardTop); E('circle', { cx: x, cy: y, r: 0.5, class: 'drill' }, boardTop); }
for (const dx of [-1.6, 0.6]) E('rect', { x: Y1.x + dx, y: Y1.y - 0.6, width: 1, height: 1.2, class: 'pad' }, boardTop);
E('rect', { x: U2.x - U2.w / 2 - 1.2, y: U2.y - 0.5, width: 1.2, height: 1, class: 'pad' }, boardTop);
E('rect', { x: U2.x - 1.65, y: U2.y - U2.h / 2 - 1.6, width: 3.3, height: 1.4, class: 'pad' }, boardTop);
for (const c of CAPS) for (const dx of [-0.75, 0.25]) E('rect', { x: c.x + dx, y: c.y - 0.3, width: 0.5, height: 0.6, class: 'pad' }, boardTop);
for (const [x, y] of VIAS) { E('circle', { cx: x, cy: y, r: 0.35, class: 'pad' }, boardTop); E('circle', { cx: x, cy: y, r: 0.15, class: 'drill' }, boardTop); }
for (const [x, y] of HOLES) { E('circle', { cx: x, cy: y, r: 2.6, class: 'pad' }, boardTop); E('circle', { cx: x, cy: y, r: 1.6, class: 'drill' }, boardTop); }
E('rect', { x: ANT[0] - 3, y: ANT[1] - 3, width: 6, height: 6, class: 'pad' }, boardTop);
E('circle', { cx: ANT[0], cy: ANT[1], r: 0.9, class: 'drill' }, boardTop);
// silkscreen: corner brackets around U1 (clear of the pads), pin-1 dot, refs
{
  const s = 5.15, k = 0.9, cx = U1.x, cy = U1.y;
  let d = '';
  for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) d += `M${cx + sx * s} ${cy + sy * (s - k)}L${cx + sx * s} ${cy + sy * s}L${cx + sx * (s - k)} ${cy + sy * s}`;
  E('path', { d, class: 'silk' }, boardTop);
  E('circle', { cx: U1.x - 5.6, cy: U1.y - 2.75, r: 0.17, class: 'silkdot' }, boardTop);
  const txt = (x, y, s2, t) => { const n = E('text', { x, y, 'font-size': s2, class: 'silktext' }, boardTop); n.textContent = t; };
  for (const h of [J1, J2]) {
    const hp = headerPins(h), xs = hp.map((q) => q[0]), ys = hp.map((q) => q[1]);
    E('rect', { x: Math.min(...xs) - 1.27, y: Math.min(...ys) - 1.27, width: Math.max(...xs) - Math.min(...xs) + 2.54, height: Math.max(...ys) - Math.min(...ys) + 2.54, class: 'silk' }, boardTop);
    txt(Math.min(...xs) - 1.27, Math.min(...ys) - 2, 1.1, h.ref);
  }
  txt(U1.x - 3, U1.y + 6.9, 1.1, 'U1');
  txt(Y1.x - 1, Y1.y + 2.9, 1.1, 'Y1');
  txt(U2.x + U2.w / 2 + 0.6, U2.y + 0.4, 1.1, 'U2');
  for (const c of CAPS) txt(c.x - 0.5, c.y - 0.7, 0.6, c.ref);
  txt(8.5, BOARD.h - 2.6, 1.4, 'EL-01  REV A');
  txt(ANT[0] - 3, ANT[1] + 5, 1.1, 'ANT1');
}
// overall dimensions, drawn on the board plane (fade in at the end)
const dimG = E('g', { opacity: 0 }, boardTop);
{
  const arrow = (x, y, dx, dy) => E('path', { d: `M${x} ${y}l${dx * 1.4 - dy * 0.45} ${dy * 1.4 - dx * 0.45}l${dy * 0.9} ${dx * 0.9}Z`, class: 'dimarrow' }, dimG);
  E('path', { d: `M0 -1V-6.5M${BOARD.w} -1V-6.5M0 -5H${BOARD.w}M${BOARD.w + 1} 0H${BOARD.w + 6.5}M${BOARD.w + 1} ${BOARD.h}H${BOARD.w + 6.5}M${BOARD.w + 5} 0V${BOARD.h}`, class: 'dim' }, dimG);
  arrow(0, -5, 1, 0); arrow(BOARD.w, -5, -1, 0); arrow(BOARD.w + 5, 0, 0, 1); arrow(BOARD.w + 5, BOARD.h, 0, -1);
  const t1 = E('text', { x: BOARD.w / 2, y: -6, 'text-anchor': 'middle', class: 'dimtext' }, dimG); t1.textContent = '100';
  const t2 = E('text', { x: BOARD.w + 7.2, y: BOARD.h / 2, 'text-anchor': 'middle', transform: `rotate(-90 ${BOARD.w + 6.4} ${BOARD.h / 2})`, class: 'dimtext' }, dimG); t2.textContent = '64';
}
const shadowG = E('g', null, boardTop);
const sigTrace = TR.find((t) => t.signal);
const boardSig = E('path', { d: 'M' + sigTrace.pts.map((q) => q.join(' ')).join('L'), class: 'signal', pathLength: 1, 'stroke-dasharray': '1 1' }, boardTop);

// contact shadows: 3 nested soft rects per part, scaled with its height
function contactShadow(x0, y0, x1, y1, h) {
  const g = E('g', null, shadowG);
  const off = [0.22 * h, 0.32 * h];
  const rects = [[0.1, 0.1], [0.35, 0.07], [0.7, 0.05]].map(([, op]) => E('rect', { class: 'shadow', opacity: op }, g));
  return {
    g,
    set(k, lift = 0, dx = 0, dy = 0) {
      const spread = 1 + lift * 0.08;
      rects.forEach((r, i) => {
        const grow = [0.1, 0.35, 0.7][i] * h * spread + lift * 0.12;
        setA(r, 'x', f4(x0 - grow + off[0] + dx)); setA(r, 'y', f4(y0 - grow + off[1] + dy));
        setA(r, 'width', f4(x1 - x0 + grow * 2)); setA(r, 'height', f4(y1 - y0 + grow * 2));
        setA(r, 'rx', f4(grow));
      });
      g.setAttribute('opacity', f4(k));
    },
  };
}

const exG = E('path', { class: 'ex' }, svg);
const compLayer = E('g', null, svg);

// ---------------------------------------------------------------- parts
const comps = [];
const dist = (x, y) => Math.hypot(x - U1.x, y - U1.y);
function part(x, y, zc, build) {
  const g = E('g', null, compLayer);
  const c = { g, c: [x, y, zc], start: 0.6 + dist(x, y) * 0.0035 };
  build(c, g);
  comps.push(c);
  return c;
}
for (const h of [J1, J2]) {
  const hp = headerPins(h), xs = hp.map((q) => q[0]), ys = hp.map((q) => q[1]);
  const x0 = Math.min(...xs) - 1.27, x1 = Math.max(...xs) + 1.27, y0 = Math.min(...ys) - 1.27, y1 = Math.max(...ys) + 1.27;
  part((x0 + x1) / 2, (y0 + y1) / 2, 2.5, (c, g) => {
    const housing = makeBox(g, { x0, x1, y0, y1, z0: 0, z1: 2.5 }, MAT.plastic);
    const postsG = E('g', null, g);
    const posts = hp.map(([x, y]) => ({ x, y, ...makeBox(postsG, { x0: x - 0.32, x1: x + 0.32, y0: y - 0.32, y1: y + 0.32, z0: 2.5, z1: 8.5 }, MAT.gold) }));
    const sh = contactShadow(x0, y0, x1, y1, 2.5);
    c.update = (e) => {
      const e1 = clamp01(e * 1.7), e2 = clamp01(e * 1.7 - 0.7);
      housing.update(0, 0, 0, Math.max(e1, 0.001));
      show(postsG, e2 > 0);
      if (e2 > 0) { sortChildren(postsG, posts, (q) => depth(q.x, q.y, 0)); posts.forEach((q) => q.update(0, 0, 0, e2)); }
      sh.set(e1);
    };
  });
}
part(Y1.x, Y1.y, 0.4, (c, g) => {
  const base = makeBox(g, { x0: Y1.x - Y1.w / 2, x1: Y1.x + Y1.w / 2, y0: Y1.y - Y1.h / 2, y1: Y1.y + Y1.h / 2, z0: 0, z1: 0.25 }, MAT.base);
  const lid = makeBox(g, { x0: Y1.x - Y1.w / 2 + 0.15, x1: Y1.x + Y1.w / 2 - 0.15, y0: Y1.y - Y1.h / 2 + 0.15, y1: Y1.y + Y1.h / 2 - 0.15, z0: 0.25, z1: 0.8 }, MAT.tin);
  const sh = contactShadow(Y1.x - Y1.w / 2, Y1.y - Y1.h / 2, Y1.x + Y1.w / 2, Y1.y + Y1.h / 2, 0.8);
  c.update = (e) => { base.update(0, 0, 0, Math.max(0.001, clamp01(e * 2))); show(lid.g, e > 0.5); lid.update(0, 0, 0, Math.max(0.001, clamp01(e * 2 - 1))); sh.set(e); };
});
part(U2.x, U2.y, 0.8, (c, g) => {
  const tab = makeBox(g, { x0: U2.x - 1.5, x1: U2.x + 1.5, y0: U2.y - U2.h / 2 - 1.45, y1: U2.y - U2.h / 2 + 0.3, z0: 0, z1: 0.22 }, MAT.tin);
  const leg = makeBox(g, { x0: U2.x - U2.w / 2 - 1.1, x1: U2.x - U2.w / 2 + 0.3, y0: U2.y - 0.35, y1: U2.y + 0.35, z0: 0, z1: 0.22 }, MAT.tin);
  const body = makeBox(g, { x0: U2.x - U2.w / 2, x1: U2.x + U2.w / 2, y0: U2.y - U2.h / 2, y1: U2.y + U2.h / 2, z0: 0, z1: 1.6 }, MAT.plastic);
  const sh = contactShadow(U2.x - U2.w / 2, U2.y - U2.h / 2, U2.x + U2.w / 2, U2.y + U2.h / 2, 1.6);
  c.update = (e) => { tab.update(0, 0, 0, 1); leg.update(0, 0, 0, 1); body.update(0, 0, 0, Math.max(0.001, e)); sh.set(e); };
});
for (const cap of CAPS) {
  part(cap.x, cap.y, 0.25, (c, g) => {
    const mk = (a, b, m) => makeBox(g, { x0: cap.x + a, x1: cap.x + b, y0: cap.y - 0.25, y1: cap.y + 0.25, z0: 0, z1: 0.5 }, m);
    const bits = [mk(-0.5, -0.3, MAT.tin), mk(-0.3, 0.3, MAT.ceramic), mk(0.3, 0.5, MAT.tin)];
    const sh = contactShadow(cap.x - 0.5, cap.y - 0.25, cap.x + 0.5, cap.y + 0.25, 0.5);
    c.update = (e) => { bits.forEach((b) => b.update(0, 0, 0, Math.max(0.001, e))); sh.set(e); };
  });
}

// antenna: SMA connector and whip, rises last
const antPart = part(ANT[0], ANT[1], ANT_H / 2, (c, g) => {
  const [x, y] = ANT;
  const sma = makeBox(g, { x0: x - 2.5, x1: x + 2.5, y0: y - 2.5, y1: y + 2.5, z0: 0, z1: 7 }, MAT.gold);
  const whip = makeBox(g, { x0: x - 1.8, x1: x + 1.8, y0: y - 1.8, y1: y + 1.8, z0: 7, z1: ANT_H }, MAT.rubber);
  const sh = contactShadow(x - 2.5, y - 2.5, x + 2.5, y + 2.5, 7);
  c.update = (e) => {
    const e1 = clamp01(e * 2.5), e2 = clamp01(e * 1.4 - 0.4);
    sma.update(0, 0, 0, Math.max(e1, 0.001)); show(whip.g, e2 > 0); whip.update(0, 0, 0, Math.max(e2, 0.001)); sh.set(e1);
  };
});
antPart.start = 0.9;

// ---------------------------------------------------------------- U1, the processor
const u1 = { g: E('g', null, compLayer), c: [U1.x, U1.y, 0.8], start: 0 };
comps.push(u1);
const LEAD_PROFILE = [[0, Z.frame], [0.22, Z.frame], [0.44, Z.foot], [1.0, Z.foot]];
const leadPts = (p) => LEAD_PROFILE.map(([s, z]) => [p.body[0] + p.dir[0] * s, p.body[1] + p.dir[1] * s, z]);
const isNear = (p) => p.body[1] > CUT_Y + 1e-6;
const leadPair = (parent) => ({ u: E('path', { class: 'lead-u' }, parent), s: E('path', { class: 'lead-s' }, parent), f: E('path', { class: 'lead-t' }, parent) });

const L_farBack = leadPair(u1.g);
// internals: lead-frame fingers, die pad, die, bond wires
const internals = E('g', null, u1.g);
const fingers = E('g', null, internals);
E('path', { class: 'finger', d: pins().map((p) => {
  const [fx, fy] = fingerTip(p), [bx, by] = p.body, dx = bx - fx, dy = by - fy, L = Math.hypot(dx, dy);
  const n = [-dy / L, dx / L], w0 = 0.06, w1 = 0.11;
  return `M${f4(fx + n[0] * w0)} ${f4(fy + n[1] * w0)}L${f4(bx + n[0] * w1)} ${f4(by + n[1] * w1)}L${f4(bx - n[0] * w1)} ${f4(by - n[1] * w1)}L${f4(fx - n[0] * w0)} ${f4(fy - n[1] * w0)}Z`;
}).join('') }, fingers);
const paddle = makeBox(internals, { x0: U1.x - 1.7, x1: U1.x + 1.7, y0: U1.y - 1.7, y1: U1.y + 1.7, z0: Z.padBot, z1: Z.padTop }, MAT.copper);
const dieBox = makeBox(internals, { x0: U1.x - 1.5, x1: U1.x + 1.5, y0: U1.y - 1.5, y1: U1.y + 1.5, z0: Z.padTop, z1: Z.dieTop }, MAT.silicon, { noTop: true });
const dieTop = E('g', null, internals);
E('rect', { x: 0, y: 0, width: 3, height: 3, class: 'si' }, dieTop);
E('rect', { x: 0.08, y: 0.08, width: 2.84, height: 2.84, class: 'seal' }, dieTop);
const dieDetail = E('g', null, dieTop);
E('path', { d: dieCells().map(([x, y, w, h]) => `M${f4(x)} ${f4(y)}h${f4(w)}v${h}h${f4(-w)}Z`).join(''), class: 'cells' }, dieDetail);
E('path', { d: sramLines().map(([[a, b], [c, d]]) => `M${f4(a)} ${f4(b)}L${f4(c)} ${f4(d)}`).join(''), class: 'sram' }, dieDetail);
for (const b of DIE_BLOCKS) {
  E('rect', { x: b.x, y: b.y, width: b.w, height: b.h, class: 'block' }, dieTop);
  const t = E('text', { x: b.x + 0.04, y: b.y + 0.12, class: 'blabel' }, dieTop); t.textContent = b.name;
}
const BP = bondPads();
for (const b of BP) E('rect', { x: b.at[0] - 0.05, y: b.at[1] - 0.05, width: 0.1, height: 0.1, class: 'bpad' }, dieTop);
const SIG_PIN = PINS.find((p) => p.side === 'R' && p.i === 7);
const SIG_BOND = BP.find((b) => b.pin.side === 'R' && b.pin.i === 7);
const dieSigPts = [...DIE_SIGNAL.slice(0, -1), SIG_BOND.at];
const dieSig = E('path', { d: 'M' + dieSigPts.map((q) => q.join(' ')).join('L'), class: 'signal', pathLength: 1, 'stroke-dasharray': '1 1' }, dieTop);
const wiresEl = E('path', { class: 'wire' }, internals);
const WIRES = BP.map((b) => {
  const [ax, ay] = dieToBoard(b.at), [fx, fy] = fingerTip(b.pin);
  return { pin: b.pin, c: [[ax, ay, Z.dieTop], [ax, ay, Z.loop], [ax + (fx - ax) * 0.6, ay + (fy - ay) * 0.6, Z.loop], [fx, fy, Z.frameTop]] };
});
const bez = (c, t) => { const u = 1 - t; return [0, 1, 2].map((k) => u * u * u * c[0][k] + 3 * u * u * t * c[1][k] + 3 * u * t * t * c[2][k] + t * t * t * c[3][k]); };
const sigInner = E('path', { class: 'signal' }, internals);
const sigWire = WIRES.find((w) => w.pin === SIG_BOND.pin);
const innerPts3 = [...Array.from({ length: 17 }, (_, i) => bez(sigWire.c, i / 16)), [...SIG_PIN.body, Z.frame]];
innerPts3.splice(innerPts3.length - 1, 0, [...fingerTip(SIG_PIN), Z.frame]);

// mould: two halves split at the cutting plane, so the near one can be removed
const farHalf = makeBox(u1.g, { ...BODY, y1: CUT_Y, z0: Z.standoff, z1: Z.top }, MAT.mold, { skip: 2 });
farHalf.edges.style.opacity = 0;
// section A–A, drawn on the cut face (local coords: x, -z)
const sectionG = E('g', null, u1.g);
{
  E('rect', { x: BODY.x0, y: -Z.top, width: U1.body, height: Z.top - Z.standoff, class: 'sec-mold' }, sectionG);
  E('rect', { x: U1.x - 1.7, y: -Z.padTop, width: 3.4, height: Z.padTop - Z.padBot, class: 'sec-cu' }, sectionG);
  E('rect', { x: U1.x - 1.5, y: -Z.dieTop, width: 3, height: Z.dieTop - Z.padTop, class: 'sec-si' }, sectionG);
  for (const s of [-1, 1]) {
    const x = (d) => U1.x + s * d;
    const prof = [[2.15, Z.frame], [3.5, Z.frame], [3.72, Z.frame], [3.94, Z.foot], [4.5, Z.foot]];
    const d = 'M' + prof.map(([dx, z]) => `${f4(x(dx))} ${-z}`).join('L');
    E('path', { d: `M${f4(x(3.86))} 0L${f4(x(4.12))} 0L${f4(x(3.98))} ${-0.18}Z M${f4(x(4.45))} 0L${f4(x(4.62))} 0L${f4(x(4.5))} ${-0.1}Z`, class: 'sec-solder' }, sectionG);
    E('path', { d, class: 'sec-lead-o' }, sectionG);
    E('path', { d, class: 'sec-lead-f' }, sectionG);
    E('path', { d: `M${f4(x(1.34))} ${-Z.dieTop}C${f4(x(1.34))} ${-Z.loop} ${f4(x(1.84))} ${-Z.loop} ${f4(x(2.15))} ${-Z.frameTop}`, class: 'sec-wire' }, sectionG);
  }
}
const wholeBox = makeBox(u1.g, { ...BODY, z0: Z.standoff, z1: Z.top }, MAT.mold);
const farTop = E('g', null, u1.g);
E('circle', { cx: BODY.x0 + 1, cy: BODY.y0 + 1, r: 0.38, class: 'pin1' }, farTop);
const L_farFront = leadPair(u1.g);
const nearG = E('g', null, u1.g);
const L_nearBack = leadPair(nearG);
const nearHalf = makeBox(nearG, { ...BODY, y0: CUT_Y, z0: Z.standoff, z1: Z.top }, MAT.mold);
nearHalf.edges.style.opacity = 0;
const L_nearFront = leadPair(nearG);
const phantom = makeBox(u1.g, { ...BODY, y0: CUT_Y, z0: Z.standoff, z1: Z.top }, MAT.mold, { edgesOnly: true, edgeClass: 'phantom' });
const secLine = E('g', null, u1.g);
{
  E('path', { d: `M${BODY.x0 - 1.3} ${CUT_Y}H${BODY.x1 + 1.3}`, class: 'secline' }, secLine);
  for (const x of [BODY.x0 - 1.3, BODY.x1 + 1.3]) {
    E('path', { d: `M${x} ${CUT_Y}V${CUT_Y - 0.7}`, class: 'dim' }, secLine);
    E('path', { d: `M${x - 0.22} ${CUT_Y - 0.55}L${x + 0.22} ${CUT_Y - 0.55}L${x} ${CUT_Y - 1.05}Z`, class: 'secmark' }, secLine);
    const t = E('text', { x: x - 0.8, y: CUT_Y - 0.4, class: 'sectext' }, secLine); t.textContent = 'A';
  }
}
const sigOuter = E('path', { class: 'signal' }, u1.g);
const outerPts3 = leadPts(SIG_PIN);

const LEAD_W = 0.11, LEAD_T = 0.15;
function leadsD(list, dy, dz) {
  let u = '', sl = '', fl = '';
  for (const p of list) {
    const q = leadPts(p), nx = -p.dir[1] * LEAD_W, ny = p.dir[0] * LEAD_W;
    for (let i = 0; i < q.length - 1; i++) {
      const [ax, ay, az] = q[i], [bx, by, bz] = q[i + 1];
      const quad = (zo) => 'M' + pt(ax + nx, ay + ny + dy, az + dz + zo) + 'L' + pt(bx + nx, by + ny + dy, bz + dz + zo) + 'L' + pt(bx - nx, by - ny + dy, bz + dz + zo) + 'L' + pt(ax - nx, ay - ny + dy, az + dz + zo) + 'Z';
      u += quad(-LEAD_T / 2);
      if (az === bz) fl += quad(LEAD_T / 2); else sl += quad(LEAD_T / 2);
    }
  }
  return [u, sl, fl];
}
function partialD(pts3, t, dy = 0, dz = 0) {
  if (t <= 0) return '';
  const q = pts3.map(([x, y, z]) => P(x, y + dy, z + dz));
  const seg = []; let L = 0;
  for (let i = 0; i < q.length - 1; i++) { const l = Math.hypot(q[i + 1][0] - q[i][0], q[i + 1][1] - q[i][1]); seg.push(l); L += l; }
  let rem = L * t, d = `M${f4(q[0][0])} ${f4(q[0][1])}`;
  for (let i = 0; i < seg.length; i++) {
    if (rem >= seg[i]) { d += `L${f4(q[i + 1][0])} ${f4(q[i + 1][1])}`; rem -= seg[i]; continue; }
    const k = seg[i] ? rem / seg[i] : 0;
    d += `L${f4(q[i][0] + (q[i + 1][0] - q[i][0]) * k)} ${f4(q[i][1] + (q[i + 1][1] - q[i][1]) * k)}`;
    break;
  }
  return d;
}
const pkgShadow = contactShadow(BODY.x0, BODY.y0, BODY.x1, BODY.y1, 0.9);

// ---------------------------------------------------------------- network and software (not to scale)
// The board keeps its true size. Everything else is laid out in scene units (su) drawn at 1/1.5,
// so the edge node still reads next to a server rack. A generic, illustrative system.
const SU = 1 / 1.5, OX = -70, OY = 80, GZ = -BOARD.thickness;
const N = (x, y, z = 0) => [(x - OX) * SU, (y - OY) * SU, z * SU];
const nb = (cx, cy, w, h, z0, z1) => ({ x0: (cx - w / 2 - OX) * SU, x1: (cx + w / 2 - OX) * SU, y0: (cy - h / 2 - OY) * SU, y1: (cy + h / 2 - OY) * SU, z0: z0 <= 0 ? GZ : z0 * SU, z1: z1 * SU });
const suPlane = (zb) => `${planeM(zb)} translate(${f4(-OX * SU)} ${f4(-OY * SU)}) scale(${f6(SU)})`;
const toSu = ([x, y]) => [x / SU + OX, y / SU + OY];
const S2 = [-400, 150], GW = [-290, -320], RT = [250, -250], RK = [660, -430], LP = [640, 200];
const TIP = {
  edge: [ANT[0], ANT[1], ANT_H], sensor: N(S2[0] + 35, S2[1] - 20, 160), gw: N(GW[0], GW[1], 450),
  router: N(RT[0] + 70, RT[1] - 50, 146), laptop: N(LP[0], LP[1] - 66, 140),
};

// ground: grid, contact shadows, cables (plane at the board's underside)
const netGround = E('g', { opacity: 0 });
const netBack = E('g');
svg.insertBefore(netGround, boardBox.g);
svg.insertBefore(netBack, boardBox.g);
{
  let d = '';
  for (let x = -600; x <= 1000; x += 100) d += `M${x} -700V400`;
  for (let y = -700; y <= 400; y += 100) d += `M-600 ${y}H1000`;
  E('path', { d, class: 'grid' }, netGround);
}
const CABLES = [
  [[GW[0] + 55, GW[1]], [-60, GW[1]], [10, RT[1]], [RT[0] - 100, RT[1]]],
  [[RT[0] + 100, RT[1]], [430, RT[1]], [RK[0] - 150, -330]],
];
const cableEls = CABLES.map((c) => {
  const d = 'M' + c.map((q) => q.join(' ')).join('L');
  return [E('path', { d, class: 'cab-o', pathLength: 1, 'stroke-dasharray': '1 1' }, netGround), E('path', { d, class: 'cab-i', pathLength: 1, 'stroke-dasharray': '1 1' }, netGround)];
});

// nodes rise out of their footprints, like the parts on the board
const nodes = [];
function node(cx, cy, w, h, sh, start, build) {
  const g = E('g', null, netBack);
  const shG = E('g', null, netGround);
  for (const [grow, op] of [[0.1, 0.1], [0.35, 0.07], [0.7, 0.05]]) {
    const gr = grow * sh;
    E('rect', { x: cx - w / 2 - gr + 0.22 * sh, y: cy - h / 2 - gr + 0.32 * sh, width: w + gr * 2, height: h + gr * 2, rx: gr, class: 'shadow', opacity: op }, shG);
  }
  const n = { g, shG, c: N(cx, cy, 0), start, boxes: [], extra: null };
  build((x, y, bw, bh, z0, z1, mat) => { const b = makeBox(g, nb(x, y, bw, bh, z0, z1), mat); n.boxes.push(b); return b; }, g, n);
  nodes.push(n);
  return n;
}
const rise = (box, e) => { const b = box.b, k = Math.max(e, 0.001); box.update(0, 0, GZ + (b.z0 - GZ) * k - b.z0, k); };
node(...GW, 110, 110, 70, 0.575, (bx) => { bx(...GW, 110, 110, 0, 20, MAT.case); bx(...GW, 22, 22, 20, 380, MAT.tin); bx(...GW, 40, 40, 380, 450, MAT.radome); });
node(...RT, 200, 140, 36, 0.595, (bx) => { bx(...RT, 200, 140, 0, 36, MAT.case); bx(RT[0] - 70, RT[1] - 50, 7, 7, 36, 146, MAT.rubber); bx(RT[0] + 70, RT[1] - 50, 7, 7, 36, 146, MAT.rubber); });
node(...RK, 300, 340, 120, 0.615, (bx) => {
  bx(...RK, 300, 340, 0, 16, MAT.plastic);
  for (let i = 0; i < 5; i++) {
    const z0 = 16 + i * 62;
    bx(...RK, 280, 320, z0, z0 + 56, MAT.server);
    bx(RK[0] - 50, RK[1] + 163, 170, 6, z0 + 21, z0 + 35, MAT.tin);
  }
});
node(...S2, 110, 75, 45, 0.635, (bx) => { bx(...S2, 110, 75, 0, 45, MAT.case); bx(S2[0] + 35, S2[1] - 20, 6, 6, 45, 160, MAT.rubber); });
node(...LP, 200, 140, 30, 0.65, (bx, g, n) => {
  bx(...LP, 200, 140, 0, 10, MAT.alu);
  bx(LP[0], LP[1] - 66, 200, 8, 10, 140, MAT.screen);
  // a generic dashboard on the display (vertical plane at the screen's front face)
  const ui = E('g', null, g);
  const x0 = (LP[0] - 88 - OX) * SU, w = 176 * SU, zt = 130 * SU;
  E('rect', { x: x0, y: -zt, width: w, height: 8 * SU, class: 'ui-a' }, ui);
  for (let i = 0; i < 3; i++) E('rect', { x: x0, y: -zt + (20 + i * 16) * SU, width: (60 - i * 12) * SU, height: 8 * SU, class: 'ui-b' }, ui);
  E('path', { d: `M${x0 + 80 * SU} ${-zt + 72 * SU}` + [[96, 58], [112, 64], [128, 42], [144, 48], [160, 30], [176, 36]].map(([a, b]) => `L${f4(x0 + a * SU)} ${f4(-zt + b * SU)}`).join(''), class: 'ui-line' }, ui);
  n.extra = (e) => { show(ui, e > 0.98); if (e > 0.98) ui.setAttribute('transform', vplaneM((LP[1] - 62 - OY) * SU)); };
});

// radio links: arcs between antenna tips; propagation rings; the accent thread; packets
const netFront = E('g', null, svg);
const netOver = E('g', null, svg);
function qArc(a, b, lift = 0.22) {
  const c = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2 + Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) * lift];
  return Array.from({ length: 33 }, (_, i) => { const t = i / 32, u = 1 - t; return [0, 1, 2].map((k) => u * u * a[k] + 2 * u * t * c[k] + t * t * b[k]); });
}
const ARCS = { edge: qArc(TIP.edge, TIP.gw), sensor: qArc(TIP.sensor, TIP.gw), web: qArc(TIP.laptop, TIP.router) };
const ARC_T = { edge: [0.6, 0.64], sensor: [0.655, 0.685], web: [0.665, 0.695] };
const radioEls = Object.fromEntries(Object.keys(ARCS).map((k) => [k, E('path', { class: 'radio' }, netOver)]));
const RINGS = Object.fromEntries(Object.entries(TIP).map(([k, t]) => {
  const g = E('g', null, netOver), [x, y] = toSu(t);
  E('circle', { cx: x, cy: y, r: 16, class: 'ring' }, g);
  const pulse = E('circle', { cx: x, cy: y, r: 16, class: 'ring' }, g);
  return [k, { g, pulse, z: t[2] }];
}));
const RING_T = { edge: 0.6, gw: 0.625, router: 0.665, sensor: 0.655, laptop: 0.665 };
const gwBase = N(GW[0], GW[1], 20);
const atG = (q, z = 3) => q.map(([x, y]) => N(x, y, z));
const routerHop = [N(RT[0] - 100, RT[1], 3), N(RT[0] - 100, RT[1], 36), N(RT[0] + 100, RT[1], 36), N(RT[0] + 100, RT[1], 3)];
const rackIn = N(RK[0] - 150, -330, 90);
const toRack = [...atG(CABLES[0]), ...routerHop, ...atG(CABLES[1]).slice(1), rackIn];
const THREAD_A = [...RF_PTS.map(([x, y]) => [x, y, 0.05]), [ANT[0], ANT[1], 7], TIP.edge];
const THREAD_B = [...ARCS.edge, gwBase, ...toRack];
const threadA = E('path', { class: 'signal' }, netOver), threadB = E('path', { class: 'signal' }, netOver);
const netPk = E('g', null, svg);

// ---- software layer: a deployment view floating above the machines it runs on
const SWZ = 760 * SU;
const BLK = { w: 170, h: 100, t: 34 };
const SHEET = [-380, 820, -420, 180];
const BLOCKS = [
  { name: 'Firmware', at: [-220, 60] }, { name: 'Queue', at: [60, -300] }, { name: 'Service', at: [360, -300] },
  { name: 'Database', at: [650, -300], db: true }, { name: 'API', at: [360, 60] }, { name: 'Client app', at: [650, 60] },
];
const LINKS = {
  'Firmware>Queue': [[-220, 60], [-220, -300], [60, -300]], 'Queue>Service': [[60, -300], [360, -300]],
  'Service>Database': [[360, -300], [650, -300]], 'Client app>API': [[650, 60], [360, 60]], 'API>Service': [[360, 60], [360, -300]],
};
const swPts = (a, b) => (LINKS[a + '>' + b] ?? LINKS[b + '>' + a].slice().reverse()).map(([x, y]) => N(x, y, 760 + 1));
const DEPLOY = [
  ['Firmware', [U1.x, U1.y, Z.top]], ['Firmware', N(S2[0], S2[1], 45)], ['Client app', TIP.laptop],
  ['Queue', N(RK[0] - 100, RK[1] - 100, 326)], ['API', N(RK[0] - 80, RK[1] + 100, 326)],
  ['Service', N(RK[0] + 30, RK[1] - 20, 326)], ['Database', N(RK[0] + 100, RK[1] + 70, 326)],
];
const swG = E('g', null, svg);
const deployG = E('g', null, swG);
const deployEls = DEPLOY.map(() => [E('path', { class: 'deploy' }, deployG), E('circle', { class: 'dot' }, deployG)]);
const sheetEl = E('path', { class: 'sw-sheet' }, swG);
const linkEls = Object.values(LINKS).map((q) => ({ pts: q.map(([x, y]) => N(x, y, 760)), el: E('path', { class: 'swlink' }, swG) }));
const swPk = E('g', null, swG);
const blockLayer = E('g', null, swG);
function makeCyl(parent, cx, cy, r, z0, z1, mat) {
  const g = E('g', null, parent);
  const side = E('path', { class: 'cyl', fill: mat.light }, g);
  const bands = E('path', { class: 'cyl-band' }, g);
  const top = E('ellipse', { class: 'cyl', fill: mat.top }, g);
  return {
    g,
    update(dz) {
      const [u, vt] = P(cx, cy, z1 + dz), vb = P(cx, cy, z0 + dz)[1], ry = r * sp;
      const arc = (v) => `M${f4(u - r)} ${f4(v)}A${f4(r)} ${f4(ry)} 0 0 0 ${f4(u + r)} ${f4(v)}`;
      setD(side, `M${f4(u - r)} ${f4(vt)}L${f4(u - r)} ${f4(vb)}A${f4(r)} ${f4(ry)} 0 0 0 ${f4(u + r)} ${f4(vb)}L${f4(u + r)} ${f4(vt)}Z`);
      setD(bands, arc(vt + (vb - vt) / 3) + arc(vt + (2 * (vb - vt)) / 3));
      setA(top, 'cx', f4(u)); setA(top, 'cy', f4(vt)); setA(top, 'rx', f4(r)); setA(top, 'ry', f4(ry));
    },
  };
}
for (const b of BLOCKS) {
  const [x, y] = b.at;
  b.c = N(x, y, 760);
  b.top = b.db ? 760 + 70 : 760 + BLK.t;
  b.view = b.db ? makeCyl(blockLayer, N(x, y)[0], N(x, y)[1], 58 * SU, SWZ, SWZ + 70 * SU, MAT.sw) : makeBox(blockLayer, nb(x, y, BLK.w, BLK.h, 760, 760 + BLK.t), MAT.sw);
  b.label = E('text', { class: 'blk', opacity: 0 }, callSvg);
  b.label.textContent = b.name;
}

// ---- traffic. Shape = pattern (◆ async message through the queue, ● synchronous call);
// colour = direction (accent blue toward the servers, graphite back from them).
function route(...parts) {
  const pts = [], tx = [];
  for (const q of parts) {
    if (q.tx) tx.push({ at: pts.length ? pts.length - 1 : 0, ant: q.tx });
    for (const v of q.pts ?? q) if (!pts.length || v !== pts[pts.length - 1]) pts.push(v);
  }
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]));
  const L = cum[cum.length - 1];
  return { pts, cum, L, tx: tx.map((t) => ({ ant: t.ant, k: cum[t.at] / L })) };
}
function along(r, k) {
  const d = clamp01(k) * r.L;
  let i = 1;
  while (i < r.cum.length - 1 && r.cum[i] < d) i++;
  const a = r.pts[i - 1], b = r.pts[i], s = (d - r.cum[i - 1]) / (r.cum[i] - r.cum[i - 1] || 1);
  return [a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s, a[2] + (b[2] - a[2]) * s];
}
const rev = (q) => q.slice().reverse();
const routerFromAnt = [N(RT[0] + 70, RT[1] - 50, 36), N(RT[0] + 100, RT[1], 36), N(RT[0] + 100, RT[1], 3)];
const R_EDGE_UP = route({ pts: ARCS.edge, tx: 'edge' }, [gwBase], toRack);
const R_EDGE_DOWN = route(rev(toRack), [gwBase], { pts: rev(ARCS.edge), tx: 'gw' });
const R_SENSOR_UP = route({ pts: ARCS.sensor, tx: 'sensor' }, [gwBase], toRack);
const R_WEB_UP = route({ pts: ARCS.web, tx: 'laptop' }, routerFromAnt, atG(CABLES[1]).slice(1), [rackIn]);
const R_WEB_DOWN = route([rackIn], rev(atG(CABLES[1]).slice(1)), rev(routerFromAnt), { pts: rev(ARCS.web), tx: 'router' });
const sw = (...names) => route(...names.slice(1).map((n, i) => swPts(names[i], n)));
const CYCLE = 12.6;
const FLOWS = [
  { kind: 'tel', at: 0, segs: [{ net: R_EDGE_UP, sw: sw('Firmware', 'Queue'), dur: 2.6 }, { sw: sw('Queue', 'Service'), dur: 0.7 }, { sw: sw('Service', 'Database'), dur: 0.7 }] },
  { kind: 'req', at: 3.1, segs: [{ net: R_WEB_UP, sw: sw('Client app', 'API'), dur: 1.4 }, { sw: sw('API', 'Service', 'Database'), dur: 1 }] },
  { kind: 'res', at: 5.5, segs: [{ sw: sw('Database', 'Service', 'API'), dur: 1 }, { net: R_WEB_DOWN, sw: sw('API', 'Client app'), dur: 1.4 }] },
  { kind: 'tel', at: 6.4, segs: [{ net: R_SENSOR_UP, sw: sw('Firmware', 'Queue'), dur: 2.4 }, { sw: sw('Queue', 'Service'), dur: 0.7 }, { sw: sw('Service', 'Database'), dur: 0.7 }] },
  { kind: 'cmd', at: 9.6, segs: [{ sw: sw('Service', 'Queue'), dur: 0.6 }, { net: R_EDGE_DOWN, sw: sw('Queue', 'Firmware'), dur: 2.4 }] },
];
const mkPk = (kind, parent) => kind === 'tel' || kind === 'cmd' ? E('path', { class: 'pk-' + kind }, parent) : E('circle', { class: 'pk-' + kind }, parent);
for (const f of FLOWS) { f.netEl = mkPk(f.kind, netPk); f.swEl = mkPk(f.kind, swPk); }
// radio emissions, as absolute times in the cycle
const EMIT = [];
for (const f of FLOWS) {
  let t0 = f.at;
  for (const s of f.segs) { if (s.net) for (const x of s.net.tx) EMIT.push({ ant: x.ant, t: t0 + x.k * s.dur }); t0 += s.dur; }
}
let tNow = 1.6; // seconds; frozen here when motion is reduced
function placePk(el, kind, p3, on) {
  show(el, on);
  if (!on) return;
  const [u, v] = P(...p3);
  if (kind === 'tel' || kind === 'cmd') {
    const s = 6.5 * mmPerPx;
    setD(el, `M${f4(u)} ${f4(v - s)}L${f4(u + s)} ${f4(v)}L${f4(u)} ${f4(v + s)}L${f4(u - s)} ${f4(v)}Z`);
  } else { setA(el, 'cx', f4(u)); setA(el, 'cy', f4(v)); setA(el, 'r', f4(5 * mmPerPx)); }
}
function renderTraffic(p) {
  const netOn = p >= P_TRAFFIC, swOn = p >= P_SWTRAFFIC;
  for (const f of FLOWS) {
    let lt = (((tNow - f.at) % CYCLE) + CYCLE) % CYCLE, seg = null, k = 0;
    for (const s of f.segs) { if (lt < s.dur) { seg = s; k = lt / s.dur; break; } lt -= s.dur; }
    placePk(f.netEl, f.kind, seg?.net ? along(seg.net, k) : null, netOn && !!seg?.net);
    placePk(f.swEl, f.kind, seg ? along(seg.sw, k) : null, swOn && !!seg);
  }
  for (const [ant, r] of Object.entries(RINGS)) {
    let best = Infinity;
    if (netOn) for (const e of EMIT) if (e.ant === ant) best = Math.min(best, (((tNow - e.t) % CYCLE) + CYCLE) % CYCLE);
    const ph = best / 1.1;
    show(r.pulse, ph < 1);
    if (ph < 1) { setA(r.pulse, 'r', f4(16 + 70 * easeOut(ph))); setA(r.pulse, 'opacity', f4(1 - ph)); }
  }
}

function renderNetwork(p) {
  const on = p > P_OLD - 0.004;
  for (const g of [netGround, netBack, netFront, netOver, netPk]) show(g, on);
  if (!on) return;
  netGround.setAttribute('transform', suPlane(GZ));
  setA(netGround, 'opacity', f4(easeInOut(range(p, 0.55, 0.6))));
  cableEls.forEach((els, i) => {
    const t = easeInOut(range(p, 0.6 + i * 0.02, 0.64 + i * 0.02));
    for (const el of els) { setA(el, 'stroke-dashoffset', f4(1 - t)); show(el, t > 0); }
  });
  const boardDepth = depth(50, 32, 0), back = [], front = [];
  for (const n of nodes) {
    const e = easeOut(range(p, n.start, n.start + 0.045));
    show(n.g, e > 0); setA(n.shG, 'opacity', f4(e));
    if (e > 0) { for (const b of n.boxes) rise(b, e); n.extra?.(e); }
    (depth(...n.c) > boardDepth ? front : back).push(n);
  }
  for (const n of back) if (n.g.parentNode !== netBack) netBack.append(n.g);
  for (const n of front) if (n.g.parentNode !== netFront) netFront.append(n.g);
  sortChildren(netBack, back, (n) => depth(...n.c));
  sortChildren(netFront, front, (n) => depth(...n.c));
  const dash = `${f4(7 * mmPerPx)} ${f4(5 * mmPerPx)}`;
  for (const [k, el] of Object.entries(radioEls)) {
    setD(el, partialD(ARCS[k], easeInOut(range(p, ...ARC_T[k]))));
    setA(el, 'stroke-dasharray', dash); setA(el, 'stroke-width', f4(1.2 * mmPerPx));
  }
  for (const [k, r] of Object.entries(RINGS)) {
    const o = range(p, RING_T[k], RING_T[k] + 0.02);
    show(r.g, o > 0);
    if (o > 0) { r.g.setAttribute('transform', suPlane(r.z)); setA(r.g, 'opacity', f4(o)); }
  }
  const tf = 1 - range(p, 0.72, 0.75);
  setD(threadA, tf > 0 ? partialD(THREAD_A, range(p, 0.545, 0.585)) : '');
  setD(threadB, tf > 0 ? partialD(THREAD_B, range(p, 0.6, 0.705)) : '');
  for (const el of [threadA, threadB]) { setA(el, 'stroke-width', f4(2.6 * mmPerPx)); setA(el, 'opacity', f4(tf)); }
}

function renderSoftware(p) {
  const on = p > 0.795;
  show(swG, on);
  for (const b of BLOCKS) if (!on) setA(b.label, 'opacity', 0);
  if (!on) return;
  const e0 = easeOut(range(p, 0.8, 0.84)), sdz = (1 - e0) * 80 * SU;
  const [x0, x1, y0, y1] = SHEET;
  const c = [N(x0, y0, 760), N(x1, y0, 760), N(x1, y1, 760), N(x0, y1, 760)];
  setD(sheetEl, 'M' + c.map(([x, y, z]) => pt(x, y, z + sdz)).join('L') + 'Z');
  setA(sheetEl, 'opacity', f4(e0));
  setA(sheetEl, 'stroke-dasharray', `${f4(14 * mmPerPx)} ${f4(4 * mmPerPx)} ${f4(3 * mmPerPx)} ${f4(4 * mmPerPx)}`);
  const lt = easeInOut(range(p, 0.87, 0.91));
  for (const l of linkEls) setD(l.el, partialD(l.pts, lt));
  BLOCKS.forEach((b, i) => {
    const e = easeOut(range(p, 0.815 + i * 0.012, 0.86 + i * 0.012)), dz = (1 - e) * 60 * SU;
    show(b.view.g, e > 0); b.view.g.style.opacity = e;
    if (e > 0) b.view.update(0, 0, dz);
    const [u, v] = toPx(P(b.c[0], b.c[1], b.top * SU + dz));
    setA(b.label, 'x', f4(u)); setA(b.label, 'y', f4(v + 4)); setA(b.label, 'opacity', f4(e));
  });
  sortChildren(blockLayer, BLOCKS.map((b) => b.view), (v) => depth(...BLOCKS.find((b) => b.view === v).c));
  DEPLOY.forEach(([name, to], i) => {
    const b = BLOCKS.find((q) => q.name === name), t = easeInOut(range(p, 0.885 + i * 0.007, 0.915 + i * 0.007));
    const [line, dot] = deployEls[i];
    show(line, t > 0); show(dot, t > 0.98);
    if (t <= 0) return;
    const a = [b.c[0], b.c[1], SWZ], e = a.map((v, k) => v + (to[k] - v) * t);
    setD(line, 'M' + pt(...a) + 'L' + pt(...e));
    setA(line, 'stroke-dasharray', `${f4(3 * mmPerPx)} ${f4(4 * mmPerPx)}`);
    const [u, v] = P(...to); setA(dot, 'cx', f4(u)); setA(dot, 'cy', f4(v)); setA(dot, 'r', f4(2.4 * mmPerPx));
  });
}

// ---------------------------------------------------------------- camera
// [p, azimuth°, elevation°, target x, y, z, frame width, frame height, frame width on portrait screens] (mm)
const CAM_Q = [
  [0.0, 0, 90, 55, 30, 1.0, 3.6, 3.6, 3.3],
  [0.07, 0, 90, 55, 30, 1.0, 3.6, 3.6, 3.3],
  [0.22, 30, 52, 55, 30, 0.8, 11, 8, 8.4],
  [0.3, 34, 44, 55, 30, 0.8, 12, 8.5, 9.4],
  [0.38, 24, 26, 55, CUT_Y, 1.5, 9.6, 5.2, 7.6],
  [0.53, 22, 24, 55, CUT_Y, 1.5, 9.2, 5, 7.4],
  [0.63, 34, 40, 55, 30, 4, 22, 17, 15],
  [0.7, 36, 42, 55, 30, 4, 26, 19, 18],
  [0.8, 34, 45, 56, 31, 0.5, 46, 30, 32],
  [0.93, 28, 48, 50, 33, 0, 124, 84, 122],
  [1.0, 30, 46, 54, 34, 12, 132, 98, 128],
];
const CAM = [
  ...CAM_Q.map(([q, ...k]) => [q * P_OLD, ...k]),
  [0.6, 31, 42, 75, -40, 10, 330, 240, 320],
  [0.67, 32, 38, 113, -274, 0, 1090, 770, 1060],
  [0.79, 32, 38, 113, -274, 0, 1090, 770, 1060],
  [0.91, 32, 33, -20, -487, 0, 1090, 950, 1060],
  [1.0, 32, 33, -20, -487, 0, 1090, 950, 1060],
];
// monotone cubic (Fritsch–Carlson): smooth through keys, flat on holds, no overshoot
function monotone(xs, ys) {
  const n = xs.length, d = [], m = new Array(n);
  for (let i = 0; i < n - 1; i++) d.push((ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]));
  m[0] = d[0]; m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) { m[i] = 0; m[i + 1] = 0; continue; }
    const a = m[i] / d[i], b = m[i + 1] / d[i], s = a * a + b * b;
    if (s > 9) { const k = 3 / Math.sqrt(s); m[i] = k * a * d[i]; m[i + 1] = k * b * d[i]; }
  }
  return (x) => {
    let i = 0;
    while (i < n - 2 && x > xs[i + 1]) i++;
    const h = xs[i + 1] - xs[i], t = clamp01((x - xs[i]) / h), t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h * m[i + 1];
  };
}
const ps = CAM.map((k) => k[0]);
const chan = [1, 2, 3, 4, 5].map((j) => monotone(ps, CAM.map((k) => k[j])));
const chW = monotone(ps, CAM.map((k) => Math.log(k[6])));
const chH = monotone(ps, CAM.map((k) => Math.log(k[7])));
const chPW = monotone(ps, CAM.map((k) => Math.log(k[8])));

let vw = 1, vh = 1, vb = [0, 0, 1, 1], mmPerPx = 0.01;
function placeCamera(p) {
  const [th, ph, x, y, z] = chan.map((c) => c(p));
  setAngles(th * DEG, ph * DEG);
  const aspect = vw / vh;
  const w = aspect < 1 ? Math.exp(chPW(p)) : Math.exp(chW(p));
  const W = Math.max(w, Math.exp(chH(p)) * aspect), H = W / aspect;
  const [u, v] = P(x, y, z);
  vb = [u - W / 2, v - H / 2, W, H];
  svg.setAttribute('viewBox', vb.map(f4).join(' '));
  mmPerPx = W / vw;
}
const toPx = ([u, v]) => [((u - vb[0]) / vb[2]) * vw, ((v - vb[1]) / vb[3]) * vh];

// ---------------------------------------------------------------- callouts
const wireMid = (side, i) => bez(WIRES.find((w) => w.pin.side === side && w.pin.i === i).c, 0.5);
const fingerMid = (side, i) => { const p = PINS.find((q) => q.side === side && q.i === i); const [fx, fy] = fingerTip(p); return [(fx + p.body[0]) / 2, (fy + p.body[1]) / 2, Z.frame]; };
let lift = 0;
const CALLOUTS = [
  { t: 'Die', a: () => [U1.x + 1.5, U1.y - 1.5, Z.dieTop], o: [70, -60], r: [0.12, 0.15, 0.225, 0.245] },
  { t: 'Bond wires', a: () => wireMid('T', 3), o: [-60, -80], r: [0.12, 0.15, 0.225, 0.245] },
  { t: 'Lead frame', a: () => fingerMid('L', 9), o: [-90, 60], r: [0.12, 0.15, 0.225, 0.245] },
  { t: 'SECTION A–A', a: () => [U1.x, CUT_Y, 0], o: [0, 74], r: [0.43, 0.46, 0.535, 0.56], title: true },
  { t: 'Mould compound', a: () => [U1.x + 2.6, CUT_Y, 1.3], o: [60, -64], r: [0.43, 0.46, 0.535, 0.56] },
  { t: 'Die', a: () => [U1.x + 0.6, CUT_Y, 0.9], o: [24, -96], r: [0.43, 0.46, 0.535, 0.56] },
  { t: 'Die pad', a: () => [U1.x + 1.2, CUT_Y, 0.67], o: [80, 56], r: [0.43, 0.46, 0.535, 0.56] },
  { t: 'Bond wire', a: () => [U1.x - 1.62, CUT_Y, 1.25], o: [-50, -86], r: [0.43, 0.46, 0.535, 0.56] },
  { t: 'Lead', a: () => [U1.x - 4.3, CUT_Y, Z.foot], o: [-56, 50], r: [0.43, 0.46, 0.535, 0.56] },
  { t: 'U1 · QFP-48 · 7 × 7 mm', a: () => [BODY.x1, BODY.y0, Z.top + lift], o: [60, -46], r: [0.625, 0.645, 0.7, 0.725] },
  { t: '48 pads · 0.5 mm pitch', a: () => [U1.x - 1, BODY.y1 + 1.2, 0], o: [-110, 64], r: [0.625, 0.645, 0.7, 0.725] },
  { t: 'ANT1 · antenna', a: () => [ANT[0] + 1.8, ANT[1] + 1.8, 18], o: [44, 70], r: [0.95, 0.97, 2, 2] },
  { t: 'J1 · header', a: () => [J1.x + 1.27, J1.y - 1.27, 8.5], o: [-30, -34], r: [0.9, 0.93, 2, 2] },
  { t: 'J2 · header', a: () => [J2.x, J2.y - 1.27, 8.5], o: [24, -34], r: [0.9, 0.93, 2, 2] },
  { t: 'U1 · processor', a: () => [BODY.x0, BODY.y0, Z.top], o: [-40, -44], r: [0.9, 0.93, 2, 2] },
  { t: 'Y1 · crystal', a: () => [Y1.x, Y1.y + 1.25, 0.8], o: [-40, 44], r: [0.9, 0.93, 2, 2] },
  { t: 'U2 · regulator', a: () => [U2.x + U2.w / 2, U2.y, 1.6], o: [40, -36], r: [0.9, 0.93, 2, 2] },
  // network and software, in p
  { t: 'Edge node · this board', a: () => [0, BOARD.h, 0], o: [-36, 56], pr: [0.69, 0.71, 0.8, 0.82] },
  { t: 'Sensor node', a: () => N(S2[0] - 55, S2[1] + 37, 0), o: [-30, 52], pr: [0.69, 0.71, 0.8, 0.82] },
  { t: 'Radio gateway', a: () => TIP.gw, o: [-60, -30], pr: [0.69, 0.71, 0.8, 0.82] },
  { t: 'Router', a: () => N(RT[0] - 100, RT[1] - 70, 36), o: [-40, -46], pr: [0.69, 0.71, 0.8, 0.82] },
  { t: 'Servers', a: () => N(RK[0] + 150, RK[1] + 170, 120), o: [44, 46], pr: [0.69, 0.71, 0.8, 0.82] },
  { t: 'Client', a: () => N(LP[0] + 100, LP[1] - 30, 10), o: [56, 10], pr: [0.69, 0.71, 0.8, 0.82] },
  { t: 'DEPLOYMENT VIEW', a: () => N(SHEET[0], SHEET[2], 760), o: [-14, 4], pr: [0.9, 0.93, 2, 2], title: true, ta: 'end' },
].map((c) => {
  const g = E('g', { opacity: 0 }, callSvg);
  const line = c.title ? null : E('line', null, g);
  const dot = c.title ? null : E('circle', { r: 2.2 }, g);
  const text = E('text', { class: c.title ? 'title' : '' }, g);
  text.textContent = c.t;
  if (c.title) text.setAttribute('text-anchor', c.ta || 'middle');
  else text.setAttribute('text-anchor', c.o[0] < 0 ? 'end' : 'start');
  return { ...c, g, line, dot, text };
});
function updateCallouts(p, q) {
  const k = Math.min(1, vw / 820), oldFade = 1 - range(p, 0.545, 0.565);
  const win = (x, r) => Math.min(range(x, r[0], r[1]), 1 - range(x, r[2], r[3]));
  for (const c of CALLOUTS) {
    const op = c.pr ? win(p, c.pr) : win(q, c.r) * oldFade;
    setA(c.g, 'opacity', f4(op));
    if (op <= 0) continue;
    const [ax, ay] = toPx(P(...c.a()));
    const lx = ax + c.o[0] * k, ly = ay + c.o[1] * k;
    if (c.line) {
      c.line.setAttribute('x1', ax); c.line.setAttribute('y1', ay); c.line.setAttribute('x2', lx); c.line.setAttribute('y2', ly);
      c.dot.setAttribute('cx', ax); c.dot.setAttribute('cy', ay);
      // keep the label on screen: estimate its width and clamp
      const tw = c.t.length * (vw < 700 ? 6.4 : 7);
      let tx = lx + (c.o[0] < 0 ? -5 : 5);
      if (c.o[0] >= 0 && tx + tw > vw - 8) tx = vw - 8 - tw;
      if (c.o[0] < 0 && tx - tw < 8) tx = 8 + tw;
      c.text.setAttribute('x', tx); c.text.setAttribute('y', ly + (c.o[1] < 0 ? -4 : 13));
    } else {
      const tw = c.t.length * 8.4;
      let tx = lx;
      if (c.ta === 'end' && tx - tw < 8) tx = 8 + tw;
      if (c.ta === 'start' && tx + tw > vw - 8) tx = vw - 8 - tw;
      c.text.setAttribute('x', tx); c.text.setAttribute('y', ly);
    }
  }
}

// legend for the traffic, screen space
const legend = E('g', { class: 'legend', opacity: 0 }, callSvg);
{
  const row = (y, items, note) => {
    items.forEach(([kind, label], i) => {
      const x = i * 100;
      if (kind === 'tel' || kind === 'cmd') E('path', { d: `M${x + 6} ${y - 6}l6 6l-6 6l-6 -6Z`, class: 'pk-' + kind }, legend);
      else E('circle', { cx: x + 6, cy: y, r: 5, class: 'pk-' + kind }, legend);
      const t = E('text', { x: x + 18, y: y + 4 }, legend); t.textContent = label;
    });
    const n = E('text', { x: 200, y: y + 4, class: 'lg-note' }, legend); n.textContent = note;
  };
  row(0, [['tel', 'telemetry'], ['cmd', 'command']], 'async · via queue');
  row(22, [['req', 'request'], ['res', 'response']], 'sync');
}

// ---------------------------------------------------------------- frame
const scaleBar = document.querySelector('#journey-scale i'), scaleText = document.querySelector('#journey-scale b');
const NICE = [0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100];

function render(p) {
  const q = Math.min(1, p / P_OLD);
  placeCamera(p);
  const plane0 = planeM(0);
  groundG.setAttribute('transform', planeM(-BOARD.thickness));
  boardTop.setAttribute('transform', plane0);
  boardBox.update();

  // traces route out from the processor, then the thread runs to J2
  const tr = easeInOut(range(q, 0.6, 0.82));
  traceEls.forEach(([o, i]) => { const off = f4(1 - tr); setA(o, 'stroke-dashoffset', off); setA(i, 'stroke-dashoffset', off); show(o, tr > 0); show(i, tr > 0); });
  const bs = range(q, 0.82, 0.93);
  setA(boardSig, 'stroke-dashoffset', f4(1 - bs)); show(boardSig, bs > 0);
  setA(boardSig, 'stroke-width', f4(2.6 * mmPerPx));
  setA(dimG, 'opacity', f4(range(q, 0.9, 0.96) * (1 - range(p, 0.545, 0.565))));

  // parts rise out of their footprints, nearest first
  for (const c of comps) {
    if (c === u1) continue;
    const e = easeOut(range(q, c.start, c.start + 0.06));
    show(c.g, e > 0);
    c.update(e);
  }

  // --- U1 states
  const drop = easeOut(range(q, 0.235, 0.3));
  const moldOn = q >= 0.235;
  const open = easeInOut(range(q, 0.36, 0.44)) * (1 - easeInOut(range(q, 0.53, 0.585)));
  lift = 8 * easeInOut(range(q, 0.595, 0.665)) * (1 - easeInOut(range(q, 0.71, 0.78)));
  const mdz = 9 * (1 - drop) + lift;
  const fade = clamp01(range(q, 0.235, 0.265));
  const internalsOn = !moldOn || drop < 0.999;

  show(internals, internalsOn);
  if (internalsOn) {
    fingers.setAttribute('transform', planeM(Z.frameTop));
    paddle.update(); dieBox.update();
    dieTop.setAttribute('transform', `${planeM(Z.dieTop)} translate(${U1.x - 1.5} ${U1.y - 1.5})`);
    show(dieDetail, 3 / mmPerPx > 140);
    let wd = '';
    for (const w of WIRES) wd += 'M' + pt(...w.c[0]) + 'C' + pt(...w.c[1]) + ' ' + pt(...w.c[2]) + ' ' + pt(...w.c[3]);
    setD(wiresEl, wd);
    const ds = range(q, 0.015, 0.09);
    setA(dieSig, 'stroke-dashoffset', f4(1 - ds)); show(dieSig, ds > 0); setA(dieSig, 'stroke-width', f4(2.6 * mmPerPx));
    setD(sigInner, partialD(innerPts3, range(q, 0.1, 0.18)));
    setA(sigInner, 'stroke-width', f4(2.6 * mmPerPx));
  }
  // leads, bucketed by which side of the body faces the camera
  const front = (q) => q.dir[0] * st + q.dir[1] * ct > 0;
  const nearDy = 11 * open, nearDz = lift; // pulled straight out toward the viewer, like a drawer
  const farList = PINS.filter((q) => !isNear(q)), nearList = PINS.filter(isNear);
  const put = (pair, [u, sl, fl]) => { setD(pair.u, u); setD(pair.s, sl); setD(pair.f, fl); };
  const split = moldOn && open > 0.001;
  const LD = 7 / mmPerPx > 24 ? leadsD : () => ['', '', ''];
  if (split) {
    put(L_farBack, LD(farList.filter((q) => !front(q)), 0, lift));
    put(L_farFront, LD(farList.filter(front), 0, lift));
    put(L_nearBack, LD(nearList.filter((q) => !front(q)), nearDy, nearDz));
    put(L_nearFront, LD(nearList.filter(front), nearDy, nearDz));
  } else {
    put(L_farBack, LD(PINS.filter((q) => !front(q)), 0, lift));
    put(L_farFront, LD(PINS.filter(front), 0, lift));
    put(L_nearBack, ['', '', '']); put(L_nearFront, ['', '', '']);
  }
  show(farHalf.g, split); show(nearHalf.g, split); show(wholeBox.g, moldOn && !split); show(farTop, moldOn);
  if (moldOn) {
    farTop.setAttribute('transform', planeM(Z.top + mdz));
    if (split) {
      farHalf.update(0, 0, mdz); nearHalf.update(0, nearDy, mdz);
      farHalf.edges.style.opacity = 1; nearHalf.edges.style.opacity = 1;
    } else wholeBox.update(0, 0, mdz);
    for (const el of [wholeBox.g, farTop]) el.style.opacity = fade;
    nearG.style.opacity = 1 - clamp01((open - 0.55) / 0.4);
  } else nearG.style.opacity = 1;
  show(sectionG, open > 0.001);
  if (open > 0.001) sectionG.setAttribute('transform', vplaneM(CUT_Y, mdz));
  show(phantom.g, open > 0.001);
  if (open > 0.001) { phantom.update(0, 0, mdz); phantom.g.style.opacity = clamp01(open * 1.5 - 0.3) * 0.8; }
  const sl = range(q, 0.305, 0.33) * (1 - range(q, 0.37, 0.4));
  show(secLine, sl > 0);
  if (sl > 0) { secLine.setAttribute('transform', planeM(Z.top + mdz)); secLine.style.opacity = sl; }
  setD(sigOuter, partialD(outerPts3, range(q, 0.18, 0.215), 0, lift));
  setA(sigOuter, 'stroke-width', f4(2.6 * mmPerPx));

  // exploded view: projection lines from body corners to the footprint, falling shadow
  const k = lift / 8;
  if (k > 0.01) {
    let d = '';
    for (const [x, y] of [[BODY.x0, BODY.y0], [BODY.x1, BODY.y0], [BODY.x1, BODY.y1], [BODY.x0, BODY.y1]]) d += 'M' + pt(x, y, 0) + 'L' + pt(x, y, Z.standoff + lift);
    setD(exG, d);
  } else setD(exG, '');
  exG.style.opacity = k;
  pkgShadow.set(moldOn ? fade * (1 - 0.7 * k) * (1 - open) : 0, lift);

  // painter's order for parts
  sortChildren(compLayer, comps, (c) => depth(...c.c));

  renderNetwork(p);
  renderSoftware(p);
  renderTraffic(p);
  updateCallouts(p, q);
  legend.setAttribute('transform', `translate(${Math.round(Math.min(48, Math.max(16, vw * 0.04)))} ${Math.round(vh - 40)})`);
  setA(legend, 'opacity', f4(range(p, 0.7, 0.73)));
  if (p > 0.56) { scaleBar.style.width = '0px'; scaleText.textContent = 'Not to scale'; }
  else {
    const L = NICE.find((n) => n / mmPerPx >= 56) ?? 100;
    scaleBar.style.width = Math.round(L / mmPerPx) + 'px';
    scaleText.textContent = L < 1 ? `${L * 1000} µm` : `${L} mm`;
  }
}

// ---------------------------------------------------------------- shell (same as A and B)
const section = document.getElementById('journey');
const captionEl = document.getElementById('journey-caption');
const stageNo = document.getElementById('journey-stage-no');
const progressEl = document.querySelector('#journey .progress i');
const list = document.getElementById('journey-stage-buttons');
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
let lastStage = 0, shownStep = -1, currentP = 0;

const buttons = STAGES.map((s, i) => {
  const li = document.createElement('li');
  const b = document.createElement('button');
  b.type = 'button';
  b.innerHTML = `${i + 1}<span class="nm"> ${s.name}</span>`;
  b.setAttribute('aria-label', `Stage ${i + 1} of ${STAGES.length}: ${s.name}`);
  b.addEventListener('click', () => tracker.scrollTo(s.at));
  li.append(b); list.append(li);
  return b;
});
buttons[0].setAttribute('aria-current', 'step');

function updateChrome(p) {
  const s = stageIndex(p);
  if (s !== lastStage) {
    captionEl.classList.add('is-out');
    setTimeout(() => { captionEl.textContent = STAGES[s].caption; captionEl.classList.remove('is-out'); }, 120);
    buttons.forEach((b, i) => (i === s ? b.setAttribute('aria-current', 'step') : b.removeAttribute('aria-current')));
    lastStage = s;
  }
  stageNo.textContent = `${s + 1} / ${STAGES.length}`;
  progressEl.style.transform = `scaleX(${p.toFixed(3)})`;
}
function draw(p) {
  if (reduce.matches) {
    const s = stageIndex(p);
    if (s === shownStep) return;
    shownStep = s;
    for (const el of [svg, callSvg]) { el.style.transition = 'opacity 160ms'; el.style.opacity = 0; }
    setTimeout(() => { render(STAGES[s].at); for (const el of [svg, callSvg]) el.style.opacity = 1; }, 160);
    return;
  }
  render(p);
}
function resize() {
  const r = viewport.getBoundingClientRect();
  vw = Math.max(1, r.width); vh = Math.max(1, r.height);
  callSvg.setAttribute('viewBox', `0 0 ${vw} ${vh}`);
  shownStep = -1;
  draw(currentP);
}
new ResizeObserver(resize).observe(viewport);
const tracker = trackProgress(section, (p) => { currentP = p; updateChrome(p); draw(p); loop(); });
reduce.addEventListener('change', () => { shownStep = -1; tNow = 1.6; draw(currentP); loop(); });

// traffic keeps moving in time while the network is on screen; the scroll only builds the structure
let inView = false, raf = 0;
new IntersectionObserver(([e]) => { inView = e.isIntersecting; loop(); }).observe(section);
document.addEventListener('visibilitychange', () => loop());
function loop() {
  const want = inView && !document.hidden && !reduce.matches && currentP >= P_TRAFFIC;
  if (want && !raf) raf = requestAnimationFrame(tick);
  else if (!want && raf) { cancelAnimationFrame(raf); raf = 0; }
}
function tick(now) {
  raf = 0;
  tNow = now / 1000;
  renderTraffic(currentP);
  loop();
}
