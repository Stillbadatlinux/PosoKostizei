// The mascot, Κοστούλης: a plush shelf price tag, drawn for this site. Poses: hi (waves, holds a euro coin), look (magnifier), list (notepad).
// The fur is in mascot/*.webp, rendered from these shapes by tools/fur.mjs; the face, string and props are drawn here.
const INK = '#2a1a0a', B = '#1173d4';
export const TAG = 'M77.4 43.4A32 32 0 0 1 122.6 43.4L158.6 79.4A32 32 0 0 1 168.0 102.0L168.0 166.0A32 32 0 0 1 136.0 198.0L64.0 198.0A32 32 0 0 1 32.0 166.0L32.0 102.0A32 32 0 0 1 41.4 79.4z', HOLE = 'M100 51a9 9 0 1 0 0 18a9 9 0 1 0 0-18z';
const LEGS = [['M78 188v14', 22, .1], ['M122 188v14', 22, .1]];
/** Fur layers: [path, width, how much darker]. `body` puts the tag on top. */
export const LIMBS = {
  hi: { d: [...LEGS, ['M46 138Q30 144 25 157', 18, .06]], body: true }, 'hi-arm': { d: [['M156 142Q177 134 182 110', 18]] },
  look: { d: [...LEGS, ['M46 142Q31 150 29 164', 18, .06], ['M156 156Q171 162 178 154', 18, .06]], body: true }, 'look-hand': { d: [['M179 150l1 1', 19]] },
  list: { d: [...LEGS, ['M46 146Q35 158 48 174', 18, .06], ['M154 146Q165 158 152 174', 18, .06]], body: true }, 'list-hands': { d: [['M61 182l1 1', 19], ['M138 182l1 1', 19]] },
  logo: { d: [], body: true } };
const fur = n => `<image href="mascot/${n}.webp" width="200" height="224"/>`;
let made = 0;
const eye = (x, dx, dy, g) => `<ellipse cx="${x + dx}" cy="${118 + dy}" rx="9.500" ry="12" fill="#8a4a06" opacity=".28"/><g class="m-eye"><ellipse cx="${x + dx}" cy="${116 + dy}" rx="7.800" ry="10.200" fill="url(#e${g})"/><circle cx="${x + dx + 2.6}" cy="${111.8 + dy}" r="2.700" fill="#fff"/><ellipse cx="${x + dx - 1.5}" cy="${122 + dy}" rx="3.400" ry="1.700" fill="#fff" opacity=".2"/></g>`;
const curve = d => `<path d="${d}" fill="none" stroke="${INK}" stroke-width="4" stroke-linecap="round"/>`, smile = curve('M91 134q9 8.500 18 0');
const POSE = {
  hi: { eyes: [0, 0], mouth: smile, behind: () => `<g class="m-wave">${fur('hi-arm')}</g>`,
    front: g => `<circle cx="22" cy="169" r="19" fill="url(#c${g})"/><circle cx="22" cy="169" r="15" fill="none" stroke="#fff" stroke-opacity=".28" stroke-width="1.500"/><path d="M29 162.500a8.500 8.500 0 1 0 0 13M12 166.500h12M12 171.500h11" fill="none" stroke="#fff" stroke-width="3.400" stroke-linecap="round"/>` },
  look: { eyes: [4, -1], mouth: `<ellipse cx="103" cy="137" rx="4.500" ry="5" fill="${INK}"/>`, behind: () => '',
    front: g => `<g class="m-look"><path d="M181 150l-8-24" stroke="#0d62b8" stroke-width="9" stroke-linecap="round"/><circle cx="166" cy="104" r="21" fill="#e6f3ff" fill-opacity=".72" stroke="url(#c${g})" stroke-width="7"/><path d="M155 101q3-8 11-9" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round"/>${fur('look-hand')}</g>` },
  list: { eyes: [0, 2], mouth: curve('M93 137q7 6 14 0'), behind: () => '',
    front: g => `<rect x="65" y="160" width="70" height="52" rx="12" fill="#8a4a06" opacity=".3"/><rect x="66" y="156" width="68" height="50" rx="11" fill="#fff" stroke="url(#c${g})" stroke-width="5"/><rect x="87" y="149" width="26" height="12" rx="6" fill="#0d62b8"/>${[173, 184, 195].map(y => `<circle cx="79" cy="${y}" r="3" fill="${B}"/><path d="M88 ${y}h${y === 195 ? 20 : 32}" stroke="#bccad9" stroke-width="4" stroke-linecap="round"/>`).join('')}${fur('list-hands')}` } };
const defs = g => `<defs><linearGradient id="c${g}" x1=".2" y1="0" x2=".8" y2="1"><stop offset="0" stop-color="#4aa3f8"/><stop offset=".55" stop-color="${B}"/><stop offset="1" stop-color="#0b57a8"/></linearGradient><radialGradient id="e${g}" cx=".4" cy=".35" r=".75"><stop offset="0" stop-color="#4a3420"/><stop offset=".6" stop-color="#22140a"/><stop offset="1" stop-color="#120a04"/></radialGradient>
<radialGradient id="k${g}"><stop offset="0" stop-color="#ff6a4d" stop-opacity=".55"/><stop offset="1" stop-color="#ff6a4d" stop-opacity="0"/></radialGradient><radialGradient id="s${g}"><stop offset="0" stop-color="#0f172a" stop-opacity=".26"/><stop offset="1" stop-color="#0f172a" stop-opacity="0"/></radialGradient></defs>`;
const cord = (d, c) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="5" stroke-linecap="round"/>`;
const body = (g, p, layer, c, face = '') => `${cord('M100 60C106 44 120 29 115 16Q111 7 102 7', c)}${fur(layer)}${cord('M100 61C94 46 84 29 89 16Q93 7 102 7', c)}<g ${face}><ellipse cx="66" cy="132" rx="12" ry="8.500" fill="url(#k${g})"/><ellipse cx="134" cy="132" rx="12" ry="8.500" fill="url(#k${g})"/>${eye(83, ...p.eyes, g)}${eye(117, ...p.eyes, g)}${p.mouth}</g>`;
export const mascot = (pose = 'hi') => {
  const g = `m${++made}`, p = POSE[pose];
  return `<svg class="mascot" viewBox="0 0 200 224" aria-hidden="true" focusable="false">${defs(g)}<ellipse cx="100" cy="213" rx="64" ry="9" fill="url(#s${g})"/><g class="m-body">${p.behind()}${body(g, p, pose, B)}${p.front(g)}</g></svg>`;
};
/** The face alone, for the logo and the tab icon. tools/fur.mjs saves it as mascot/logo.png and mascot/icon.png. */
export const logo = () => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="10 2 180 206">${defs('g')}<g transform="rotate(8 100 110)">${body('g', POSE.hi, 'logo', '#fff', 'transform="translate(-42 -58) scale(1.42)"')}</g></svg>`;
