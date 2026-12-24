import { defineConfig } from 'vite'; import { viteSingleFile } from 'vite-plugin-singlefile';
export default defineConfig({ plugins: [viteSingleFile()], build: { target: 'es2022', outDir: 'dist', assetsInlineLimit: 1e8, chunkSizeWarningLimit: 9000 }, server: { watch: { ignored: ['**/scratch/**', '**/data/raw/**', '**/dist/**'] } } });
