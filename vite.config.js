import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// GitHub Pages serves this repo at /ai-chef/, so every asset path starts there.
export default defineConfig({
  base: '/ai-chef/',
  plugins: [react()],
});
