// The mascot, Κοστούλης: a soft, rounded shelf price tag, drawn for this site. Poses: hi (waves, holds a euro coin), look (magnifier), list (notepad).
// logo.svg is the same character without limbs.
const INK = '#3b2a14', B = '#1173d4', TAG = 'M77.4 43.4A32 32 0 0 1 122.6 43.4L158.6 79.4A32 32 0 0 1 168.0 102.0L168.0 166.0A32 32 0 0 1 136.0 198.0L64.0 198.0A32 32 0 0 1 32.0 166.0L32.0 102.0A32 32 0 0 1 41.4 79.4z', HOLE = 'M100 51a9 9 0 1 0 0 18a9 9 0 1 0 0-18z';
let made = 0;
const limb = (g, d, w = 20) => `<path d="${d}" fill="none" stroke="url(#l${g})" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`, hand = (g, x, y) => `<circle cx="${x}" cy="${y}" r="10.500" fill="url(#h${g})"/>`;
const eye = (x, dx, dy) => `<g class="m-eye"><ellipse cx="${x + dx}" cy="${116 + dy}" rx="7" ry="9.500" fill="${INK}"/><circle cx="${x + dx + 2.2}" cy="${112 + dy}" r="2.600" fill="#fff"/></g>`;
const smile = `<path d="M91 133q9 8.500 18 0" fill="none" stroke="${INK}" stroke-width="4.200" stroke-linecap="round"/>`;
// behind: drawn before the body, so that arms come from behind it. front: what is held over the body.
const POSE = {
  hi: { eyes: [0, 0], mouth: smile, behind: g => `${limb(g, 'M44 140Q28 146 24 158')}<g class="m-wave">${limb(g, 'M158 142Q178 134 183 108')}</g>`,
    front: g => `<circle cx="22" cy="168" r="19" fill="url(#c${g})"/><path d="M29 161.500a8.500 8.500 0 1 0 0 13M12 165.500h12M12 170.500h11" fill="none" stroke="#fff" stroke-width="3.400" stroke-linecap="round"/>` },
  look: { eyes: [4, -1], mouth: `<ellipse cx="103" cy="136" rx="4.500" ry="5" fill="${INK}"/>`, behind: g => `${limb(g, 'M44 144Q30 152 28 166')}${limb(g, 'M158 156Q172 162 180 152')}`,
    front: g => `<g class="m-look"><path d="M181 150l-8-24" stroke="${B}" stroke-width="9" stroke-linecap="round"/><circle cx="166" cy="104" r="21" fill="#e6f3ff" fill-opacity=".8" stroke="${B}" stroke-width="7"/><path d="M155 101q3-8 11-9" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round"/>${hand(g, 180, 150)}</g>` },
  list: { eyes: [0, 3], mouth: `<path d="M93 136q7 6 14 0" fill="none" stroke="${INK}" stroke-width="4.200" stroke-linecap="round"/>`, behind: g => `${limb(g, 'M46 146Q34 158 48 176')}${limb(g, 'M154 146Q166 158 152 176')}`,
    front: g => `<rect x="66" y="156" width="68" height="50" rx="11" fill="#fff" stroke="${B}" stroke-width="5"/><rect x="87" y="149" width="26" height="12" rx="6" fill="${B}"/>${[173, 184, 195].map(y => `<circle cx="79" cy="${y}" r="3" fill="${B}"/><path d="M88 ${y}h${y === 195 ? 20 : 32}" stroke="#bccad9" stroke-width="4" stroke-linecap="round"/>`).join('')}${hand(g, 62, 182)}${hand(g, 138, 182)}` } };
const defs = g => `<defs><linearGradient id="b${g}" x1=".25" y1="0" x2=".7" y2="1"><stop offset="0" stop-color="#ffdb6b"/><stop offset=".5" stop-color="#ffc83d"/><stop offset="1" stop-color="#f9ad22"/></linearGradient>
<linearGradient id="l${g}" gradientUnits="userSpaceOnUse" x1="0" y1="100" x2="0" y2="214"><stop offset="0" stop-color="#fdbb30"/><stop offset="1" stop-color="#ee9a14"/></linearGradient><linearGradient id="h${g}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffd257"/><stop offset="1" stop-color="#f7a91f"/></linearGradient><linearGradient id="c${g}" x1=".2" y1="0" x2=".8" y2="1"><stop offset="0" stop-color="#3b97f0"/><stop offset="1" stop-color="#0d62b8"/></linearGradient>
<radialGradient id="s${g}"><stop offset="0" stop-color="#0f172a" stop-opacity=".22"/><stop offset="1" stop-color="#0f172a" stop-opacity="0"/></radialGradient></defs>`;
const body = (g, p, cord, face = '') => `<path d="M100 60C106 44 120 29 115 16Q111 7 102 7" fill="none" stroke="${cord}" stroke-width="5" stroke-linecap="round"/><path fill-rule="evenodd" d="${TAG}${HOLE}" fill="url(#b${g})"/><circle cx="100" cy="60" r="10.500" fill="none" stroke="#e8960f" stroke-width="3"/>
<path d="M100 60C94 46 84 29 89 16Q93 7 102 7" fill="none" stroke="${cord}" stroke-width="5" stroke-linecap="round"/><g ${face}><ellipse cx="68" cy="131" rx="8" ry="5" fill="#ff8a5c" opacity=".45"/><ellipse cx="132" cy="131" rx="8" ry="5" fill="#ff8a5c" opacity=".45"/>${eye(83, ...p.eyes)}${eye(117, ...p.eyes)}${p.mouth}</g>`;
export const mascot = (pose = 'hi') => {
  const g = `m${++made}`, p = POSE[pose];
  return `<svg class="mascot" viewBox="0 0 200 224" aria-hidden="true" focusable="false">${defs(g)}<ellipse cx="100" cy="213" rx="62" ry="9" fill="url(#s${g})"/>${limb(g, 'M78 192v12', 24)}${limb(g, 'M122 192v12', 24)}<g class="m-body">${p.behind(g)}${body(g, p, B)}${p.front(g)}</g></svg>`;
};
/** The character for the logo and the browser tab: `npm run logo` writes it to logo.svg. */
export const logo = () => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="12 2 176 204">${defs('g')}<g transform="rotate(8 100 110)">${body('g', { eyes: [0, 0], mouth: smile }, '#fff', 'transform="translate(-42 -56) scale(1.42)"')}</g></svg>\n`;
