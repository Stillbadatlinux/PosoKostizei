import { norm, latin } from '../site/tasks.js';
export { norm, latin };
/** Text a catalogue pattern is tested against: Greek form, then Latin look-alike form. */
export const both = s => norm(s) + ' \u241e ' + latin(s);
const BRANDS = 'HP|HEWLETT|DELL|LENOVO|ACER|ASUS|APPLE|SAMSUNG|LG|PHILIPS|EPSON|CANON|BROTHER|LEXMARK|KYOCERA|RICOH|XEROX|OKI|LOGITECH|MICROSOFT|XIAOMI|AOC|BENQ|VIEWSONIC|IIYAMA|APC|SYNOLOGY|QNAP|TP-LINK|UBIQUITI|MIKROTIK|DAIKIN|MITSUBISHI|TOSHIBA|FUJITSU|MIDEA|GREE|INVENTOR|TOYOTOMI|PANASONIC|KINGSTON|SEAGATE|CRUCIAL|SANDISK|JABRA|POLY';
/** Candidate model numbers in a description, e.g. "HP LaserJet Pro M404dn" → [{brand:'HP', model:'M404DN'}]. */
export function models(s) {
  const t = latin(s); const b = t.match(new RegExp(`(?<![A-Z])(${BRANDS})(?![A-Z])`)); if (!b) return [];
  const toks = t.slice(b.index + b[0].length).match(/[A-Z0-9][A-Z0-9-]{3,}/g) || [];
  return [...new Set(toks)].filter(x => /[A-Z]/.test(x) && /\d{2}/.test(x) && !/^\d+(GB|TB|MB|MM|CM|HZ|MHZ|GHZ|BTU|VA|W|WH|PPM|DPI|RPM|TEM|ML|GR|KG|V|AH|MAH|IN)$/.test(x) && !/^(DDR\d|USB\d|I[3579]-|RTX|GTX|WIN\d|A4)/.test(x) && !/^\d+X\d+/.test(x)).slice(0, 3).map(model => ({ brand: b[0], model }));
}
