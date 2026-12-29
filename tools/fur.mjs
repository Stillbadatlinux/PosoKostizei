// Renders the mascot's fur, hair by hair, to site/mascot/*.webp, then the logo and the tab icon. Needs Playwright: node tools/fur.mjs
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { TAG, HOLE, LIMBS, mascot, logo } from '../site/mascot.js';
const { chromium } = createRequire(import.meta.url)('playwright');
const out = new URL('../site/mascot/', import.meta.url).pathname;
fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch(), page = await b.newPage();
await page.exposeFunction('save', (name, url) => fs.writeFileSync(out + name, Buffer.from(url.split(',')[1], 'base64')));
await page.evaluate(async ({ TAG, HOLE, LIMBS }) => {
  const K = 4, W = 200 * K, H = 224 * K, make = () => Object.assign(document.createElement('canvas'), { width: W, height: H });
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const grid = Array.from({ length: 4096 }, rnd), noise = (x, y) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, s = t => t * t * (3 - 2 * t), at = (a, c) => grid[((a & 63) * 64 + (c & 63))]; return (at(i, j) * (1 - s(f)) + at(i + 1, j) * s(f)) * (1 - s(g)) + (at(i, j + 1) * (1 - s(f)) + at(i + 1, j + 1) * s(f)) * s(g); };
  // Squared distance to the nearest empty pixel, one axis at a time.
  const line = (f, n) => { const d = new Float32Array(n), v = new Int32Array(n), z = new Float32Array(n + 1); let k = 0; z[0] = -1e20; z[1] = 1e20;
    for (let q = 1; q < n; q++) { let s; do { s = (f[q] + q * q - f[v[k]] - v[k] * v[k]) / (2 * q - 2 * v[k]); } while (s <= z[k] && --k > -1); v[++k] = q; z[k] = s; z[k + 1] = 1e20; }
    for (let q = 0, i = 0; q < n; q++) { while (z[i + 1] < q) i++; d[q] = (q - v[i]) ** 2 + f[v[i]]; } return d; };
  function fur(ctx, shape, { r, len, dark = 0 }) {
    const c = make().getContext('2d'); c.scale(K, K); shape(c); const a = c.getImageData(0, 0, W, H).data; let d = new Float32Array(W * H);
    for (let i = 0; i < d.length; i++) d[i] = a[i * 4 + 3] > 127 ? 1e9 : 0;
    for (let x = 0; x < W; x++) { const f = new Float32Array(H); for (let y = 0; y < H; y++) f[y] = d[y * W + x]; const g = line(f, H); for (let y = 0; y < H; y++) d[y * W + x] = g[y]; }
    for (let y = 0; y < H; y++) d.set(line(d.slice(y * W, y * W + W), W), y * W);
    let z = new Float32Array(W * H); const R = r * K; for (let i = 0; i < z.length; i++) { const t = Math.min(Math.sqrt(d[i]), R); z[i] = Math.sqrt(Math.max(0, R * R - (R - t) ** 2)); }
    for (let n = 0; n < 3; n++) for (const [s, m, k] of [[1, W, H], [W, H, W]]) { const o = new Float32Array(z.length), q = 7; for (let j = 0; j < k; j++) { const base = s === 1 ? j * W : j; let sum = 0; for (let i = -q; i < m; i++) { if (i + q < m) sum += z[base + (i + q) * s]; if (i - q - 1 >= 0) sum -= z[base + (i - q - 1) * s]; if (i >= 0) o[base + i * s] = sum / (2 * q + 1); } } z = o; }
    c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.restore(); const hairs = [];
    for (let i = 0; i < W * H; i++) { if (!d[i] || rnd() > .42) continue; const x = i % W, y = (i - x) / W, gx = (z[i + 1] - z[i - 1]) / 2, gy = (z[i + W] - z[i - W]) / 2, l = Math.hypot(gx, gy, 1); hairs.push([x, y, -gx / l, -gy / l, 1 / l, -y / H + z[i] / R * .12 + rnd() * .05]); }
    hairs.sort((p, q) => p[5] - q[5]);
    const mix = (p, q, t) => p.map((v, i) => v + (q[i] - v) * t), ramp = t => t < .5 ? mix([222, 128, 10], [255, 190, 38], t * 2) : mix([255, 190, 38], [255, 236, 150], t * 2 - 1), css = p => `rgb(${p.map(v => v | 0)})`;
    ctx.fillStyle = css(ramp(.4 - dark)); ctx.save(); ctx.scale(K, K); shape(ctx, ctx.fillStyle); ctx.restore(); ctx.lineCap = 'round';
    for (const [x, y, nx, ny, nz] of hairs) {
      const u = x / K, v = y / K, clump = noise(u / 5, v / 5) - .5, swirl = (noise(u / 17 + 9, v / 17) - .5) * 1.7, lit = (nx * -.42 + ny * -.62 + nz * .66) * .5 + .5, edge = (1 - nz) ** 2;
      let dx = nx * 1.15 + swirl * .3 + clump * .35 + (rnd() - .5) * .55, dy = ny * 1.0 + .42 + (rnd() - .5) * .5; const l = Math.max(.42, Math.min(1, Math.hypot(dx, dy))) * len * K * (.65 + rnd() * .6), h = Math.hypot(dx, dy) || 1; dx = dx / h * l; dy = dy / h * l;
      const t = Math.max(0, Math.min(1, lit * 1.12 - .17 + clump * .07 + (rnd() - .5) * .13 + edge * .1 - dark)), bend = (rnd() - .5) * l * .35, mx = x + dx * .5 - dy / l * bend, my = y + dy * .5 + dx / l * bend;
      ctx.lineWidth = K * .62; ctx.strokeStyle = css(ramp(Math.max(0, t - .09))); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(mx, my); ctx.stroke();
      ctx.lineWidth = K * .4; ctx.strokeStyle = css(ramp(Math.min(1, t + .05))); ctx.beginPath(); ctx.moveTo(mx, my); ctx.lineTo(x + dx, y + dy); ctx.stroke();
    }
  }
  const path = (d, w) => (c, col = '#000') => { c.lineCap = c.lineJoin = 'round'; c.lineWidth = w; c.strokeStyle = col; c.stroke(new Path2D(d)); }, tag = (c, col = '#000') => { c.fillStyle = col; c.fill(new Path2D(TAG + HOLE), 'evenodd'); };
  const body = make(); fur(body.getContext('2d'), tag, { r: 52, len: 5.4 });
  for (const [name, L] of Object.entries(LIMBS)) {
    const c = make(), x = c.getContext('2d'); for (const [d, w, dark = 0] of L.d) fur(x, path(d, w), { r: w / 2, len: 4.2, dark }); if (L.body) x.drawImage(body, 0, 0);
    const s = make(); s.width = 480; s.height = 538; const y = s.getContext('2d'); y.imageSmoothingQuality = 'high'; y.drawImage(c, 0, 0, 480, 538); await save(`${name}.webp`, s.toDataURL('image/webp', .84));
  }
}, { TAG, HOLE, LIMBS });
// The logo and the tab icon are pictures of the same drawing.
const inline = s => s.replace(/href="mascot\/([\w-]+\.webp)"/g, (_, f) => `href="data:image/webp;base64,${fs.readFileSync(out + f, 'base64')}"`);
for (const [f, w, h] of [['logo.png', 160, 184], ['icon.png', 64, 64]]) { const p = await b.newPage({ viewport: { width: w, height: h } }); await p.setContent(`<body style="margin:0"><style>svg{display:block;width:${w}px;height:${h}px}</style>${inline(logo())}`); await p.waitForTimeout(200); await p.screenshot({ path: out + f, omitBackground: true }); }
await b.close(); console.log(fs.readdirSync(out).map(f => `${f} ${Math.round(fs.statSync(out + f).size / 1024)} KB`).join(', '));
