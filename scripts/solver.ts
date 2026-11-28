// 解の個数を数える方式 A: ビット集合の候補 + 最小候補マス優先の深さ優先探索（limit に達したら打ち切る）。
// 乱数つきの「解盤面づくり」もここ（方式 A と同じ盤の扱いなので）。
import { popcount, topology, type Shape } from '../src/logic.ts';

export function countA(s: Shape, grid: readonly number[], limit = 2): number {
  const n = s.n;
  const N = n * n;
  const { peers } = topology(s);
  const g = grid.slice();
  const full = ((1 << (n + 1)) - 1) & ~1;
  const cand = (i: number): number => {
    let m = full;
    for (const j of peers[i]!) if (g[j]) m &= ~(1 << g[j]!);
    return m;
  };
  // 初期の矛盾（同じ組に同じ種類）
  for (let i = 0; i < N; i++) {
    if (!g[i]) continue;
    for (const j of peers[i]!) if (g[j] === g[i]) return 0;
  }
  let count = 0;
  const rec = (): void => {
    if (count >= limit) return;
    let best = -1;
    let bestM = 0;
    let bestC = 99;
    for (let i = 0; i < N; i++) {
      if (g[i]) continue;
      const m = cand(i);
      const c = popcount(m);
      if (c === 0) return;
      if (c < bestC) {
        bestC = c;
        best = i;
        bestM = m;
        if (c === 1) break;
      }
    }
    if (best < 0) {
      count++;
      return;
    }
    for (let d = 1; d <= n; d++) {
      if (!(bestM & (1 << d))) continue;
      g[best] = d;
      rec();
      g[best] = 0;
      if (count >= limit) return;
    }
  };
  rec();
  return count;
}

/** 乱数で埋めた完成盤を 1 つ作る（rng は 0〜1 を返す関数）。 */
export function randomSolution(s: Shape, rng: () => number): number[] {
  const n = s.n;
  const N = n * n;
  const { peers } = topology(s);
  const g = new Array<number>(N).fill(0);
  const full = ((1 << (n + 1)) - 1) & ~1;
  const rec = (): boolean => {
    let best = -1;
    let bestM = 0;
    let bestC = 99;
    for (let i = 0; i < N; i++) {
      if (g[i]) continue;
      let m = full;
      for (const j of peers[i]!) if (g[j]) m &= ~(1 << g[j]!);
      const c = popcount(m);
      if (c === 0) return false;
      if (c < bestC) {
        bestC = c;
        best = i;
        bestM = m;
      }
    }
    if (best < 0) return true;
    const ds: number[] = [];
    for (let d = 1; d <= n; d++) if (bestM & (1 << d)) ds.push(d);
    for (let k = ds.length - 1; k > 0; k--) {
      const j = Math.floor(rng() * (k + 1));
      [ds[k], ds[j]] = [ds[j]!, ds[k]!];
    }
    for (const d of ds) {
      g[best] = d;
      if (rec()) return true;
      g[best] = 0;
    }
    return false;
  };
  rec();
  return g;
}

/** 方式 C: 盤の並び順に、素朴に 1 マスずつ試す総当たり（小さい盤の照合用。ビットも MRV も使わない）。 */
export function bruteCount(s: Shape, grid: readonly number[], limit = 1e9): number {
  const n = s.n;
  const N = n * n;
  const bh = s.bh;
  const bw = s.bw;
  const g = grid.slice();
  const okAt = (i: number, d: number): boolean => {
    const r = Math.floor(i / n);
    const c = i % n;
    for (let k = 0; k < n; k++) {
      if (k !== c && g[r * n + k] === d) return false;
      if (k !== r && g[k * n + c] === d) return false;
    }
    const r0 = r - (r % bh);
    const c0 = c - (c % bw);
    for (let a = 0; a < bh; a++) for (let b = 0; b < bw; b++) {
      const j = (r0 + a) * n + c0 + b;
      if (j !== i && g[j] === d) return false;
    }
    return true;
  };
  for (let i = 0; i < N; i++) if (g[i] && !okAt(i, g[i]!)) return 0;
  let count = 0;
  const rec = (i: number): void => {
    if (count >= limit) return;
    while (i < N && g[i]) i++;
    if (i === N) {
      count++;
      return;
    }
    for (let d = 1; d <= n; d++) {
      if (!okAt(i, d)) continue;
      g[i] = d;
      rec(i + 1);
      g[i] = 0;
    }
  };
  rec(0);
  return count;
}
