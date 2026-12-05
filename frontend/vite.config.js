import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

// Адрес API берётся из переменной VITE_API_URL (см. .env.example)
export default defineConfig(({mode})=>({
  plugins: [react(),{name:'lessonfold-api-mode',transformIndexHtml(){return [{tag:'meta',attrs:{name:'lessonfold-api-mode',content:process.env.VITE_API_TRANSPORT||loadEnv(mode,process.cwd(),'VITE_').VITE_API_TRANSPORT||'direct'},injectTo:'head'}];}}],
  server: { port: 5173 },
}));
