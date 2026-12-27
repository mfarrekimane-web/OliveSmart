import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  return {
    plugins: [react()],
    server: {
      // Keycloak only allows the registered 5173 callback origin. Fail fast
      // when the port is busy instead of silently switching to 5174/5175.
      host: '127.0.0.1',
      port: 5173,
      strictPort: true,
      proxy: {
        '/api/varieties': {
          target: env.OLIVESMART_VARIETIES_GATEWAY_URL || 'http://127.0.0.1:8084',
          changeOrigin: true,
        },
        '/api/orchards': {
          target: env.OLIVESMART_VARIETIES_GATEWAY_URL || 'http://127.0.0.1:8084',
          changeOrigin: true,
        },
        '/api/inventory': {
          target: env.OLIVESMART_INVENTORY_URL || 'http://127.0.0.1:8082',
          changeOrigin: true,
        },
        '/api': {
          target: env.OLIVESMART_GATEWAY_URL || 'http://127.0.0.1:8081',
          changeOrigin: true,
        },
      },
    },
  }
})
