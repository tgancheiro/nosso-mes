import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  base: './',
  // Data e hora em que esta versão foi gerada; aparece em Configurações.
  define: { __VERSAO__: JSON.stringify(new Date().toISOString()) },
  server: { port: 5173, strictPort: true },
})
