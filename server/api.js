// REST API under /api. Return shapes match what the React app's mock API used to
// return, so components didn't have to change.

import { randomBytes } from 'node:crypto';
import express from 'express';
import { getUser } from './auth.js';
import { query, reseed, withTransaction } from './db.js';
import { SHIPPING_METHODS, computeTotals } from '../src/utils/pricing.js';

export const api = express.Router();
api.use(express.json({ limit: '100kb' }));

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// ---- helpers ---------------------------------------------------------------

const PRODUCT_COLUMNS = `
  id, category_id AS category, name, description, price::float8 AS price,
  compare_at::float8 AS "compareAt", rating::float8 AS rating, reviews, stock, emoji, color,
  badge, features, to_char(created_at, 'YYYY-MM-DD') AS "createdAt"`;

// Drop null optional fields so the JSON looks like the original catalog objects.
const cleanProduct = ({ compareAt, badge, ...p }) => ({
  ...p,
  ...(compareAt != null && { compareAt }),
  ...(badge != null && { badge }),
});

const SORTS = {
  featured: 'sort_order',
  'price-asc': 'price ASC, sort_order',
  'price-desc': 'price DESC, sort_order',
  rating: 'rating DESC, reviews DESC',
  newest: 'created_at DESC, sort_order',
};

/** Route guard: 401 unless the request carries a valid Better Auth session cookie. */
async function requireUser(req, _res, next) {
  const user = await getUser(req);
  if (!user) throw new HttpError(401, 'Please sign in to continue.');
  req.user = user;
  next();
}

// Fake fulfilment timeline so the Orders page has something to show.
function deriveStatus(createdAt) {
  const minutes = (Date.now() - new Date(createdAt).getTime()) / 60000;
  if (minutes < 2) return 'Processing';
  if (minutes < 10) return 'Shipped';
  return 'Delivered';
}

const ORDER_SELECT = `
  SELECT o.id, o.created_at AS "createdAt", o.customer, o.shipping_method, o.promo_code AS "promoCode",
         json_build_object(
           'subtotal', o.subtotal::float8, 'discount', o.discount::float8, 'shipping', o.shipping::float8,
           'tax', o.tax::float8, 'total', o.total::float8) AS totals,
         o.payment,
         (SELECT json_agg(json_build_object(
                   'id', i.product_id, 'name', i.name, 'emoji', i.emoji, 'color', i.color,
                   'price', i.price::float8, 'qty', i.qty) ORDER BY i.position)
            FROM order_items i WHERE i.order_id = o.id) AS items
    FROM orders o`;

const toOrder = ({ shipping_method, createdAt, ...o }) => ({
  ...o,
  createdAt: new Date(createdAt).toISOString(),
  shippingMethod: SHIPPING_METHODS.find((m) => m.id === shipping_method) ?? SHIPPING_METHODS[0],
  status: deriveStatus(createdAt),
});

const str = (v, max = 200) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

function parseOrderBody(body) {
  const { items, customer = {}, shippingMethod, promoCode, payment = {} } = body ?? {};
  if (!Array.isArray(items) || items.length === 0) throw new HttpError(400, 'Your cart is empty.');
  if (items.length > 100) throw new HttpError(400, 'Too many items in one order.');

  const qtyById = new Map();
  for (const item of items) {
    const qty = Number(item?.qty);
    if (typeof item?.id !== 'string' || !Number.isInteger(qty) || qty < 1 || qty > 1000) {
      throw new HttpError(400, 'Invalid cart item.');
    }
    qtyById.set(item.id, (qtyById.get(item.id) ?? 0) + qty);
  }

  const fields = ['fullName', 'email', 'phone', 'address', 'city', 'zip', 'country'];
  const cleanCustomer = Object.fromEntries(fields.map((f) => [f, str(customer[f])]));
  for (const f of ['fullName', 'email', 'address', 'city', 'zip', 'country']) {
    if (!cleanCustomer[f]) throw new HttpError(400, 'Please fill in your delivery details.');
  }
  if (!/^\S+@\S+\.\S+$/.test(cleanCustomer.email)) throw new HttpError(400, 'Please enter a valid email.');

  // Only non-sensitive card details are ever accepted or stored.
  const last4 = str(payment.last4, 4);
  if (!/^\d{4}$/.test(last4)) throw new HttpError(400, 'Invalid payment details.');

  return {
    // Keep the shopper's cart order for the order lines.
    lines: [...qtyById].map(([id, qty]) => ({ id, qty, name: str(items.find((i) => i.id === id)?.name) })),
    customer: cleanCustomer,
    shippingMethod: str(shippingMethod, 20) || 'standard',
    promoCode: str(promoCode, 40) || null,
    payment: { brand: str(payment.brand, 20) || 'Card', last4 },
  };
}

const newOrderId = () =>
  `ORD-${Date.now().toString(36).toUpperCase()}${randomBytes(2).toString('hex').toUpperCase()}`;

// ---- routes ----------------------------------------------------------------

api.get('/health', async (_req, res) => {
  await query('SELECT 1');
  res.json({ ok: true });
});

api.get('/categories', async (_req, res) => {
  const { rows } = await query('SELECT id, name, emoji FROM categories ORDER BY sort_order');
  res.json(rows);
});

api.get('/products', async (req, res) => {
  const { q = '', category = '', sort = 'featured', maxPrice, minRating, inStock } = req.query;
  const where = [];
  const params = [];
  const add = (sql, value) => {
    params.push(value);
    where.push(sql.replace('?', `$${params.length}`));
  };

  if (category) add('category_id = ?', String(category));
  if (Number(maxPrice) > 0) add('price <= ?', Number(maxPrice));
  if (Number(minRating) > 0) add('rating >= ?', Number(minRating));
  if (inStock === '1' || inStock === 'true') where.push('stock > 0');
  const term = String(q).trim().toLowerCase();
  if (term) {
    params.push(`%${term.replace(/[\\%_]/g, '\\$&')}%`);
    const n = `$${params.length}`;
    where.push(`(lower(name) LIKE ${n} OR lower(description) LIKE ${n} OR category_id LIKE ${n})`);
  }

  const { rows } = await query(
    `SELECT ${PRODUCT_COLUMNS} FROM products
     ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
     ORDER BY ${SORTS[sort] ?? SORTS.featured}`,
    params,
  );
  res.json(rows.map(cleanProduct));
});

api.get('/products/:id', async (req, res) => {
  const { rows } = await query(`SELECT ${PRODUCT_COLUMNS} FROM products WHERE id = $1`, [req.params.id]);
  if (!rows[0]) throw new HttpError(404, 'Product not found.');
  res.json(cleanProduct(rows[0]));
});

api.get('/products/:id/related', async (req, res) => {
  const limit = Math.min(Math.max(Number(req.query.limit) || 4, 1), 20);
  const { rows } = await query(
    `SELECT ${PRODUCT_COLUMNS} FROM products
      WHERE category_id = (SELECT category_id FROM products WHERE id = $1) AND id <> $1
      ORDER BY sort_order LIMIT $2`,
    [req.params.id, limit],
  );
  res.json(rows.map(cleanProduct));
});

api.get('/orders', requireUser, async (req, res) => {
  const { rows } = await query(`${ORDER_SELECT} WHERE o.user_id = $1 ORDER BY o.created_at DESC`, [
    req.user.id,
  ]);
  res.json(rows.map(toOrder));
});

api.get('/orders/:id', requireUser, async (req, res) => {
  const { rows } = await query(`${ORDER_SELECT} WHERE o.id = $1 AND o.user_id = $2`, [
    req.params.id,
    req.user.id,
  ]);
  if (!rows[0]) throw new HttpError(404, 'Order not found.');
  res.json(toOrder(rows[0]));
});

/**
 * Locks the products, checks stock, re-prices from the database (never trusts
 * client prices), decrements inventory and stores the order, all in one transaction.
 */
api.post('/orders', requireUser, async (req, res) => {
  const owner = req.user.id;
  const order = parseOrderBody(req.body);

  const id = await withTransaction(async (db) => {
    const { rows: products } = await db.query(
      `SELECT id, name, emoji, color, price::float8 AS price, stock
         FROM products WHERE id = ANY($1) FOR UPDATE`,
      [order.lines.map((l) => l.id)],
    );
    const byId = new Map(products.map((p) => [p.id, p]));

    const lines = order.lines.map(({ id: productId, qty, name }) => {
      const p = byId.get(productId);
      if (!p) throw new HttpError(409, `“${name || productId}” is no longer available.`);
      if (qty > p.stock) {
        throw new HttpError(
          409,
          p.stock === 0
            ? `“${p.name}” just sold out. Please remove it from your cart.`
            : `Only ${p.stock} of “${p.name}” left. Please update your cart.`,
        );
      }
      return { id: p.id, name: p.name, emoji: p.emoji, color: p.color, price: p.price, qty };
    });

    const totals = computeTotals(lines, order.shippingMethod, order.promoCode);
    const orderId = newOrderId();

    await db.query(
      `UPDATE products p SET stock = p.stock - v.qty
         FROM unnest($1::text[], $2::int[]) AS v(id, qty) WHERE p.id = v.id`,
      [lines.map((l) => l.id), lines.map((l) => l.qty)],
    );
    await db.query(
      `INSERT INTO orders (id, user_id, customer, shipping_method, promo_code,
                           subtotal, discount, shipping, tax, total, payment)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
      [
        orderId, owner, order.customer, totals.shippingMethod.id, totals.promo?.code ?? null,
        totals.subtotal, totals.discount, totals.shipping, totals.tax, totals.total, order.payment,
      ],
    );
    await db.query(
      `INSERT INTO order_items (order_id, product_id, name, emoji, color, price, qty, position)
       SELECT $1, * FROM unnest($2::text[], $3::text[], $4::text[], $5::text[], $6::numeric[], $7::int[], $8::int[])`,
      [
        orderId,
        lines.map((l) => l.id), lines.map((l) => l.name), lines.map((l) => l.emoji),
        lines.map((l) => l.color), lines.map((l) => l.price), lines.map((l) => l.qty),
        lines.map((_, i) => i),
      ],
    );
    return orderId;
  });

  const { rows } = await query(`${ORDER_SELECT} WHERE o.id = $1`, [id]);
  res.status(201).json(toOrder(rows[0]));
});

/**
 * "Reset demo data": deletes the signed-in user's orders. Stock is shared by every
 * shopper, so restoring it is only allowed when ALLOW_DEMO_RESET=true.
 */
api.post('/reset', requireUser, async (req, res) => {
  const owner = req.user.id;
  if (process.env.ALLOW_DEMO_RESET === 'true') {
    await reseed();
  }
  await query('DELETE FROM orders WHERE user_id = $1', [owner]);
  res.json({ ok: true, stockRestored: process.env.ALLOW_DEMO_RESET === 'true' });
});

api.use((_req, _res, next) => next(new HttpError(404, 'Not found.')));

// Express 5 forwards rejected promises from async handlers here.
api.use((err, _req, res, _next) => {
  const status = err.status ?? (err.type === 'entity.parse.failed' ? 400 : 500);
  if (status >= 500) console.error(err);
  res.status(status).json({ error: status >= 500 ? 'Something went wrong. Please try again.' : err.message });
});
