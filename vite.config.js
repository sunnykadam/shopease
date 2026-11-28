import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Vite isn't started on its own: in dev, server/index.js runs it as middleware
// inside Express, so the app and the API share one port (see `npm run dev`).
export default defineConfig({
  plugins: [react()],
});
