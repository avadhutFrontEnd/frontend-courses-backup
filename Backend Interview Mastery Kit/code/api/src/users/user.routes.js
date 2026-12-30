// #region routes
import { Router } from 'express';
import { validate } from '../middleware/validate.js';
import { authorize, authorizeSelfOrAdmin } from '../middleware/authorize.js';
import { createUserBody, idParams, pageQuery, updateUserBody } from './user.schemas.js';

export function createUserRouter({ controller, authenticate }) {
  const router = Router();
  router.use(authenticate); // everything below needs a login

  router.route('/')
    .post(authorize('admin'), validate({ body: createUserBody }), controller.create)
    .get(authorize('admin'), validate({ query: pageQuery }), controller.list);

  router.route('/:id')
    .get(validate({ params: idParams }), authorizeSelfOrAdmin(), controller.get)
    .put(validate({ params: idParams, body: updateUserBody }), authorizeSelfOrAdmin(), controller.update)
    .delete(validate({ params: idParams }), authorize('admin'), controller.remove);

  return router;
}
// #endregion
