import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    // The feat catalog reads one data file the server owns, and play reads its calendar.
    fs: { allow: ['.', '../server/data', '../server/config'] },
    proxy: {
      '/api': {
        target: 'http://localhost:3000',
        changeOrigin: true,
        // How long the dev proxy lets a request sit silent before it drops the
        // connection (the browser then shows net::ERR_EMPTY_RESPONSE while the
        // server carries on with nobody listening). It was 120 s; Zach's
        // 2026-12-20 play test measured a backstory parse at 121.7 s and a
        // written plan at 278 s. The server bounds its own work (the main
        // voice's silence timeout, the local model's stream), so the proxy
        // only needs to outlast the slowest real request (campaign-start-flow).
        timeout: 10 * 60 * 1000,
        proxyTimeout: 10 * 60 * 1000,
      }
    }
  }
})
