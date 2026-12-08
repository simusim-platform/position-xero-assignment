// Returns layout + type metrics for every element under the given roots, keyed by a stable
// path, with positions relative to each root. Paste into any page's console (or run via
// Playwright) so the original and the rebuild can be compared element by element.
// eslint-disable-next-line @typescript-eslint/no-unused-vars
function geometrySnapshot(rootSelectors) {
  const out = {};
  for (const rootSel of rootSelectors) {
    const root = document.querySelector(rootSel);
    if (!root) continue;
    const rb = root.getBoundingClientRect();
    const walk = (el, path) => {
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      if (cs.display === 'none') return;
      const own = [...el.childNodes]
        .filter((n) => n.nodeType === 3)
        .map((n) => n.textContent.trim())
        .join(' ')
        .trim();
      out[path] = {
        x: Math.round(r.left - rb.left),
        y: Math.round(r.top - rb.top),
        w: Math.round(r.width),
        h: Math.round(r.height),
        font: `${cs.fontFamily.split(',')[0].replace(/"/g, "'")} ${cs.fontWeight} ${cs.fontSize}/${cs.lineHeight} ${cs.letterSpacing}`,
        color: cs.color,
        bg: cs.backgroundColor,
        border: `${cs.borderTopWidth} ${cs.borderTopColor}`,
        text: own.slice(0, 40),
      };
      const counts = {};
      for (const child of el.children) {
        if (['SCRIPT', 'STYLE', 'svg', 'SVG', 'CANVAS'].includes(child.tagName)) continue;
        const key =
          child.tagName.toLowerCase() + (child.classList[0] ? '.' + child.classList[0] : '');
        counts[key] = (counts[key] ?? 0) + 1;
        walk(child, `${path}>${key}[${counts[key]}]`);
      }
    };
    walk(root, rootSel);
  }
  return out;
}
