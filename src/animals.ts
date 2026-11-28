// どうぶつの一覧（数 → どうぶつ）。種類の数 n の盤では、先頭から n 種を使う。
// 先頭ほど見分けやすい組みあわせ（色相・耳・しっぽの形が大きく違う）にしてあるので、4×4 でも 6×6 でも区別がつく。
export interface Animal {
  id: string;
  name: string;
  /** 色（候補メモの縁や、画像が読み込めないときの代わり）。 */
  color: string;
}

export const ANIMALS: Animal[] = [
  { id: 'neko', name: 'ねこ', color: '#fbcd52' },
  { id: 'kaeru', name: 'かえる', color: '#62bb6a' },
  { id: 'buta', name: 'ぶた', color: '#f59db5' },
  { id: 'pengin', name: 'ぺんぎん', color: '#4a79c4' },
  { id: 'kuma', name: 'くま', color: '#97623f' },
  { id: 'usagi', name: 'うさぎ', color: '#b9a2ee' },
  { id: 'kitsune', name: 'きつね', color: '#ea5b36' },
  { id: 'panda', name: 'ぱんだ', color: '#444444' },
  { id: 'inu', name: 'いぬ', color: '#d9a46a' },
];

/** 数 d（1 から）に対応するどうぶつ。 */
export const animalOf = (d: number): Animal => ANIMALS[d - 1]!;
