// Turning a registry contract into trustworthy unit prices.
/** Standard mainland rates. The islands' reduced rates are ignored on purpose: every purchase is put on the same footing as a shop price. */
export const vatOf = product => 1 + (product.vat ?? 24) / 100;
const near = (a, b) => Math.abs(a - b) <= Math.max(0.02 * Math.max(a, b), 0.05);
const num = v => { const n = typeof v === 'string' ? +v.replace(',', '.') : v; return Number.isFinite(n) ? n : null; };

/**
 * The registry field `costWithoutVAT` holds the line total for most bodies and the unit price for others.
 * The contract total settles which. Contracts where neither reading adds up are rejected, not guessed.
 */
export function unitLines(c) {
  const lines = (c.objectDetailsList || c.objectDetails || []).map((o, i) => ({
    i, desc: String(o.shortDescription || '').trim(), qty: num(o.quantity), cost: num(o.costWithoutVAT),
    unit: o.type?.value ?? null, cpv: (o.cpvs || []).map(x => String(x.key ?? '')),
  }));
  const total = num(c.totalCostWithoutVAT);
  if (!lines.length || !(total > 0) || lines.some(l => !(l.qty > 0) || !(l.cost > 0))) return { how: 'incomplete', lines: [] };
  const asTotals = near(lines.reduce((s, l) => s + l.cost, 0), total);
  const asUnits = near(lines.reduce((s, l) => s + l.cost * l.qty, 0), total);
  if (!asTotals && !asUnits) return { how: 'mismatch', lines: [] };
  const single = lines.every(l => l.qty === 1);
  return {
    how: single ? 'single' : asTotals ? 'line-total' : 'unit-price',
    // qty 1 may be one item or a lump sum for many. Kept, but flagged so that build.mjs can demand a singular description.
    lines: lines.map(l => ({ ...l, net: asTotals ? l.cost / l.qty : l.cost, lump: l.qty === 1 })),
  };
}

/** Diavgeia numbers written in the contract's free-text "related decision" field, e.g. "9ΒΗ6Ω96-6Ψ8, 95ΟΣΩ96-ΦΚΦ". */
export const adas = c => [...new Set([c.diavgeiaADA, c.decisionRelatedAda, ...Object.values(c.contractRelatedADA || {})].filter(Boolean).join(' ').toUpperCase().match(/(?<![Α-ΩA-Z0-9])[Α-ΩA-Z0-9]{6,12}-[Α-ΩA-Z0-9]{3}(?![Α-ΩA-Z0-9])/gu) || [])];
export const quantile = (xs, q) => {
  if (!xs.length) return null; const s = [...xs].sort((a, b) => a - b); const p = (s.length - 1) * q, i = Math.floor(p);
  return s[i] + ((s[i + 1] ?? s[i]) - s[i]) * (p - i);
};
export const round = n => (n == null ? null : Math.round(n * 100) / 100);
/** Company legal forms only: sole traders are private people, so their names are not republished. */
export const isCompany = name => /(^|[\s.,"«(-])(Α\.?\s?Ε\.?(Β\.?Ε\.?)?|Ε\.?Π\.?Ε\.?|Ι\.?Κ\.?Ε\.?|Ο\.?Ε\.?|Ε\.?Ε\.?|Μ\.?Ι\.?Κ\.?Ε\.?|A\.?E\.?|S\.?A\.?|LTD|IKE|ΑΝΩΝΥΜΗ|ΕΤΑΙΡ[ΕΙ]Ι?Α|ΣΥΝΕΤΑΙΡΙΣΜΟΣ)(?=$|[\s.,"»)-])/u.test(name || '');
