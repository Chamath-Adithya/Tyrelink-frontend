// @ts-check
import { defineConfig } from 'astro/config';
import { loadEnv } from 'vite';
import { catalogPlugin } from './build/catalog.mjs';
import { staticSecurity } from './build/static-security.mjs';
import react from '@astrojs/react';
import tailwind from 'tailwindcss';
import autoprefixer from 'autoprefixer';

const env = loadEnv(process.env.NODE_ENV || 'production', process.cwd(), '');
const site = env.PUBLIC_SITE_URL || 'https://tyrelink.lk';
export default defineConfig({
  site,
  integrations: [react(), staticSecurity(site, env.PUBLIC_API_BASE_URL)],
  vite: {
    css: { postcss: { plugins: [tailwind(), autoprefixer()] } },
    plugins: [catalogPlugin(env.TYRELINK_CATALOG_API_URL)],
    ssr: { noExternal: ['lucide-react'] },
  },
});
