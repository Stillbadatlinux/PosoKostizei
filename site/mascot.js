// The mascot: a shelf price tag, drawn for this site from its own logo. Poses: hi (waves, holds a receipt), look (magnifier), list (notepad).
const Y = '#ffc933', D = '#e8a200', K = '#1f2937', B = '#1173d4';
const limb = d => `<path d="${d}" fill="none" stroke="${D}" stroke-width="11" stroke-linecap="round" stroke-linejoin="round"/>`, hand = (x, y) => `<circle cx="${x}" cy="${y}" r="10" fill="${Y}" stroke="${D}" stroke-width="3"/>`;
const eye = (x, dx, dy) => `<g class="m-eye"><ellipse cx="${x}" cy="112" rx="9.500" ry="11.500" fill="#fff"/><circle cx="${x + dx}" cy="${112 + dy}" r="6" fill="${K}"/><circle cx="${x + dx + 2}" cy="${110 + dy}" r="2" fill="#fff"/></g>`;
const lines = (x, y, w, n) => Array.from({ length: n }, (_, i) => `<path d="M${x} ${y + i * 9}h${i === n - 1 ? w * .6 : w}" stroke="#94a3b8" stroke-width="3.500" stroke-linecap="round"/>`).join('');
const POSE = {
  hi: { eyes: [1, 0], mouth: `<path d="M86 131q14 17 28 0z" fill="${K}"/><path d="M93 137q7 5 14 0q-7-5-14 0z" fill="#f87171"/>`,
    back: limb('M56 142Q38 148 36 164'),
    front: `<g transform="rotate(-10 34 172)"><path d="M16 150h36v50l-6-5-6 5-6-5-6 5-6-5-6 5z" fill="#fff" stroke="#cbd5e1" stroke-width="2.500" stroke-linejoin="round"/>${lines(23, 162, 22, 3)}</g>${hand(38, 164)}<g class="m-wave">${limb('M144 142Q166 134 172 104')}${hand(173, 96)}</g>` },
  look: { eyes: [3, 1], mouth: `<ellipse cx="100" cy="135" rx="5.500" ry="6.500" fill="${K}"/>`,
    back: limb('M56 142Q36 150 44 170'),
    front: `${hand(46, 172)}${limb('M144 146Q160 156 166 146')}<g class="m-look"><path d="M168 146l-6-26" stroke="${B}" stroke-width="9" stroke-linecap="round"/><circle cx="157" cy="98" r="22" fill="#dbeafe" fill-opacity=".75" stroke="${B}" stroke-width="7"/><path d="M145 95q3-9 12-10" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round"/>${hand(167, 143)}</g>` },
  list: { eyes: [0, 3], mouth: `<path d="M90 132q10 9 20 0" fill="none" stroke="${K}" stroke-width="4" stroke-linecap="round"/>`,
    back: '',
    front: `<g transform="rotate(-4 100 180)"><rect x="70" y="150" width="60" height="58" rx="6" fill="#fff" stroke="${B}" stroke-width="4"/><rect x="88" y="144" width="24" height="11" rx="4" fill="${B}"/>${[168, 181, 194].map(y => `<rect x="79" y="${y - 4}" width="8" height="8" rx="2" fill="none" stroke="${B}" stroke-width="2.500"/><path d="M94 ${y}h26" stroke="#94a3b8" stroke-width="3.500" stroke-linecap="round"/>`).join('')}</g>${limb('M55 142Q40 164 64 180')}${hand(68, 181)}${limb('M145 142Q160 162 136 178')}${hand(132, 178)}` } };
export const mascot = (pose = 'hi') => {
  const p = POSE[pose];
  return `<svg class="mascot" viewBox="0 0 200 244" aria-hidden="true" focusable="false"><ellipse cx="100" cy="234" rx="54" ry="7" fill="#0f172a" opacity=".1"/>
<path d="M100 62C92 34 122 34 116 16" fill="none" stroke="${B}" stroke-width="5" stroke-linecap="round"/>${limb('M84 192v26')}${limb('M116 192v26')}
<path d="M66 232q-2-16 16-16 13 0 13 16zM134 232q2-16-16-16-13 0-13 16z" fill="${B}"/>${p.back}
<path d="M61 80l27-33q12-14 24 0l27 33q9 11 9 24v72q0 20-20 20H72q-20 0-20-20v-72q0-13 9-24z" fill="${Y}" stroke="${D}" stroke-width="4"/>
<path d="M62 178v-72q0-10 6-17l24-29" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" opacity=".45"/><circle cx="100" cy="66" r="8.500" fill="#fff" stroke="${D}" stroke-width="4"/>
<path d="M100 66C97 56 98 50 101 45" fill="none" stroke="${B}" stroke-width="5" stroke-linecap="round"/>${eye(82, ...p.eyes)}${eye(118, ...p.eyes)}
<circle cx="69" cy="128" r="6" fill="#fb923c" opacity=".55"/><circle cx="131" cy="128" r="6" fill="#fb923c" opacity=".55"/>${p.mouth}
<path d="M113 160a14 14 0 1 0 0 20M84 167h20M84 174h18" fill="none" stroke="${B}" stroke-width="5" stroke-linecap="round"/>${p.front}</svg>`;
};
