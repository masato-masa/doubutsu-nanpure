// 面の生成。  npm run levels
//   解盤面（乱数）→ 180° 回転対称に穴をあける。穴を 1 組あけるたびに「唯一解のまま」かつ
//   「人間風ソルバーが cap 以下の技だけで最後まで解ける」を確かめ、だめなら戻す。
//   乱数のシードは (面の通し番号, 試行番号) から決める。同じ入力なら必ず同じ面になる。
//   スロットごとに、前の面より難度（技の段 × 1000 + 手数）が高い最初の候補を採る → 全 40 面が単調に上がる。
import { writeFileSync } from 'node:fs';
import { countClues, formatGrid, shapeOf } from '../src/logic.ts';
import { difficulty, solveHuman } from '../src/solve.ts';
import { countA, randomSolution } from './solver.ts';

export const mulberry32 = (seed: number): (() => number) => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

export const seedOf = (index: number, trial: number): number => (Math.imul(index + 1, 7919) + Math.imul(trial + 1, 104729) + 20261129) >>> 0;

export interface Slot {
  n: number;
  cap: number; // 使ってよい技の最高段（穴あけの途中でもこれを守る）
  min: number; // 必要な最高の技がこの段以上であること
  clue: number; // 手がかりの目標数（これ以下になるまで穴をあける）
  tol: number; // 目標より何個多くても受け入れるか
  ins?: number; // 裸の単独候補だけの盤で、要る「気づきの段」（1 行・2 ブロック・3 列・4 二つの組み合わせ・5 三つの組み合わせ）がこれと等しいこと
  trials?: number; // 試す候補の最大数（省くと 4000）。トリプル・X ウィングが要る盤は少ないので多めに取る
}

export interface WorldSpec {
  name: string;
  n: number;
  slots: Slot[];
}

const row = (n: number, cap: number | number[], min: number | number[], clues: number[], tol: number | number[] = 1, extra: Partial<Slot> = {}): Slot[] =>
  clues.map((clue, k) => ({
    n,
    cap: Array.isArray(cap) ? cap[k]! : cap,
    min: Array.isArray(min) ? min[k]! : min,
    clue,
    tol: Array.isArray(tol) ? tol[k]! : tol,
    ...extra,
  }));
const lessons = (ins: number[], clues: number[]): Slot[] => clues.map((clue, k) => ({ n: 4, cap: 1, min: 1, clue, tol: 0, ins: ins[k]! }));

export const WORLDS: WorldSpec[] = [
  // 4×4 は導入。必要な技はずっと「裸の単独候補」だけ。面ごとに違う気づきを順に教える: 行 → ブロック → 列 → 行と列 → 行・列・ブロックを合わせる。
  { name: 'はじめの もり', n: 4, slots: lessons([1, 2, 3, 4, 5], [12, 10, 8, 6, 4]) },
  { name: 'こもれびの はら', n: 6, slots: row(6, 2, 1, [20, 18, 16, 15, 14]) },
  { name: 'ほしぞらの はら', n: 6, slots: row(6, 3, 2, [14, 13, 12, 11, 10]) },
  { name: 'ふもとの やま', n: 9, slots: row(9, 2, 2, [36, 35, 34, 33, 32]) },
  { name: 'くもの やま', n: 9, slots: row(9, 3, 2, [31, 31, 30, 30, 29]) },
  { name: 'たにまの やま', n: 9, slots: row(9, 4, 3, [30, 29, 29, 28, 28]) },
  { name: 'かぜの やま', n: 9, slots: row(9, 4, [3, 4, 4, 4, 4], [28, 27, 26, 25, 25], 3) },
  // 手がかりは 24 まで許す。トリプル（段 5）・X ウィング（段 6）が要る盤は 0.1〜0.3% しかないので、試す数を多くして探す。
  { name: 'いただきの やま', n: 9, slots: row(9, 6, [4, 5, 5, 5, 6], [25, 26, 26, 26, 26], [1, 4, 4, 4, 4], { trials: 16000 }) },
];
export const PER_WORLD = 5;
/** 前の面より最低これだけ難しい（同じ段のなかで、手数が目に見えて増える）。 */
const gap = (n: number, d: number, prev: number): number => (Math.floor(d / 1000) === Math.floor(prev / 1000) ? (n === 4 ? 2 : n === 6 ? 3 : 6) : 0);

export interface Cand {
  p: number[];
  s: number[];
  tier: number;
  effort: number;
  kinds: number;
  residual: number;
  insight: number;
  steps: number;
  clues: number;
  diff: number;
}

/** 候補を 1 つ作る。条件を満たす盤が作れなければ null。 */
export function candidate(slot: Slot, seed: number): Cand | null {
  const sh = shapeOf(slot.n);
  const rng = mulberry32(seed);
  const sol = randomSolution(sh, rng);
  const N = sol.length;
  const p = sol.slice();
  const order = Array.from({ length: Math.ceil(N / 2) }, (_, i) => i);
  for (let k = order.length - 1; k > 0; k--) {
    const j = Math.floor(rng() * (k + 1));
    [order[k], order[j]] = [order[j]!, order[k]!];
  }
  let clues = N;
  for (const i of order) {
    if (clues <= slot.clue) break;
    const pair = i === N - 1 - i ? [i] : [i, N - 1 - i];
    if (clues - pair.length < slot.clue) continue;
    const saved = pair.map((c) => p[c]!);
    for (const c of pair) p[c] = 0;
    if (countA(sh, p, 2) === 1 && solveHuman(sh, p, slot.cap).solved) {
      clues -= pair.length;
    } else {
      pair.forEach((c, k) => (p[c] = saved[k]!));
    }
  }
  if (clues > slot.clue + slot.tol) return null;
  const r = solveHuman(sh, p, slot.cap);
  if (!r.solved || r.tier < slot.min) return null;
  if (slot.ins !== undefined && r.insight !== slot.ins) return null;
  return { p, s: sol, tier: r.tier, effort: r.effort, kinds: r.kinds, residual: r.residual, insight: r.insight, steps: r.steps.length, clues: countClues(p), diff: difficulty(r) };
}

export interface LevelRec {
  id: string;
  n: number;
  p: string;
  s: string;
  seed: number;
  trial: number;
  tier: number;
  effort: number;
  kinds: number;
  residual: number;
  insight: number;
  clues: number;
}

export function build(log = true): { name: string; n: number; levels: LevelRec[] }[] {
  const out: { name: string; n: number; levels: LevelRec[] }[] = [];
  let prev = 0;
  let index = 0;
  const seen = new Set<string>();
  for (let w = 0; w < WORLDS.length; w++) {
    const W = WORLDS[w]!;
    const levels: LevelRec[] = [];
    for (let k = 0; k < PER_WORLD; k++) {
      const slot = W.slots[k]!;
      let best: { c: Cand; trial: number } | null = null;
      // 前より難しい候補のうち、最も易しいものを採る（ゆるやかに上がるように）。条件に合う候補を 30 個集めるまで試す（最大 trials 回、既定 4000）。
      let matches = 0;
      for (let t = 0; t < (slot.trials ?? 4000) && matches < 30; t++) {
        const c = candidate(slot, seedOf(index, t));
        if (!c || c.diff < prev + gap(slot.n, c.diff, prev) || seen.has(formatGrid(c.p))) continue;
        matches++;
        if (!best || c.diff < best.c.diff) best = { c, trial: t };
      }
      if (!best) throw new Error(`面 ${w + 1}-${k + 1} が作れない（スロット ${JSON.stringify(slot)}、前の難度 ${prev}）`);
      prev = best.c.diff;
      seen.add(formatGrid(best.c.p));
      levels.push({
        id: `${w + 1}-${k + 1}`,
        n: slot.n,
        p: formatGrid(best.c.p),
        s: formatGrid(best.c.s),
        seed: seedOf(index, best.trial),
        trial: best.trial,
        tier: best.c.tier,
        effort: best.c.effort,
        kinds: best.c.kinds,
        residual: best.c.residual,
        insight: best.c.insight,
        clues: best.c.clues,
      });
      if (log) console.log(`${w + 1}-${k + 1}  n=${slot.n} 手がかり ${best.c.clues}  段 ${best.c.tier}  手数の重み ${best.c.effort}  技 ${best.c.kinds} 種  残り候補 ${best.c.residual}  気づき ${best.c.insight}  難度 ${best.c.diff}  (試行 ${best.trial})`);
      index++;
    }
    out.push({ name: W.name, n: W.n, levels });
  }
  return out;
}

if (process.argv[1] && process.argv[1].endsWith('gen-levels.ts')) {
  const t0 = Date.now();
  const data = build();
  writeFileSync(new URL('../src/levels.json', import.meta.url), JSON.stringify(data, null, 1) + '\n');
  console.log(`書き出しました (${((Date.now() - t0) / 1000).toFixed(1)} 秒)`);
}
