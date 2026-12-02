// ---- the studio: pick or start a post, write markdown, watch the preview, save.
// the date and the reading time are worked out for you until you set them yourself:
//   date: today, for as long as the post is a draft (so it carries the day you publish it)
//   reading time: the word count at 230 a minute
// the excerpt, if left empty, is the first paragraph when you save

const WPM = 230;
const $ = (id) => document.getElementById(id);
const f = { title: $('fTitle'), slug: $('fSlug'), tags: $('fTags'), date: $('fDate'), min: $('fMin'), ex: $('fEx'), draft: $('fDraft'), md: $('md') };

let posts = [];
let cur = null;     // the post being edited: { from, data, body } with from = its file name on disk, or null if new
let auto = {};      // { date, min, slug } true while studio works the value out
let saved = '';     // what was last saved, to tell if there is anything new
let saving = false;

// ---------------------------------------------------------------- helpers

const api = async (url, body) => {
  const res = await fetch(`/__studio/${url}`, body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {});
  const out = await res.json();
  if (!res.ok) throw new Error(out.error || res.statusText);
  return out;
};
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const today = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
const slugify = (s) => s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60).replace(/-+$/, '');
const words = (md) => md.replace(/```[\s\S]*?```/g, ' ').replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[#>*_`~|-]/g, ' ').split(/\s+/).filter(Boolean).length;
const guessMin = () => Math.max(1, Math.round(words(f.md.value) / WPM));
const day = (d) => (d ? new Date(`${d}T00:00:00Z`).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' }) : '');
const tagList = () => [...new Set(f.tags.value.split(',').map((t) => t.trim().toLowerCase()).filter(Boolean))];
function firstPara(md) {
  const p = md.split(/\n\s*\n/).map((s) => s.trim()).find((s) => s && !/^(#|>|!\[|```|[-*+] |\d+\. |<|\||---)/.test(s));
  if (!p) return '';
  const text = p.replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[*_`]/g, '').replace(/\s+/g, ' ').trim();
  if (text.length <= 220) return text;
  const cut = text.slice(0, 220);
  return cut.slice(0, cut.lastIndexOf(' ')) + '…';
}

// ---------------------------------------------------------------- what would be saved

const slug = () => f.slug.value.trim() || slugify(f.title.value) || 'untitled';
function data() {
  return {
    ...cur.data, // anything the form does not show (a cover, say) is kept
    title: f.title.value.trim(),
    date: auto.date ? today() : f.date.value || today(),
    minutes: auto.min ? guessMin() : Number(f.min.value) || guessMin(),
    tags: tagList(),
    excerpt: f.ex.value.trim() || firstPara(f.md.value),
    draft: f.draft.checked,
  };
}
const snapshot = () => JSON.stringify({ slug: slug(), data: data(), body: f.md.value, auto });
const dirty = () => cur && snapshot() !== saved;

// ---------------------------------------------------------------- drawing

function status(text, kind = '') {
  $('state').className = `state ${kind}`;
  $('stateText').textContent = text;
}

function drawList() {
  const q = $('q').value.trim().toLowerCase();
  const rows = [...posts]
    .sort((a, b) => String(b.data.date ?? '').localeCompare(String(a.data.date ?? '')))
    .filter((p) => !q || `${p.data.title} ${p.slug} ${(p.data.tags ?? []).join(' ')}`.toLowerCase().includes(q));
  $('posts').innerHTML =
    rows.map((p) => `<li><button type="button" data-s="${esc(p.slug)}" aria-current="${p.slug === cur?.from}"><span class="t">${esc(p.data.title || 'Untitled')}</span><span class="m">${esc(p.data.date ?? '')}${p.data.draft ? '<span class="badge">Draft</span>' : ''}</span></button></li>`).join('') ||
    `<li class="empty">${q ? 'No posts match.' : 'No posts yet.'}</li>`;
}

function drawTags() {
  const on = new Set(tagList());
  const all = [...new Set([...posts.flatMap((p) => p.data.tags ?? []), ...on])].sort();
  $('tagPicks').innerHTML = all.map((t) => `<button type="button" data-t="${esc(t)}" aria-pressed="${on.has(t)}">${esc(t)}</button>`).join('');
}

// the little blue note beside a field: "auto", or a way back to it
function drawAuto() {
  if (auto.date) f.date.value = today();
  if (auto.min) f.min.value = guessMin();
  f.date.classList.toggle('is-auto', auto.date);
  f.min.classList.toggle('is-auto', auto.min);
  const g = guessMin();
  $('dateAuto').innerHTML = auto.date ? 'auto · today while a draft' : '<button type="button" data-auto="date">use today</button>';
  $('minAuto').innerHTML = auto.min ? `auto · ${words(f.md.value)} words` : `<button type="button" data-auto="min">use estimate (${g} min)</button>`;
  $('exAuto').textContent = f.ex.value.trim() ? '' : 'auto · first paragraph if left empty';
  f.ex.placeholder = firstPara(f.md.value);
  f.slug.placeholder = slugify(f.title.value) || 'untitled';
}

let renderTimer;
function drawPreview() {
  const d = data();
  $('pT').textContent = d.title || 'Untitled';
  $('pT').classList.toggle('none', !d.title);
  $('pM').innerHTML = `<time>${esc(day(d.date))}</time><i></i><span>${d.minutes} min</span>${d.draft ? '<i></i><span>Draft</span>' : ''}`;
  $('sum').textContent = `Details · ${slug()}.md${d.draft ? ' · draft' : ''}`;
  $('open').href = `/blog/${cur.from ?? slug()}/`;
  $('open').setAttribute('aria-disabled', String(!cur.from));
  clearTimeout(renderTimer);
  renderTimer = setTimeout(async () => {
    try {
      const { html } = await api('render', { body: f.md.value });
      $('pB').innerHTML = html;
    } catch (e) {
      status(e.message, 'bad');
    }
  }, 160);
}

function changed() {
  drawAuto();
  drawTags();
  drawPreview();
  if (!saving) dirty() ? status('Unsaved', 'dirty') : status('Saved');
}

// ---------------------------------------------------------------- loading and saving

function load(p) {
  cur = { from: p.slug ?? null, data: { ...p.data }, body: p.body ?? '' };
  const d = cur.data;
  f.title.value = d.title ?? '';
  f.slug.value = p.slug ?? '';
  f.tags.value = (d.tags ?? []).join(', ');
  f.ex.value = d.excerpt ?? '';
  f.draft.checked = Boolean(d.draft);
  f.md.value = cur.body;
  f.date.value = d.date ?? '';
  f.min.value = d.minutes ?? '';
  // a new post, or a draft whose numbers still match what studio would say, stays automatic
  auto = { date: !p.slug || Boolean(d.draft), min: !p.slug || Number(d.minutes) === guessMin() };
  drawAuto();
  saved = snapshot();
  if (p.slug) history.replaceState(null, '', `#${p.slug}`);
  drawList();
  changed();
}

const leave = () => !dirty() || confirm('This post has unsaved changes. Leave it anyway?');

async function save() {
  if (!cur || saving) return;
  if (!f.title.value.trim()) {
    $('details').open = true;
    f.title.focus();
    return status('Give it a title first', 'bad');
  }
  const name = slug();
  saving = true;
  status('Saving…');
  try {
    const d = data();
    await api(`posts/${encodeURIComponent(name)}`, { data: d, body: f.md.value, from: cur.from });
    posts = posts.filter((p) => p.slug !== cur.from);
    posts.push({ slug: name, data: d, body: f.md.value });
    cur.from = name;
    cur.data = d;
    f.slug.value = name;
    history.replaceState(null, '', `#${name}`);
    saved = snapshot();
    saving = false;
    drawList();
    changed();
    status(`Saved ${name}.md`);
  } catch (e) {
    saving = false;
    status(e.message, 'bad');
  }
}

// ---------------------------------------------------------------- events

for (const el of [f.title, f.slug, f.tags, f.ex, f.md, f.draft]) el.addEventListener('input', changed);
f.date.addEventListener('input', () => { auto.date = false; changed(); });
f.min.addEventListener('input', () => { auto.min = false; changed(); });
document.querySelector('.fields').addEventListener('click', (e) => {
  const a = e.target.closest('[data-auto]');
  if (a) { e.preventDefault(); auto[a.dataset.auto] = true; changed(); }
});
$('tagPicks').addEventListener('click', (e) => {
  const b = e.target.closest('[data-t]');
  if (!b) return;
  const on = new Set(tagList());
  on.has(b.dataset.t) ? on.delete(b.dataset.t) : on.add(b.dataset.t);
  f.tags.value = [...on].join(', ');
  changed();
});
$('posts').addEventListener('click', (e) => {
  const b = e.target.closest('[data-s]');
  if (!b || b.dataset.s === cur?.from || !leave()) return;
  load(posts.find((p) => p.slug === b.dataset.s));
  showPane('edit');
});
$('q').addEventListener('input', drawList);
$('new').addEventListener('click', () => {
  if (!leave()) return;
  load({ slug: null, data: { title: '', tags: [], draft: true }, body: '' });
  history.replaceState(null, '', location.pathname);
  $('details').open = true;
  showPane('edit');
  f.title.focus();
});
$('save').addEventListener('click', save);
addEventListener('keydown', (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') { e.preventDefault(); save(); }
});
// tab indents in the markdown instead of leaving it
f.md.addEventListener('keydown', (e) => {
  if (e.key !== 'Tab' || e.shiftKey || e.metaKey || e.ctrlKey || e.altKey) return;
  e.preventDefault();
  document.execCommand('insertText', false, '  ');
});
addEventListener('beforeunload', (e) => { if (dirty()) e.preventDefault(); });

function showPane(v) {
  document.querySelectorAll('.tabs button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === v)));
  document.querySelectorAll('[data-pane]').forEach((p) => p.classList.toggle('on', p.dataset.pane === v));
}
document.querySelector('.tabs').addEventListener('click', (e) => { const b = e.target.closest('[data-v]'); if (b) showPane(b.dataset.v); });

// ---------------------------------------------------------------- start

try {
  posts = await api('posts');
  const want = decodeURIComponent(location.hash.slice(1));
  const first = posts.find((p) => p.slug === want);
  if (first) load(first);
  else {
    load({ slug: null, data: { title: '', tags: [], draft: true }, body: '' });
    $('details').open = true;
  }
} catch (e) {
  status(`Can't reach the studio api: ${e.message}`, 'bad');
}
