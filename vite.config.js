import { defineConfig } from 'vite'; import { viteSingleFile } from 'vite-plugin-singlefile';
// 樣式裡的 vw、vh 與瀏海留白改用變數，手機直拿、畫面自動轉橫時才換算得到（見 src/screen.js）
export const units = { name: 'screen-units', enforce: 'pre', transform: (css, id) => (/\.css$/.test(id.split('?')[0]) ? { code: css.replace(/(?<![\w#.])(-?(?:\d+\.?\d*|\.\d+))(d?vh|vw)\b/g, 'calc($1*var(--$2))').replace(/env\(safe-area-inset-(\w+)\)/g, 'var(--sa-$1)'), map: null } : undefined) };
export default defineConfig({ plugins: [units, viteSingleFile()], build: { target: 'es2022', outDir: 'dist', assetsInlineLimit: 1e8, chunkSizeWarningLimit: 9000 }, server: { watch: { ignored: ['**/scratch/**', '**/data/raw/**', '**/dist/**'] } } });
