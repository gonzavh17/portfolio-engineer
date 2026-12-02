// Shared, procedural description of a generic board: a QFP-48 processor (U1)
// with its die, a 2×5 header (J1), a 4-pin sensor header (J2), a crystal (Y1),
// a regulator (U2) and decoupling capacitors. Units: millimetres; origin top-left.
// The journey scene renders from this data.
// It is an illustrative, generic layout, not any real or proprietary design.

export const BOARD = { w: 100, h: 64, thickness: 1.6 };
export const U1 = { x: 55, y: 30, body: 7, padIn: 3.5, padOut: 5.0, leadOut: 4.5, pitch: 0.5, perSide: 12 };
export const DIE = { size: 3 };

const off = (i) => -2.75 + U1.pitch * i; // pin offset along a side

// Pin geometry per side: inner (body edge) point, pad end, outward direction
export function pins() {
  const out = [];
  const sides = [
    { name: 'L', dir: [-1, 0], pos: (o) => [U1.x, U1.y + o] },
    { name: 'B', dir: [0, 1], pos: (o) => [U1.x + o, U1.y] },
    { name: 'R', dir: [1, 0], pos: (o) => [U1.x, U1.y - o] },
    { name: 'T', dir: [0, -1], pos: (o) => [U1.x - o, U1.y] },
  ];
  let n = 1;
  for (const s of sides) {
    for (let i = 0; i < U1.perSide; i++) {
      const [cx, cy] = s.pos(off(i));
      const along = s.dir[0] === 0 ? [cx, cy] : [cx, cy];
      const at = (d) => [along[0] + s.dir[0] * d, along[1] + s.dir[1] * d];
      out.push({ n: n++, side: s.name, i, dir: s.dir, body: at(U1.body / 2), lead: at(U1.leadOut), padIn: at(U1.padIn), padOut: at(U1.padOut) });
    }
  }
  return out;
}
const PINS = pins();
const pin = (side, i) => PINS.find((p) => p.side === side && p.i === i);

// --- Connectors and parts -------------------------------------------------
export const J1 = { ref: 'J1', x: 10, y: 25.92, cols: 2, rows: 5, pitch: 2.54 };
export const J2 = { ref: 'J2', x: 90, y: 26.19, cols: 1, rows: 4, pitch: 2.54 };
export const Y1 = { ref: 'Y1', x: 50, y: 45, w: 3.2, h: 2.5 };
export const U2 = { ref: 'U2', x: 78, y: 12, w: 6.5, h: 3.5 };
export const CAPS = [
  { ref: 'C1', x: 49.2, y: 24.2 }, { ref: 'C2', x: 60.8, y: 24.2 },
  { ref: 'C3', x: 49.2, y: 35.8 }, { ref: 'C4', x: 60.8, y: 35.8 },
];
export const HOLES = [[4, 4], [96, 4], [4, 60], [96, 60]];
export const VIAS = [[47, 22], [63, 22], [47, 38], [63, 38], [70, 18], [30, 40], [72, 44]];

export function headerPins(h) {
  const out = [];
  for (let c = 0; c < h.cols; c++) for (let r = 0; r < h.rows; r++) out.push([h.x + c * h.pitch, h.y + r * h.pitch]);
  return out;
}

// --- Traces (45° routing) --------------------------------------------------
const jog = (from, x, ty) => { // horizontal run to x, then 45° to ty
  const dy = ty - from[1];
  const dir = Math.sign(x - from[0]) || -1;
  return [from, [x, from[1]], [x + dir * Math.abs(dy), ty]];
};

export function traces() {
  const t = [];
  // U1 left → J1 right column
  const j1 = headerPins(J1).slice(5); // right column
  [1, 3, 5, 7, 9].forEach((i, k) => {
    const p = pin('L', i);
    const pts = jog(p.padOut, 46, j1[k][1]);
    pts.push([j1[k][0] + 0.9, j1[k][1]]);
    t.push({ pts, w: 0.25 });
  });
  // U1 right → J2
  const j2 = headerPins(J2);
  [9, 7, 5, 3].forEach((i, k) => {
    const p = pin('R', i);
    const pts = jog(p.padOut, 64, j2[k][1]);
    pts.push([j2[k][0] - 0.9, j2[k][1]]);
    t.push({ pts, w: 0.25, signal: k === 1 });
  });
  // U1 bottom → Y1
  const b2 = pin('B', 2).padOut, b4 = pin('B', 4).padOut;
  t.push({ pts: [b2, [b2[0], 38], [Y1.x - 1.1, 38 + (b2[0] - (Y1.x - 1.1))], [Y1.x - 1.1, Y1.y]], w: 0.2 });
  t.push({ pts: [b4, [b4[0], 39], [Y1.x + 1.1, 39 + (b4[0] - (Y1.x + 1.1))], [Y1.x + 1.1, Y1.y]], w: 0.2 });
  // U1 top → U2 (power, wide)
  const tp = pin('T', 4).padOut;
  t.push({ pts: [tp, [tp[0], 18], [tp[0] + 6, 12], [U2.x - U2.w / 2 - 0.6, 12]], w: 0.6 });
  // ground stubs to vias
  t.push({ pts: [pin('B', 9).padOut, [pin('B', 9).padOut[0], 38], [63, 38]], w: 0.25 });
  t.push({ pts: [pin('T', 9).padOut, [pin('T', 9).padOut[0], 22], [47, 22]], w: 0.25 });
  return t;
}

// --- Die floor plan (die-local coordinates, 0..3) --------------------------
export const DIE_BLOCKS = [
  { name: 'ALU', x: 0.42, y: 0.42, w: 1.05, h: 0.95, kind: 'logic' },
  { name: 'CTRL', x: 0.42, y: 1.45, w: 1.05, h: 0.55, kind: 'logic' },
  { name: 'BUS', x: 0.42, y: 2.08, w: 1.05, h: 0.5, kind: 'logic' },
  { name: 'REG', x: 1.55, y: 0.42, w: 1.03, h: 0.55, kind: 'sram' },
  { name: 'L1', x: 1.55, y: 1.05, w: 1.03, h: 1.53, kind: 'sram' },
];

// Deterministic pseudo-random so both renders match
function rng(seed) { let s = seed; return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646; }

export function dieCells() {
  const r = rng(7);
  const rects = [];
  for (const b of DIE_BLOCKS) {
    if (b.kind !== 'logic') continue;
    for (let y = b.y + 0.04; y < b.y + b.h - 0.06; y += 0.075) {
      let x = b.x + 0.04;
      while (x < b.x + b.w - 0.06) {
        const w = 0.03 + r() * 0.09;
        if (x + w > b.x + b.w - 0.04) break;
        rects.push([x, y, w, 0.055]);
        x += w + 0.012;
      }
    }
  }
  return rects;
}
export function sramLines() {
  const lines = [];
  for (const b of DIE_BLOCKS) {
    if (b.kind !== 'sram') continue;
    for (let x = b.x + 0.06; x < b.x + b.w; x += 0.06) lines.push([[x, b.y + 0.03], [x, b.y + b.h - 0.03]]);
    for (let y = b.y + 0.06; y < b.y + b.h; y += 0.06) lines.push([[b.x + 0.03, y], [b.x + b.w - 0.03, y]]);
  }
  return lines;
}
// Die bond pads (12 per side) in die-local coordinates and their matching U1 pin
export function bondPads() {
  const out = [];
  const s = DIE.size, m = 0.16;
  for (let i = 0; i < 12; i++) {
    const o = 0.29 + i * 0.22;
    out.push({ at: [m, o], pin: pin('L', i) });
    out.push({ at: [o, s - m], pin: pin('B', i) });
    out.push({ at: [s - m, s - o], pin: pin('R', i) });
    out.push({ at: [s - o, m], pin: pin('T', i) });
  }
  return out;
}
// Lead-frame inner finger tip for a pin (board coordinates)
export function fingerTip(p) {
  const along = p.side === 'L' || p.side === 'R' ? p.body[1] - U1.y : p.body[0] - U1.x;
  const k = 0.62; // fingers converge toward the die
  const d = 2.15;
  if (p.side === 'L') return [U1.x - d, U1.y + along * k];
  if (p.side === 'R') return [U1.x + d, U1.y + along * k];
  if (p.side === 'B') return [U1.x + along * k, U1.y + d];
  return [U1.x + along * k, U1.y - d];
}
export const dieToBoard = ([x, y]) => [U1.x - DIE.size / 2 + x, U1.y - DIE.size / 2 + y];

// The data bus used for the "signal" inside the die (die-local)
export const DIE_SIGNAL = [[0.95, 2.33], [1.5, 2.33], [1.5, 1.8], [2.06, 1.8], [2.06, 1.2], [2.84, 1.2], [2.84, 1.38]];

export const STAGES = [
  { id: 'die', name: 'Processor', caption: 'Billions of switches, arranged into logic.', at: 0.08 },
  { id: 'package', name: 'Package', caption: 'Logic, packaged and wired to the outside.', at: 0.5 },
  { id: 'board', name: 'Board', caption: 'One part of a physical system.', at: 0.94 },
];
export const stageIndex = (p) => (p < 0.3 ? 0 : p < 0.7 ? 1 : 2);
