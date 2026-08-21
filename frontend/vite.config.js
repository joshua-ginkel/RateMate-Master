import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    host: '0.0.0.0',
    port: 5173,
    watch: {
      usePolling: true, // Zwingt Vite, Dateien im Docker-Volume regelmäßig auf Änderungen zu prüfen
    },
  },
});