// #region repo
const { Pool } = require('pg');
const pool = new Pool();

exports.findUser = async (id) => {
  const { rows } = await pool.query('SELECT id, name FROM users WHERE id = $1', [id]);
  return rows[0] ?? null;
};
// #endregion
