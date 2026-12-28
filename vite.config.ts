/// <reference types="vitest/config" />
import { defineConfig } from 'vite';

export default defineConfig({
  // Relative asset paths, so the build works from any folder.
  base: './',
  build: { outDir: 'build' },
  test: { include: ['src/**/*.test.ts'] },
});
