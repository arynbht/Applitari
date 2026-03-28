import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    {
      name: 'force-csp',
      configureServer(server) {
        server.middlewares.use((req, res, next) => {
          res.setHeader('Content-Security-Policy', "frame-ancestors * http: https: chrome-extension:;");
          next();
        });
      }
    }
  ],
  server: {
    headers: {
      'Content-Security-Policy': "frame-ancestors * http: https: chrome-extension:;"
    }
  }
})
