// #region controller
// Translates HTTP to function calls and back. No rules, no SQL.
import { sendSuccess } from '../utils/response.js';

export function createUserController(service) {
  return {
    async create(req, res) {
      const user = await service.create(req.validated.body);
      res.location(`/api/users/${user.id}`);
      sendSuccess(res, user, { status: 201 });
    },
    async list(req, res) {
      const { data, meta } = await service.list(req.validated.query);
      sendSuccess(res, data, { meta });
    },
    async get(req, res) {
      sendSuccess(res, await service.get(req.validated.params.id));
    },
    async update(req, res) {
      sendSuccess(res, await service.update(req.validated.params.id, req.validated.body));
    },
    async remove(req, res) {
      await service.remove(req.validated.params.id);
      res.status(204).end(); // success, nothing to send back
    },
  };
}
// #endregion
