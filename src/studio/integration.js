// ---- the studio: a local page for writing blog posts. only under `astro dev`;
// a build never sees the route or the file api behind it
export default function studio() {
  return {
    name: 'studio',
    hooks: {
      'astro:config:setup': async ({ command, injectRoute, updateConfig }) => {
        if (command !== 'dev') return;
        const { default: studioApi } = await import('./api.js');
        injectRoute({ pattern: '/studio', entrypoint: new URL('./Studio.astro', import.meta.url) });
        updateConfig({ vite: { plugins: [studioApi()] } });
      },
    },
  };
}
