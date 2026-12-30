// #region repository
// The only file that knows the SQL for users. Column list on purpose: never return password_hash.
const COLUMNS = 'id, name, email, phone, role, created_at AS "createdAt"';

export function createUserRepository(db) { // db is a pool, or a client inside a transaction
  return {
    async create({ name, email, phone = null, passwordHash = null }) {
      const { rows } = await db.query(
        `INSERT INTO users (name, email, phone, password_hash)
         VALUES ($1, $2, $3, $4) RETURNING ${COLUMNS}`,
        [name, email, phone, passwordHash]);
      return rows[0];
    },
    async findById(id) {
      const { rows } = await db.query(`SELECT ${COLUMNS} FROM users WHERE id = $1`, [id]);
      return rows[0] ?? null;
    },
    async findPage({ limit, offset }) {
      const { rows } = await db.query(
        `SELECT ${COLUMNS} FROM users ORDER BY id LIMIT $1 OFFSET $2`, [limit, offset]);
      return rows;
    },
    async count() {
      const { rows } = await db.query('SELECT count(*)::int AS total FROM users');
      return rows[0].total;
    },
    async update(id, { name, email, phone = null }) {
      const { rows } = await db.query(
        `UPDATE users SET name = $2, email = $3, phone = $4, updated_at = now(), version = version + 1
         WHERE id = $1 RETURNING ${COLUMNS}`,
        [id, name, email, phone]);
      return rows[0] ?? null;
    },
    async remove(id) {
      const { rowCount } = await db.query('DELETE FROM users WHERE id = $1', [id]);
      return rowCount === 1;
    },
  };
}
// #endregion

// #region optimistic
// Optimistic locking: the update works only if nobody changed the row since we read it
export async function updateNameIfUnchanged(db, { id, name, version }) {
  const { rows } = await db.query(
    `UPDATE users SET name = $2, version = version + 1
     WHERE id = $1 AND version = $3 RETURNING id, name, version`,
    [id, name, version]);
  return rows[0] ?? null; // null: someone else was first. Answer 409, let the client reload.
}
// #endregion
