export const TAX_RATE = 0.08;

export const SHIPPING_METHODS = [
  { id: 'standard', label: 'Standard', eta: '5–7 business days', price: 5.99, freeOver: 50 },
  { id: 'express', label: 'Express', eta: '2–3 business days', price: 14.99 },
  { id: 'overnight', label: 'Overnight', eta: 'Next business day', price: 29.99 },
];

export const PROMO_CODES = {
  SAVE10: { code: 'SAVE10', type: 'percent', value: 10, label: '10% off your order' },
  WELCOME5: { code: 'WELCOME5', type: 'fixed', value: 5, minSubtotal: 25, label: '$5 off orders over $25' },
  FREESHIP: { code: 'FREESHIP', type: 'shipping', label: 'Free shipping' },
};

const round = (n) => Math.round(n * 100) / 100;

const currency = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
export const formatPrice = (n) => currency.format(n);

export function findPromo(code) {
  if (!code) return null;
  return PROMO_CODES[code.trim().toUpperCase()] ?? null;
}

/** Returns an error message, or null if the code can be applied to this subtotal. */
export function validatePromo(code, subtotal) {
  const promo = findPromo(code);
  if (!promo) return 'That promo code isn’t valid.';
  if (promo.minSubtotal && subtotal < promo.minSubtotal) {
    return `${promo.code} needs a subtotal of at least ${formatPrice(promo.minSubtotal)}.`;
  }
  return null;
}

/**
 * Single source of truth for order maths. The cart, checkout and the mock API
 * all call this, so a backend can later run the same rules server-side.
 */
export function computeTotals(items, shippingId = 'standard', promoCode = null) {
  const itemCount = items.reduce((n, i) => n + i.qty, 0);
  const subtotal = round(items.reduce((sum, i) => sum + i.price * i.qty, 0));

  const candidate = findPromo(promoCode);
  const promo = candidate && !validatePromo(candidate.code, subtotal) ? candidate : null;

  let discount = 0;
  if (promo?.type === 'percent') discount = round((subtotal * promo.value) / 100);
  if (promo?.type === 'fixed') discount = Math.min(promo.value, subtotal);

  const method = SHIPPING_METHODS.find((m) => m.id === shippingId) ?? SHIPPING_METHODS[0];
  const afterDiscount = subtotal - discount;
  const freeShipping =
    promo?.type === 'shipping' || (method.freeOver != null && afterDiscount >= method.freeOver);
  const shipping = itemCount === 0 || freeShipping ? 0 : method.price;

  const tax = round(afterDiscount * TAX_RATE);
  const total = round(afterDiscount + shipping + tax);

  return { itemCount, subtotal, discount, shipping, tax, total, promo, shippingMethod: method };
}
