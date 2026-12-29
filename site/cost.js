// What PosoKanei cost, for the foot of the home page. Euro with VAT 24%, but the decision for the advertising programme does not say whether VAT is in it. Checked by hand on Diavgeia; each line links to its decision.
// These are contracts, approvals and one announced ceiling, not payments: Diavgeia showed no payment by CHECKED.
// Left out: the e-katanalotis campaign of 2025 (ΑΔΑ 9ΧΦΕ46ΜΓΨ7-ΔΝΗ), and the €15,970,741.20 CRMS programme (ΑΔΑ ΡΒΞΖ46ΜΤΛΠ-Υ2Φ), which lists PosoKanei among many works without giving its share.
export const CHECKED = '2026-12-29';
export const COST = [
  { ad: true, eur: 4500796, ada: '963046ΜΓΨ7-ΖΝΚ', date: '2026-11-24', el: ['Διαφημιστικό πρόγραμμα', 'Έγκριση για διαφημίσεις στα μέσα ενημέρωσης'], en: ['Advertising programme', 'Approval for adverts in the media'] },
  { ad: true, eur: 35960, ada: 'ΡΝΤ546ΝΜΗΩ-ΩΚ0', date: '2026-07-03', el: ['Δημιουργικό των διαφημίσεων', 'Σύμβαση με BBDO'], en: ['Making the adverts', 'Contract with BBDO'] },
  { ad: true, eur: 34720, ada: '65Γ746ΝΜΗΩ-ΑΜΨ', date: '2026-10-13', el: ['Πλάνο προβολής στα μέσα', 'Σύμβαση με BGM OMD'], en: ['Media plan', 'Contract with BGM OMD'] },
  { max: true, eur: 458800, url: 'https://www.efsyn.gr/oikonomia/1408779/n-d-poso-kostise-i-platforma-posokanei/', source: 'efsyn.gr', el: ['Πλατφόρμα και εφαρμογή', 'Ανώτατο ποσό με 15 μήνες υποστήριξη: 370.000 € συν ΦΠΑ. Το ανακοίνωσε η Νέα Δημοκρατία· δεν βρήκαμε σύμβαση με το ποσό'], en: ['Platform and app', 'Ceiling with 15 months of support: €370,000 plus VAT. Announced by the governing party, New Democracy; we found no contract stating it'] },
  { eur: 11532, ada: '6ΤΟΝ46ΝΛΣΞ-Χ00', date: '2026-06-24', el: ['Υπηρεσίες πληροφόρησης για την πλατφόρμα', 'Ανάθεση στην Circana Hellas'], en: ['Information services for the platform', 'Award to Circana Hellas'] },
];
export const sum = f => COST.filter(f).reduce((a, x) => a + x.eur, 0);
