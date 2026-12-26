// Costs and valuation of a set.
// Market prices come from /prices.json on Dropbox (written every week by the price updater,
// from the BrickLink price guide and Brickset retail prices). The valuation rules can be tuned in Settings.

const n = v => { const x = parseFloat(String(v ?? '').replace(',', '.')); return isNaN(x) ? 0 : x; };
export const UNPAID = ['gift', 'inherited', 'found'];   // acquisitions without a purchase price

// BrickLink number of a set: the catalog number, or "<number>-1" for sets added by hand.
export function blNumber(s) {
  if (s.catalogNum) return s.catalogNum;
  const num = String(s.number || '').trim();
  return !num ? '' : /-\d+$/.test(num) ? num : num + '-1';
}

/* ---------- costs ---------- */
export const paidOf = s => UNPAID.includes(s.acquisition) ? 0 : n(s.price);
export const restCostOf = s => (s.restorations || []).reduce((a, r) => a + n(r.cost), 0);
export const extraCostOf = s => (s.costs || []).reduce((a, c) => a + n(c.amount), 0);
export const totalCostOf = s => paidOf(s) + restCostOf(s) + extraCostOf(s);

/* ---------- market prices ---------- */
export const priceEntry = (prices, s) => prices?.sets?.[blNumber(s)] || null;

// The price guide figure a valuation starts from, for new (N) or used (U).
// Prefers the average of the last 6 months of sales, then the average asking price of what is for sale.
export function marketBase(entry, cond) {
  const sold = entry?.sold?.[cond], stock = entry?.stock?.[cond];
  if (sold && sold.qty > 0 && (sold.qavg || sold.avg)) return { price: sold.qavg || sold.avg, how: `sold average, last 6 months (${sold.qty} sold)` };
  if (stock && stock.lots > 0 && (stock.qavg || stock.avg)) return { price: stock.qavg || stock.avg, how: `average asking price (${stock.lots} for sale)` };
  return null;
}

// Original retail price from Brickset in the collection currency: the German LEGO shop price for EUR,
// the UK one for GBP, the US one for USD; none for other currencies (no conversion).
const RRP_COUNTRY = { EUR: 'DE', GBP: 'UK', USD: 'US' };
export const retailOf = (entry, currency = 'EUR') => n(entry?.rrp?.[RRP_COUNTRY[currency]]) || 0;

/* ---------- valuation ---------- */
// Returns { value, base, how, adjust: [[label, percent]], total, manual } or null when there is no data.
export function estimate(s, prices, settings, missingParts = 0) {
  const currency = settings?.format?.currency || 'EUR';
  const manual = n(s.manualValue);
  if (manual > 0) return { value: manual, manual: true, how: 'your own valuation', adjust: [] };
  const v = settings?.valuation || {};
  const sealed = s.status === 'sealed';
  const entry = priceEntry(prices, s);
  const base = marketBase(entry, sealed ? 'N' : 'U');
  if (!base) {
    const rrp = retailOf(entry, currency);
    return rrp ? { value: rrp, base: rrp, how: 'original retail price (no market data)', adjust: [], retail: true } : null;
  }
  const adjust = [];
  if (!sealed) {
    if (s.box === 'no') adjust.push(['No box', v.noBox]);
    else if (s.box === 'front') adjust.push(['Box front only', v.boxFront]);
    else if (s.box === 'yes' && s.boxCond === 'damaged') adjust.push(['Box damaged', v.boxDamaged]);
    if (s.instructions === 'no' || s.instructions === 'digital') adjust.push(['No paper instructions', v.noInstr]);
    else if (s.instructions === 'copy') adjust.push(['Instructions are a copy', v.instrCopy]);
    else if (s.instructions === 'yes' && s.instrCond === 'damaged') adjust.push(['Instructions damaged', v.instrDamaged]);
    const c = v.condition?.[s.condition];
    if (c) adjust.push(['Parts condition', c]);
    const pieces = n(s.pieces);
    if (missingParts > 0 && pieces > 0) {
      const pct = Math.min(n(v.maxMissing) || 60, (missingParts / pieces) * 100 * (n(v.missingWeight) || 1));
      adjust.push([`${missingParts} missing ${missingParts === 1 ? 'part' : 'parts'}`, Math.round(pct * 10) / 10]);
    }
  }
  const total = adjust.reduce((a, [, p]) => a + n(p), 0);
  const value = Math.max(0, base.price * (1 - Math.min(90, total) / 100));
  return { value, base: base.price, how: base.how, adjust: adjust.filter(([, p]) => n(p)), total };
}

// How an asking price compares with the market (for the wishlist): percent difference, negative = cheaper.
export function versusMarket(price, entry, cond) {
  const b = marketBase(entry, cond), p = n(price);
  if (!b || !p) return null;
  return { pct: (p - b.price) / b.price * 100, market: b.price };
}
