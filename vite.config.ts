import path from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks: {
          'vendor-react': ['react', 'react-dom', 'react-router-dom'],
          'vendor-motion': ['motion', 'animejs'],
          'vendor-three': ['three'],
          'vendor-shiki': ['shiki/core', 'shiki/engine/javascript', '@shikijs/transformers'],
        },
      },
    },
  },
  server: {
    port: 5173,
    strictPort: false,
  },
});
