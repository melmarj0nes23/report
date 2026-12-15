import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ command, mode }) => {
  if (command === 'build' && mode === 'production') {
    const env = loadEnv(mode, process.cwd(), 'VITE_');
    const invalid = [
      !env.VITE_CLERK_PUBLISHABLE_KEY?.trim() && 'VITE_CLERK_PUBLISHABLE_KEY',
      !env.VITE_TURNSTILE_SITE_KEY?.trim() && 'VITE_TURNSTILE_SITE_KEY',
    ].filter(Boolean);
    if (invalid.length) {
      throw new Error(`Production build is missing required public configuration: ${invalid.join(', ')}`);
    }
  }

  return {
    plugins: [react()],
    server: {
      host: '127.0.0.1',
      port: 5165,
      strictPort: true,
      proxy: {
        '/api': { target: 'http://127.0.0.1:5564' },
        '/media': { target: 'http://127.0.0.1:5564' },
      },
    },
    preview: { host: '127.0.0.1', port: 5165, strictPort: true },
  };
});
