/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv, type Plugin } from 'vite';

/**
 * Share tags need absolute URLs. The public link lives in one place only:
 * VITE_PUBLIC_URL in .env.production. When it is empty, relative paths are
 * used and the app falls back to the address the page is open on.
 */
function shareTags(publicUrl: string): Plugin {
  const base = publicUrl.trim().replace(/\/?$/, '/');
  const hasUrl = publicUrl.trim() !== '';
  return {
    name: 'aike-share-tags',
    transformIndexHtml(html) {
      return html
        .replaceAll('%SHARE_URL%', hasUrl ? base : './')
        .replaceAll('%SHARE_IMAGE%', hasUrl ? `${base}og-image.png` : './og-image.png');
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  return {
    base: './',
    plugins: [react(), shareTags(env.VITE_PUBLIC_URL ?? '')],
    build: {
      target: 'es2022',
      sourcemap: false,
    },
    test: {
      environment: 'node',
      include: ['src/**/*.test.ts'],
    },
  };
});
