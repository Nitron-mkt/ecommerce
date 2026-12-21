import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  base: './', // caminhos relativos: funciona em qualquer endereco (GitHub Pages /ecommerce/, Cloudflare, etc.)
  plugins: [react()],
  // carimbo da versão (aparece no menu lateral) — ajuda a saber se o navegador está com a versão nova
  define: { __BUILD__: JSON.stringify(new Date().toISOString()) },
  server: { host: true, port: 5173 },
})
