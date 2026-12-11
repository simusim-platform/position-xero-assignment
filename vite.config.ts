import { defineConfig, type HtmlTagDescriptor, type Plugin } from 'vite';

/**
 * Faces the first screen and the static layout paint with. Lighthouse traced their swap as the
 * static layout's layout shift (CLS 1 on a slow mobile link with only the loader's face
 * preloaded, 0 with all six). Preloading them lets the text lay out once, in its final font.
 */
const PRELOAD_FONTS = [
  'ibm-plex-mono-latin-300-normal',
  'ibm-plex-mono-latin-400-normal',
  'inter-latin-500-normal',
  'inter-latin-600-normal',
  'archivo-latin-600-normal',
  'archivo-latin-700-normal',
];

/**
 * Build-only head tags: font preloads, and an early fetch of the 3D chunk (three.js and the
 * scenes). The chunk is only fetched when the page will use it: not with reduced motion, which
 * gets the static layout, nor when a WebGL2 context cannot be created.
 */
function preloadTags(): Plugin {
  return {
    name: 'px-preload-tags',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(_html, ctx) {
        const tags: HtmlTagDescriptor[] = [];
        for (const [file, output] of Object.entries(ctx.bundle ?? {})) {
          const href = `/${file}`;
          if (output.type === 'asset' && file.endsWith('.woff2')) {
            if (!PRELOAD_FONTS.some((name) => file.includes(name))) continue;
            tags.push({
              tag: 'link',
              attrs: { rel: 'preload', as: 'font', type: 'font/woff2', href, crossorigin: '' },
              injectTo: 'head',
            });
          } else if (
            output.type === 'chunk' &&
            output.isDynamicEntry &&
            output.name === 'experience'
          ) {
            tags.push({
              tag: 'script',
              // Probe WebGL2 first (src/util/webgl.ts reads the answer from data-webgl).
              children:
                `if(!matchMedia('(prefers-reduced-motion: reduce)').matches){var g=null;` +
                `try{g=document.createElement('canvas').getContext('webgl2')}catch(e){}` +
                `document.documentElement.dataset.webgl=g?'1':'0';` +
                `if(g){var x=g.getExtension('WEBGL_lose_context');x&&x.loseContext();` +
                `var l=document.createElement('link');l.rel='modulepreload';` +
                `l.href=${JSON.stringify(href)};document.head.appendChild(l)}}`,
              injectTo: 'head',
            });
          }
        }
        return tags;
      },
    },
  };
}

export default defineConfig({
  plugins: [preloadTags()],
  build: {
    target: 'es2022',
    // Maps are generated for debugging but not referenced from the shipped bundles.
    sourcemap: 'hidden',
    assetsInlineLimit: 0,
    // The 3D chunk is three.js plus the scenes (about 160 kB gzipped); it loads on its own.
    chunkSizeWarningLimit: 700,
  },
  server: { port: 5173 },
  // Mirror the production noindex header so tests see what Vercel serves.
  preview: { port: 4173, headers: { 'X-Robots-Tag': 'noindex, nofollow' } },
});
