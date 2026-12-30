import { withTransaction } from '../db/transaction.js';
import { ConflictError, NotFoundError } from '../errors/AppError.js';

// #region exclusion
// Way 1: a specific room. Requests for the same room queue up, and the constraint is the safety net.
export function bookRoom(pool, { roomId, userId, checkIn, checkOut }) {
  return withTransaction(pool, async (client) => {
    // Without this lock the constraint still prevents double booking, but many
    // simultaneous inserts can deadlock, and each deadlock costs a second.
    const { rowCount } = await client.query('SELECT 1 FROM rooms WHERE id = $1 FOR UPDATE', [roomId]);
    if (rowCount === 0) throw new NotFoundError('Room');
    try {
      const { rows: [booking] } = await client.query(
        `INSERT INTO bookings (room_id, user_id, stay)
         VALUES ($1, $2, daterange($3, $4, '[)')) RETURNING id`, // [) = the check-out day is free again
        [roomId, userId, checkIn, checkOut]);
      return booking;
    } catch (error) {
      if (error.code === '23P01') throw new ConflictError('Room is already booked for these dates', 'ROOM_TAKEN');
      throw error;
    }
  });
}
// #endregion

// #region inventory
// Way 2: "any Deluxe room". One counter per night; every night must have a room left.
export function reserveNights(pool, { roomType, checkIn, checkOut }) {
  return withTransaction(pool, async (client) => {
    // Lock the nights in date order, so overlapping requests wait instead of deadlocking
    const { rows } = await client.query(
      `SELECT night, available FROM room_inventory
       WHERE room_type = $1 AND night >= $2 AND night < $3
       ORDER BY night FOR UPDATE`, [roomType, checkIn, checkOut]);
    const nights = Math.round((Date.parse(checkOut) - Date.parse(checkIn)) / 86_400_000);
    if (rows.length !== nights || rows.some((row) => row.available < 1)) {
      throw new ConflictError('No room left for these dates', 'SOLD_OUT');
    }
    await client.query(
      `UPDATE room_inventory SET available = available - 1
       WHERE room_type = $1 AND night >= $2 AND night < $3`, [roomType, checkIn, checkOut]);
  });
}
// #endregion

// #region conditional
// Way 3: a single counter. One atomic statement, no explicit lock needed.
export async function takeOne(db, { roomType, night }) {
  const { rowCount } = await db.query(
    `UPDATE room_inventory SET available = available - 1
     WHERE room_type = $1 AND night = $2 AND available > 0`, [roomType, night]);
  return rowCount === 1; // false: someone else got the last one
}
// #endregion
