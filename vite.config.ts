/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import { offline } from './offline-plugin.js';

export default defineConfig({
  // Relative asset paths, so the build works from any folder.
  base: './',
  plugins: [offline()],
  build: { outDir: 'build' },
  test: { include: ['src/**/*.test.ts'] },
});
