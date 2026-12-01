// Rubik's Cube solver — make.fun rubiks-cube-solver-01-run-20261129.
//
// A two-phase solver (Herbert Kociemba's algorithm) written from scratch in this
// session: the cube is derived from 3D facelet geometry, the coordinates and
// pruning tables are built at runtime, and the search is a depth-first two-phase
// driver that keeps the shortest solution found within a deterministic node
// budget. No wall clock, no randomness, no network, no files outside
// /bot, /input, /output and /tmp. Two runs on the same input are byte-identical.
//
// Layout: 3D geometry -> cubie model -> coordinates -> move/pruning tables ->
// two-phase search -> driver (reads /input, writes /output).

import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const FACES = 'URFDLB';

// ---------------------------------------------------------------- 3D geometry
// Facelet index = face*9 + row*3 + col, rows/cols as seen from outside the face.
// Each face has an outward normal and an "up" direction (toward row 0).
// right = up x normal. 3D position = normal + (col-1)*right + (1-row)*up.

const NORMAL: number[][] = [[0, 1, 0], [1, 0, 0], [0, 0, 1], [0, -1, 0], [-1, 0, 0], [0, 0, -1]];
const UP: number[][] = [[0, 0, -1], [0, 1, 0], [0, 1, 0], [0, 0, 1], [0, 1, 0], [0, 1, 0]];
const cross = (a: number[], b: number[]): number[] => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const key3 = (v: number[]): string => v[0] + ',' + v[1] + ',' + v[2];

interface Facelet { pos: number[]; nrm: number[]; }
// FLAT[i] = { pos, nrm } of facelet i.
const FLAT: Facelet[] = [];
for (let f = 0; f < 6; f++) {
  const n = NORMAL[f], u = UP[f], r = cross(u, n);
  for (let row = 0; row < 3; row++) for (let col = 0; col < 3; col++) {
    const pos = [n[0] + (col - 1) * r[0] + (1 - row) * u[0], n[1] + (col - 1) * r[1] + (1 - row) * u[1], n[2] + (col - 1) * r[2] + (1 - row) * u[2]];
    FLAT.push({ pos, nrm: n });
  }
}
const FLAT_BY_PN = new Map<string, number>();
FLAT.forEach((fl, i) => FLAT_BY_PN.set(key3(fl.pos) + '|' + key3(fl.nrm), i));

// Rotation by +-90 degrees about a coordinate axis, right-hand rule.
function rotMat(axis: number, dir: number): number[][] {
  const m = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  const a = (axis + 1) % 3, b = (axis + 2) % 3;
  m[axis][axis] = 1;
  m[a][a] = 0; m[a][b] = dir > 0 ? -1 : 1;
  m[b][a] = dir > 0 ? 1 : -1; m[b][b] = 0;
  return m;
}
const matVec = (m: number[][], v: number[]): number[] => [
  m[0][0] * v[0] + m[0][1] * v[1] + m[0][2] * v[2],
  m[1][0] * v[0] + m[1][1] * v[1] + m[1][2] * v[2],
  m[2][0] * v[0] + m[2][1] * v[1] + m[2][2] * v[2],
];

// facelet permutation of a 3D rotation matrix M: perm[newIdx] = oldIdx.
function faceletPermOf(M: number[][]): Int16Array {
  const perm = new Int16Array(54);
  for (let i = 0; i < 54; i++) {
    const p2 = matVec(M, FLAT[i].pos), n2 = matVec(M, FLAT[i].nrm);
    perm[FLAT_BY_PN.get(key3(p2) + '|' + key3(n2)) as number] = i;
  }
  return perm;
}
function applyFaceletPerm(s: string, perm: Int16Array): string {
  const out = new Array<string>(54);
  for (let j = 0; j < 54; j++) out[j] = s[perm[j]];
  return out.join('');
}

// ---------------------------------------------------------------- cubie model
// Corner positions (Kociemba order URF UFL ULB UBR DFR DLF DBL DRB) and edge
// positions (UR UF UL UB DR DF DL DB FR FL BL BR), each as its facelet indices,
// read off the cube net: the first facelet of each corner is its U/D facelet.
const CORNER_FACELET: number[][] = [
  [8, 9, 20], [6, 18, 38], [0, 36, 47], [2, 45, 11],
  [29, 26, 15], [27, 44, 24], [33, 53, 42], [35, 17, 51],
];
const EDGE_FACELET: number[][] = [
  [5, 10], [7, 19], [3, 37], [1, 46],
  [32, 16], [28, 25], [30, 43], [34, 52],
  [23, 12], [21, 41], [50, 39], [48, 14],
];
const CORNER_COLOR = ['URF', 'UFL', 'ULB', 'UBR', 'DFR', 'DLF', 'DBL', 'DRB'];
const EDGE_COLOR = ['UR', 'UF', 'UL', 'UB', 'DR', 'DF', 'DL', 'DB', 'FR', 'FL', 'BL', 'BR'];

interface CubieMove { cp: number[]; co: number[]; ep: number[]; eo: number[]; }

class Cube {
  cp: number[] = [0, 1, 2, 3, 4, 5, 6, 7];
  co: number[] = [0, 0, 0, 0, 0, 0, 0, 0];
  ep: number[] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
  eo: number[] = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  clone(): Cube {
    const c = new Cube();
    c.cp = this.cp.slice(); c.co = this.co.slice(); c.ep = this.ep.slice(); c.eo = this.eo.slice();
    return c;
  }
  cornerMul(m: CubieMove): Cube {
    const cp = new Array<number>(8), co = new Array<number>(8);
    for (let to = 0; to < 8; to++) { const from = m.cp[to]; cp[to] = this.cp[from]; co[to] = (this.co[from] + m.co[to]) % 3; }
    this.cp = cp; this.co = co; return this;
  }
  edgeMul(m: CubieMove): Cube {
    const ep = new Array<number>(12), eo = new Array<number>(12);
    for (let to = 0; to < 12; to++) { const from = m.ep[to]; ep[to] = this.ep[from]; eo[to] = (this.eo[from] + m.eo[to]) % 2; }
    this.ep = ep; this.eo = eo; return this;
  }
  // move number m: face*3 + power (0 quarter, 1 half, 2 counter-quarter).
  turn(m: number): Cube {
    const face = BASIC[(m / 3) | 0];
    for (let k = 0; k <= m % 3; k++) this.cornerMul(face).edgeMul(face);
    return this;
  }
  apply(moves: number[]): Cube { for (const m of moves) this.turn(m); return this; }
  isSolved(): boolean {
    for (let i = 0; i < 8; i++) if (this.cp[i] !== i || this.co[i] !== 0) return false;
    for (let i = 0; i < 12; i++) if (this.ep[i] !== i || this.eo[i] !== 0) return false;
    return true;
  }
  toFacelets(): string {
    const out = new Array<string>(54);
    for (let i = 0; i < 6; i++) out[9 * i + 4] = FACES[i];
    for (let i = 0; i < 8; i++) for (let n = 0; n < 3; n++) out[CORNER_FACELET[i][(n + this.co[i]) % 3]] = CORNER_COLOR[this.cp[i]][n];
    for (let i = 0; i < 12; i++) for (let n = 0; n < 2; n++) out[EDGE_FACELET[i][(n + this.eo[i]) % 2]] = EDGE_COLOR[this.ep[i]][n];
    return out.join('');
  }
  static fromFacelets(s: string): Cube | null {
    if (typeof s !== 'string' || !/^[URFDLB]{54}$/.test(s)) return null;
    for (let i = 0; i < 6; i++) if (s[9 * i + 4] !== FACES[i]) return null;
    const c = new Cube();
    const seenC = new Set<number>();
    for (let i = 0; i < 8; i++) {
      let ori = 0;
      while (ori < 3 && s[CORNER_FACELET[i][ori]] !== 'U' && s[CORNER_FACELET[i][ori]] !== 'D') ori++;
      if (ori === 3) return null;
      const col1 = s[CORNER_FACELET[i][(ori + 1) % 3]];
      const col2 = s[CORNER_FACELET[i][(ori + 2) % 3]];
      const j = CORNER_COLOR.findIndex((cc) => cc[0] === s[CORNER_FACELET[i][ori]] && cc[1] === col1 && cc[2] === col2);
      if (j < 0 || seenC.has(j)) return null;
      seenC.add(j); c.cp[i] = j; c.co[i] = ori;
    }
    const seenE = new Set<number>();
    for (let i = 0; i < 12; i++) {
      const a = s[EDGE_FACELET[i][0]], b = s[EDGE_FACELET[i][1]];
      let j = EDGE_COLOR.findIndex((ec) => ec[0] === a && ec[1] === b);
      let o = 0;
      if (j < 0) { j = EDGE_COLOR.findIndex((ec) => ec[0] === b && ec[1] === a); o = 1; }
      if (j < 0 || seenE.has(j)) return null;
      seenE.add(j); c.ep[i] = j; c.eo[i] = o;
    }
    if (c.toFacelets() !== s) return null;
    return c;
  }
}

const moveName = (m: number): string => FACES[(m / 3) | 0] + ['', '2', "'"][m % 3];

// ---------------------------------------------------------------- face turns, derived from the 3D geometry
// A clockwise quarter turn of face f (as seen from outside) is a -90deg rotation
// about the face's outward normal. The layer is every facelet whose position lies
// on the face's plane (pos . normal == 1).
function faceTurnPerm(face: number): Int16Array {
  const n = NORMAL[face];
  const axis = [0, 1, 2].find((a) => n[a] !== 0) as number;
  const dir = n[axis] > 0 ? -1 : 1;
  const M = rotMat(axis, dir);
  const perm = new Int16Array(54);
  for (let i = 0; i < 54; i++) {
    const fl = FLAT[i];
    const onLayer = fl.pos[0] * n[0] + fl.pos[1] * n[1] + fl.pos[2] * n[2] === 1;
    if (!onLayer) { perm[i] = i; continue; }
    const p2 = matVec(M, fl.pos), n2 = matVec(M, fl.nrm);
    perm[FLAT_BY_PN.get(key3(p2) + '|' + key3(n2)) as number] = i;
  }
  return perm;
}
// BASIC[f] = the cubie move of a clockwise quarter turn of face f.
const BASIC: CubieMove[] = (() => {
  const solved = new Cube().toFacelets();
  const out: CubieMove[] = [];
  for (let f = 0; f < 6; f++) {
    const moved = applyFaceletPerm(solved, faceTurnPerm(f));
    const c = Cube.fromFacelets(moved);
    if (c === null) throw new Error('face turn derivation failed for face ' + f);
    out.push({ cp: c.cp.slice(), co: c.co.slice(), ep: c.ep.slice(), eo: c.eo.slice() });
  }
  return out;
})();

// ---------------------------------------------------------------- combinatorics
const FACT = [1, 1, 2, 6, 24, 120, 720, 5040, 40320, 362880, 3628800, 39916800, 479001600];
const CNK = (n: number, k: number): number => {
  if (k < 0 || k > n || n < 0) return 0;
  if (k > n - k) k = n - k;
  let s = 1;
  for (let i = 0; i < k; i++) { s = (s * (n - i)) / (i + 1); }
  return s;
};

// Permutation index of the tracked cubie values inside a perm array.
// get(perm, values, fromEnd): a * k! + b, where a is the colex rank of the set of
// positions holding the tracked values and b the Lehmer code of those values in
// position order. fromEnd scans positions from the far end (mirrored ranks).
// Only tracked values are read; other slots may hold -1.
// set(perm, values, index, fromEnd): writes the tracked values back, others -1.
function permGet(perm: number[], values: number[], fromEnd: boolean): number {
  const n = perm.length, k = values.length;
  const inSet = new Uint8Array(64);
  for (const v of values) inSet[v] = 1;
  let a = 0, t = 0;
  const order: number[] = [];
  for (let s = 0; s < n; s++) {
    const j = fromEnd ? n - 1 - s : s;
    if (inSet[perm[j]]) {
      t++;
      a += CNK(fromEnd ? s : j, t);
      order.push(perm[j]);
    }
  }
  const seq = fromEnd ? order.reverse() : order;
  const rest = values.slice().sort((x, y) => x - y);
  let b = 0;
  for (let i = 0; i < k; i++) {
    const d = rest.indexOf(seq[i]);
    b = b * (k - i) + d;
    rest.splice(d, 1);
  }
  return a * FACT[k] + b;
}
function permSet(perm: number[], values: number[], index: number, fromEnd: boolean): number[] {
  const n = perm.length, k = values.length;
  const b0 = index % FACT[k];
  let a = (index / FACT[k]) | 0;
  const p = new Array<number>(k);
  for (let i = k; i >= 1; i--) {
    let q = i - 1;
    while (CNK(q + 1, i) <= a) q++;
    p[i - 1] = q;
    a -= CNK(q, i);
  }
  const rest = values.slice().sort((x, y) => x - y);
  const seq = new Array<number>(k);
  let b = b0;
  for (let i = 0; i < k; i++) {
    const f = FACT[k - 1 - i];
    const d = (b / f) | 0;
    b %= f;
    seq[i] = rest.splice(d, 1)[0];
  }
  for (let j = 0; j < n; j++) perm[j] = -1;
  for (let i = 0; i < k; i++) {
    const pos = fromEnd ? n - 1 - p[k - 1 - i] : p[i];
    perm[pos] = seq[i];
  }
  return perm;
}

// Orientation coordinates: twist base-3 over co[0..6], flip base-2 over eo[0..10].
const twistGet = (c: Cube): number => { let v = 0; for (let i = 0; i <= 6; i++) v = 3 * v + c.co[i]; return v; };
const twistSet = (c: Cube, v: number): Cube => { let s = 0; for (let i = 6; i >= 0; i--) { c.co[i] = v % 3; v = (v / 3) | 0; s += c.co[i]; } c.co[7] = (3 - (s % 3)) % 3; return c; };
const flipGet = (c: Cube): number => { let v = 0; for (let i = 0; i <= 10; i++) v = 2 * v + c.eo[i]; return v; };
const flipSet = (c: Cube, v: number): Cube => { let s = 0; for (let i = 10; i >= 0; i--) { c.eo[i] = v % 2; v = (v / 2) | 0; s += c.eo[i]; } c.eo[11] = (2 - (s % 2)) % 2; return c; };

const CORNERS_0_5 = [0, 1, 2, 3, 4, 5];
const EDGES_0_5 = [0, 1, 2, 3, 4, 5];
const EDGES_0_2 = [0, 1, 2];
const EDGES_3_5 = [3, 4, 5];
const EDGES_8_11 = [8, 9, 10, 11];
const urfGet = (c: Cube): number => permGet(c.cp, CORNERS_0_5, false);
const urfSet = (c: Cube, v: number): Cube => { permSet(c.cp, CORNERS_0_5, v, false); return c; };
const urdfGet = (c: Cube): number => permGet(c.ep, EDGES_0_5, false);
const urdfSet = (c: Cube, v: number): Cube => { permSet(c.ep, EDGES_0_5, v, false); return c; };
// URtoDF is only meaningful inside the subgroup (edges 0..5 within positions 0..7,
// so its index stays below 28*720 = 20160). Through phase 1 we track the two
// halves instead and merge them at the phase-1 leaf.
const urtoulGet = (c: Cube): number => permGet(c.ep, EDGES_0_2, false);
const urtoulSet = (c: Cube, v: number): Cube => { permSet(c.ep, EDGES_0_2, v, false); return c; };
const ubtodfGet = (c: Cube): number => permGet(c.ep, EDGES_3_5, false);
const ubtodfSet = (c: Cube, v: number): Cube => { permSet(c.ep, EDGES_3_5, v, false); return c; };
const frtobrGet = (c: Cube): number => permGet(c.ep, EDGES_8_11, true);
const frtobrSet = (c: Cube, v: number): Cube => { permSet(c.ep, EDGES_8_11, v, true); return c; };
const cornerParity = (c: Cube): number => { let s = 0; for (let i = 7; i >= 1; i--) for (let j = i - 1; j >= 0; j--) if (c.cp[j] > c.cp[i]) s++; return s % 2; };

// ---------------------------------------------------------------- move tables
const N_TWIST = 2187, N_FLIP = 2048, N_FRTOBR = 11880, N_URF = 20160, N_URDF = 20160;
const N_URTOUL = 1320, N_UBTODF = 1320, N_MERGE = 336;
const N_SLICE = 495, N_SLICE2 = 24;

function moveTable(get: (c: Cube) => number, set: (c: Cube, v: number) => Cube, size: number, corners: boolean): Int32Array {
  const table = new Int32Array(size * 18);
  const cube = new Cube();
  const apply = corners ? 'cornerMul' : 'edgeMul';
  for (let i = 0; i < size; i++) {
    set(cube, i);
    for (let f = 0; f < 6; f++) {
      for (let p = 0; p < 3; p++) {
        (cube as unknown as Record<string, (m: CubieMove) => Cube>)[apply](BASIC[f]);
        table[i * 18 + f * 3 + p] = get(cube);
      }
      (cube as unknown as Record<string, (m: CubieMove) => Cube>)[apply](BASIC[f]);
    }
  }
  return table;
}

// ---------------------------------------------------------------- pruning tables (queue BFS)
function pruneTable(size: number, moves: number[], next: (i: number, m: number) => number): Uint8Array {
  const t = new Uint8Array(size).fill(255);
  t[0] = 0;
  const q = new Int32Array(size);
  let qh = 0, qt = 0;
  q[qt++] = 0;
  while (qh < qt) {
    const i = q[qh++];
    const d = t[i] + 1;
    for (let k = 0; k < moves.length; k++) {
      const j = next(i, moves[k]);
      if (t[j] === 255) { t[j] = d; q[qt++] = j; }
    }
  }
  return t;
}

const ALL18 = Array.from({ length: 18 }, (_, m) => m);
// Phase 2 moves: U,U2,U',R2,F2,D,D2,D',L2,B2.
const MOVES2 = [0, 1, 2, 4, 7, 9, 10, 11, 13, 16];
const IS_P2 = new Uint8Array(18);
for (const m of MOVES2) IS_P2[m] = 1;
// A quarter turn flips corner parity; a half turn does not.
const PARITY_FLIP = new Uint8Array(18);
for (let m = 0; m < 18; m++) PARITY_FLIP[m] = m % 3 === 1 ? 0 : 1;

interface Tables {
  twist: Int32Array; flip: Int32Array; frtobr: Int32Array;
  urf: Int32Array; urdf: Int32Array; urtoul: Int32Array; ubtodf: Int32Array;
  merge: Int32Array;
  sliceFlip: Uint8Array; sliceTwist: Uint8Array;
  sliceUrfParity: Uint8Array; sliceUrdfParity: Uint8Array;
  ready: boolean;
}
const T: Tables = {
  twist: new Int32Array(0), flip: new Int32Array(0), frtobr: new Int32Array(0),
  urf: new Int32Array(0), urdf: new Int32Array(0), urtoul: new Int32Array(0), ubtodf: new Int32Array(0),
  merge: new Int32Array(0),
  sliceFlip: new Uint8Array(0), sliceTwist: new Uint8Array(0),
  sliceUrfParity: new Uint8Array(0), sliceUrdfParity: new Uint8Array(0),
  ready: false,
};

function initTables(): Tables {
  if (T.ready) return T;
  T.twist = moveTable(twistGet, twistSet, N_TWIST, true);
  T.flip = moveTable(flipGet, flipSet, N_FLIP, false);
  T.frtobr = moveTable(frtobrGet, frtobrSet, N_FRTOBR, false);
  T.urf = moveTable(urfGet, urfSet, N_URF, true);
  T.urdf = moveTable(urdfGet, urdfSet, N_URDF, false);
  T.urtoul = moveTable(urtoulGet, urtoulSet, N_URTOUL, false);
  T.ubtodf = moveTable(ubtodfGet, ubtodfSet, N_UBTODF, false);
  // Merge (URtoUL, UBtoDF) -> subgroup URtoDF. Only indices below 336 can occur
  // at a phase-1 leaf (edges 0..5 inside positions 0..7); incompatible pairs -> -1.
  T.merge = new Int32Array(N_MERGE * N_MERGE);
  {
    const a = new Cube(), b = new Cube();
    for (let x = 0; x < N_MERGE; x++) {
      for (let y = 0; y < N_MERGE; y++) {
        urtoulSet(a, x);
        ubtodfSet(b, y);
        let bad = false;
        for (let i = 0; i < 8; i++) {
          if (a.ep[i] !== -1) {
            if (b.ep[i] !== -1) { bad = true; break; }
            b.ep[i] = a.ep[i];
          }
        }
        T.merge[x * N_MERGE + y] = bad ? -1 : urdfGet(b);
      }
    }
  }
  // slice = frtobr / 24; a move's effect on the slice depends only on the slice.
  T.sliceFlip = pruneTable(N_SLICE * N_FLIP, ALL18, (i, m) => {
    const slice = i % N_SLICE, flip = (i / N_SLICE) | 0;
    return T.flip[flip * 18 + m] * N_SLICE + ((T.frtobr[slice * 24 * 18 + m] / 24) | 0);
  });
  T.sliceTwist = pruneTable(N_SLICE * N_TWIST, ALL18, (i, m) => {
    const slice = i % N_SLICE, twist = (i / N_SLICE) | 0;
    return T.twist[twist * 18 + m] * N_SLICE + ((T.frtobr[slice * 24 * 18 + m] / 24) | 0);
  });
  // Phase-2 tables over (coord, slice2 = frtobr % 24, parity); in the subgroup
  // frtobr is 0..23, so the frtobr move table on 0..23 gives the next slice2.
  T.sliceUrfParity = pruneTable(N_SLICE2 * N_URF * 2, MOVES2, (i, m) => {
    const parity = i % 2, slice2 = ((i / 2) | 0) % N_SLICE2, c = ((i / 2 / N_SLICE2) | 0);
    return (T.urf[c * 18 + m] * N_SLICE2 + T.frtobr[slice2 * 18 + m]) * 2 + (parity ^ PARITY_FLIP[m]);
  });
  T.sliceUrdfParity = pruneTable(N_SLICE2 * N_URDF * 2, MOVES2, (i, m) => {
    const parity = i % 2, slice2 = ((i / 2) | 0) % N_SLICE2, c = ((i / 2 / N_SLICE2) | 0);
    return (T.urdf[c * 18 + m] * N_SLICE2 + T.frtobr[slice2 * 18 + m]) * 2 + (parity ^ PARITY_FLIP[m]);
  });
  T.ready = true;
  return T;
}

// Coordinates of a cube, as a search state. urdf is NOT tracked here: it only
// exists inside the subgroup and is merged from urtoul/ubtodf at the phase-1 leaf.
interface CoordState {
  flip: number; twist: number; frtobr: number;
  urf: number; urtoul: number; ubtodf: number; parity: number;
}
function stateOf(cube: Cube): CoordState {
  return {
    flip: flipGet(cube), twist: twistGet(cube), frtobr: frtobrGet(cube),
    urf: urfGet(cube), urtoul: urtoulGet(cube), ubtodf: ubtodfGet(cube), parity: cornerParity(cube),
  };
}
const dist1 = (s: CoordState): number => Math.max(T.sliceFlip[s.flip * N_SLICE + ((s.frtobr / 24) | 0)], T.sliceTwist[s.twist * N_SLICE + ((s.frtobr / 24) | 0)]);
// Phase-2 distance of a state already inside the subgroup (99 otherwise).
const dist2 = (s: CoordState): number => {
  if (s.urtoul >= N_MERGE || s.ubtodf >= N_MERGE) return 99;
  const urdf = T.merge[s.urtoul * N_MERGE + s.ubtodf];
  if (urdf < 0) return 99;
  return Math.max(
    T.sliceUrdfParity[(N_SLICE2 * urdf + s.frtobr) * 2 + s.parity],
    T.sliceUrfParity[(N_SLICE2 * s.urf + s.frtobr) * 2 + s.parity],
  );
};

// Moves allowed after a move of face `last` (6 = start): no face twice running,
// opposite faces only in the order U D, R L, F B.
function nextMoves(last: number, phase2: boolean): number[] {
  const out: number[] = [];
  const list = phase2 ? MOVES2 : ALL18;
  for (const m of list) {
    const f = (m / 3) | 0;
    if (last !== 6 && (f === last || f === last - 3)) continue;
    out.push(m);
  }
  return out;
}
const NEXT1 = Array.from({ length: 7 }, (_, l) => nextMoves(l, false));
const NEXT2 = Array.from({ length: 7 }, (_, l) => nextMoves(l, true));

// ---------------------------------------------------------------- Engine A — two-phase driver
// Phase 1 by increasing depth d1, phase 2 inside the moves left. Keeps the best
// solution found until the deterministic node budget is spent. The node budget
// (never the wall clock) is the only stopping condition, so two runs on the
// same input are byte-identical.
const PATH = new Int8Array(64);

interface SolveOptions { maxLen?: number; nodeBudget?: number; first?: boolean; }
interface SolveResult { moves: number[] | null; nodes: number; }

function solveA(s0: CoordState, opts: SolveOptions): SolveResult {
  initTables();
  const maxLen = opts.maxLen !== undefined ? opts.maxLen : 22;
  const nodeBudget = opts.nodeBudget !== undefined ? opts.nodeBudget : Infinity;
  const first = !!opts.first;
  const d1of = (flip: number, twist: number, slice: number): number => Math.max(T.sliceFlip[flip * N_SLICE + slice], T.sliceTwist[twist * N_SLICE + slice]);
  const d2of = (urdf: number, urf: number, frtobr: number, parity: number): number => Math.max(T.sliceUrdfParity[(N_SLICE2 * urdf + frtobr) * 2 + parity], T.sliceUrfParity[(N_SLICE2 * urf + frtobr) * 2 + parity]);
  const path = PATH;
  let best: number[] | null = null, bestLen = maxLen + 1, spent = 0, stop = false;

  function phase2(depth: number, togo: number, urdf: number, urf: number, frtobr: number, parity: number, last: number): boolean {
    if (++spent > nodeBudget) { stop = true; return false; }
    if (togo === 0) return d2of(urdf, urf, frtobr, parity) === 0;
    if (d2of(urdf, urf, frtobr, parity) > togo) return false;
    const next = NEXT2[last];
    for (let k = 0; k < next.length; k++) {
      const m = next[k];
      path[depth] = m;
      if (phase2(depth + 1, togo - 1, T.urdf[urdf * 18 + m], T.urf[urf * 18 + m], T.frtobr[frtobr * 18 + m], parity ^ PARITY_FLIP[m], (m / 3) | 0)) return true;
      if (stop) return false;
    }
    return false;
  }
  function startPhase2(d1: number): void {
    let urf = s0.urf, frtobr = s0.frtobr, parity = s0.parity;
    let urtoul = s0.urtoul, ubtodf = s0.ubtodf;
    for (let i = 0; i < d1; i++) {
      const m = path[i];
      urf = T.urf[urf * 18 + m]; frtobr = T.frtobr[frtobr * 18 + m]; parity ^= PARITY_FLIP[m];
      urtoul = T.urtoul[urtoul * 18 + m]; ubtodf = T.ubtodf[ubtodf * 18 + m];
    }
    const urdf = T.merge[urtoul * N_MERGE + ubtodf];
    if (urdf < 0) return;
    const last = d1 === 0 ? 6 : (path[d1 - 1] / 3) | 0;
    const d2min = d2of(urdf, urf, frtobr, parity);
    for (let d2 = d2min; d1 + d2 < bestLen; d2++) {
      if (phase2(d1, d2, urdf, urf, frtobr, parity, last)) {
        best = Array.from(path.subarray(0, d1 + d2));
        bestLen = d1 + d2;
        if (first) stop = true;
        return;
      }
      if (stop) return;
    }
  }
  function phase1(depth: number, togo: number, flip: number, twist: number, slice: number, last: number): void {
    if (++spent > nodeBudget) { stop = true; return; }
    if (togo === 0) {
      if (d1of(flip, twist, slice) === 0 && (depth === 0 || !IS_P2[path[depth - 1]])) startPhase2(depth);
      return;
    }
    if (d1of(flip, twist, slice) > togo) return;
    const next = NEXT1[last];
    for (let k = 0; k < next.length; k++) {
      const m = next[k];
      path[depth] = m;
      phase1(depth + 1, togo - 1, T.flip[flip * 18 + m], T.twist[twist * 18 + m], (T.frtobr[slice * 24 * 18 + m] / 24) | 0, (m / 3) | 0);
      if (stop) return;
    }
  }
  for (let d1 = 0; d1 < bestLen && !stop; d1++) phase1(0, d1, s0.flip, s0.twist, (s0.frtobr / 24) | 0, 6);
  return { moves: best, nodes: spent };
}

// ---------------------------------------------------------------- driver
// Node budget per cube. At ~17M nodes/s locally, 28M nodes/cube is ~16 s of
// search for the whole set plus ~2.4 s of table setup — about 19 s per run,
// inside the 60 s wall limit with room for a slower grader.
const NODE_BUDGET_PER_CUBE = 28_000_000;
const FALLBACK_BUDGET = 50_000_000;
const MAX_LEN = 22;

function solveCube(facelets: string): string {
  const cube = Cube.fromFacelets(facelets.trim());
  if (cube === null) return 'U';
  const s0 = stateOf(cube);
  let r = solveA(s0, { maxLen: MAX_LEN, nodeBudget: NODE_BUDGET_PER_CUBE });
  if (r.moves === null) {
    // Safety net: a first-solution search with a fresh, larger budget.
    r = solveA(s0, { maxLen: MAX_LEN, nodeBudget: FALLBACK_BUDGET, first: true });
  }
  if (r.moves === null) return 'U';
  return r.moves.map(moveName).join(' ');
}

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
for (const id of readdirSync(I).sort()) {
  const facelets = readFileSync(join(I, id, 'cube.txt'), 'utf8');
  const solution = solveCube(facelets);
  mkdirSync(join(O, id), { recursive: true });
  writeFileSync(join(O, id, 'solution.txt'), solution + '\n');
}
