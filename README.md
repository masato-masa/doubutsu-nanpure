# どうぶつナンプレ

数字のかわりに、かわいいどうぶつで遊ぶナンプレ（数独）。標準ルールだけ。

- 4×4（4 種）・6×6（6 種、2×3 ブロック）・9×9（9 種、3×3 ブロック）の全 40 面。8 ワールド × 5 面。
- 答えはひとつだけ。論理だけで解ける（推測は要らない）。難度は「必要な最高の技」と「手数」で測り、全 40 面で単調に上がる。
- ヒントは論理で決まる 1 マスと、その技の名前・理由を 1 行で見せる。まちがいは「まちがい」ボタンかヒントのときだけ見せる。
- メモ（えんぴつ）・無制限のもどす・同じどうぶつのハイライト・行列ブロック完成の演出・WebAudio の効果音・振動。
- どうぶつの絵はコード製の SVG（画像ファイルなし）。

公開: https://masato-masa.github.io/doubutsu-nanpure/

## コマンド

| | |
|---|---|
| `npm run dev` | 開発サーバー（5371） |
| `npm test` | 全面の監査（唯一解の二重確認・論理で解ける・再現・ヒント完走・難度の単調性） |
| `npm run levels` | 面を作り直して `src/levels.json` に書く（シードから決定的） |
| `npm run deploy` | ビルドして `gh-pages` ブランチへ公開 |

音を出さずに確かめるときは URL に `?mute` を付ける。

## 構成

- `src/logic.ts` 盤の形・行列ブロック。`src/solve.ts` 人間風ソルバー（単独候補 → 隠れた単独 → ポインティング → ペア → トリプル → X ウィング）。`src/hint.ts` ヒント。
- `scripts/solver.ts`（方式 A: ビット + DFS）・`scripts/solver-b.ts`（方式 B: Algorithm X）・`scripts/gen-levels.ts`（生成）・`scripts/audit.ts`（監査）。
- 共通 UI（`src/styles/shared/`・`src/ui/shared/`）は `shared-ui/sync.mjs` が配る生成物。直接編集しない。
