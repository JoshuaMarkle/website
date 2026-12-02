import { defineConfig } from 'astro/config';
import { satteri } from '@astrojs/markdown-satteri';
import alerts from './src/plugins/alerts.js';
import studio from './src/studio/integration.js';

export default defineConfig({
  site: 'https://joshuamarkle.com',
  output: 'static',
  integrations: [studio()], // /studio, under `npm run dev` only
  markdown: { processor: satteri({ hastPlugins: [alerts] }), shikiConfig: { theme: 'min-dark' } },
  devToolbar: { enabled: false },
  vite: { build: { target: 'es2022' }, server: { strictPort: true } },
});
