import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  // Read from the phone at each opening, not from the network: splitting would save nothing.
  build: { chunkSizeWarningLimit: 1600 },
  server: { proxy: { '/api': 'http://localhost:3000' } },
});
