// #region app
import path from 'node:path';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { createAuthRouter } from './auth/auth.routes.js';
import { createAuthService } from './auth/auth.service.js';
import { createAuthenticate } from './middleware/authenticate.js';
import { authorize } from './middleware/authorize.js';
import { createErrorHandler, notFound } from './middleware/errorHandler.js';
import { apiLimiter } from './middleware/rateLimit.js';
import { createRequestLogger } from './middleware/requestLogger.js';
import { createOrderRouter } from './orders/order.routes.js';
import { createProductRouter } from './products/product.routes.js';
import { createUploadRouter } from './uploads/upload.routes.js';
import { createUserController } from './users/user.controller.js';
import { createUserRepository } from './users/user.repository.js';
import { createUserRouter } from './users/user.routes.js';
import { createUserService } from './users/user.service.js';

// Everything the app needs comes in as an argument, so a test can pass fakes.
// This function does not call listen(): Supertest needs the app without a port.
export function createApp({ pool, store, mailer, gateway, logger, config, uploadDir = path.resolve('uploads') }) {
  const app = express();
  app.set('trust proxy', 1); // exactly one proxy in front. Do not use true: clients could fake their IP.

  // Order matters: log first, protect, parse, route, and handle errors last
  app.use(createRequestLogger(logger));
  app.use(helmet());
  app.use(cors({ origin: config.CORS_ORIGIN, credentials: true }));
  app.use(compression());

  app.get('/health/live', (req, res) => res.json({ status: 'ok' })); // is the process running?
  app.get('/health/ready', async (req, res) => {                     // can it serve traffic?
    try {
      await pool.query('SELECT 1');
      res.json({ status: 'ok' });
    } catch {
      res.status(503).json({ status: 'database unavailable' });
    }
  });

  app.use('/api', apiLimiter({ limit: config.RATE_LIMIT ?? 100 }));
  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());

  const users = createUserService({ users: createUserRepository(pool) });
  const auth = createAuthService({ pool, store, mailer, secret: config.JWT_SECRET, bcryptRounds: config.BCRYPT_ROUNDS });
  const authenticate = createAuthenticate({ secret: config.JWT_SECRET, isRevoked: auth.isRevoked });

  app.use('/api/auth', createAuthRouter({ auth, users, authenticate, limiter: apiLimiter({ limit: config.AUTH_RATE_LIMIT ?? 20 }) }));
  app.use('/api/users', createUserRouter({ controller: createUserController(users), authenticate }));
  app.use('/api/products', createProductRouter({ pool, store, authenticate, authorize, logger }));
  app.use('/api/orders', createOrderRouter({ pool, store, gateway, authenticate, authorize }));
  app.use('/api/uploads', createUploadRouter({ directory: uploadDir, publicUrl: config.PUBLIC_URL ?? '', authenticate }));
  app.use('/uploads', express.static(uploadDir, { index: false, dotfiles: 'deny' }));

  app.use(notFound);                    // nothing matched
  app.use(createErrorHandler(logger));  // always last
  return app;
}
// #endregion
