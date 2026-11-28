import { defineConfig } from 'vite';

// GitHub Pages のプロジェクトページは /doubutsu-nanpure/ 配下。本番ビルドだけベースパスを付ける。
export default defineConfig(({ command }) => ({
  base: command === 'build' ? '/doubutsu-nanpure/' : '/',
}));
