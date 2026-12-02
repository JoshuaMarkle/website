// ---- the studio's file api, a vite middleware that only exists under `astro dev`:
//   GET  /__studio/posts          every post as { slug, data, body }
//   POST /__studio/posts/<slug>   { data, body, from } → writes src/content/blog/<slug>.md
//                                 (from: the name it had, so a changed name moves the file)
//   POST /__studio/render         { body } → { html }, through the site's markdown setup

import fs from 'node:fs/promises';
import path from 'node:path';
import YAML from 'yaml';
import { createSatteriMarkdownProcessor } from '@astrojs/markdown-satteri';
import alerts from '../plugins/alerts.js';

const DIR = path.join(process.cwd(), 'src/content/blog');
const SLUG = /^[a-z0-9][a-z0-9-]*$/;

// frontmatter in the order the schema lists it, written like the hand-made files
const ORDER = ['title', 'date', 'minutes', 'tags', 'excerpt', 'cover', 'draft'];
const PROSE = new Set(['title', 'excerpt']); // always quoted
const bare = (s) => (/^[a-z][\w-]*$/i.test(s) && !/^(true|false|null|yes|no|on|off)$/i.test(s) ? s : JSON.stringify(s));
const value = (key, v) => {
  if (Array.isArray(v)) return `[${v.map((x) => bare(String(x))).join(', ')}]`;
  if (typeof v === 'string') return key === 'date' ? v : PROSE.has(key) ? JSON.stringify(v) : bare(v);
  if (v && typeof v === 'object') return JSON.stringify(v);
  return String(v);
};

function stringify(data, body) {
  const keys = [...ORDER, ...Object.keys(data).filter((k) => !ORDER.includes(k))];
  const lines = keys
    .filter((k) => data[k] !== undefined && data[k] !== '' && data[k] !== null)
    .filter((k) => !(k === 'draft' && data[k] === false))
    .map((k) => `${k}: ${value(k, data[k])}`);
  const text = body.trim();
  return `---\n${lines.join('\n')}\n---\n${text ? `\n${text}\n` : ''}`;
}

function parse(text) {
  const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!m) return { data: {}, body: text };
  const data = YAML.parse(m[1]) ?? {};
  if (data.date instanceof Date) data.date = data.date.toISOString().slice(0, 10);
  return { data, body: m[2].replace(/^\r?\n/, '') };
}

const file = (slug) => path.join(DIR, `${slug}.md`);
const exists = (p) => fs.access(p).then(() => true, () => false);

async function list() {
  const files = (await fs.readdir(DIR)).filter((f) => f.endsWith('.md')).sort();
  return Promise.all(files.map(async (f) => ({ slug: f.slice(0, -3), ...parse(await fs.readFile(path.join(DIR, f), 'utf8')) })));
}

async function save(slug, { data, body = '', from = null }) {
  if (!SLUG.test(slug)) throw new Error(`"${slug}" can't be a file name: use a-z, 0-9 and dashes`);
  if (from !== null && !SLUG.test(from)) throw new Error('bad file name');
  if (from !== slug && (await exists(file(slug)))) throw new Error(`${slug}.md already exists`);
  await fs.writeFile(file(slug), stringify(data, body));
  if (from && from !== slug) await fs.rm(file(from), { force: true });
  return { slug };
}

let processor;
async function render({ body }) {
  processor ??= await createSatteriMarkdownProcessor({ hastPlugins: [alerts], syntaxHighlight: 'shiki', shikiConfig: { theme: 'min-dark' } });
  const { code } = await processor.render(body ?? '');
  return { html: code };
}

const readJSON = async (req) => {
  let s = '';
  for await (const chunk of req) s += chunk;
  return s ? JSON.parse(s) : {};
};

export default function studioApi() {
  return {
    name: 'studio-api',
    configureServer(server) {
      server.middlewares.use('/__studio', async (req, res) => {
        res.setHeader('content-type', 'application/json');
        try {
          const [kind, slug] = req.url.split('?')[0].split('/').filter(Boolean).map(decodeURIComponent);
          const post = req.method === 'POST';
          let out;
          if (kind === 'posts' && !slug && !post) out = await list();
          else if (kind === 'posts' && slug && post) out = await save(slug, await readJSON(req));
          else if (kind === 'render' && post) out = await render(await readJSON(req));
          else {
            res.statusCode = 404;
            return res.end('{}');
          }
          res.end(JSON.stringify(out));
        } catch (e) {
          res.statusCode = 400;
          res.end(JSON.stringify({ error: e.message }));
        }
      });
    },
  };
}
