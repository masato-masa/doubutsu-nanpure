// 解の個数を数える方式 B: 厳密被覆（Knuth の Algorithm X）に直して数える。方式 A とは考え方が別。
//   制約（列）: 各マスに 1 つ／各行に各種類 1 つ／各列に各種類 1 つ／各ブロックに各種類 1 つ
//   選択（行）: （マス, 種類）の組。与えられた手がかりは先に選んでおく。
import { blockOf, type Shape } from '../src/logic.ts';

export function countB(s: Shape, grid: readonly number[], limit = 2): number {
  const n = s.n;
  const N = n * n;
  // 制約の番号: cell = i, row = N + r*n + d-1, col = 2N + c*n + d-1, blk = 3N + b*n + d-1
  const nCons = 4 * N;
  const rowsOf = (i: number, d: number): number[] => {
    const r = Math.floor(i / n);
    const c = i % n;
    return [i, N + r * n + (d - 1), 2 * N + c * n + (d - 1), 3 * N + blockOf(s, i) * n + (d - 1)];
  };
  // 制約 → それを満たす選択の集合
  const byCons: Set<number>[] = Array.from({ length: nCons }, () => new Set());
  const choiceCons: number[][] = [];
  const choiceId = (i: number, d: number): number => i * n + (d - 1);
  for (let i = 0; i < N; i++) {
    for (let d = 1; d <= n; d++) {
      const cs = rowsOf(i, d);
      choiceCons[choiceId(i, d)] = cs;
      for (const c of cs) byCons[c]!.add(choiceId(i, d));
    }
  }
  const alive = new Set<number>(Array.from({ length: nCons }, (_, k) => k)); // 未充足の制約
  const removed: number[][] = []; // 選んだときに消した選択の履歴
  const dead = new Uint8Array(N * n);

  const choose = (ch: number): number[] => {
    // ch を選ぶ: ch が満たす制約を満たし済みにし、その制約を持つ他の選択を無効にする
    const killed: number[] = [];
    for (const c of choiceCons[ch]!) {
      alive.delete(c);
      for (const o of byCons[c]!) {
        if (o !== ch && !dead[o]) {
          dead[o] = 1;
          killed.push(o);
        }
      }
    }
    return killed;
  };
  const unchoose = (ch: number, killed: number[]): void => {
    for (const o of killed) dead[o] = 0;
    for (const c of choiceCons[ch]!) alive.add(c);
  };

  // 手がかりを先に選ぶ
  const initial: [number, number[]][] = [];
  for (let i = 0; i < N; i++) {
    if (!grid[i]) continue;
    const ch = choiceId(i, grid[i]!);
    if (dead[ch]) {
      for (const [c, k] of initial.reverse()) unchoose(c, k);
      return 0;
    }
    initial.push([ch, choose(ch)]);
  }
  void removed;

  let count = 0;
  const rec = (): void => {
    if (count >= limit) return;
    if (alive.size === 0) {
      count++;
      return;
    }
    // 生きている選択が最も少ない制約を選ぶ
    let bestC = -1;
    let bestN = 1e9;
    let bestList: number[] = [];
    for (const c of alive) {
      const list: number[] = [];
      for (const o of byCons[c]!) if (!dead[o]) list.push(o);
      if (list.length < bestN) {
        bestN = list.length;
        bestC = c;
        bestList = list;
        if (bestN === 0) return;
        if (bestN === 1) break;
      }
    }
    void bestC;
    for (const ch of bestList) {
      const killed = choose(ch);
      rec();
      unchoose(ch, killed);
      if (count >= limit) return;
    }
  };
  rec();
  return count;
}
