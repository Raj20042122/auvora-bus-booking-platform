import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', '');
  const backend = env.BACKEND_ORIGIN || 'http://127.0.0.1:8000';
  const proxy = Object.fromEntries(
    ['cities', 'routes', 'trips', 'bookings', 'operators', 'admin', 'auth', 'account', 'health', 'ready'].map((path) => [
      `/${path}`,
      { target: backend, changeOrigin: true },
    ]),
  );

  return {
    plugins: [react()],
    server: { host: '127.0.0.1', port: 5173, proxy },
  };
});
