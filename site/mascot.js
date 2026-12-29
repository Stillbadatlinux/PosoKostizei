// The mascot, Κοστούλης: a soft, rounded shelf price tag, drawn for this site. Poses: hi (waves, holds a euro coin), look (magnifier), list (notepad).
// logo.svg is the same character without limbs.
const INK = '#3a2208', B = '#1173d4', BODY = 'M100 30c13 0 21 7 32 20 19 23 32 40 32 74 0 45-19 66-64 66s-64-21-64-66c0-34 13-51 32-74 11-13 19-20 32-20z';
let made = 0;
const eye = (x, dx, dy) => `<g class="m-eye"><ellipse cx="${x + dx}" cy="${112 + dy}" rx="8.500" ry="12" fill="${INK}"/><circle cx="${x + dx + 3}" cy="${107 + dy}" r="3.200" fill="#fff"/><circle cx="${x + dx - 2.5}" cy="${118 + dy}" r="1.600" fill="#fff" opacity=".7"/></g>`;
const POSE = {
  hi: { eyes: [0, 0], mouth: `<path d="M88 130q12 5 24 0-1 15-12 15t-12-15z" fill="${INK}"/><path d="M93 141q7-6 14 0-3 4-7 4t-7-4z" fill="#fb7185"/>`,
    front: g => `${arm(g, 'M50 144q-10 3-13 11')}<circle cx="34" cy="164" r="20" fill="url(#c${g})"/><circle cx="34" cy="164" r="14.500" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="2"/><path d="M41 157.500a8.500 8.500 0 1 0 0 13M24 161.500h12M24 166.500h11" fill="none" stroke="#fff" stroke-width="3.500" stroke-linecap="round"/><g class="m-wave">${arm(g, 'M156 140q19-6 22-29')}</g>` },
  look: { eyes: [3, -1], mouth: `<ellipse cx="102" cy="138" rx="5.500" ry="6.500" fill="${INK}"/>`,
    front: g => `${arm(g, 'M46 144q-14 7-12 20')}<g class="m-look"><path d="M173 146l-7-24" stroke="${B}" stroke-width="10" stroke-linecap="round"/><circle cx="160" cy="98" r="22" fill="#e0f0ff" fill-opacity=".72" stroke="url(#c${g})" stroke-width="8"/><path d="M148 95q3-9 12-10" fill="none" stroke="#fff" stroke-width="4.500" stroke-linecap="round"/>${arm(g, 'M156 154q9 4 16-6')}</g>` },
  list: { eyes: [0, 4], mouth: `<path d="M91 136q9 8 18 0" fill="none" stroke="${INK}" stroke-width="4" stroke-linecap="round"/>`,
    front: g => `<g transform="rotate(-4 100 180)"><rect x="70" y="153" width="60" height="52" rx="11" fill="url(#c${g})"/><rect x="75" y="159" width="50" height="41" rx="7" fill="#fff"/><rect x="88" y="148" width="24" height="11" rx="5.500" fill="#0b57a8"/>${[169, 180, 191].map(y => `<circle cx="84" cy="${y}" r="3.200" fill="${B}"/><path d="M92 ${y}h24" stroke="#b6c5d6" stroke-width="4" stroke-linecap="round"/>`).join('')}</g>${arm(g, 'M44 148q-2 27 24 30')}${arm(g, 'M156 148q2 25-22 27')}` } };
const arm = (g, d) => `<path d="${d}" fill="none" stroke="url(#l${g})" stroke-width="18" stroke-linecap="round"/>`;
const defs = g => `<defs><radialGradient id="b${g}" cx=".36" cy=".3" r=".85"><stop offset="0" stop-color="#ffe88f"/><stop offset=".42" stop-color="#ffcb3d"/><stop offset=".8" stop-color="#fbab17"/><stop offset="1" stop-color="#ef8d0a"/></radialGradient>
<linearGradient id="l${g}" gradientUnits="userSpaceOnUse" x1="0" y1="100" x2="0" y2="215"><stop offset="0" stop-color="#ffc83a"/><stop offset="1" stop-color="#f39a10"/></linearGradient><radialGradient id="c${g}" cx=".35" cy=".28" r=".9"><stop offset="0" stop-color="#5cb0ff"/><stop offset=".55" stop-color="${B}"/><stop offset="1" stop-color="#0b57a8"/></radialGradient>
<radialGradient id="w${g}"><stop offset="0" stop-color="#fff" stop-opacity=".85"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient><radialGradient id="k${g}"><stop offset="0" stop-color="#ff6f61" stop-opacity=".6"/><stop offset="1" stop-color="#ff6f61" stop-opacity="0"/></radialGradient><radialGradient id="s${g}"><stop offset="0" stop-color="#0f172a" stop-opacity=".28"/><stop offset="1" stop-color="#0f172a" stop-opacity="0"/></radialGradient></defs>`;
const string = c => `<path d="M100 57C93 38 122 30 114 10" fill="none" stroke="${c}" stroke-width="6" stroke-linecap="round"/>`;
const tag = (g, p, c, big = '') => `<path d="${BODY}" fill="url(#b${g})"/><ellipse cx="74" cy="80" rx="24" ry="30" fill="url(#w${g})" transform="rotate(28 74 80)"/><circle cx="100" cy="60" r="9.500" fill="#d97706"/><circle cx="100" cy="61.500" r="7.500" fill="#7c3f04"/>${string(c)}
<ellipse cx="62" cy="131" rx="13" ry="10" fill="url(#k${g})"/><ellipse cx="138" cy="131" rx="13" ry="10" fill="url(#k${g})"/><g ${big}>${eye(80, ...p.eyes)}${eye(120, ...p.eyes)}${p.mouth}</g>`;
export const mascot = (pose = 'hi') => {
  const g = `m${++made}`, p = POSE[pose];
  return `<svg class="mascot" viewBox="0 0 200 224" aria-hidden="true" focusable="false">${defs(g)}<ellipse cx="100" cy="211" rx="66" ry="10" fill="url(#s${g})"/><path d="M78 188v14M122 188v14" stroke="url(#l${g})" stroke-width="25" stroke-linecap="round"/><g class="m-body">${tag(g, p, B)}${p.front(g)}</g></svg>`;
};
/** The character for the logo and the browser tab: `npm run logo` writes it to logo.svg. */
export const logo = () => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="22 8 156 184">${defs('g')}${tag('g', { eyes: [0, 0], mouth: POSE.hi.mouth }, '#fff', 'transform="translate(-40 -46) scale(1.4)"')}</svg>\n`;
