// #region productQuery
import { Router } from 'express';
import { z } from 'zod';
import { validate } from '../middleware/validate.js';
import { NotFoundError } from '../errors/AppError.js';
import { sendSuccess } from '../utils/response.js';
import { idParams } from '../users/user.schemas.js';

// Column names cannot be sent as $1 parameters, so map allowed words to fixed SQL
const SORTS = {
  price: 'price ASC, id ASC',        // id makes the order exact when prices are equal
  '-price': 'price DESC, id DESC',
  name: 'name ASC, id ASC',
  '-created': 'created_at DESC, id DESC',
};

const productQuery = z.object({
  category: z.string().trim().min(1).max(50).optional(),
  minPrice: z.coerce.number().min(0).optional(),
  maxPrice: z.coerce.number().min(0).optional(),
  sort: z.enum(Object.keys(SORTS)).default('-created'),
  page: z.coerce.number().int().min(1).max(1000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
}).refine((q) => q.minPrice === undefined || q.maxPrice === undefined || q.minPrice <= q.maxPrice, {
  message: 'minPrice must not be greater than maxPrice', path: ['minPrice'],
});

export async function searchProducts(db, { category, minPrice, maxPrice, sort, page, limit }) {
  const where = [];
  const values = [];
  const add = (condition, value) => { // builds "category = $1", "price >= $2", ...
    values.push(value);
    where.push(condition.replace('?', `$${values.length}`));
  };
  if (category !== undefined) add('category = ?', category);
  if (minPrice !== undefined) add('price >= ?', minPrice);
  if (maxPrice !== undefined) add('price <= ?', maxPrice);
  const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';

  const [items, count] = await Promise.all([
    db.query(
      `SELECT id, name, category, price::float8 AS price FROM products ${whereSql}
       ORDER BY ${SORTS[sort]} LIMIT $${values.length + 1} OFFSET $${values.length + 2}`,
      [...values, limit, (page - 1) * limit]),
    db.query(`SELECT count(*)::int AS total FROM products ${whereSql}`, values),
  ]);
  const totalRecords = count.rows[0].total;
  return { data: items.rows, meta: { page, limit, totalRecords, totalPages: Math.ceil(totalRecords / limit) } };
}
// #endregion

// #region cacheAside
export async function getProductCached({ db, store, logger = console }, id) {
  const key = `product:${id}`;
  try {
    const cached = await store.get(key);
    if (cached) return cached;
  } catch (error) {
    logger.warn({ err: error }, 'cache read failed'); // the cache is an extra: go on without it
  }
  const { rows: [product] } = await db.query(
    'SELECT id, name, category, price::float8 AS price, stock FROM products WHERE id = $1', [id]);
  if (!product) return null;
  const ttl = 60 + Math.floor(Math.random() * 15); // jitter, so many keys do not expire together
  await store.set(key, product, ttl).catch((error) => logger.warn({ err: error }, 'cache write failed'));
  return product;
}

export async function updatePrice({ db, store }, id, price) {
  const { rowCount } = await db.query('UPDATE products SET price = $2 WHERE id = $1', [id, price]);
  await store.delete(`product:${id}`); // after the database write. Delete, do not overwrite.
  return rowCount === 1;
}
// #endregion

// #region stampede
// Many requests miss the same key at once: only the first one asks the database
const inFlight = new Map();
export function singleFlight(key, load) {
  if (inFlight.has(key)) return inFlight.get(key);
  const promise = Promise.resolve().then(load).finally(() => inFlight.delete(key));
  inFlight.set(key, promise);
  return promise;
}
// #endregion

export function createProductRouter({ pool, store, authenticate, authorize, logger }) {
  const router = Router();
  router.get('/', validate({ query: productQuery }), async (req, res) => {
    const { data, meta } = await searchProducts(pool, req.validated.query);
    sendSuccess(res, data, { meta });
  });
  router.get('/:id', validate({ params: idParams }), async (req, res) => {
    const { id } = req.validated.params;
    const product = await singleFlight(`product:${id}`, () => getProductCached({ db: pool, store, logger }, id));
    if (!product) throw new NotFoundError('Product');
    sendSuccess(res, product);
  });
  router.patch('/:id/price', authenticate, authorize('admin'),
    validate({ params: idParams, body: z.strictObject({ price: z.number().min(0) }) }), async (req, res) => {
      if (!(await updatePrice({ db: pool, store }, req.validated.params.id, req.validated.body.price))) throw new NotFoundError('Product');
      res.status(204).end();
    });
  return router;
}
