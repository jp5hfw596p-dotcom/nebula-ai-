import { defineConfig } from 'vite';

export default defineConfig({
  clearScreen: false,
  server: { strictPort: true, host: 'localhost', port: 1420 },
  envPrefix: ['VITE_', 'TAURI_'],
  build: { target: process.env.TAURI_ENV_PLATFORM === 'windows' ? 'chrome105' : 'safari13' }
});
