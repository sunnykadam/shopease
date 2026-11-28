// Neon Serverless Postgres connection, schema and seeding.
// Uses the driver's WebSocket Pool so checkout can run a real interactive
// transaction (lock rows, check stock, decrement, insert the order).

import { Pool, neonConfig } from '@neondatabase/serverless';
import { CATEGORIES, PRODUCTS } from './seed-data.js';

if (globalThis.WebSocket) neonConfig.webSocketConstructor = globalThis.WebSocket;

if (!process.env.DATABASE_URL) {
  console.error(
    'DATABASE_URL is not set. Copy .env.example to .env and paste your Neon connection string into it.',
  );
  process.exit(1);
}

export const pool = new Pool({ connectionString: process.env.DATABASE_URL });
pool.on('error', (err) => console.error('Postgres pool error:', err.message));

export const query = (text, params) => pool.query(text, params);

/** Runs fn(client) inside BEGIN/COMMIT, rolling back if it throws. */
export async function withTransaction(fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

const SCHEMA = `
CREATE TABLE IF NOT EXISTS categories (
  id         text PRIMARY KEY,
  name       text NOT NULL,
  emoji      text NOT NULL,
  sort_order int  NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS products (
  id          text PRIMARY KEY,
  category_id text NOT NULL REFERENCES categories(id),
  name        text NOT NULL,
  description text NOT NULL,
  price       numeric(10,2) NOT NULL CHECK (price >= 0),
  compare_at  numeric(10,2),
  rating      numeric(2,1) NOT NULL DEFAULT 0,
  reviews     int  NOT NULL DEFAULT 0,
  stock       int  NOT NULL CHECK (stock >= 0),
  emoji       text NOT NULL,
  color       text NOT NULL,
  badge       text,
  features    text[] NOT NULL DEFAULT '{}',
  created_at  date NOT NULL DEFAULT CURRENT_DATE,
  sort_order  int  NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS products_category_idx ON products (category_id);

-- Orders belong to a Better Auth user ("user" table, created by migrateAuth() first).
CREATE TABLE IF NOT EXISTS orders (
  id              text PRIMARY KEY,
  user_id         text REFERENCES "user"(id) ON DELETE SET NULL,
  client_id       uuid, -- legacy: anonymous browser id from before accounts existed
  created_at      timestamptz NOT NULL DEFAULT now(),
  customer        jsonb NOT NULL,
  shipping_method text NOT NULL,
  promo_code      text,
  subtotal        numeric(10,2) NOT NULL,
  discount        numeric(10,2) NOT NULL,
  shipping        numeric(10,2) NOT NULL,
  tax             numeric(10,2) NOT NULL,
  total           numeric(10,2) NOT NULL,
  payment         jsonb NOT NULL
);
-- Upgrade databases created before accounts existed.
ALTER TABLE orders ADD COLUMN IF NOT EXISTS user_id text REFERENCES "user"(id) ON DELETE SET NULL;
ALTER TABLE orders ALTER COLUMN client_id DROP NOT NULL;
DROP INDEX IF EXISTS orders_client_idx;
CREATE INDEX IF NOT EXISTS orders_user_idx ON orders (user_id, created_at DESC);

-- Name/price are copied at purchase time so old orders don't change with the catalog.
CREATE TABLE IF NOT EXISTS order_items (
  order_id   text NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id text NOT NULL REFERENCES products(id),
  name       text NOT NULL,
  emoji      text NOT NULL,
  color      text NOT NULL,
  price      numeric(10,2) NOT NULL,
  qty        int NOT NULL CHECK (qty > 0),
  position   int NOT NULL,
  PRIMARY KEY (order_id, product_id)
);
`;

async function seedCatalog(client) {
  for (const [i, c] of CATEGORIES.entries()) {
    await client.query(
      `INSERT INTO categories (id, name, emoji, sort_order) VALUES ($1, $2, $3, $4)
       ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, emoji = EXCLUDED.emoji, sort_order = EXCLUDED.sort_order`,
      [c.id, c.name, c.emoji, i],
    );
  }
  for (const [i, p] of PRODUCTS.entries()) {
    await client.query(
      `INSERT INTO products (id, category_id, name, description, price, compare_at, rating, reviews,
                             stock, emoji, color, badge, features, created_at, sort_order)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
       ON CONFLICT (id) DO UPDATE SET
         category_id = EXCLUDED.category_id, name = EXCLUDED.name, description = EXCLUDED.description,
         price = EXCLUDED.price, compare_at = EXCLUDED.compare_at, rating = EXCLUDED.rating,
         reviews = EXCLUDED.reviews, stock = EXCLUDED.stock, emoji = EXCLUDED.emoji, color = EXCLUDED.color,
         badge = EXCLUDED.badge, features = EXCLUDED.features, created_at = EXCLUDED.created_at,
         sort_order = EXCLUDED.sort_order`,
      [
        p.id, p.category, p.name, p.description, p.price, p.compareAt ?? null, p.rating, p.reviews,
        p.stock, p.emoji, p.color, p.badge ?? null, p.features, p.createdAt, i,
      ],
    );
  }
}

/** Creates tables if missing and seeds the catalog into an empty database. Safe to run on every start. */
export async function migrate() {
  await withTransaction(async (client) => {
    await client.query(SCHEMA);
    const { rows } = await client.query('SELECT count(*)::int AS n FROM products');
    if (rows[0].n === 0) {
      await seedCatalog(client);
      console.log(`Seeded ${CATEGORIES.length} categories and ${PRODUCTS.length} products.`);
    }
  });
}

/** Restores catalog and stock to the seed values. With deleteOrders, wipes every order too. */
export async function reseed({ deleteOrders = false } = {}) {
  await withTransaction(async (client) => {
    await client.query(SCHEMA);
    if (deleteOrders) await client.query('TRUNCATE order_items, orders');
    await seedCatalog(client);
  });
}
