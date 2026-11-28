// HTTP client for the Express API in server/. The app and API run on the same
// origin, so relative /api URLs work in dev and in production, and the browser
// sends the Better Auth session cookie with every request.

import { clearAll } from './storage';

async function request(path, { method = 'GET', body } = {}) {
  let res;
  try {
    res = await fetch(`/api${path}`, {
      method,
      credentials: 'same-origin',
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body && JSON.stringify(body),
    });
  } catch {
    throw new Error('Can’t reach the server. Check your connection and try again.');
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const err = new Error(data?.error ?? `Request failed (${res.status}).`);
    err.status = res.status;
    throw err;
  }
  return data;
}

// For detail pages: a 404 means "not found" (null), anything else is a real error.
const orNull = (promise) =>
  promise.catch((err) => {
    if (err.status === 404) return null;
    throw err;
  });

export const fetchCategories = () => request('/categories');

/**
 * @param {{q?: string, category?: string, sort?: string, maxPrice?: number,
 *          minRating?: number, inStock?: boolean}} filters
 */
export function fetchProducts(filters = {}) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value === true) params.set(key, '1');
    else if (value) params.set(key, String(value));
  }
  const qs = params.toString();
  return request(`/products${qs ? `?${qs}` : ''}`);
}

export const fetchProduct = (id) => orNull(request(`/products/${encodeURIComponent(id)}`));

export const fetchRelated = (product, limit = 4) =>
  request(`/products/${encodeURIComponent(product.id)}/related?limit=${limit}`);

/** The server re-prices the cart, checks and decrements stock, and stores the order. */
export function placeOrder({ items, customer, shippingMethod, promoCode, payment }) {
  return request('/orders', {
    method: 'POST',
    body: {
      items: items.map(({ id, name, qty }) => ({ id, name, qty })),
      customer,
      shippingMethod,
      promoCode,
      payment,
    },
  });
}

export const fetchOrders = () => request('/orders');

export const fetchOrder = (id) => orNull(request(`/orders/${encodeURIComponent(id)}`));

/**
 * Clears cart and wishlist in this browser. When signed in, also deletes your
 * orders on the server (and restores stock if the server allows it).
 */
export async function resetDemoData({ signedIn }) {
  if (signedIn) await request('/reset', { method: 'POST' });
  clearAll();
}
