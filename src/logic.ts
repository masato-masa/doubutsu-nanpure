// 盤の形・行列ブロックの対応・文字列との往復。DOM にも乱数にも触らない純粋な計算。
// 盤は長さ n*n の数の並び（0 = 空、1..n = どうぶつ）。文字列では 1 マス 1 文字（'0' = 空）。

export interface Shape {
  n: number; // 辺の長さ = どうぶつの種類
  bh: number; // ブロックの高さ（行数）
  bw: number; // ブロックの幅（列数）
}

export const SHAPES: Record<number, Shape> = {
  4: { n: 4, bh: 2, bw: 2 },
  6: { n: 6, bh: 2, bw: 3 },
  9: { n: 9, bh: 3, bw: 3 },
};

export const shapeOf = (n: number): Shape => {
  const s = SHAPES[n];
  if (!s) throw new Error(`未対応の大きさ: ${n}`);
  return s;
};

export const rowOf = (s: Shape, i: number): number => Math.floor(i / s.n);
export const colOf = (s: Shape, i: number): number => i % s.n;
export const blockOf = (s: Shape, i: number): number =>
  Math.floor(rowOf(s, i) / s.bh) * (s.n / s.bw) + Math.floor(colOf(s, i) / s.bw);

export type UnitKind = 'row' | 'col' | 'block';
export interface Unit {
  kind: UnitKind;
  index: number;
  cells: number[];
}

const cache = new Map<number, { units: Unit[]; peers: number[][]; unitsOf: number[][] }>();

/** 全ての行・列・ブロック（この順）と、マスごとの「同じ組にいるマス」。 */
export function topology(s: Shape): { units: Unit[]; peers: number[][]; unitsOf: number[][] } {
  const hit = cache.get(s.n);
  if (hit) return hit;
  const n = s.n;
  const units: Unit[] = [];
  for (let r = 0; r < n; r++) units.push({ kind: 'row', index: r, cells: Array.from({ length: n }, (_, c) => r * n + c) });
  for (let c = 0; c < n; c++) units.push({ kind: 'col', index: c, cells: Array.from({ length: n }, (_, r) => r * n + c) });
  const nb = n;
  for (let b = 0; b < nb; b++) {
    const cells: number[] = [];
    for (let i = 0; i < n * n; i++) if (blockOf(s, i) === b) cells.push(i);
    units.push({ kind: 'block', index: b, cells });
  }
  const unitsOf: number[][] = Array.from({ length: n * n }, () => []);
  units.forEach((u, ui) => u.cells.forEach((i) => unitsOf[i]!.push(ui)));
  const peers = unitsOf.map((us, i) => {
    const set = new Set<number>();
    for (const ui of us) for (const j of units[ui]!.cells) if (j !== i) set.add(j);
    return [...set].sort((a, b) => a - b);
  });
  const t = { units, peers, unitsOf };
  cache.set(n, t);
  return t;
}

export const parseGrid = (str: string): number[] => Array.from(str, (ch) => (ch === '.' ? 0 : Number(ch)));
export const formatGrid = (g: readonly number[]): string => g.map((v) => String(v)).join('');

/** 与えた数が行・列・ブロックのどこかで重なっているか（空は無視）。 */
export function hasConflict(s: Shape, g: readonly number[]): boolean {
  const { units } = topology(s);
  for (const u of units) {
    let seen = 0;
    for (const i of u.cells) {
      const v = g[i]!;
      if (!v) continue;
      const bit = 1 << v;
      if (seen & bit) return true;
      seen |= bit;
    }
  }
  return false;
}

/** 完全な解か（全マスが埋まり、重なりが無い）。 */
export function isSolved(s: Shape, g: readonly number[]): boolean {
  return g.every((v) => v >= 1 && v <= s.n) && !hasConflict(s, g);
}

/** 行・列・ブロックのうち、全て埋まって重なりも無い組（完成した組）の一覧。 */
export function completedUnits(s: Shape, g: readonly number[], sol: readonly number[]): number[] {
  const { units } = topology(s);
  const out: number[] = [];
  units.forEach((u, ui) => {
    if (u.cells.every((i) => g[i] !== 0 && g[i] === sol[i])) out.push(ui);
  });
  return out;
}

export const popcount = (x: number): number => {
  let c = 0;
  while (x) {
    x &= x - 1;
    c++;
  }
  return c;
};

/** ステージの見た目の番号（W3-2 → 面ごとの通し番号は levels.ts） */
export const countClues = (g: readonly number[]): number => g.reduce((n, v) => n + (v ? 1 : 0), 0);
