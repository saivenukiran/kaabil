import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // /api goes to the backend (`pnpm --filter @kaabil/api dev:lite`, or the compose stack), so the app stays same-origin.
  server: { host: true, port: 5173, proxy: { '/api': process.env.KAABIL_API ?? 'http://localhost:8080' } },
  preview: { host: true, port: 4173 },
});
