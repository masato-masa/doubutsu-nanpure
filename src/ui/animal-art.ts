// どうぶつの絵（コード製の SVG。viewBox 0 0 100 100）。画像ファイルを持たない。
// 色相が大きく違うだけでなく、耳・目・鼻の形でも見分けられるように描き分けてある
// （ねこ=とがった耳とひげ／かえる=飛び出した目／ぶた=大きな鼻／ぺんぎん=くちばし／くま=丸い耳／
//   うさぎ=長い耳／きつね=とがった顔とほお／ぱんだ=黒い耳と目のまわり／いぬ=たれ耳）。
import { ANIMALS } from '../animals.ts';

const INK = '#5a4032';
const st = (w = 3): string => `stroke="${INK}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"`;

const eye = (x: number, y: number, r = 4.4): string =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="#2d211b"/><circle cx="${x + r * 0.35}" cy="${y - r * 0.4}" r="${(r * 0.38).toFixed(1)}" fill="#fff"/>`;
const cheek = (x: number, y: number): string => `<ellipse cx="${x}" cy="${y}" rx="6" ry="4" fill="#ff8aa0" opacity=".42"/>`;

const BODY: Record<string, string> = {
  neko:
    `<path d="M17 42 L22 10 L47 28 Z" fill="#fbcd52" ${st()}/><path d="M83 42 L78 10 L53 28 Z" fill="#fbcd52" ${st()}/>` +
    `<path d="M25 34 L27 20 L38 28 Z" fill="#f59ab0"/><path d="M75 34 L73 20 L62 28 Z" fill="#f59ab0"/>` +
    `<ellipse cx="50" cy="57" rx="38" ry="33" fill="#fbcd52" ${st()}/>` +
    `<path d="M50 27 v9 M40 29 l3 8 M60 29 l-3 8" stroke="#d39a1e" stroke-width="3.2" stroke-linecap="round" fill="none"/>` +
    eye(35, 54) + eye(65, 54) + cheek(24, 66) + cheek(76, 66) +
    `<path d="M45.5 62 h9 l-4.5 5 Z" fill="#e8607a" ${st(1.8)}/>` +
    `<path d="M50 67 q-4 6 -9 3 M50 67 q4 6 9 3" fill="none" ${st(2.4)}/>` +
    `<path d="M10 56 L26 60 M10 66 L26 65 M90 56 L74 60 M90 66 L74 65" stroke="${INK}" stroke-width="2" stroke-linecap="round"/>`,
  kaeru:
    `<ellipse cx="50" cy="62" rx="40" ry="30" fill="#62bb6a" ${st()}/>` +
    `<circle cx="30" cy="34" r="15" fill="#62bb6a" ${st()}/><circle cx="70" cy="34" r="15" fill="#62bb6a" ${st()}/>` +
    `<circle cx="30" cy="34" r="9.5" fill="#fff" stroke="${INK}" stroke-width="2"/><circle cx="70" cy="34" r="9.5" fill="#fff" stroke="${INK}" stroke-width="2"/>` +
    `<circle cx="31.5" cy="35" r="5.2" fill="#2d211b"/><circle cx="71.5" cy="35" r="5.2" fill="#2d211b"/>` +
    `<circle cx="33" cy="33" r="1.7" fill="#fff"/><circle cx="73" cy="33" r="1.7" fill="#fff"/>` +
    `<circle cx="45" cy="55" r="1.8" fill="${INK}"/><circle cx="55" cy="55" r="1.8" fill="${INK}"/>` +
    `<path d="M24 66 Q50 86 76 66" fill="none" ${st()}/>` + cheek(22, 70) + cheek(78, 70) +
    `<path d="M40 76 Q50 82 60 76" fill="#e8607a" opacity=".0"/>`,
  buta:
    `<path d="M14 42 Q6 16 26 12 Q40 12 46 26 Z" fill="#f07f9f" ${st()}/><path d="M86 42 Q94 16 74 12 Q60 12 54 26 Z" fill="#f07f9f" ${st()}/>` +
    `<circle cx="50" cy="57" r="37" fill="#f59db5" ${st()}/>` +
    eye(33, 48) + eye(67, 48) + cheek(22, 60) + cheek(78, 60) +
    `<ellipse cx="50" cy="66" rx="18" ry="13.5" fill="#fbc3d2" ${st()}/>` +
    `<ellipse cx="43" cy="66" rx="2.8" ry="4.4" fill="#a8465f"/><ellipse cx="57" cy="66" rx="2.8" ry="4.4" fill="#a8465f"/>`,
  pengin:
    `<path d="M10 52 Q4 66 12 78 Q20 72 20 58 Z" fill="#4a79c4" ${st()}/><path d="M90 52 Q96 66 88 78 Q80 72 80 58 Z" fill="#4a79c4" ${st()}/>` +
    `<ellipse cx="50" cy="52" rx="38" ry="40" fill="#4a79c4" ${st()}/>` +
    `<path d="M50 40 C44 28 20 32 21 56 C22 76 40 86 50 86 C60 86 78 76 79 56 C80 32 56 28 50 40 Z" fill="#fff"/>` +
    eye(37, 54) + eye(63, 54) + cheek(27, 64) + cheek(73, 64) +
    `<path d="M41 62 Q50 58 59 62 Q56 76 50 77 Q44 76 41 62 Z" fill="#f59a23" ${st(2.4)}/>`,
  kuma:
    `<circle cx="22" cy="27" r="14" fill="#97623f" ${st()}/><circle cx="78" cy="27" r="14" fill="#97623f" ${st()}/>` +
    `<circle cx="22" cy="27" r="7" fill="#d9a77f"/><circle cx="78" cy="27" r="7" fill="#d9a77f"/>` +
    `<circle cx="50" cy="57" r="37" fill="#97623f" ${st()}/>` +
    eye(35, 50) + eye(65, 50) +
    `<ellipse cx="50" cy="68" rx="17" ry="13" fill="#e8c9a8" ${st()}/>` +
    `<ellipse cx="50" cy="62" rx="6.5" ry="4.8" fill="#2d211b"/>` +
    `<path d="M50 67 v4 M50 71 q-5 5 -10 1 M50 71 q5 5 10 1" fill="none" ${st(2.4)}/>`,
  usagi:
    `<ellipse cx="33" cy="27" rx="11" ry="22" fill="#b9a2ee" ${st()} transform="rotate(-9 33 27)"/>` +
    `<ellipse cx="67" cy="27" rx="11" ry="22" fill="#b9a2ee" ${st()} transform="rotate(9 67 27)"/>` +
    `<ellipse cx="33" cy="29" rx="5" ry="14" fill="#f7bfd6" transform="rotate(-9 33 29)"/>` +
    `<ellipse cx="67" cy="29" rx="5" ry="14" fill="#f7bfd6" transform="rotate(9 67 29)"/>` +
    `<circle cx="50" cy="66" r="31" fill="#b9a2ee" ${st()}/>` +
    eye(38, 62) + eye(62, 62) + cheek(27, 73) + cheek(73, 73) +
    `<ellipse cx="50" cy="70" rx="3.6" ry="2.6" fill="#e8607a"/>` +
    `<path d="M50 73 v3 M50 76 q-4 4 -8 1 M50 76 q4 4 8 1" fill="none" ${st(2.2)}/>`,
  kitsune:
    `<path d="M10 40 L16 6 L42 26 Q50 23 58 26 L84 6 L90 40 Q94 66 50 92 Q6 66 10 40 Z" fill="#ea5b36" ${st()}/>` +
    `<path d="M20 30 L21 15 L33 25 Z" fill="#5c2a1b"/><path d="M80 30 L79 15 L67 25 Z" fill="#5c2a1b"/>` +
    `<path d="M13 52 Q30 64 50 60 Q70 64 87 52 Q82 76 50 92 Q18 76 13 52 Z" fill="#fff6ea"/>` +
    `<path d="M10 40 L16 6 L42 26 Q50 23 58 26 L84 6 L90 40 Q94 66 50 92 Q6 66 10 40 Z" fill="none" ${st()}/>` +
    eye(34, 49, 4) + eye(66, 49, 4) +
    `<ellipse cx="50" cy="84" rx="5.4" ry="4" fill="#2d211b"/>` +
    `<path d="M50 88 q-5 4 -9 1 M50 88 q5 4 9 1" fill="none" stroke="${INK}" stroke-width="2" stroke-linecap="round"/>`,
  panda:
    `<circle cx="22" cy="26" r="14" fill="#3b322d" ${st()}/><circle cx="78" cy="26" r="14" fill="#3b322d" ${st()}/>` +
    `<circle cx="50" cy="57" r="37" fill="#ffffff" ${st()}/>` +
    `<ellipse cx="35" cy="53" rx="10" ry="13" fill="#3b322d" transform="rotate(24 35 53)"/>` +
    `<ellipse cx="65" cy="53" rx="10" ry="13" fill="#3b322d" transform="rotate(-24 65 53)"/>` +
    `<circle cx="35" cy="52" r="4" fill="#fff"/><circle cx="65" cy="52" r="4" fill="#fff"/>` +
    `<circle cx="35.6" cy="52.4" r="2.2" fill="#2d211b"/><circle cx="64.4" cy="52.4" r="2.2" fill="#2d211b"/>` +
    `<ellipse cx="50" cy="66" rx="6.5" ry="4.6" fill="#2d211b"/>` +
    `<path d="M50 70 v3 M50 73 q-5 5 -10 1 M50 73 q5 5 10 1" fill="none" ${st(2.4)}/>`,
  inu:
    `<path d="M24 30 Q4 36 7 66 Q10 80 26 70 Q36 54 33 32 Z" fill="#8a5a3c" ${st()}/>` +
    `<path d="M76 30 Q96 36 93 66 Q90 80 74 70 Q64 54 67 32 Z" fill="#8a5a3c" ${st()}/>` +
    `<ellipse cx="50" cy="57" rx="33" ry="34" fill="#d9a46a" ${st()}/>` +
    `<path d="M50 25 v10" stroke="#fff4e0" stroke-width="7" stroke-linecap="round"/>` +
    `<circle cx="64" cy="49" r="11" fill="#b27a4d"/>` +
    eye(37, 50) + eye(64, 50) +
    `<ellipse cx="50" cy="69" rx="17" ry="13" fill="#fff4e0" ${st()}/>` +
    `<ellipse cx="50" cy="62" rx="7.2" ry="5.2" fill="#2d211b"/>` +
    `<path d="M50 67 v5 M50 72 q-6 5 -11 1 M50 72 q6 5 11 1" fill="none" ${st(2.4)}/>` +
    `<path d="M45 76 Q50 88 55 76 Z" fill="#f2748f" ${st(2)}/>`,
};

export const animalBody = (id: string): string => BODY[id] ?? '';

/** 単体の SVG 文字列（アイコン生成などで使う）。 */
export const animalSvgString = (id: string, size = 100): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 100 100">${animalBody(id)}</svg>`;

/** 全どうぶつの <symbol> を 1 つの非表示 SVG にまとめる。盤・パレット・メモは <use> で参照する。 */
export const spriteHtml = (): string =>
  `<svg width="0" height="0" style="position:absolute" aria-hidden="true" focusable="false"><defs>` +
  ANIMALS.map((a) => `<symbol id="an-${a.id}" viewBox="0 0 100 100">${animalBody(a.id)}</symbol>`).join('') +
  `</defs></svg>`;

/** 数 d（1 から）のどうぶつの絵（<use> 参照）。 */
export const animalIcon = (d: number, cls = ''): string =>
  `<svg class="an ${cls}" viewBox="0 0 100 100" aria-hidden="true"><use href="#an-${ANIMALS[d - 1]!.id}"/></svg>`;
