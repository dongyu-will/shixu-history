import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const localPath = (path) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  configFile: false,
  base: './',
  publicDir: false,
  define: { 'process.env.NODE_ENV': JSON.stringify('production') },
  plugins: [react()],
  resolve: {
    alias: [{ find: /^\.\/platform\.js$/, replacement: localPath('./src/minitool/platform.js') }],
  },
  build: {
    outDir: 'dist/minitool',
    target: ['es2017', 'chrome61'],
    cssTarget: 'chrome61',
    sourcemap: false,
    lib: {
      entry: localPath('./src/minitool/main.jsx'),
      name: 'Shixu',
      formats: ['iife'],
      fileName: () => 'app.js',
      cssFileName: 'style',
    },
  },
});
