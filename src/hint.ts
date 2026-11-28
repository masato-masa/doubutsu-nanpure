// ヒント。いまの盤から人間風ソルバーを回して、「論理で必ず決まる 1 マス」と、その技の名前・理由を 1 行で返す。
// まちがった置き方があれば、まずそれを知らせる（まちがいは、ヒントを使ったときにだけ見せる）。
import { animalOf } from './animals.ts';
import { topology, type Shape } from './logic.ts';
import { applyStep, nextStep, stateFrom, TIER, type Step, type Tech } from './solve.ts';

export interface Hint {
  kind: 'wrong' | 'place';
  cell: number;
  digit: number;
  /** 技の名前（まちがい・手詰まりのときは空）。 */
  name: string;
  /** 理由の 1 行（技の名前は含まない）。 */
  reason: string;
  /** 光らせるマス（主役の行・列・ブロックと、関わるマス）。 */
  focus: number[];
  /** まちがっているマス（kind が wrong のとき）。 */
  wrong: number[];
  tech?: Tech;
}

const TECH_NAME: Record<Tech, string> = {
  naked: 'ひとつだけ',
  hidden: 'ここにしか おけない',
  pointing: 'ポインティング',
  claiming: 'ぎゃくポインティング',
  nakedPair: 'ペア',
  hiddenPair: 'かくれペア',
  nakedTriple: 'トリプル',
  xwing: 'Xウィング',
};

const UNIT_NAME = { row: '行', col: '列', block: 'ブロック' } as const;

const names = (ds: number[]): string => ds.map((d) => animalOf(d).name).join(' と ');

export function describe(s: Shape, step: Step, finalCell: number, finalDigit: number): { name: string; reason: string } {
  const { units } = topology(s);
  const u = units[step.unit]!;
  const a = names(step.digits);
  const unit = `この ${UNIT_NAME[u.kind]}`;
  const then = `ここは ${animalOf(finalDigit).name}`;
  void finalCell;
  let reason: string;
  switch (step.tech) {
    case 'naked': {
      // 気づきを教える: どの組を見れば決まるか（1 つだけなら「その行（列・ブロック）の のこり」）
      const via = step.via ?? [];
      reason =
        via.length === 1
          ? `この ${UNIT_NAME[via[0]!]}の のこりは ${a} だけ`
          : via.length === 2
            ? `${via.map((k) => UNIT_NAME[k]).join(' と ')} を あわせると ここは ${a} だけ`
            : `行・列・ブロックを あわせると ここは ${a} だけ`;
      break;
    }
    case 'hidden':
      reason = `${unit}で ${a} が おけるのは ここだけ`;
      break;
    case 'pointing': {
      const line = UNIT_NAME[units[step.unit2!]!.kind];
      reason = `ブロックの ${a} は 同じ ${line} に ならぶ。${line} の ほかから きえて ${then}`;
      break;
    }
    case 'claiming':
      reason = `${unit}の ${a} は 1 ブロックに かたまる。ブロックの ほかから きえて ${then}`;
      break;
    case 'nakedPair':
      reason = `${unit}の ${a} は この 2 マスで うまる。ほかから きえて ${then}`;
      break;
    case 'hiddenPair':
      reason = `${unit}で ${a} は この 2 マスだけ。ほかの こうほが きえて ${then}`;
      break;
    case 'nakedTriple':
      reason = `${unit}の ${a} は この 3 マスで うまる。ほかから きえて ${then}`;
      break;
    case 'xwing': {
      const l2 = units[step.unit2!]!;
      reason = `${a} は ${UNIT_NAME[u.kind]} ${u.index + 1}・${l2.index + 1} で 同じ 2 ${u.kind === 'row' ? '列' : '行'} に しぼられる。ほかから きえて ${then}`;
      break;
    }
  }
  return { name: TECH_NAME[step.tech], reason };
}

/** いまの盤（vals）から出すヒント。sol は答え（まちがい判定と、最後の砦に使う）。 */
export function findHint(s: Shape, vals: readonly number[], sol: readonly number[]): Hint | null {
  const N = s.n * s.n;
  const wrong: number[] = [];
  for (let i = 0; i < N; i++) if (vals[i] && vals[i] !== sol[i]) wrong.push(i);
  if (wrong.length) {
    return {
      kind: 'wrong',
      cell: wrong[0]!,
      digit: sol[wrong[0]!]!,
      name: 'まちがい',
      reason: `${wrong.length} マス まちがっているよ。あかい マスを なおしてから つづけよう`,
      focus: wrong,
      wrong,
    };
  }
  const st = stateFrom(s, vals);
  const chain: Step[] = [];
  for (let guard = 0; guard < 400; guard++) {
    const step = nextStep(st);
    if (!step) break;
    if (step.place) {
      const { cell, digit } = step.place;
      // 連鎖のうち最も高い段の技を「理由」にする（直前の消去が決め手）
      const key = chain.reduce<Step>((best, c) => (TIER[c.tech] >= TIER[best.tech] ? c : best), step);
      const { units } = topology(s);
      const focus = new Set<number>([cell, ...key.cells, ...units[key.unit]!.cells]);
      if (key.unit2 !== undefined && key !== step) for (const i of units[key.unit2]!.cells) focus.add(i);
      const d = describe(s, key, cell, digit);
      return { kind: 'place', cell, digit, name: d.name, reason: d.reason, focus: [...focus], wrong: [], tech: key.tech };
    }
    applyStep(st, step);
    chain.push(step);
  }
  // 論理が続かないとき（普通は起きない）: 候補がいちばん少ない空きマスの答えを教える
  let best = -1;
  for (let i = 0; i < N; i++) if (!vals[i] && (best < 0 || st.cand[i]! < st.cand[best]!)) best = i;
  if (best < 0) return null;
  return {
    kind: 'place',
    cell: best,
    digit: sol[best]!,
    name: '',
    reason: `ここは ${animalOf(sol[best]!).name}`,
    focus: [best],
    wrong: [],
  };
}
