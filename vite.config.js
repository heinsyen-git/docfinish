import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base './' agar aplikasi tetap jalan di GitHub Pages (https://username.github.io/nama-repo/)
export default defineConfig({
  plugins: [react()],
  base: './',
});
