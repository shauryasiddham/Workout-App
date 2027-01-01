import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';

/** The coach lives in Claude as one HTML page, so its code and styles go inside it. */
const onePage = (): Plugin => ({
  name: 'one-page',
  enforce: 'post',
  generateBundle(_, bundle) {
    const html = bundle['index.html'];
    if (html?.type !== 'asset') return;
    let page = String(html.source);
    for (const [name, f] of Object.entries(bundle)) {
      if (f.type === 'chunk') {
        page = page.replace(/<script type="module"[^>]*><\/script>/, '').replace('</body>', () => `<script type="module">${f.code.replace(/<\/script/g, '<\\/script')}</script></body>`);
        delete bundle[name];
      } else if (name.endsWith('.css')) {
        page = page.replace(/<link rel="stylesheet"[^>]*href="[^"]*assets[^>]*>/, () => `<style>${f.source}</style>`);
        delete bundle[name];
      }
    }
    html.source = page;
  },
});

export default defineConfig({
  root: __dirname,
  base: './',
  // the page's own address, where Steady lives and the exact models: given when building, not kept in the repository
  define: { __PAGE__: JSON.stringify(process.env.COACH_PAGE ?? ''), __SITE__: JSON.stringify(process.env.STEADY_SITE ?? ''), __SONNET__: JSON.stringify(process.env.COACH_SONNET ?? 'sonnet'), __HAIKU__: JSON.stringify(process.env.COACH_HAIKU ?? 'haiku') },
  plugins: [react(), onePage()],
  build: { outDir: process.env.COACH_OUT ?? resolve(__dirname, '../dist-coach'), emptyOutDir: true, modulePreload: false, cssCodeSplit: false, rollupOptions: { output: { inlineDynamicImports: true } } },
});
