// probe-my-page: generic in-page measuring harness. Load it with a <script> tag (see SKILL.md); it defines window.__P.
// Everything returns plain JSON so results can be POSTed to scripts/srv.py and diffed with scripts/compare.py.
window.__P = (() => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const r2 = (n) => Math.round(n * 100) / 100;
  const adapters = {};                       // name -> selector map, e.g. { root, item, active, content, title, button, dot, arrowNext, img }
  const q = (sel, base) => {
    if (!sel) return null;
    const scope = base === undefined ? document : base;
    return scope ? scope.querySelector(sel) : null;
  };
  const qa = (sel, base) => {
    if (!sel) return [];
    const scope = base === undefined ? document : base;
    return scope ? [...scope.querySelectorAll(sel)] : [];
  };
  const resolveRoot = (name) => {
    const a = adapters[name];
    if (!a) return { error: 'adapter not found: ' + name };
    const root = q(a.root);
    return root ? { a, root } : { a, error: 'root not found: ' + a.root };
  };

  // rect relative to the component root (so old and new can be compared even if the page offset differs)
  const rect = (el, root) => {
    if (!el) return null;
    const b = el.getBoundingClientRect(), o = root.getBoundingClientRect();
    return { x: r2(b.left - o.left), y: r2(b.top - o.top), w: r2(b.width), h: r2(b.height) };
  };
  const style = (el, props) => {
    if (!el) return null;
    const s = getComputedStyle(el), o = {};
    props.forEach((p) => (o[p] = s[p]));
    return o;
  };

  // Browser panes that are hidden or in the background do not render frames: transitions do not advance and computed
  // styles lag. Pump a few frames (and sleep) before measuring.
  const settle = async (frames = 6, gap = 120) => { for (let i = 0; i < frames; i++) { await new Promise(requestAnimationFrame); await sleep(gap); } };

  const TEXT = ['fontFamily', 'fontSize', 'fontWeight', 'lineHeight', 'color', 'textAlign', 'marginBottom', 'opacity'];
  const BOX = ['display', 'backgroundColor', 'paddingTop', 'paddingLeft', 'borderRadius', 'opacity', 'objectFit'];
  const MOTION = ['transitionProperty', 'transitionDuration', 'transitionTimingFunction', 'transitionDelay',
    'animationName', 'animationDuration', 'animationTimingFunction', 'animationIterationCount', 'animationDelay'];

  // Static facts of the current state. `parts` = selector keys of the adapter to measure (default: all except root/item/active).
  async function snapshot(name, parts) {
    const resolved = resolveRoot(name);
    if (resolved.error) return { error: resolved.error };
    const { a, root } = resolved;
    await settle();
    const items = qa(a.item, root), act = qa(a.active, root)[0] || items[0] || root;
    const keys = parts || Object.keys(a).filter((k) => !['root', 'item', 'active'].includes(k));
    const out = { vw: innerWidth, root: { w: r2(root.getBoundingClientRect().width), h: r2(root.getBoundingClientRect().height) }, items: items.length, activeIndex: items.indexOf(act), parts: {} };
    keys.forEach((k) => {
      const els = qa(a[k], act === root ? root : act); const all = qa(a[k], root);
      const el = els[0] || all[0];
      out.parts[k] = el ? { count: all.length, rect: rect(el, root), ...style(el, /title|text|head|eyebrow/i.test(k) ? TEXT : BOX) } : null;
    });
    return out;
  }

  // Declared motion of each part (preferred over sampling frames) plus running animations.
  async function motion(name, parts) {
    const resolved = resolveRoot(name);
    if (resolved.error) return { error: resolved.error };
    const { a, root } = resolved;
    await settle();
    const keys = parts || Object.keys(a).filter((k) => !['root', 'item', 'active'].includes(k));
    const out = {};
    keys.forEach((k) => { const el = q(a[k], root); out[k] = el ? { ...style(el, MOTION), running: el.getAnimations().map((x) => [x.animationName || x.transitionProperty, x.playState]) } : null; });
    return out;
  }

  // Click every item trigger (e.g. dots, tabs) one by one and snapshot each state. `trigger` = adapter key of the clickable elements.
  async function perItem(name, trigger, wait = 2500, parts) {
    const resolved = resolveRoot(name);
    if (resolved.error) return { error: resolved.error };
    const { a, root } = resolved;
    const res = [];
    hover(name, true);
    const triggers = qa(a[trigger], root);
    for (let i = 0; i < triggers.length; i++) { triggers[i].click(); await sleep(wait); res.push({ i, ...(await snapshot(name, parts)) }); }
    hover(name, false);
    return res;
  }

  // Timestamps at which the active item changes (autoplay interval). Stops after `maxChanges`.
  async function watch(name, maxMs = 15000, maxChanges = 2) {
    const resolved = resolveRoot(name);
    if (resolved.error) return { error: resolved.error };
    const { a, root } = resolved;
    const idx = () => qa(a.item, root).findIndex((e) => e.matches(a.active));
    const t0 = performance.now(), start = idx(), changes = [];
    let prev = start;
    while (performance.now() - t0 < maxMs && changes.length < maxChanges) {
      await sleep(100); const now = idx();
      if (now !== prev) { changes.push([Math.round(performance.now() - t0), prev, now]); prev = now; }
    }
    return { start, changes };
  }

  // Simulates a mouse entering/leaving the component for JS-driven hover handlers (autoplay pause). It does NOT trigger CSS :hover.
  function hover(name, on) {
    const resolved = resolveRoot(name); if (resolved.error) return;
    const target = q(resolved.a.hoverTarget, resolved.root) || resolved.root;
    ['mouseover', 'mouseenter'].forEach((n) => target.dispatchEvent(new MouseEvent(on ? n : (n === 'mouseover' ? 'mouseout' : 'mouseleave'), { bubbles: n === 'mouseover' })));
  }

  // Network weight of images inside the component (what was actually loaded so far).
  function resources(name) {
    const resolved = resolveRoot(name);
    if (resolved.error) return { error: resolved.error };
    const root = resolved.root;
    const urls = new Set(qa('img', root).flatMap((i) => [i.currentSrc, i.src]).filter(Boolean).map((u) => u.split('?')[0]));
    const res = performance.getEntriesByType('resource').filter((r) => r.initiatorType === 'img' && urls.has(r.name.split('?')[0]));
    return { images: qa('img', root).length, loaded: res.length, lazy: qa('img', root).filter((i) => i.loading === 'lazy').length, srcset: qa('img', root).filter((i) => i.srcset).length, encodedKB: Math.round(res.reduce((s, r) => s + (r.encodedBodySize || 0), 0) / 1024) };
  }

  // CSS rules that match an element and declare any of the given properties: answers "why does this element look like that?".
  function rulesFor(el, props) {
    const hits = [];
    const walk = (rs, media) => { for (const r of rs) {
      if (r.cssRules && !r.selectorText) walk(r.cssRules, r.conditionText || media);
      else if (r.selectorText && r.style && props.some((p) => r.style.getPropertyValue(p))) { try { if (el.matches(r.selectorText)) hits.push([r.selectorText.slice(0, 140), props.map((p) => p + ':' + r.style.getPropertyValue(p)).join(';'), media || '']); } catch (e) {} } } };
    for (const sh of document.styleSheets) { try { walk(sh.cssRules, ''); } catch (e) { /* cross-origin sheet */ } }
    return hits;
  }

  const save = (name, obj) => fetch('http://127.0.0.1:8777/save?name=' + name, { method: 'POST', body: JSON.stringify(obj) }).then((r) => r.text());
  return { adapters, rect, style, settle, snapshot, motion, perItem, watch, hover, resources, rulesFor, save, sleep };
})();
'probe ready';
