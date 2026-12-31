// Small SVG charts for the viewer. No dependencies. All labels go in with textContent.

const NS = 'http://www.w3.org/2000/svg';

function svg(tag, attrs, parent) {
  const e = document.createElementNS(NS, tag);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  if (parent) parent.appendChild(e);
  return e;
}

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

function niceStep(raw) {
  if (!(raw > 0)) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(raw)));
  const f = raw / p;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p;
}

function ticks(min, max, count) {
  const step = niceStep((max - min) / count);
  const out = [];
  for (let v = Math.ceil(min / step) * step; v <= max + step * 1e-6; v += step) out.push(Math.round(v * 1e6) / 1e6);
  return out;
}

// One style per axis: in full under 10,000, compact once the axis reaches it.
function axisFormat(max) {
  if (max >= 1e6) return (v) => (v / 1e6).toFixed(v % 1e6 ? 1 : 0) + 'M';
  if (max >= 10000) return (v) => (v / 1000).toFixed(v % 1000 ? 1 : 0) + 'K';
  return (v) => v.toLocaleString('en-US');
}

const fmtInt = (v) => Math.round(v).toLocaleString('en-US');

export function clock(sec) {
  const s = Math.max(0, Math.round(sec));
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
}

// ---- shared tooltip ----------------------------------------------------------

const tip = () => document.getElementById('tooltip');

export function showTip(evt, head, lines) {
  const t = tip();
  t.replaceChildren();
  if (head) t.appendChild(el('div', 'head', head));
  for (const l of lines) {
    const row = el('div', 'line');
    if (l.color) {
      const key = el('i', 'key');
      key.style.background = l.color;
      row.appendChild(key);
    }
    row.appendChild(el('b', '', l.value));
    if (l.label) row.appendChild(el('span', '', l.label));
    t.appendChild(row);
  }
  t.hidden = false;
  const r = t.getBoundingClientRect();
  let x = evt.clientX + 14;
  let y = evt.clientY + 14;
  if (x + r.width > innerWidth - 8) x = evt.clientX - r.width - 14;
  if (y + r.height > innerHeight - 8) y = evt.clientY - r.height - 14;
  t.style.left = Math.max(4, x) + 'px';
  t.style.top = Math.max(4, y) + 'px';
}

export function hideTip() {
  tip().hidden = true;
}

function emptyChart(host, text) {
  host.replaceChildren(el('div', 'empty', text));
}

// ---- hit-size distribution ---------------------------------------------------

export const CLASSES = [
  { id: 0, color: 'var(--series-1)' },
  { id: 1, color: 'var(--series-2)' },
  { id: 2, color: 'var(--series-3)' },
  { id: 3, color: 'var(--series-4)' },
];

// data: { amounts: number[], classes: number[] }   labels: names for class ids 0..3
// Returns the class counts so the caller can draw the legend.
export function histogram(host, data, labels) {
  const n = data.amounts.length;
  const totals = [0, 0, 0, 0];
  if (!n) {
    emptyChart(host, 'Nothing landed for this row in the chosen fights.');
    return totals;
  }
  let min = Infinity;
  let max = -Infinity;
  for (const a of data.amounts) {
    if (a < min) min = a;
    if (a > max) max = a;
  }
  const W = Math.max(320, host.clientWidth || 600);
  const H = 240;
  const m = { l: 40, r: 10, t: 10, b: 26 };
  const pw = W - m.l - m.r;
  const ph = H - m.t - m.b;
  const maxBins = Math.max(8, Math.min(60, Math.floor(pw / 9)));
  const bw = Math.max(1, niceStep((max - min + 1) / maxBins));
  const start = Math.floor(min / bw) * bw;
  const nb = Math.floor((max - start) / bw) + 1;
  const bins = Array.from({ length: nb }, () => [0, 0, 0, 0]);
  for (let i = 0; i < n; i++) {
    const c = data.classes[i] || 0;
    bins[Math.floor((data.amounts[i] - start) / bw)][c]++;
    totals[c]++;
  }
  const top = Math.max(...bins.map((b) => b[0] + b[1] + b[2] + b[3]));
  const yt = ticks(0, top, 4).filter(Number.isInteger);
  const ymax = Math.max(top, yt[yt.length - 1] || 1);
  const y = (v) => m.t + ph - (v / ymax) * ph;
  const band = pw / nb;
  const barW = Math.max(1, Math.min(24, band - 2));

  const root = svg('svg', { viewBox: `0 0 ${W} ${H}`, height: H, role: 'img', 'aria-label': 'Hit size distribution' });
  for (const v of yt) {
    svg('line', { x1: m.l, x2: W - m.r, y1: y(v), y2: y(v), stroke: v === 0 ? 'var(--axis)' : 'var(--grid)', 'stroke-width': 1 }, root);
    const t = svg('text', { x: m.l - 6, y: y(v) + 4, 'text-anchor': 'end' }, root);
    t.textContent = fmtInt(v);
  }
  const xf = axisFormat(start + nb * bw);
  for (const v of ticks(start, start + nb * bw, Math.max(3, Math.floor(pw / 90)))) {
    const x = m.l + ((v - start) / bw) * band;
    const t = svg('text', { x, y: H - 8, 'text-anchor': 'middle' }, root);
    t.textContent = xf(v);
  }

  bins.forEach((b, i) => {
    const total = b[0] + b[1] + b[2] + b[3];
    if (!total) return;
    const x = m.l + i * band + (band - barW) / 2;
    const g = svg('g', {}, root);
    let acc = 0;
    const present = CLASSES.filter((c) => b[c.id] > 0);
    present.forEach((c, k) => {
      const y0 = y(acc);
      acc += b[c.id];
      const y1 = y(acc);
      const last = k === present.length - 1;
      let hgt = y0 - y1;
      let topY = y1;
      if (!last && hgt > 3) {
        topY += 2; // 2px surface gap between stacked segments
        hgt -= 2;
      }
      if (last) {
        const r = Math.min(4, barW / 2, hgt);
        svg(
          'path',
          {
            d: `M${x},${topY + hgt}V${topY + r}Q${x},${topY} ${x + r},${topY}H${x + barW - r}Q${x + barW},${topY} ${x + barW},${topY + r}V${topY + hgt}Z`,
            fill: c.color,
          },
          g
        );
      } else {
        svg('rect', { x, y: topY, width: barW, height: Math.max(0.5, hgt), fill: c.color }, g);
      }
    });
    const hit = svg('rect', { x: m.l + i * band, y: m.t, width: band, height: ph, fill: 'transparent', tabindex: 0 }, root);
    const lo = start + i * bw;
    const head = bw > 1 ? `${fmtInt(lo)} to ${fmtInt(lo + bw - 1)}` : fmtInt(lo);
    const lines = present.map((c) => ({ color: c.color, value: fmtInt(b[c.id]), label: labels[c.id] }));
    if (present.length > 1) lines.push({ value: fmtInt(total), label: 'in this range' });
    const on = (e) => {
      g.setAttribute('opacity', '0.75');
      showTip(e.clientX === undefined ? { clientX: hit.getBoundingClientRect().x, clientY: hit.getBoundingClientRect().y } : e, head, lines);
    };
    const off = () => {
      g.removeAttribute('opacity');
      hideTip();
    };
    hit.addEventListener('pointermove', on);
    hit.addEventListener('pointerleave', off);
    hit.addEventListener('focus', on);
    hit.addEventListener('blur', off);
  });

  host.replaceChildren(root);
  return totals;
}

// ---- amount per second over combat time --------------------------------------

// data: { step, values[], marks[{at,name}] }   opts: { unit, color }
export function timeline(host, data, opts) {
  const color = opts.color || 'var(--series-1)';
  const n = data.values.length;
  const peak = n ? Math.max(...data.values) : 0;
  if (!n || peak <= 0) {
    emptyChart(host, 'Nothing to plot for this selection.');
    return;
  }
  const W = Math.max(320, host.clientWidth || 600);
  const H = 240;
  const m = { l: 44, r: 12, t: 10, b: 26 };
  const pw = W - m.l - m.r;
  const ph = H - m.t - m.b;
  const yt = ticks(0, peak, 4);
  const ymax = Math.max(peak, yt[yt.length - 1]);
  const yf = axisFormat(ymax);
  const x = (i) => m.l + ((i + 0.5) / n) * pw;
  const y = (v) => m.t + ph - (v / ymax) * ph;

  const root = svg('svg', { viewBox: `0 0 ${W} ${H}`, height: H, role: 'img', 'aria-label': opts.unit + ' over combat time' });
  for (const v of yt) {
    svg('line', { x1: m.l, x2: W - m.r, y1: y(v), y2: y(v), stroke: v === 0 ? 'var(--axis)' : 'var(--grid)', 'stroke-width': 1 }, root);
    const t = svg('text', { x: m.l - 6, y: y(v) + 4, 'text-anchor': 'end' }, root);
    t.textContent = yf(v);
  }
  // pull boundaries, only while they stay readable
  if (data.marks.length > 1 && data.marks.length <= 40) {
    for (const mk of data.marks.slice(1)) {
      const mx = m.l + (mk.at / n) * pw;
      svg('line', { x1: mx, x2: mx, y1: m.t, y2: m.t + ph, stroke: 'var(--grid)', 'stroke-width': 1 }, root);
    }
  }
  const totalSec = n * data.step;
  const tStep = [10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600].find((s) => totalSec / s <= Math.max(3, Math.floor(pw / 80))) || 3600;
  for (let s = 0; s <= totalSec; s += tStep) {
    const t = svg('text', { x: m.l + (s / totalSec) * pw, y: H - 8, 'text-anchor': s === 0 ? 'start' : 'middle' }, root);
    t.textContent = clock(s);
  }

  if (n === 1) {
    svg('circle', { cx: x(0), cy: y(data.values[0]), r: 4, fill: color }, root);
  } else {
    const pts = data.values.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`);
    svg('path', { d: `M${x(0)},${y(0)}L${pts.join('L')}L${x(n - 1)},${y(0)}Z`, fill: color, 'fill-opacity': 0.1 }, root);
    svg('path', { d: 'M' + pts.join('L'), fill: 'none', stroke: color, 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }, root);
  }

  const cross = svg('line', { y1: m.t, y2: m.t + ph, stroke: 'var(--axis)', 'stroke-width': 1, visibility: 'hidden' }, root);
  const dot = svg('circle', { r: 4, fill: color, stroke: 'var(--surface)', 'stroke-width': 2, visibility: 'hidden' }, root);
  const overlay = svg('rect', { x: m.l, y: m.t, width: pw, height: ph, fill: 'transparent' }, root);
  overlay.addEventListener('pointermove', (e) => {
    const box = root.getBoundingClientRect();
    const px = ((e.clientX - box.left) / box.width) * W;
    const i = Math.max(0, Math.min(n - 1, Math.floor(((px - m.l) / pw) * n)));
    cross.setAttribute('x1', x(i));
    cross.setAttribute('x2', x(i));
    cross.setAttribute('visibility', 'visible');
    dot.setAttribute('cx', x(i));
    dot.setAttribute('cy', y(data.values[i]));
    dot.setAttribute('visibility', 'visible');
    let mark = data.marks[0];
    for (const mk of data.marks) if (mk.at <= i) mark = mk;
    const span = data.step > 1 ? `${clock(i * data.step)} to ${clock((i + 1) * data.step)}` : clock(i);
    showTip(e, mark && data.marks.length > 1 ? `${mark.name} · ${span}` : span, [
      { color: color, value: fmtInt(data.values[i]), label: opts.unit },
    ]);
  });
  overlay.addEventListener('pointerleave', () => {
    cross.setAttribute('visibility', 'hidden');
    dot.setAttribute('visibility', 'hidden');
    hideTip();
  });
  host.replaceChildren(root);
}
