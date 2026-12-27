import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// https://vitejs.dev/config/
export default defineConfig({
  // Relative paths, so the build works in a subfolder such as GitHub Pages
  base: './',
  plugins: [react()],
  optimizeDeps: {
    exclude: ['lucide-react'],
  },
  build: {
    rollupOptions: {
      output: {
        // The graph library in its own file, so updating the app doesn't mean downloading it again
        manualChunks: { plotly: ['plotly.js-basic-dist-min'] },
      },
    },
  },
  define: {
    global: 'globalThis',
  },
});
