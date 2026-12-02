import { h, icon, swap, Spring, clamp } from '../ui/kit.js';

// A post: pictures that are no longer there leave no hole, code can be taken away, and the same lens
// as on the list waits over what comes next.
export function post(stage, page) {
  const prose = page.querySelector('.prose');
  if (!prose) return;
  const { kit } = stage;

  for (const img of page.querySelectorAll('.cover img, .prose img')) {
    const holder = img.closest('.cover') || (img.parentElement !== prose && img.parentElement.children.length === 1 && !img.parentElement.textContent.trim() ? img.parentElement : img);
    const gone = () => holder.remove(), here = () => img.classList.add('in');
    if (img.complete) { if (img.naturalWidth) here(); else gone(); continue; }
    img.addEventListener('load', here, { once: true });
    img.addEventListener('error', gone, { once: true });
  }

  for (const pre of prose.querySelectorAll('pre')) {
    const box = h('div', { className: 'code' });
    if (pre.querySelectorAll('.line').length < 30) pre.removeAttribute('tabindex'); // nothing in it to scroll
    pre.replaceWith(box);
    box.append(pre);
    if (!navigator.clipboard) continue;
    const ic = icon('copy'), b = h('button', { type: 'button', className: 'copy', aria: { label: 'Copy code' } }, ic);
    let t = 0;
    b.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(pre.textContent.replace(/\n$/, '')); } catch { return; }
      swap(ic, 'check'); b.setAttribute('aria-label', 'Copied');
      clearTimeout(t); t = setTimeout(() => { swap(ic, 'copy'); b.setAttribute('aria-label', 'Copy code'); }, 1600);
    });
    box.append(b);
  }

  // callouts, cards and the chain's steps are real glass, like the buttons, bending the scene behind them.
  // They hold still, so the words in them can be selected. The CSS slips stay for when there is no GL.
  if (!stage.plain) {
    const TINT = { lit: [0.6, 0.28, 1, 0.16], warm: [1, 0.32, 0.18, 0.14] };
    for (const el of prose.querySelectorAll('.alert, .pane, .chain span:not(.end)')) {
      const tint = TINT[Object.keys(TINT).find((k) => el.classList.contains(k))];
      if (el.matches('.chain span')) kit.glass(el, { r: 'pill', dim: 0.2 });
      else kit.glass(el, { r: el.matches('.alert') ? 26 : 22, dim: 0.55, bez: 0.45, dep: 0.6, ...(tint && { col: tint }) });
    }
  }

  const toc = page.querySelector('.toc');
  if (toc) contents(toc, prose, kit, stage.calm);

  const next = page.querySelector('.next .row');
  if (!next) return;
  const a = next.querySelector('a'), L = kit.lens(next.querySelector('.glide'), { r: 30, a: 0, bez: 0.85, dep: 1.15, dim: -1.5, rim: 0.9 }), on = new Spring(0, 160, 22);
  kit.label(a.querySelector('.in'));
  let hov = false;
  a.addEventListener('pointerenter', (e) => { hov = e.pointerType === 'mouse'; });
  a.addEventListener('pointerleave', () => { hov = false; });
  a.addEventListener('focus', () => { hov = a.matches(':focus-visible'); });
  a.addEventListener('blur', () => { hov = false; });
  kit.tick((dt) => { on.to = hov ? 1 : 0; on.step(dt); L.a = clamp(on.x, 0, 1); });
}

// The contents beside a long post: the section you're reading is lit, its part folds open,
// and it all steps aside once the post is over.
function contents(toc, prose, kit, calm) {
  const links = [...toc.querySelectorAll('a')];
  const heads = links.map((a) => document.getElementById(decodeURIComponent(a.hash.slice(1))));
  for (const [i, a] of links.entries()) {
    a.addEventListener('click', (e) => {
      if (!heads[i]) return;
      e.preventDefault();
      heads[i].scrollIntoView({ behavior: calm ? 'instant' : 'smooth' });
      history.replaceState(history.state, '', a.hash);
    });
  }
  let y = -1, h = -1, cur = -2;
  kit.tick(() => {
    if (scrollY === y && innerHeight === h) return;
    y = scrollY; h = innerHeight;
    toc.classList.toggle('away', prose.getBoundingClientRect().bottom < h * 0.55);
    let i = -1;
    for (const [j, el] of heads.entries()) if (el && el.getBoundingClientRect().top < h * 0.3) i = j;
    if (i === cur) return;
    cur = i;
    links.forEach((a, j) => a.classList.toggle('on', j === i));
    const part = links[i]?.closest('.part');
    for (const p of toc.querySelectorAll('.part')) p.classList.toggle('open', p === part);
    // keep the lit line in view when the list is taller than the window
    if (!links[i]) return;
    const r = links[i].getBoundingClientRect(), box = toc.getBoundingClientRect();
    if (r.top < box.top) toc.scrollTop -= box.top - r.top + 24;
    else if (r.bottom > box.bottom) toc.scrollTop += r.bottom - box.bottom + 24;
  });
}
