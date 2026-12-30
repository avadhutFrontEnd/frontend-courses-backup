// #region schemas
import { z } from 'zod';

export const password = z.string()
  .min(10, 'must be at least 10 characters')
  .refine((p) => Buffer.byteLength(p) <= 72, 'must be at most 72 bytes'); // bcrypt ignores the rest

const profile = {
  name: z.string().trim().min(2).max(100),
  email: z.email().max(254).transform((e) => e.toLowerCase()),
  phone: z.string().regex(/^\+[1-9]\d{7,14}$/, 'use international format, such as +919876543210'),
};

// strictObject rejects unknown fields, so nobody can send { "role": "admin" }
export const registerBody = z.strictObject({ ...profile, password });
export const createUserBody = z.strictObject({ ...profile, phone: profile.phone.optional() });
export const updateUserBody = createUserBody; // PUT replaces the whole resource

export const idParams = z.object({ id: z.coerce.number().int().positive().max(2147483647) });
export const pageQuery = z.object({
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10), // a cap, or ?limit=1000000 hurts
});
// #endregion
