// #region service
// Business rules. No req, no res, no SQL, so it can be tested without a server or a database.
import { ConflictError, NotFoundError } from '../errors/AppError.js';

const emailTaken = (error) => error.code === '23505';

export function createUserService({ users }) {
  return {
    async create(input) {
      try {
        return await users.create(input);
      } catch (error) {
        // Let the unique index decide. "SELECT first, then INSERT" has a race between the two.
        if (emailTaken(error)) throw new ConflictError('Email is already registered', 'EMAIL_TAKEN');
        throw error;
      }
    },
    async list({ page, limit }) {
      const [data, totalRecords] = await Promise.all([
        users.findPage({ limit, offset: (page - 1) * limit }),
        users.count(),
      ]);
      return { data, meta: { page, limit, totalRecords, totalPages: Math.ceil(totalRecords / limit) } };
    },
    async get(id) {
      const user = await users.findById(id);
      if (!user) throw new NotFoundError('User');
      return user;
    },
    async update(id, input) {
      try {
        const user = await users.update(id, input);
        if (!user) throw new NotFoundError('User');
        return user;
      } catch (error) {
        if (emailTaken(error)) throw new ConflictError('Email is already registered', 'EMAIL_TAKEN');
        throw error;
      }
    },
    async remove(id) {
      if (!(await users.remove(id))) throw new NotFoundError('User');
    },
  };
}
// #endregion
