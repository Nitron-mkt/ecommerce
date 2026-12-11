import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  base: './', // caminhos relativos: funciona em qualquer endereco (GitHub Pages /ecommerce/, Cloudflare, etc.)
  plugins: [react()],
  server: { host: true, port: 5173 },
})
