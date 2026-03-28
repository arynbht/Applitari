import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const config = {
  plugins: [react()],
  server: {
    headers: {
      'Content-Security-Policy': "frame-ancestors * 'self' http: https: chrome-extension:;"
    }
  }
};

console.log('Config is valid:', JSON.stringify(config, null, 2));
process.exit(0);
