// 全面の再検証（npm test）:
//   ・形: 8 ワールド × 5 面 = 40 面。大きさは 4・6・9。ID・文字数・手がかりが解と食い違わない。
//   ・解が正しい（行・列・ブロックに重なり無し）。
//   ・唯一解: 方式 A（ビット + 最小候補優先の DFS）と方式 B（厳密被覆 Algorithm X）が、どちらも「1」と数える。
//   ・数え方の照合: 小さな盤のでたらめ 400 個で、A・B・素朴な総当たり C が一致する。
//   ・論理だけで解ける: 人間風ソルバー（推測なし）が最後まで解き、答えが記録した解と一致する。
//   ・人間風ソルバーの健全性: でたらめな盤 600 個で、置く手も消す手も本当の答えを壊さない。
//   ・再現: シード（通し番号 + 試行番号）から同じ盤・同じ指標が出る。
//   ・難度: 面の順に単調（全 40 面で strictly 上がる／ワールドの平均も上がる／必要な最高の技の段は下がらない）。
//   ・ヒント: ヒントだけで最後まで完走できる。まちがえた盤ではまず「まちがい」を示す。置く手は必ず本当の答え。
import data from '../src/levels.json' with { type: 'json' };
import { findHint } from '../src/hint.ts';
import { countClues, parseGrid, shapeOf, isSolved, hasConflict } from '../src/logic.ts';
import { applyStep, difficulty, nextStep, solveHuman, stateFrom } from '../src/solve.ts';
import { candidate, mulberry32, PER_WORLD, WORLDS } from './gen-levels.ts';
import { bruteCount, countA, randomSolution } from './solver.ts';
import { countB } from './solver-b.ts';

let fails = 0;
const ok = (cond: boolean, msg: string): void => {
  if (!cond) {
    fails++;
    if (fails <= 40) console.error(`× ${msg}`);
  }
};

const all = data.flatMap((w, wi) => w.levels.map((l, k) => ({ ...l, wi, k, i: wi * PER_WORLD + k })));

// ---- 形 ----
ok(data.length === 8, `ワールドが 8 つでない: ${data.length}`);
ok(all.length === 40, `面が 40 でない: ${all.length}`);
data.forEach((w, wi) => {
  ok(w.levels.length === PER_WORLD, `W${wi + 1} の面数 ${w.levels.length}`);
  ok(w.n === WORLDS[wi]!.n, `W${wi + 1} の大きさ`);
});
ok(all.every((l) => [4, 6, 9].includes(l.n)), '大きさが 4・6・9 でない');
ok(new Set(all.map((l) => l.p)).size === all.length, '盤が重複している');
ok(new Set(all.map((l) => l.id)).size === all.length, 'ID が重複している');

// ---- 面ごと ----
const t0 = Date.now();
let tA = 0;
let tB = 0;
const diffs: number[] = [];
for (const l of all) {
  const sh = shapeOf(l.n);
  const p = parseGrid(l.p);
  const s = parseGrid(l.s);
  const tag = `面 ${l.id}`;
  const N = l.n * l.n;
  ok(l.id === `${l.wi + 1}-${l.k + 1}`, `${tag}: ID が並びと合わない`);
  ok(p.length === N && s.length === N, `${tag}: 長さ`);
  ok(p.every((v, i) => v === 0 || v === s[i]), `${tag}: 手がかりが解と食い違う`);
  ok(isSolved(sh, s), `${tag}: 解が正しくない`);
  ok(!hasConflict(sh, p), `${tag}: 手がかりが重なっている`);
  ok(countClues(p) === l.clues, `${tag}: 手がかり数の記録`);
  ok(p.every((v, i) => (v === 0) === (p[N - 1 - i] === 0)), `${tag}: 180° 対称でない`);
  const a0 = performance.now();
  const ca = countA(sh, p, 2);
  const b0 = performance.now();
  const cb = countB(sh, p, 2);
  const b1 = performance.now();
  tA += b0 - a0;
  tB += b1 - b0;
  ok(ca === 1, `${tag}: 方式 A の解の数が ${ca}`);
  ok(cb === 1, `${tag}: 方式 B の解の数が ${cb}`);
  // 論理だけで解ける
  const h = solveHuman(sh, p, 6);
  ok(h.solved, `${tag}: 論理だけでは解けない`);
  const st = stateFrom(sh, p);
  for (const step of h.steps) applyStep(st, step);
  ok(st.vals.every((v, i) => v === s[i]), `${tag}: 人間風の答えが記録した解と違う`);
  ok(
    h.tier === l.tier && h.effort === l.effort && h.kinds === l.kinds && h.residual === l.residual && h.insight === l.insight,
    `${tag}: 指標の記録が今のソルバーと違う（段 ${h.tier}/${l.tier}、手数 ${h.effort}/${l.effort}、技 ${h.kinds}/${l.kinds}、残り候補 ${h.residual}/${l.residual}、気づき ${h.insight}/${l.insight}）`,
  );
  diffs.push(difficulty(h));
  // 再現
  const slot = WORLDS[l.wi]!.slots[l.k]!;
  const re = candidate(slot, l.seed);
  ok(!!re && re.p.join('') === l.p && re.s.join('') === l.s, `${tag}: シードから同じ盤が再現できない`);
  ok(re?.tier === l.tier && re?.effort === l.effort && re?.kinds === l.kinds && re?.residual === l.residual && re?.insight === l.insight, `${tag}: 再現した指標が違う`);
}

// ---- 難度の単調性 ----
for (let i = 1; i < all.length; i++) {
  const a = all[i - 1]!;
  const b = all[i]!;
  ok(diffs[i]! > diffs[i - 1]!, `難度が上がっていない: ${a.id}(${diffs[i - 1]}) → ${b.id}(${diffs[i]})`);
}
const worldAvg = data.map((_, wi) => {
  const ds = diffs.slice(wi * PER_WORLD, (wi + 1) * PER_WORLD);
  return ds.reduce((x, y) => x + y, 0) / ds.length;
});
const worldTier = data.map((w) => Math.max(...w.levels.map((l) => l.tier)));
for (let wi = 1; wi < data.length; wi++) {
  ok(worldAvg[wi]! > worldAvg[wi - 1]!, `ワールドの平均難度が上がっていない: W${wi} → W${wi + 1}`);
  ok(worldTier[wi]! >= worldTier[wi - 1]!, `ワールドの最高の技の段が下がった: W${wi} → W${wi + 1}`);
}
// 9×9 の手がかり数: 24〜36
for (const l of all.filter((x) => x.n === 9)) ok(l.clues >= 24 && l.clues <= 36, `面 ${l.id}: 9×9 の手がかり ${l.clues} が 24〜36 の外`);
// 4×4 は導入: 必要な技はずっと「裸の単独候補」だけ。面ごとの気づき（行 → ブロック → 列 → 二つ → 三つ）が 1,2,3,4,5 の順。
data[0]!.levels.forEach((l, k) => {
  ok(l.tier === 1 && l.insight === k + 1, `面 ${l.id}: 4×4 の気づきの段が ${l.insight}（${k + 1} のはず）`);
});
// 後半に、トリプル（段 5）・X ウィング（段 6）が要る面が 3 面以上
ok(all.filter((l) => l.tier >= 5).length >= 3, `段 5 以上の面が 3 面に満たない: ${all.filter((l) => l.tier >= 5).length}`);

// ---- 数え方の照合（A・B・C）----
const rnd = mulberry32(20261129);
const shuffle = <T,>(a: T[]): T[] => {
  for (let k = a.length - 1; k > 0; k--) {
    const j = Math.floor(rnd() * (k + 1));
    [a[k], a[j]] = [a[j]!, a[k]!];
  }
  return a;
};
let mism = 0;
let zero = 0;
let one = 0;
let many = 0;
for (let t = 0; t < 400; t++) {
  const sh = shapeOf(t % 2 ? 4 : 6);
  const sol = randomSolution(sh, rnd);
  // 6×6 は総当たり C が重くなるので、手がかりを多めに残す
  const keep = sh.n === 4 ? 2 + Math.floor(rnd() * 8) : 14 + Math.floor(rnd() * 10);
  const g = sol.map(() => 0);
  const idx = shuffle(sol.map((_, i) => i));
  for (const i of idx.slice(0, keep)) g[i] = sol[i]!;
  // 3 割は 1 マスを別の種類に変えて、矛盾した盤・解の数が変わる盤も作る
  if (rnd() < 0.3) g[idx[0]!] = 1 + Math.floor(rnd() * sh.n);
  const a = countA(sh, g, 5000);
  const b = countB(sh, g, 5000);
  const c = bruteCount(sh, g, 5000);
  if (a !== b || b !== c) {
    mism++;
    ok(false, `数え方が食い違う: n=${sh.n} A=${a} B=${b} C=${c} ${g.join('')}`);
  }
  if (a === 0) zero++;
  else if (a === 1) one++;
  else many++;
}
ok(one >= 20 && many >= 20 && zero >= 5, `照合の盤が偏っている（0 個 ${zero} / 1 個 ${one} / 複数 ${many}）`);

// ---- 人間風ソルバーの健全性（誤った推論をしない）----
let soundBoards = 0;
const techSeen: Record<string, number> = {};
for (let t = 0; t < 600; t++) {
  const sh = shapeOf([4, 6, 9][t % 3]!);
  const sol = randomSolution(sh, rnd);
  const g = sol.slice();
  const floor = sh.n === 4 ? 4 : sh.n === 6 ? 10 : 22; // 論理で解けるとは限らない、きびしい盤も混ぜる
  let clues = g.length;
  for (const i of shuffle(sol.map((_, k) => k))) {
    if (clues <= floor) break;
    const keepV = g[i]!;
    g[i] = 0;
    if (countA(sh, g, 2) === 1) clues--;
    else g[i] = keepV;
  }
  const st = stateFrom(sh, g);
  let guard = 0;
  while (guard++ < 500) {
    const step = nextStep(st);
    if (!step) break;
    techSeen[step.tech] = (techSeen[step.tech] ?? 0) + 1;
    if (step.place) ok(step.place.digit === sol[step.place.cell], `誤った置き方（${step.tech}）`);
    for (const e of step.elims) ok(sol[e.cell] !== e.digit, `答えを消す推論（${step.tech}）`);
    applyStep(st, step);
  }
  soundBoards++;
}

// ---- ヒントだけで完走 ----
let hintMoves = 0;
for (const l of all) {
  const sh = shapeOf(l.n);
  const sol = parseGrid(l.s);
  const v = parseGrid(l.p);
  let guard = 0;
  while (v.some((x) => !x) && guard++ < 100) {
    const h = findHint(sh, v, sol);
    ok(!!h && h.kind === 'place' && h.digit === sol[h.cell]! && v[h.cell] === 0, `面 ${l.id}: ヒントが不正`);
    if (!h) break;
    ok(h.name.length > 0 && h.reason.length > 0, `面 ${l.id}: ヒントの文が空`);
    v[h.cell] = h.digit;
    hintMoves++;
  }
  ok(v.every((x, i) => x === sol[i]), `面 ${l.id}: ヒントだけで完走できない`);
  // まちがえた盤: まず「まちがい」
  const q = parseGrid(l.p);
  const empties = q.map((x, i) => (x ? -1 : i)).filter((i) => i >= 0);
  const cell = empties[0]!;
  q[cell] = (sol[cell]! % l.n) + 1;
  const hw = findHint(sh, q, sol);
  ok(!!hw && hw.kind === 'wrong' && hw.cell === cell, `面 ${l.id}: まちがいを示さない`);
  // 途中までうまった盤からのヒントも、本当の答え
  const mid = parseGrid(l.p);
  empties.slice(0, Math.floor(empties.length / 2)).forEach((i) => (mid[i] = sol[i]!));
  const hm = findHint(sh, mid, sol);
  ok(!hm || (hm.kind === 'place' && hm.digit === sol[hm.cell]), `面 ${l.id}: 途中からのヒントが不正`);
}

// ---- 報告 ----
const byWorld = data.map((w, wi) => {
  const ls = w.levels;
  const cl = ls.map((l) => l.clues);
  return `W${wi + 1} ${w.n}×${w.n} 手がかり ${Math.max(...cl)}→${Math.min(...cl)} 段 ${Math.min(...ls.map((l) => l.tier))}-${Math.max(...ls.map((l) => l.tier))} 難度 ${diffs[wi * PER_WORLD]}→${diffs[wi * PER_WORLD + PER_WORLD - 1]}`;
});
console.log(byWorld.join('\n'));
console.log(
  `面 ${all.length}（4×4 ${all.filter((l) => l.n === 4).length} / 6×6 ${all.filter((l) => l.n === 6).length} / 9×9 ${all.filter((l) => l.n === 9).length}）` +
    ` | 唯一解 A=B=1: ${all.length}/${all.length} 面（A ${tA.toFixed(0)}ms・B ${tB.toFixed(0)}ms）` +
    ` | 照合 400 盤 A=B=C（0 個 ${zero}・1 個 ${one}・複数 ${many}・食い違い ${mism}）` +
    ` | 健全性 ${soundBoards} 盤 技 ${JSON.stringify(techSeen)}` +
    ` | ヒント完走 ${hintMoves} 手 | 技の段の分布 ${[1, 2, 3, 4, 5, 6].map((t) => `${t}:${all.filter((l) => l.tier === t).length}`).join(' ')}` +
    ` | ${((Date.now() - t0) / 1000).toFixed(1)} 秒`,
);
if (fails) {
  console.error(`\n失敗 ${fails} 件`);
  process.exit(1);
}
console.log('すべて合格');
