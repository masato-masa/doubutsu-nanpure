// 人間風ソルバー。「次にどの技で何が決まる（消せる）か」を 1 手ずつ返す。
// 難度（必要な最高の技）の測定と、ゲーム内のヒントの両方がこれを使う。推測・仮定は一切しない。
//
//   技の段（tier）  1 裸の単独候補   そのマスに入れるのが 1 種類だけ
//                   2 隠れた単独候補 その行・列・ブロックで、その種類が入れるのが 1 マスだけ
//                   3 ポインティング／逆ポインティング  ブロックと線の重なりで候補を消す
//                   4 ペア           裸のペア・隠れたペア
//                   5 トリプル       裸のトリプル
//                   6 X ウィング
import { popcount, topology, type Shape, type UnitKind } from './logic.ts';

export type Tech = 'naked' | 'hidden' | 'pointing' | 'claiming' | 'nakedPair' | 'hiddenPair' | 'nakedTriple' | 'xwing';

export const TIER: Record<Tech, number> = {
  naked: 1,
  hidden: 2,
  pointing: 3,
  claiming: 3,
  nakedPair: 4,
  hiddenPair: 4,
  nakedTriple: 5,
  xwing: 6,
};

/** 1 手あたりの手間（難度の「手数」の重み）。 */
export const WEIGHT: Record<Tech, number> = {
  naked: 1,
  hidden: 4,
  pointing: 8,
  claiming: 8,
  nakedPair: 12,
  hiddenPair: 16,
  nakedTriple: 20,
  xwing: 28,
};

export interface Step {
  tech: Tech;
  place?: { cell: number; digit: number };
  elims: { cell: number; digit: number }[];
  /** 主役の組（topology().units の添字）。ポインティングならブロック、逆ならば線。 */
  unit: number;
  /** 裸の単独候補だけ: そのマスの「ほかの種類」を見せている組の種類（最小の組み合わせ）。1 つなら「その行（列・ブロック）だけで決まる」。 */
  via?: UnitKind[];
  /** もう 1 つの組（ポインティングで消す相手の線、逆ポインティングで消す相手のブロック、X ウィングの 2 本目）。 */
  unit2?: number;
  digits: number[];
  cells: number[];
}

export interface State {
  s: Shape;
  vals: number[];
  cand: number[]; // 空きマスは候補の bit（bit d = 種類 d）、埋まったマスは 0
}

const bit = (d: number): number => 1 << d;

export function stateFrom(s: Shape, vals: readonly number[]): State {
  const { peers } = topology(s);
  const v = vals.slice();
  const full = ((1 << (s.n + 1)) - 1) & ~1;
  const cand = v.map((x, i) => {
    if (x) return 0;
    let m = full;
    for (const j of peers[i]!) if (v[j]) m &= ~bit(v[j]!);
    return m;
  });
  return { s, vals: v, cand };
}

function place(st: State, cell: number, d: number): void {
  st.vals[cell] = d;
  st.cand[cell] = 0;
  for (const j of topology(st.s).peers[cell]!) st.cand[j]! &= ~bit(d);
}

export function applyStep(st: State, step: Step): void {
  for (const e of step.elims) st.cand[e.cell]! &= ~bit(e.digit);
  if (step.place) place(st, step.place.cell, step.place.digit);
}

const digitsOf = (m: number, n: number): number[] => {
  const out: number[] = [];
  for (let d = 1; d <= n; d++) if (m & bit(d)) out.push(d);
  return out;
};

function combos<T>(arr: T[], k: number, fn: (c: T[]) => boolean): boolean {
  const pick: T[] = [];
  const rec = (from: number): boolean => {
    if (pick.length === k) return fn(pick);
    for (let i = from; i < arr.length; i++) {
      pick.push(arr[i]!);
      if (rec(i + 1)) return true;
      pick.pop();
    }
    return false;
  };
  return rec(0);
}


const KINDS: UnitKind[] = ['row', 'block', 'col'];
/** 裸の単独候補（cell が d に決まる）の「気づき」: ほかの種類がすべて見えるようになる最小の組の種類。1 つ → 2 つ → 3 つの順に探す。 */
export function nakedVia(st: State, cell: number, d: number): UnitKind[] {
  const { units, unitsOf } = topology(st.s);
  const need = (((1 << (st.s.n + 1)) - 1) & ~1) & ~bit(d);
  const seen = new Map<UnitKind, number>();
  for (const ui of unitsOf[cell]!) {
    const u = units[ui]!;
    let m = 0;
    for (const i of u.cells) if (st.vals[i]) m |= bit(st.vals[i]!);
    seen.set(u.kind, m);
  }
  const covers = (ks: UnitKind[]): boolean => (ks.reduce((a, k) => a | seen.get(k)!, 0) & need) === need;
  const subsets: UnitKind[][] = [['row'], ['block'], ['col'], ['row', 'col'], ['row', 'block'], ['block', 'col']];
  for (const ks of subsets) if (covers(ks)) return ks;
  return KINDS;
}

/** 気づきの段（1 行だけ・2 ブロックだけ・3 列だけ・4 2 つの組み合わせ・5 3 つの組み合わせ）。 */
const viaRank = (via: UnitKind[]): number => (via.length === 1 ? { row: 1, block: 2, col: 3 }[via[0]!] : via.length === 2 ? 4 : 5);

/**
 * 裸の単独候補だけで解けるとき、「どの気づきまで要るか」（1〜5）。順に許す気づきを広げ、最初に解けた段。
 * 解けない（隠れた単独候補などが要る）ときは 0。
 */
export function insightOf(s: Shape, vals: readonly number[]): number {
  for (let rank = 1; rank <= 5; rank++) {
    const st = stateFrom(s, vals);
    for (let guard = 0; guard < 400; guard++) {
      let moved = false;
      for (let i = 0; i < vals.length; i++) {
        if (st.vals[i] || popcount(st.cand[i]!) !== 1) continue;
        const d = digitsOf(st.cand[i]!, s.n)[0]!;
        if (viaRank(nakedVia(st, i, d)) <= rank) {
          place(st, i, d);
          moved = true;
        }
      }
      if (!moved) break;
    }
    if (st.vals.every((v) => v)) return rank;
  }
  return 0;
}

/** 次の 1 手。maxTier を超える技は使わない。無ければ null（解けた・行き詰まり・矛盾）。 */
export function nextStep(st: State, maxTier = 6): Step | null {
  const { s, vals, cand } = st;
  const n = s.n;
  const { units, unitsOf } = topology(s);
  const N = n * n;
  for (let i = 0; i < N; i++) if (!vals[i] && cand[i] === 0) return null; // 矛盾

  // 1 裸の単独候補
  for (let i = 0; i < N; i++) {
    if (!vals[i] && popcount(cand[i]!) === 1) {
      const d = digitsOf(cand[i]!, n)[0]!;
      const via = nakedVia(st, i, d);
      return { tech: 'naked', place: { cell: i, digit: d }, elims: [], unit: unitsOf[i]![0]!, via, digits: [d], cells: [i] };
    }
  }
  if (maxTier < 2) return null;

  // 2 隠れた単独候補（ブロック → 行 → 列の順に探す）
  const order = [
    ...units.map((u, i) => [u, i] as const).filter(([u]) => u.kind === 'block'),
    ...units.map((u, i) => [u, i] as const).filter(([u]) => u.kind === 'row'),
    ...units.map((u, i) => [u, i] as const).filter(([u]) => u.kind === 'col'),
  ];
  for (const [u, ui] of order) {
    for (let d = 1; d <= n; d++) {
      let only = -1;
      let cnt = 0;
      for (const i of u.cells) {
        if (!vals[i] && cand[i]! & bit(d)) {
          cnt++;
          only = i;
        }
      }
      if (cnt === 1) {
        return { tech: 'hidden', place: { cell: only, digit: d }, elims: [], unit: ui, digits: [d], cells: [only] };
      }
    }
  }
  if (maxTier < 3) return null;

  // 3 ポインティング（ブロック → 線）／ 逆ポインティング（線 → ブロック）
  for (const [u, ui] of order) {
    if (u.kind !== 'block') continue;
    for (let d = 1; d <= n; d++) {
      const cs = u.cells.filter((i) => !vals[i] && cand[i]! & bit(d));
      if (cs.length < 2) continue;
      for (const kind of ['row', 'col'] as const) {
        const key = (i: number): number => (kind === 'row' ? Math.floor(i / n) : i % n);
        const k0 = key(cs[0]!);
        if (!cs.every((i) => key(i) === k0)) continue;
        const line = units.findIndex((x) => x.kind === kind && x.index === k0);
        const elims = units[line]!.cells.filter((i) => !u.cells.includes(i) && !vals[i] && cand[i]! & bit(d)).map((i) => ({ cell: i, digit: d }));
        if (elims.length) return { tech: 'pointing', elims, unit: ui, unit2: line, digits: [d], cells: cs };
      }
    }
  }
  for (const [u, ui] of order) {
    if (u.kind === 'block') continue;
    for (let d = 1; d <= n; d++) {
      const cs = u.cells.filter((i) => !vals[i] && cand[i]! & bit(d));
      if (cs.length < 2) continue;
      const b0 = unitsOf[cs[0]!]![2]!;
      if (!cs.every((i) => unitsOf[i]![2] === b0)) continue;
      const elims = units[b0]!.cells.filter((i) => !u.cells.includes(i) && !vals[i] && cand[i]! & bit(d)).map((i) => ({ cell: i, digit: d }));
      if (elims.length) return { tech: 'claiming', elims, unit: ui, unit2: b0, digits: [d], cells: cs };
    }
  }
  if (maxTier < 4) return null;

  // 4 裸のペア
  const nakedSet = (k: 2 | 3): Step | null => {
    for (const [u, ui] of order) {
      const empties = u.cells.filter((i) => !vals[i]);
      const pool = empties.filter((i) => popcount(cand[i]!) >= 2 && popcount(cand[i]!) <= k);
      let found: Step | null = null;
      combos(pool, k, (c) => {
        const m = c.reduce((a, i) => a | cand[i]!, 0);
        if (popcount(m) !== k) return false;
        const elims: { cell: number; digit: number }[] = [];
        for (const i of empties) {
          if (c.includes(i)) continue;
          for (const d of digitsOf(cand[i]! & m, n)) elims.push({ cell: i, digit: d });
        }
        if (!elims.length) return false;
        found = { tech: k === 2 ? 'nakedPair' : 'nakedTriple', elims, unit: ui, digits: digitsOf(m, n), cells: c.slice() };
        return true;
      });
      if (found) return found;
    }
    return null;
  };
  const np = nakedSet(2);
  if (np) return np;
  // 隠れたペア
  for (const [u, ui] of order) {
    const pos: number[][] = [];
    for (let d = 1; d <= n; d++) pos[d] = u.cells.filter((i) => !vals[i] && cand[i]! & bit(d));
    for (let d1 = 1; d1 <= n; d1++) {
      for (let d2 = d1 + 1; d2 <= n; d2++) {
        const a = pos[d1]!;
        const b = pos[d2]!;
        if (a.length < 2 || b.length < 2) continue;
        const un = [...new Set([...a, ...b])];
        if (un.length !== 2) continue;
        const elims: { cell: number; digit: number }[] = [];
        for (const i of un) for (const d of digitsOf(cand[i]! & ~(bit(d1) | bit(d2)), n)) elims.push({ cell: i, digit: d });
        if (elims.length) return { tech: 'hiddenPair', elims, unit: ui, digits: [d1, d2], cells: un };
      }
    }
  }
  if (maxTier < 5) return null;

  // 5 裸のトリプル
  const nt = nakedSet(3);
  if (nt) return nt;
  if (maxTier < 6) return null;

  // 6 X ウィング
  for (let d = 1; d <= n; d++) {
    for (const kind of ['row', 'col'] as const) {
      const lines = units.map((u, i) => [u, i] as const).filter(([u]) => u.kind === kind);
      const withTwo = lines
        .map(([u, ui]) => ({ ui, cs: u.cells.filter((i) => !vals[i] && cand[i]! & bit(d)) }))
        .filter((x) => x.cs.length === 2);
      for (let a = 0; a < withTwo.length; a++) {
        for (let b = a + 1; b < withTwo.length; b++) {
          const A = withTwo[a]!;
          const B = withTwo[b]!;
          const cross = (i: number): number => (kind === 'row' ? i % n : Math.floor(i / n));
          if (cross(A.cs[0]!) !== cross(B.cs[0]!) || cross(A.cs[1]!) !== cross(B.cs[1]!)) continue;
          const elims: { cell: number; digit: number }[] = [];
          for (const c of [cross(A.cs[0]!), cross(A.cs[1]!)]) {
            const cu = units.findIndex((x) => x.kind === (kind === 'row' ? 'col' : 'row') && x.index === c);
            for (const i of units[cu]!.cells) {
              if (A.cs.includes(i) || B.cs.includes(i)) continue;
              if (!vals[i] && cand[i]! & bit(d)) elims.push({ cell: i, digit: d });
            }
          }
          if (elims.length) return { tech: 'xwing', elims, unit: A.ui, unit2: B.ui, digits: [d], cells: [...A.cs, ...B.cs] };
        }
      }
    }
  }
  return null;
}

export interface HumanResult {
  solved: boolean;
  steps: Step[];
  tier: number; // 使った技の最高段（0 = 空き無し）
  effort: number; // 手数の重み付き合計
  placements: number;
  /** 使った技の種類数。 */
  kinds: number;
  /** いちばん高い段の技がはじめて要る時点で、盤に残っている候補（メモ）の数。 */
  residual: number;
  /** 裸の単独候補だけで解けるときの「気づきの段」（1〜5）。それ以外は 0。 */
  insight: number;
}

/** 与えた盤を人間風ソルバーで最後まで解く。 */
export function solveHuman(s: Shape, vals: readonly number[], maxTier = 6): HumanResult {
  const st = stateFrom(s, vals);
  const steps: Step[] = [];
  let tier = 0;
  let effort = 0;
  let placements = 0;
  const resAt: number[] = [];
  const used = new Set<Tech>();
  for (let guard = 0; guard < 2000; guard++) {
    if (st.vals.every((v) => v)) break;
    const step = nextStep(st, maxTier);
    if (!step) break;
    const tr = TIER[step.tech];
    if (resAt[tr] === undefined) resAt[tr] = st.cand.reduce((a, m) => a + popcount(m), 0);
    used.add(step.tech);
    applyStep(st, step);
    steps.push(step);
    tier = Math.max(tier, TIER[step.tech]);
    effort += WEIGHT[step.tech];
    if (step.place) placements++;
  }
  const solved = st.vals.every((v) => v);
  return {
    solved,
    steps,
    tier,
    effort,
    placements,
    kinds: used.size,
    residual: resAt[tier] ?? 0,
    insight: solved && tier === 1 ? insightOf(s, vals) : 0,
  };
}

/**
 * 難度の目安 1 つ。必要な最高の技の段が支配し、同じ段のなかは細かい順に
 *   手数の重み（effort）・使う技の種類数（8 点ずつ）・最高の技が要る時点の残り候補数（5 個で 1 点）・気づきの段（30 点ずつ、裸の単独候補だけの盤）。
 */
export const difficulty = (r: HumanResult): number => r.tier * 1000 + r.effort + 8 * r.kinds + Math.round(r.residual / 5) + 30 * r.insight;
